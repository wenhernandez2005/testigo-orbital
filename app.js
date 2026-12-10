// Testigo Orbital: lee el cruce de Supabase, lo dibuja en el mapa y recibe votos en vivo.
const SUPABASE_URL = "https://ngpkhrrwdwatbrzqjkuw.supabase.co";
const SUPABASE_KEY = "sb_publishable_yHO3mgKo1L_q5XDs7M2-6Q_7FwuQXg3"; // clave pública: solo lee y vota (RLS)
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);
const RESPUESTAS = {
  pozo_nuevo: "Un pozo nuevo sin declarar",
  planta_tercero: "Una planta de otra empresa",
  registro_mal: "Está declarado, el registro está mal",
  no_se: "No sé",
};
let antorchas = [], votos = [], elegida = null;

const mapa = new maplibregl.Map({
  container: "mapa",
  style: {
    version: 8,
    sources: {
      sat: { type: "raster", tileSize: 256, maxzoom: 18, attribution: "Imagen: Esri World Imagery",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"] },
    },
    layers: [{ id: "sat", type: "raster", source: "sat", paint: { "raster-brightness-max": 0.7, "raster-saturation": -0.4 } }],
  },
  center: [-68.9, -38.3],
  zoom: 7.2,
});

const geojson = (filas) => ({
  type: "FeatureCollection",
  features: filas.map((f) => ({ type: "Feature", geometry: { type: "Point", coordinates: [f.lon, f.lat] }, properties: f })),
});

async function cargar() {
  const [{ data: cruce, error: e1 }, { data: puntos, error: e2 }, { data: vs }] = await Promise.all([
    db.from("antorchas_cruce").select("*"),
    db.from("puntos_mapa").select("*"),
    db.from("votos").select("antorcha_id, respuesta"),
  ]);
  if (e1 || e2) { console.error(e1 || e2); return; }
  antorchas = cruce;
  votos = vs || [];
  const sin = cruce.filter((a) => a.sin_declarar).length;
  $("n-sin").textContent = sin;
  $("n-total").textContent = cruce.length;
  $("n-puntos").textContent = puntos.length;
  $("n-votos").textContent = votos.length;

  mapa.addSource("puntos", { type: "geojson", data: geojson(puntos) });
  mapa.addSource("antorchas", { type: "geojson", data: geojson(cruce) });

  mapa.addLayer({ id: "puntos", type: "circle", source: "puntos", paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 1.5, 12, 5], "circle-color": "#4fd1e8", "circle-opacity": 0.8 } });
  mapa.addLayer({ id: "halo", type: "circle", source: "antorchas", filter: ["==", ["get", "sin_declarar"], true], paint: {
    "circle-radius": 14, "circle-color": "#ff3d2e", "circle-opacity": 0.25, "circle-blur": 0.7 } });
  mapa.addLayer({ id: "antorchas", type: "circle", source: "antorchas", paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 3.5, 12, 9],
    "circle-color": ["case", ["get", "sin_declarar"], "#ff3d2e", "#ffa24a"],
    "circle-stroke-color": "#fff", "circle-stroke-width": ["case", ["get", "sin_declarar"], 1.5, 0] } });

  mapa.on("click", "antorchas", (e) => abrir(e.features[0].properties.id));
  mapa.on("mouseenter", "antorchas", () => (mapa.getCanvas().style.cursor = "pointer"));
  mapa.on("mouseleave", "antorchas", () => (mapa.getCanvas().style.cursor = ""));
  latir();
}

function latir() {
  const t0 = performance.now();
  (function paso(t) {
    const k = (Math.sin((t - t0) / 400) + 1) / 2;
    mapa.setPaintProperty("halo", "circle-radius", 10 + k * 14);
    mapa.setPaintProperty("halo", "circle-opacity", 0.35 - k * 0.25);
    requestAnimationFrame(paso);
  })(t0);
}

function abrir(id) {
  elegida = antorchas.find((a) => a.id === id);
  if (!elegida) return;
  const fecha = new Date(elegida.detectada_en);
  $("v-fecha").textContent = `Vista por el satélite el ${fecha.toLocaleDateString("es-AR")} a las ${fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}${elegida.de_noche ? " (de noche)" : ""}`;
  $("v-titulo").textContent = elegida.sin_declarar
    ? `A ${elegida.km_al_declarado} km del punto declarado más cercano`
    : `Coincide con un punto declarado (${elegida.km_al_declarado} km)`;
  $("v-dato").textContent = `Potencia: ${elegida.frp_mw} MW · ${elegida.lat.toFixed(4)}, ${elegida.lon.toFixed(4)}`;
  const yaVote = localStorage.getItem(`voto-${id}`);
  document.querySelectorAll("#opciones button").forEach((b) => (b.disabled = !!yaVote));
  $("voto").hidden = false;
  mostrarResultados();
  mapa.flyTo({ center: [elegida.lon, elegida.lat], zoom: Math.max(mapa.getZoom(), 11), duration: 1500 });
}

function mostrarResultados() {
  if (!elegida) return;
  const mios = votos.filter((v) => v.antorcha_id === elegida.id);
  if (!mios.length) { $("resultados").innerHTML = "<span>Todavía nadie votó esta.</span>"; return; }
  $("resultados").innerHTML = Object.entries(RESPUESTAS).map(([k, texto]) => {
    const n = mios.filter((v) => v.respuesta === k).length, pct = Math.round((100 * n) / mios.length);
    return `<div class="fila"><span>${texto}</span><b>${n}</b><div class="barra"><i style="width:${pct}%"></i></div></div>`;
  }).join("");
}

document.querySelectorAll("#opciones button").forEach((b) => (b.onclick = async () => {
  if (!elegida) return;
  document.querySelectorAll("#opciones button").forEach((x) => (x.disabled = true));
  const { error } = await db.from("votos").insert({ antorcha_id: elegida.id, respuesta: b.dataset.r });
  if (error) { console.error(error); document.querySelectorAll("#opciones button").forEach((x) => (x.disabled = false)); return; }
  localStorage.setItem(`voto-${elegida.id}`, b.dataset.r);
}));
$("cerrar").onclick = () => { $("voto").hidden = true; elegida = null; };

// Realtime: cada voto de cualquier celular aparece al instante en todas las pantallas
db.channel("votos").on("postgres_changes", { event: "INSERT", schema: "public", table: "votos" }, ({ new: v }) => {
  votos.push(v);
  $("n-votos").textContent = votos.length;
  $("vivo").classList.remove("pulso"); void $("vivo").offsetWidth; $("vivo").classList.add("pulso");
  mostrarResultados();
}).subscribe();

mapa.on("load", cargar);
