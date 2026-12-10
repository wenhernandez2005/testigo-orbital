// Baja en vivo los datos públicos y los guarda en la base:
// - antorchas: NASA FIRMS (VIIRS NOAA-20, últimos 7 días), recortado a la cuenca Neuquina
// - puntos_venteo: Secretaría de Energía, puntos de venteo declarados
import { createClient } from "npm:@supabase/supabase-js@2";

const FIRMS =
  "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_America_7d.csv";
// Copia recortada de los datos abiertos de la Secretaría (ver scripts/puntos_venteo.mjs)
const VENTEO =
  "https://raw.githubusercontent.com/wenhernandez2005/testigo-orbital/main/data/puntos_venteo.json";

// Cuenca Neuquina (Vaca Muerta), aproximada
const CAJA = { oeste: -71, este: -67, sur: -40, norte: -36.5 };
const dentro = (lon: number, lat: number) =>
  lon >= CAJA.oeste && lon <= CAJA.este && lat >= CAJA.sur && lat <= CAJA.norte;
const punto = (lon: number, lat: number) => `SRID=4326;POINT(${lon} ${lat})`;

// FIRMS: CSV sin comillas. Columnas: latitude,longitude,...,acq_date,acq_time,...,frp,daynight
function antorchasDe(texto: string) {
  const lineas = texto.split("\n");
  const cab = lineas[0].trim().split(",");
  const col = (n: string) => cab.indexOf(n);
  const [iLat, iLon, iFecha, iHora, iFrp, iDia] =
    ["latitude", "longitude", "acq_date", "acq_time", "frp", "daynight"].map(col);
  const salida = [];
  for (let i = 1; i < lineas.length; i++) {
    const f = lineas[i].split(",");
    const lat = +f[iLat], lon = +f[iLon];
    if (!dentro(lon, lat)) continue;
    const hhmm = f[iHora].padStart(4, "0");
    salida.push({
      detectada_en: `${f[iFecha]}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}:00Z`,
      frp_mw: +f[iFrp],
      de_noche: f[iDia].trim() === "N",
      geom: punto(lon, lat),
    });
  }
  return salida;
}

type Punto = { nombre: string; tipo: string; lon: number; lat: number };
const puntosDe = (lista: Punto[]) =>
  lista.map(({ nombre, tipo, lon, lat }) => ({ nombre, tipo, geom: punto(lon, lat) }));

Deno.serve(async () => {
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const antorchas = antorchasDe(await (await fetch(FIRMS)).text());
  const a = await db.from("antorchas").upsert(antorchas, {
    onConflict: "detectada_en,geom",
    ignoreDuplicates: true,
  });
  if (a.error) return Response.json({ paso: "antorchas", error: a.error }, { status: 500 });

  const puntos = puntosDe(await (await fetch(VENTEO)).json());
  const borrar = await db.from("puntos_venteo").delete().gte("id", 0);
  if (borrar.error) return Response.json({ paso: "borrar", error: borrar.error }, { status: 500 });
  const p = await db.from("puntos_venteo").insert(puntos);
  if (p.error) return Response.json({ paso: "puntos", error: p.error }, { status: 500 });

  return Response.json({ antorchas: antorchas.length, puntos_venteo: puntos.length });
});
