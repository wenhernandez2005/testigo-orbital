// Baja los puntos de venteo declarados (Secretaría de Energía, datos abiertos)
// y los guarda recortados a la cuenca Neuquina en data/puntos_venteo.json.
// La página del gobierno no responde desde los servidores de Supabase (EE. UU.),
// así que se corre desde una compu en Argentina y la Edge Function lo lee desde GitHub.
// Uso: node scripts/puntos_venteo.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const URL_CSV =
  "https://datos.energia.gob.ar/dataset/05b3dbe7-84c7-4600-9edc-88f3f2d76b47/resource/424936a2-26a1-428c-8368-7c268cf0a4d5/download/produccion_hidrocarburos_puntos_de_venteo_declarados.csv";
const CAJA = { oeste: -71, este: -67, sur: -40, norte: -36.5 };

const texto = await (await fetch(URL_CSV)).text();
const puntos = [];
for (const linea of texto.split("\n").slice(1)) {
  const m = linea.match(/"coordinates""?:\[(-?[\d.]+),(-?[\d.]+)\]/);
  if (!m) continue;
  const lon = +m[1], lat = +m[2];
  if (lon < CAJA.oeste || lon > CAJA.este || lat < CAJA.sur || lat > CAJA.norte) continue;
  const [nombre, tipo] = linea.split(",");
  puntos.push({ nombre, tipo, lon: +lon.toFixed(5), lat: +lat.toFixed(5) });
}

mkdirSync("data", { recursive: true });
writeFileSync("data/puntos_venteo.json", JSON.stringify(puntos));
console.log(`${puntos.length} puntos guardados en data/puntos_venteo.json`);
