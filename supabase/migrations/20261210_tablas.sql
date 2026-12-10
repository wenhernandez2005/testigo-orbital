-- Tablas de Testigo Orbital (aplicadas en Supabase el 10/12/2026)
create extension if not exists postgis with schema extensions;

create table public.antorchas (
  id bigint generated always as identity primary key,
  detectada_en timestamptz not null,
  frp_mw numeric not null,
  de_noche boolean not null,
  geom extensions.geography(point, 4326) not null,
  unique (detectada_en, geom)
);

create table public.puntos_venteo (
  id bigint generated always as identity primary key,
  nombre text,
  tipo text,
  geom extensions.geography(point, 4326) not null
);

create table public.votos (
  id bigint generated always as identity primary key,
  antorcha_id bigint not null references public.antorchas(id) on delete cascade,
  respuesta text not null check (respuesta in ('pozo_nuevo','planta_tercero','registro_mal','no_se')),
  apodo text check (char_length(apodo) <= 40),
  creado_en timestamptz not null default now()
);

create index on public.antorchas using gist (geom);
create index on public.puntos_venteo using gist (geom);
create index on public.votos (antorcha_id);

alter table public.antorchas enable row level security;
alter table public.puntos_venteo enable row level security;
alter table public.votos enable row level security;

create policy "antorchas: lectura publica" on public.antorchas for select to anon, authenticated using (true);
create policy "puntos: lectura publica" on public.puntos_venteo for select to anon, authenticated using (true);
create policy "votos: lectura publica" on public.votos for select to anon, authenticated using (true);
create policy "votos: cualquiera vota" on public.votos for insert to anon, authenticated with check (true);

alter publication supabase_realtime add table public.votos;

-- Permisos: la página solo lee y vota; nada se borra ni se cambia desde afuera
grant usage on schema public to anon, authenticated, service_role;
grant all on public.antorchas, public.puntos_venteo, public.votos to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.antorchas, public.puntos_venteo, public.votos to anon, authenticated;
grant insert (antorcha_id, respuesta, apodo) on public.votos to anon, authenticated;

-- Cruce: para cada antorcha, el punto declarado más cercano y si queda a más de 3 km
create view public.antorchas_cruce with (security_invoker = true) as
select a.id, a.detectada_en, a.frp_mw, a.de_noche,
       extensions.st_x(a.geom::extensions.geometry) as lon,
       extensions.st_y(a.geom::extensions.geometry) as lat,
       round((extensions.st_distance(a.geom, p.geom) / 1000)::numeric, 1) as km_al_declarado,
       p.nombre as punto_cercano,
       extensions.st_distance(a.geom, p.geom) > 3000 as sin_declarar
from public.antorchas a
cross join lateral (
  select geom, nombre from public.puntos_venteo
  order by geom operator(extensions.<->) a.geom limit 1
) p;

grant select on public.antorchas_cruce to anon, authenticated;

-- Puntos declarados con lon/lat para el mapa
create view public.puntos_mapa with (security_invoker = true) as
select id, nombre, tipo,
       extensions.st_x(geom::extensions.geometry) as lon,
       extensions.st_y(geom::extensions.geometry) as lat
from public.puntos_venteo;
grant select on public.puntos_mapa to anon, authenticated;
