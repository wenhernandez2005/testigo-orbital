# Testigo Orbital

Lo que ve el satélite contra lo que se declara: cada antorcha de gas que la NASA detecta en Vaca Muerta, cruzada con los puntos de venteo declarados ante la Secretaría de Energía. Si una antorcha está a más de 3 km de cualquier punto declarado, es algo que nadie explicó todavía. Cualquiera en la sala puede tocarla y votar qué cree que es, y los votos aparecen en vivo en todas las pantallas.

Hecho en el Supabase Builder Day Rosario (10/12/2026).

**En vivo:** https://testigo-orbital.vercel.app/

## Cómo usa Supabase

- **Database + PostGIS:** tablas `antorchas`, `puntos_venteo` y `votos`. La vista `antorchas_cruce` calcula, para cada antorcha, la distancia al punto declarado más cercano (`<->` con índice GiST).
- **Edge Function `cargar-datos`:** baja en vivo el CSV de NASA FIRMS (VIIRS NOAA-20, 7 días), lo recorta a la cuenca Neuquina y lo guarda; también carga los puntos declarados.
- **Realtime:** cada voto nuevo llega a todas las pantallas al instante.
- **RLS:** la página solo puede leer y votar; no puede borrar ni modificar nada.

## Datos

- NASA FIRMS, VIIRS NOAA-20, últimos 7 días.
- Secretaría de Energía, datos abiertos: puntos de venteo declarados (`scripts/puntos_venteo.mjs` los baja y recorta a `data/puntos_venteo.json`, porque el sitio del gobierno no responde desde los servidores de Supabase).
- Imagen satelital: Esri World Imagery.

## Correrlo

Es HTML, CSS y JS sin build: abrí `index.html` con cualquier servidor estático.
