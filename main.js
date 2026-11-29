import "leaflet/dist/leaflet.css";
import "./style.css";
import L from "leaflet";
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";

/* ---------- Firebase AI Logic (hybrid) ---------- */
const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FB_API_KEY, authDomain: env.VITE_FB_AUTH_DOMAIN,
  projectId: env.VITE_FB_PROJECT_ID, appId: env.VITE_FB_APP_ID,
});
self.FIREBASE_APPCHECK_DEBUG_TOKEN = env.VITE_APPCHECK_DEBUG_TOKEN || true; // a token registered in Firebase App Check (see README)
initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider("debug-placeholder"), isTokenAutoRefreshEnabled: true });
const ai = getAI(app, { backend: new GoogleAIBackend() });
const localModel = getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE });
const searchModel = getGenerativeModel(ai, { model: "gemini-3.5-flash-lite", tools: [{ googleSearch: {} }] });
const cloudModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD });

const RULES = "You explain land data in very simple English for people with no technical background. Use only the facts given about the land (crop ideas may use general farming knowledge that matches those facts). Never predict future events. Never invent events, dates or numbers. If a fact is missing, say it was not checked. Keep sentences short. Use plain text only: no asterisks, hashes or markdown.\n\n";

async function ask(model, prompt) {
  try { const r = await model.generateContent(RULES + prompt);
    return { text: r.response.text(), dev: String(r.response.inferenceSource || "").toLowerCase().includes("device") };
  } catch (e) { console.error(e); return { error: e.message || String(e) }; }
}
const badge = (r) => r.error ? "" : `<span class="badge ${r.dev ? "dev" : "cl"}">${r.dev ? "On your device" : "Cloud"}</span>`;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- Map and location ---------- */
const $ = (id) => document.getElementById(id);
const map = L.map("map").setView([10.5, 76.5], 7);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
let marker = null, point = null;
function setPoint(lat, lon, note, zoom) {
  point = { lat: +lat.toFixed(5), lon: +lon.toFixed(5) };
  if (!marker) {
    marker = L.marker([lat, lon], { draggable: true, icon: L.divIcon({ className: "", html: '<div class="pinmark"></div>', iconSize: [18, 18], iconAnchor: [9, 18] }) }).addTo(map);
    marker.on("dragend", () => { const p = marker.getLatLng(); setPoint(p.lat, p.lng, "Pin moved on map"); });
  } else marker.setLatLng([lat, lon]);
  if (zoom) map.setView([lat, lon], zoom);
  $("lat").value = point.lat; $("lon").value = point.lon;
  $("where").textContent = `${note}: ${point.lat}, ${point.lon}`;
  $("go").disabled = false;
}
map.on("click", (e) => setPoint(e.latlng.lat, e.latlng.lng, "Chosen on map"));
document.querySelectorAll(".tabs button").forEach((b) => b.onclick = () => {
  document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
  $("tab-coords").hidden = b.dataset.tab !== "coords"; $("tab-pin").hidden = b.dataset.tab !== "pin";
});
$("setc").onclick = () => {
  const [lat, lon] = [parseFloat($("lat").value), parseFloat($("lon").value)];
  if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { $("where").textContent = "Enter latitude and longitude as numbers, like 9.0 and 76.9."; return; }
  setPoint(lat, lon, "Exact location", 15);
};
$("setp").onclick = async () => {
  const pin = $("pincode").value.trim(), c = $("ctry").value.trim();
  if (!pin) return;
  $("where").textContent = "Searching…";
  try {
    const r = await getJSON(`https://nominatim.openstreetmap.org/search?format=json&limit=1&postalcode=${encodeURIComponent(pin)}` + (c ? `&country=${encodeURIComponent(c)}` : ""));
    if (!r.length) throw new Error("none");
    setPoint(+r[0].lat, +r[0].lon, "Approximate area for this postal code. Move the pin to your plot", 13);
  } catch { $("where").textContent = "Postal code not found. Add the country, or use coordinates or the map."; }
};

/* ---------- Helpers ---------- */
async function getJSON(url) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 40000);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const tryTwice = async (u) => { try { return await getJSON(u); } catch { return await getJSON(u); } };
async function overpass(q) { const u = encodeURIComponent(q);
  try { return await getJSON("https://overpass-api.de/api/interpreter?data=" + u); } catch { return await getJSON("https://overpass.kumi.systems/api/interpreter?data=" + u); } }
const safe = (p) => p.catch((e) => { console.warn(e); return null; });
const iso = (d) => d.toISOString().slice(0, 10);
const km = (a, b, c, d) => { const R = 6371, t = Math.PI / 180, x = (c - a) * t, y = (d - b) * t;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WX = (c) => c === 0 ? "clear sky" : c <= 3 ? "partly cloudy" : c <= 48 ? "foggy" : c <= 57 ? "light drizzle" : c <= 67 ? "rain" : c <= 77 ? "snow" : c <= 82 ? "rain showers" : "thunderstorm";
const dist = (k) => k < 1 ? Math.round(k * 1000) + " m" : k + " km";

function seasonsOf(rm) {
  const avg = rm.reduce((a, b) => a + b, 0) / 12;
  const lab = rm.map((v) => v >= Math.max(100, avg * 1.4) ? "Rainy season" : v < Math.max(40, avg * 0.5) ? "Dry season" : "Mild in-between season");
  let s = lab.findIndex((l, i) => l !== lab[(i + 11) % 12]); if (s < 0) s = 0;
  const runs = []; for (let k = 0; k < 12; k++) { const i = (s + k) % 12, r = runs[runs.length - 1];
    if (r && r.name === lab[i]) { r.end = i; r.mm += rm[i]; r.n++; } else runs.push({ name: lab[i], start: i, end: i, mm: rm[i], n: 1 }); }
  runs.forEach((r, i) => { if (r.name !== "Mild in-between season") return; const prev = runs[(i + runs.length - 1) % runs.length], next = runs[(i + 1) % runs.length];
    r.name = next.name === "Rainy season" || prev.name === "Dry season" ? "Before-the-rains season" : prev.name === "Rainy season" || next.name === "Dry season" ? "After-the-rains season" : "Mild season"; });
  return runs.map((r) => ({ name: r.name, months: r.start === r.end ? MON[r.start] : `${MON[r.start]} to ${MON[r.end]}`, avg_rain_mm_per_month: Math.round(r.mm / r.n) }));
}

/* places near the land (OpenStreetMap) */
const S = (x) => [x];
const CATS = [
  ["🏥", "Hospital or clinic", 10, ['[amenity~"^(hospital|clinic)$"]'], (t) => /^(hospital|clinic)$/.test(t.amenity), "am"],
  ["🏫", "School or college", 5, ['[amenity~"^(school|college|university)$"]'], (t) => /^(school|college|university)$/.test(t.amenity), "am"],
  ["⛪", "Church", 10, ["[amenity=place_of_worship][religion=christian]"], (t) => t.amenity === "place_of_worship" && t.religion === "christian", "am"],
  ["🛕", "Temple", 10, ["[amenity=place_of_worship][religion=hindu]"], (t) => t.amenity === "place_of_worship" && t.religion === "hindu", "am"],
  ["🕌", "Mosque", 10, ["[amenity=place_of_worship][religion=muslim]"], (t) => t.amenity === "place_of_worship" && t.religion === "muslim", "am"],
  ["⛽", "Petrol pump", 10, ["[amenity=fuel]"], (t) => t.amenity === "fuel", "am"],
  ["🥬", "Grocery store", 5, ['[shop~"^(convenience|grocery|greengrocer)$"]'], (t) => /^(convenience|grocery|greengrocer)$/.test(t.shop || ""), "am"],
  ["🛒", "Supermarket", 10, ["[shop=supermarket]"], (t) => t.shop === "supermarket", "am"],
  ["🏨", "Hotel or restaurant", 5, ['[tourism~"^(hotel|guest_house)$"]', "[amenity=restaurant]"], (t) => /^(hotel|guest_house)$/.test(t.tourism || "") || t.amenity === "restaurant", "am"],
  ["🏦", "Bank or ATM", 5, ['[amenity~"^(bank|atm)$"]'], (t) => /^(bank|atm)$/.test(t.amenity || ""), "am"],
  ["🏋️", "Gym", 5, ["[leisure=fitness_centre]", "[amenity=gym]"], (t) => t.leisure === "fitness_centre" || t.amenity === "gym", "am"],
  ["🚌", "Bus stop", 3, ["[highway=bus_stop]"], (t) => t.highway === "bus_stop", "ac"],
  ["🚆", "Railway station", 40, ["[railway=station]"], (t) => t.railway === "station" && t.station !== "subway", "ac"],
  ["✈️", "Airport", 150, ["[aeroway=aerodrome][iata]"], (t) => t.aeroway === "aerodrome", "ac"],
  ["⚓", "Sea port", 150, ["[landuse=port]", "[harbour=yes]"], (t) => t.landuse === "port" || t.harbour === "yes", "ac"],
  ["🚇", "Metro station", 50, ["[station=subway]"], (t) => t.station === "subway", "ac"],
];
function nearest(els, lat, lon) {
  return CATS.map(([icon, name, r, , test, grp]) => { let best = null;
    els.forEach((e) => { if (!test(e.tags || {})) return; const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null) return;
      const d = km(lat, lon, la, lo); if (!best || d < best.km) best = { km: d, place: e.tags.name || name }; });
    return { icon, name, radius: r, grp, found: best && best.km <= r ? { place: best.place, km: +best.km.toFixed(1) } : null }; });
}
const WN = [["River", "🌊", 20], ["Stream or canal", "💧", 5], ["Pond or lake", "🏞", 10], ["Sea", "🏖", 60], ["Waterfall", "💦", 50]];

/* district hazard levels (World Bank ThinkHazard!) */
async function hazards(p) {
  let base = "https://thinkhazard.org/en", s;
  try { s = await getJSON(`${base}/divisions/search?q=${encodeURIComponent(p.district)}&level=ADM2&limit=30`); }
  catch { base = "http://thinkhazard.org/en"; s = await getJSON(`${base}/divisions/search?q=${encodeURIComponent(p.district)}&level=ADM2&limit=30`); }
  const lc = (x) => String(x || "").toLowerCase(), cn = lc(p.country);
  const m = s.find((d) => lc(d.country_name) === cn && lc(d.parent_name) === lc(p.state)) || s.find((d) => lc(d.country_name) === cn);
  if (!m) return { unmatched: true };
  const r = await getJSON(`${base}/report/${m.code}.json`), levels = {};
  r.forEach((x) => { levels[x.hazardtype.mnemonic] = x.hazardlevel.title; });
  return { division: [m.name, m.parent_name].filter(Boolean).join(", "), levels };
}

/* ---------- Data collection ---------- */
async function collect({ lat, lon }) {
  const d = 0.0015, pts = [[lat, lon], [lat + d, lon], [lat - d, lon], [lat, lon + d], [lat, lon - d]];
  const now = new Date(), end = new Date(now - 6 * 864e5), start = new Date(end); start.setFullYear(end.getFullYear() - 5);
  const eqStart = new Date(now); eqStart.setFullYear(now.getFullYear() - 10);
  const lsq = `https://maps.nccs.nasa.gov/server/rest/services/global_landslide_catalog/glc_viewer_service/FeatureServer/0/query?where=1%3D1&geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=50&units=esriSRUnit_Kilometer&outFields=*&returnGeometry=false&resultRecordCount=20&f=json`;
  const wq = `[out:json][timeout:40];is_in(${lat},${lon})->.a;area.a[natural~"^(water|wetland)$"];out tags;way(around:20000,${lat},${lon})[waterway=river];out geom 40;way(around:5000,${lat},${lon})[waterway~"^(stream|canal)$"];out geom 40;way(around:10000,${lat},${lon})[natural=water];out geom 30;node(around:50000,${lat},${lon})[waterway=waterfall];out 20;way(around:60000,${lat},${lon})[natural=coastline];out geom 8;`;
  const [el, rain, eq, soil, cur, ls, rev, wr] = await Promise.all([
    safe(getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${pts.map((p) => p[0]).join()}&longitude=${pts.map((p) => p[1]).join()}`)),
    safe(getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${iso(start)}&end_date=${iso(end)}&daily=precipitation_sum,temperature_2m_mean&timezone=auto`)),
    safe(getJSON(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=200&minmagnitude=3&starttime=${iso(eqStart)}&orderby=time&limit=15`)),
    safe(tryTwice(`https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lon}&lat=${lat}&property=clay&property=sand&property=silt&property=phh2o&property=soc&depth=0-5cm&value=mean`)),
    safe(getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=auto`)),
    safe(tryTwice(lsq)),
    safe(getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${lat}&lon=${lon}`)),
    safe(overpass(wq)),
  ]);
  const f = { location: { lat, lon } };
  if (el && el.elevation) {
    const z = el.elevation, c = 166 * Math.cos(lat * Math.PI / 180);
    const slope = Math.max(...[1, 2, 3, 4].map((i) => Math.abs(z[i] - z[0]) / (i < 3 ? 166 : c) * 100));
    f.terrain = { elevation_m: Math.round(z[0]), slope_percent: +slope.toFixed(1) };
  }
  if (rain && rain.daily) {
    const days = rain.daily.time.map((t, i) => ({ date: t, mm: rain.daily.precipitation_sum[i] || 0, t: rain.daily.temperature_2m_mean[i] }));
    const blocks = [0, 0, 0, 0, 0], rm = Array(12).fill(0), tm = Array(12).fill(0), tn = Array(12).fill(0);
    days.forEach((x) => { const i = Math.min(4, Math.floor((end - new Date(x.date)) / (365.25 * 864e5))); blocks[i] += x.mm;
      const m = +x.date.slice(5, 7) - 1; rm[m] += x.mm / 5; if (x.t != null) { tm[m] += x.t; tn[m]++; } });
    f.rain = { yearly_totals_mm: blocks.map((v, i) => ({ period: i === 0 ? "last 12 months" : `${i} to ${i + 1} years ago`, mm: Math.round(v) })),
      wettest_days: [...days].sort((a, b) => b.mm - a.mm).slice(0, 5).map((x) => ({ date: x.date, mm: Math.round(x.mm) })),
      average_yearly_mm: Math.round(rm.reduce((a, b) => a + b, 0)), monthly_mm: rm.map((v) => Math.round(v)),
      average_temp_c_by_month: tm.map((v, i) => tn[i] ? +(v / tn[i]).toFixed(1) : null) };
    f.seasons = seasonsOf(rm);
  }
  if (cur && cur.current) f.weather_now = { temp_c: cur.current.temperature_2m, humidity_percent: cur.current.relative_humidity_2m, wind_kmh: cur.current.wind_speed_10m, sky: WX(cur.current.weather_code) };
  if (eq && eq.features) f.earthquakes = eq.features.map((q) => { const [x, y] = q.geometry.coordinates, dt = new Date(q.properties.time);
    return { date: iso(dt), magnitude: q.properties.mag, distance_km: Math.round(km(lat, lon, y, x)) }; });
  if (ls && ls.features) f.landslides = ls.features.map((x) => x.attributes).map((a) => ({ date: a.event_date ? iso(new Date(a.event_date)) : "unknown date", place: a.location_description || a.event_title || "", type: a.landslide_category || "landslide" }));
  if (soil && soil.properties) { f.soil = {}; soil.properties.layers.forEach((l) => { const v = l.depths[0].values.mean; if (v != null) f.soil[l.name] = +(v / ((l.unit_measure || {}).d_factor || 1)).toFixed(1); }); }
  if (rev && rev.address) { const a = rev.address; f.place = { district: a.state_district || a.county || a.city || "", state: a.state || "", country: a.country || "" }; }
  if (wr && wr.elements) {
    const W = { inside: null, near: {} };
    wr.elements.forEach((e) => { const t = e.tags || {};
      if (e.type === "area") { if (/^(water|wetland)$/.test(t.natural)) W.inside = W.inside || (t.natural === "wetland" ? "marsh or wetland" : "lake or pond"); return; }
      const k = t.waterway === "river" ? "River" : /^(stream|canal)$/.test(t.waterway || "") ? "Stream or canal" : t.natural === "water" ? "Pond or lake" : t.natural === "coastline" ? "Sea" : t.waterway === "waterfall" ? "Waterfall" : null;
      if (!k) return;
      const g = e.geometry || (e.lat != null ? [{ lat: e.lat, lon: e.lon }] : []); if (!g.length) return;
      const m = Math.min(...g.map((p) => km(lat, lon, p.lat, p.lon)));
      if (!W.near[k] || m < W.near[k].km) W.near[k] = { km: +m.toFixed(1), name: t.name || "" }; });
    f.water = W;
  }
  return f;
}

/* ---------- Plain-language assessment (simple rules, no AI) ---------- */
function assess(f) {
  const t = f.terrain, s = f.soil, w = f.water, r = f.rain, A = {};
  const nearM = w ? Math.min(...["River", "Stream or canal", "Pond or lake"].map((k) => w.near[k] ? w.near[k].km * 1000 : 1e9)) : 1e9;
  const inWater = !!(w && w.inside);
  if (t) {
    const sl = t.slope_percent;
    A.slope = sl < 3 ? "almost flat" : sl < 8 ? "gently sloping" : sl < 15 ? "moderately sloping" : sl < 30 ? "steep" : "very steep";
    A.land = t.elevation_m <= 0 ? "at or below sea level" : t.elevation_m < 10 ? "low-lying coastal land" : t.elevation_m < 300 ? "lowland or midland" : t.elevation_m < 1000 ? "hilly land" : "high mountain land";
  }
  A.water = (t && t.elevation_m <= 0) ? "This spot is at or below sea level, so water can collect here."
    : inWater ? `This spot is inside a ${w.inside} area. It may be under water or soggy.` : w ? "This spot is not under water." : "Couldn't load water map data, try again.";
  if (s && s.sand != null) {
    const { clay = 0, sand = 0, silt = 0, phh2o: ph = 6.5, soc = 0 } = s;
    A.soilType = clay >= 40 ? "Clay soil: heavy and sticky, holds water for a long time" : sand >= 50 && clay < 20 ? "Sandy soil: light, water drains quickly" : silt >= 50 ? "Silty soil: smooth, holds water and food well" : "Loam soil: a balanced mix, good for most crops";
    const loamy = !(clay >= 40 || (sand >= 50 && clay < 20));
    const pts = (ph >= 5.5 && ph <= 7.5 ? 2 : ph >= 4.8 && ph <= 8.3 ? 1 : 0) + (soc >= 20 ? 2 : soc >= 10 ? 1 : 0) + (loamy ? 1 : 0);
    A.fertile = pts >= 4 ? "Fertile" : pts >= 2 ? "Moderately fertile" : "Low fertility";
    A.ph = ph < 5.5 ? "slightly acidic (common in rainy regions; lime can help)" : ph > 7.5 ? "slightly alkaline" : "close to neutral (good)";
    A.clayHeavy = clay >= 40;
    A.holds = clay >= 40 ? "High" : sand >= 50 && clay < 20 ? "Low" : "Medium";
    A.mix = `${Math.round(sand)}% sand, ${Math.round(silt)}% silt, ${Math.round(clay)}% clay`;
  }
  if (t) {
    const sl = t.slope_percent, bad = inWater || t.elevation_m <= 0 || sl >= 30;
    A.build = bad ? "Not suitable: water, very low ground or a very steep slope" : sl >= 15 || A.clayHeavy || nearM < 100 ? "Possible with care: slope, heavy clay or nearby water needs a proper site check" : "Generally suitable (still get a soil and structure survey)";
    A.farm = bad ? "Not suitable for farming" : !s ? "Slope is fine; soil not checked" : sl >= 15 ? "Possible with terraces; steep ground can wash away soil" : A.fertile === "Low fertility" ? "Fair: soil needs improving" : "Good for farming";
    A.farmOK = !bad && !/Not suitable/.test(A.farm);
    const marsh = w && w.inside && /marsh/.test(w.inside);
    A.terrain = marsh ? "Marshland" : sl >= 30 || t.elevation_m >= 1000 ? "Mountain slope" : sl >= 15 || t.elevation_m >= 300 ? "Hilly area" : sl < 3 ? "Flat land" : "Gently sloping land";
    A.buildRating = bad ? "🏠 Not recommended" : /with care/.test(A.build) ? "🏠 Moderate" : "🏠 Excellent";
    A.farmRating = !A.farmOK ? "🚜 Poor" : /Good/.test(A.farm) ? "🚜 Excellent" : "🚜 Moderate";
    const dry = r && r.monthly_mm ? r.monthly_mm.filter((v) => v < 50).length : 0;
    A.irrigation = !r ? "Not checked" : dry >= 4 ? "High" : dry >= 2 ? "Medium" : "Low";
    A.buildScore = bad ? 2 : Math.max(3, 9 - (sl >= 15 ? 3 : sl >= 8 ? 1 : 0) - (A.clayHeavy ? 1 : 0) - (nearM < 100 ? 2 : 0) - (t.elevation_m < 10 ? 1 : 0));
    A.farmScore = !A.farmOK ? 1 : Math.max(1, (A.fertile === "Fertile" ? 8 : A.fertile === "Moderately fertile" ? 6 : 4) - (sl >= 15 ? 2 : sl >= 8 ? 1 : 0) - (dry >= 4 ? 1 : 0));
  }
  if (r) { A.rainLevel = r.average_yearly_mm >= 2000 ? "High" : r.average_yearly_mm >= 1000 ? "Medium" : "Low";
    A.avgTemp = +(r.average_temp_c_by_month.filter((v) => v != null).reduce((a, b) => a + b, 0) / 12).toFixed(1); }
  return A;
}

/* river flow history (Open-Meteo flood model, GloFAS) */
async function floodHistory(lat, lon) {
  const end = iso(new Date()), u = (a) => `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&start_date=${a}&end_date=${end}`;
  let j; try { j = await getJSON(u("1990-01-01")); } catch { j = await getJSON(u(iso(new Date(Date.now() - 10 * 365.25 * 864e5)))); }
  const t = j.daily.time, q = j.daily.river_discharge, by = {};
  t.forEach((d, i) => { const v = q[i]; if (v == null) return; const y = d.slice(0, 4); if (!by[y] || v > by[y].v) by[y] = { v, d }; });
  const ys = Object.values(by); if (!ys.length) return { none: true };
  const mean = ys.reduce((a, b) => a + b.v, 0) / ys.length;
  return { from: t[0], peaks: [...ys].sort((a, b) => b.v - a.v).slice(0, 3).map((x) => ({ date: x.d, times_usual: +(x.v / mean).toFixed(1) })) };
}

/* ---------- Tiles ---------- */
const IC = {
  water: '<path d="M4 18c4-4 8 4 12 0s8 4 12 0 8 4 12 0M4 30c4-4 8 4 12 0s8 4 12 0 8 4 12 0M4 42c4-4 8 4 12 0s8 4 12 0 8 4 12 0"/>',
  disaster: '<path d="M24 6 4 42h40z"/><path d="M24 19v11M24 35v2"/>',
  soil: '<path d="M4 12h40M4 24h40M4 36h40M4 46h40"/><path d="M12 8c0-3 2-4 2-4s2 1 2 4M30 8c0-3 2-4 2-4s2 1 2 4"/>',
  terrain: '<path d="M2 42 17 14l10 17 6-9 13 20z"/>',
  weather: '<circle cx="17" cy="15" r="6"/><path d="M9 38a7 7 0 0 1 4-13 10 10 0 0 1 19 3 6 6 0 0 1 1 10z"/>',
  farm: '<path d="M24 44V20"/><path d="M24 30c-9 0-13-5-13-12 9 0 13 5 13 12zM24 23c0-8 5-12 13-12 0 8-5 12-13 12z"/>',
  under: '<path d="M4 26h40v18H4z"/><path d="M10 38l7-5 6 4 8-6 7 5"/><path d="M24 4c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11z"/>',
  amen: '<path d="M24 45S9 30 9 19a15 15 0 0 1 30 0c0 11-15 26-15 26z"/><circle cx="24" cy="19" r="5"/>',
  access: '<path d="M14 24s-6-5-6-10a6 6 0 0 1 12 0c0 5-6 10-6 10zM34 44s-6-5-6-10a6 6 0 0 1 12 0c0 5-6 10-6 10z"/><path d="M20 26c10 0 4 10 14 8" stroke-dasharray="3 4"/>',
  time: '<circle cx="24" cy="24" r="18"/><path d="M24 12v13l9 5"/>',
  score: '<path d="M24 5l5.6 11.5 12.4 1.8-9 8.8 2.1 12.4L24 33.6 12.9 39.5 15 27.1 6 18.3l12.4-1.8z"/>',
};
const svg = (k) => `<svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const ul = (a) => "<ul>" + a.map((x) => `<li>${x}</li>`).join("") + "</ul>";
const LV = { "Very low": "🟢", Low: "🟢", Medium: "🟡", High: "🔴" };
let facts = null, A = null, cloud = null, news = null, TILES = [], openId = null, runId = 0;
const askRetry = async (m, p) => { let r = await ask(m, p); if (r.error && /429|quota/i.test(r.error)) { await new Promise((x) => setTimeout(x, 20000)); r = await ask(m, p); } return r; };
const gm = (nm) => `<a href="https://www.google.com/maps/search/${encodeURIComponent(nm)}/@${facts.location.lat},${facts.location.lon},14z" target="_blank" rel="noopener">search on Google Maps</a>`;

function buildTiles(f) {
  const t = f.terrain, s = f.soil, r = f.rain, w = f.water, z = f.hazards, e = f.earthquakes, l = f.landslides, p = f.place;
  const hzp = (c) => z && z.levels && z.levels[c] ? ` · District level: ${LV[z.levels[c]] || "⚪"} ${z.levels[c]}` : "";
  const where = p ? esc(p.district || p.state) : "this area";
  const nl = (q) => `<a href="https://news.google.com/search?q=${encodeURIComponent(where + " " + q)}" target="_blank" rel="noopener">News: ${q} in ${where}</a>`;
  const links = ul([nl("flood"), nl("landslide"), nl("earthquake"), '<a href="https://reliefweb.int/disasters" target="_blank" rel="noopener">ReliefWeb disasters (UN OCHA)</a>', '<a href="https://www.gdacs.org/" target="_blank" rel="noopener">GDACS alerts (UN and EU)</a>', '<a href="https://www.desinventar.net/" target="_blank" rel="noopener">DesInventar (district-level losses)</a>', '<a href="https://www.emdat.be/" target="_blank" rel="noopener">EM-DAT disaster database</a>', '<a href="https://global-flood-database.floodbase.com/" target="_blank" rel="noopener">Global Flood Database</a>']);
  const nb = (g) => { if (!f.nearby) return "<p>Searching nearby places…</p>";
    return ul(f.nearby.filter((n) => n.grp === g && !(n.name === "Metro station" && !n.found)).map((n) => `${n.icon} ${n.name}: ` + (n.found ? `${esc(n.found.place)}, ${dist(n.found.km)}` : n.failed ? (f.placesLoading ? "searching…" : gm(n.name)) : `none found within ${n.radius} km on the map data`))) + '<p class="hint">Straight-line distance, not road distance. Map data can be incomplete.</p>'; };
  const tl = []; (e || []).forEach((q) => tl.push([q.date, `Earthquake, strength ${q.magnitude}, ${q.distance_km} km away`]));
  (l || []).forEach((x) => tl.push([x.date, `Landslide recorded nearby (${esc(x.type)})`])); (r ? r.wettest_days : []).forEach((d) => tl.push([d.date, `Very heavy rain: ${d.mm} mm in one day`]));
  ((f.flood && f.flood.peaks) || []).filter((x) => x.times_usual >= 1.5).forEach((x) => tl.push([x.date, `River flow peak, ${x.times_usual}× the usual yearly peak (model estimate)`]));
  tl.sort((a, b) => b[0].localeCompare(a[0]));
  const sc = (v) => v == null ? "not available" : `<b>${v}/10</b>`;
  const advice = cloud ? (cloud.error ? `<p>The cloud AI is busy right now (${esc(/429|quota/i.test(cloud.error) ? "free quota used up, try again in a few minutes" : cloud.error)}).</p>` : `<h3>AI advice ${badge(cloud)}</h3><div class="ai">${esc(cloud.text)}</div>`) : '<p class="ai">Cloud AI is writing the season-by-season crop plan… this takes up to a minute.</p>';
  const fl = f.flood, floodTxt = f.extrasLoading ? "checking river flow history…" : fl && fl.peaks ? `highest modelled river flow since ${fl.from.slice(0, 4)}: ` + fl.peaks.map((x) => `${x.date} (${x.times_usual}× the usual yearly peak)`).join("; ") + ". This is a computer-model estimate of river flow, not a record of flooding." : fl && fl.none ? "no river flow data for this exact spot." : "no flood database answered; use the news search below.";
  const newsHtml = !news ? '<button id="newsbtn">Search news for floods and landslides here (AI + Google Search)</button>' : news.busy ? "<p>Searching the news…</p>" : news.error ? `<p>The news search isn't available right now (${esc(/429|quota/i.test(news.error) ? "free quota used up" : news.error)}). Use the Google News links below.</p><button id="newsbtn">Try again</button>` : `<div class="ai">${esc(news.text)}</div><p class="hint">AI summary of search results. Check the sources: ${news.src.map((x) => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>`).join(" · ")}</p>${news.sugg}`;
  const T = [
    { id: "water", icon: "water", title: "Water status", sub: t ? (t.elevation_m > 0 ? `${t.elevation_m} m above sea level` : "At or below sea level") : "", html: () => `<p>${A.water}</p>` + ul([t ? (t.elevation_m > 0 ? `✅ Above sea level: ${t.elevation_m} m high` : "⚠️ At or below sea level") : "Altitude not available", ...(w ? WN.map(([k, ic, R]) => `${ic} ${k}: ` + (w.near[k] ? `about ${dist(w.near[k].km)} from here${w.near[k].name ? " (" + esc(w.near[k].name) + ")" : ""}` : `none found within ${R} km on the map data (may be incomplete)`)) : ["Water map data is slow right now. Press Get land report again."])]) },
    { id: "disaster", icon: "disaster", title: "Natural disasters", sub: e ? (e.length ? `${e.length} quake record(s)` : "No quake records") : "Tap to see", html: () => ul([
      `🌍 <b>Earthquakes:</b> ${e ? (e.length ? `${e.length} record(s) found within 200 km in 10 years (USGS)${ul(e.map((q) => `${q.date}: strength ${q.magnitude}, ${q.distance_km} km away`))}` : "no records found within 200 km in 10 years (USGS)") : "the earthquake service didn't answer; use the news search below"}${hzp("EQ")}`,
      `⛰️ <b>Landslides:</b> ${l ? (l.length ? `${l.length} record(s) found within 50 km (NASA)${ul(l.map((x) => `${x.date}: ${esc(x.type)}${x.place ? ", " + esc(x.place) : ""}`))}` : "no records found within 50 km (NASA catalog)") : "no landslide database answered; use the news search below"}${hzp("LS")}`,
      `🌊 <b>Floods:</b> ${floodTxt}${hzp("FL")}${hzp("PF")}${hzp("CF")}`,
      ...(z && z.levels ? [`🔥 <b>Forest fire:</b>${hzp("WF") || " no data"}`, `🌊 <b>Tsunami:</b>${hzp("TS") || " no data"}`, `🌋 <b>Volcano:</b>${hzp("VA") || " no data"}`, `🌀 <b>Cyclone:</b>${hzp("TC") || " no data"}`] : [])]) +
      '<p class="hint">"No records found" means the source answered and had none. Small local events may be missing.' + (z && z.levels ? ` District levels are for ${esc(z.division)} (World Bank ThinkHazard!): how likely a hazard is across the whole district, not past events. 🟢 low 🟡 medium 🔴 high.` : "") + `</p><h3>News check</h3>${newsHtml}<h3>Check official records and news</h3>${links}` },
    { id: "soil", icon: "soil", title: "Soil analysis", sub: A.fertile || "", html: () => s && A.soilType ? ul([`Type: ${A.soilType}`, `Fertility: <b>${A.fertile}</b>`, `Water holding: ${A.holds}`, `Makeup: ${A.mix}`, `Acidity: ${A.ph}`]) : "<p>Soil data is slow right now. Press Get land report again.</p>" },
    { id: "geo", icon: "terrain", title: "Geography", sub: A.terrain || "", html: () => t ? ul([`<b>${A.terrain}</b>: ${A.land}, ${A.slope} (${t.slope_percent}% slope, ${t.elevation_m} m high)`, `Construction: ${A.buildRating}. ${A.build}.`, `Farming: ${A.farmRating}. ${A.farm}.`]) : "<p>Terrain data is slow right now. Press Get land report again.</p>" },
    { id: "weather", icon: "weather", title: "Weather and seasons", sub: f.weather_now ? `${f.weather_now.temp_c}°C, ${f.weather_now.sky}` : "", html: () => (f.weather_now ? ul([`Now: ${f.weather_now.sky}, ${f.weather_now.temp_c}°C, humidity ${f.weather_now.humidity_percent}%`, `Average temperature: ${A.avgTemp}°C`, `Rainfall: ${A.rainLevel} (about ${r.average_yearly_mm} mm a year)`]) : "<p>Weather is slow right now. Press Get land report again.</p>") + (f.seasons ? `<p><b>${f.seasons.length} seasons</b> seen here (worked out from 5 years of rain):</p>` + ul(f.seasons.map((x) => `✅ ${x.name}: ${x.months}`)) : "") },
  ];
  if (A.farmOK) T.push({ id: "farm", icon: "farm", title: "Farming", sub: `${A.farmRating.replace("🚜 ", "")} for farming`, html: () => ul([`Suitability: ${A.farmRating}`, `Irrigation need: ${A.irrigation}`]) + advice });
  T.push(
    { id: "under", icon: "under", title: "Underground", sub: "Water, rock, volcano", html: () => ul([...(z && z.levels ? [`💧 District water scarcity:${hzp("DG").replace(" · District level:", "")}`, `🌋 Volcano:${hzp("VA").replace(" · District level:", "")}`] : []), `Rain: ${r ? "about " + r.average_yearly_mm + " mm a year" : "not available"}. Soil water holding: ${A.holds || "not available"}.`]) + '<p class="hint">Groundwater depth, borewell chances, rock layers and minerals cannot be read from a map point, and no free worldwide source exists. Ask a local geological or groundwater authority or a licensed well expert before digging.</p>' },
    { id: "amen", icon: "amen", title: "Nearby amenities", sub: "Hospital, school, shops", html: () => nb("am") },
    { id: "access", icon: "access", title: "How to access", sub: "Bus, rail, airport, port", html: () => nb("ac") },
    { id: "time", icon: "time", title: "Timeline", sub: `${tl.length} recorded event(s)`, html: () => (tl.length ? ul(tl.slice(0, 15).map((x) => `${x[0]}: ${x[1]}`)) : "<p>No recorded events found in the sources that answered.</p>") + '<p class="hint">Only recorded events. Land use in past years is not included.</p>' },
    { id: "score", icon: "score", title: "Land score", sub: A.buildScore != null ? `Build ${A.buildScore}/10, farm ${A.farmScore}/10` : "", html: () => `<table><tr><td>Construction suitability</td><td>${sc(A.buildScore)}</td></tr><tr><td>Farming potential</td><td>${sc(A.farmScore)}</td></tr></table><p class="hint">From simple rules on slope, soil, water and rain. Flood safety and water availability are not scored because no reliable plot-level data exists. Not a survey.</p>` + (A.farmOK ? "" : advice) });
  return T;
}
function renderTiles() {
  TILES = buildTiles(facts);
  $("tiles").innerHTML = TILES.map((x) => `<button class="tile" data-id="${x.id}">${svg(x.icon)}<span>${x.title}</span><small>${esc(x.sub)}</small></button>`).join("");
  $("tiles").querySelectorAll(".tile").forEach((b) => b.onclick = () => openTile(b.dataset.id));
}
function openTile(id, quiet) {
  const x = TILES.find((y) => y.id === id); if (!x) return; openId = id;
  $("dtitle").textContent = x.title; $("dbody").innerHTML = x.html(); $("detail").hidden = false; $("tiles").hidden = true;
  const nbtn = $("newsbtn"); if (nbtn) nbtn.onclick = runNews;
  if (!quiet) $("detail").scrollIntoView({ behavior: "smooth" });
}
const refresh = () => { renderTiles(); if (openId) openTile(openId, true); };
$("back").onclick = () => { openId = null; $("detail").hidden = true; $("tiles").hidden = false; };

async function runNews() {
  const p = facts.place; news = { busy: true }; refresh();
  const where = p ? [p.district, p.state, p.country].filter(Boolean).join(", ") : `${facts.location.lat}, ${facts.location.lon}`;
  try {
    const r = await searchModel.generateContent(`Use web search. Find news reports of floods, landslides, earthquakes or other natural disasters that affected ${where}. List each as: year, what happened, and the news source name. If the search finds no such reports, write "No news reports found". Use only the search results. Plain text only, no asterisks or hashes. Short lines.`);
    const g = r.response.candidates?.[0]?.groundingMetadata;
    news = { text: r.response.text(), src: (g?.groundingChunks || []).filter((c) => c.web).slice(0, 6).map((c) => ({ t: c.web.title || "source", u: c.web.uri })), sugg: g?.searchEntryPoint?.renderedContent || "" };
  } catch (e) { console.error(e); news = { error: e.message || String(e) }; }
  refresh();
}
async function loadPlaces(f, my) {
  const { lat, lon } = f.location, groups = [CATS.filter((c) => c[5] === "am"), CATS.filter((c) => c[5] === "ac" && c[2] <= 50), CATS.filter((c) => c[5] === "ac" && c[2] > 50)];
  f.nearby = CATS.map(([icon, name, r, , , grp]) => ({ icon, name, radius: r, grp, found: null, failed: true })); f.placesLoading = true; refresh();
  for (const g of groups) {
    const q = "[out:json][timeout:25];" + g.map((c) => c[3].map((sel) => `nwr(around:${c[2] * 1000},${lat},${lon})${sel};out center tags 30;`).join("")).join("");
    const r = await safe(overpass(q)); if (my !== runId) return;
    if (r && r.elements) nearest(r.elements, lat, lon).filter((n) => g.some((c) => c[1] === n.name)).forEach((n) => { f.nearby[f.nearby.findIndex((x) => x.name === n.name)] = n; });
    refresh();
  }
  f.placesLoading = false; refresh();
}
async function loadExtras(f, my) {
  const [fl, hz] = await Promise.all([safe(floodHistory(f.location.lat, f.location.lon)), f.place && f.place.district ? safe(hazards(f.place)) : Promise.resolve(null)]);
  if (my !== runId) return; f.flood = fl; f.hazards = hz; f.extrasLoading = false; refresh();
}

/* ---------- Summary and AI ---------- */
function startLine(f) {
  const p = f.place, place = p ? [p.district, p.state, p.country].filter(Boolean).join(", ") : "an area we could not name";
  const e = f.earthquakes, l = f.landslides, parts = [];
  if (e) parts.push(e.length ? `${e.length} earthquake record(s) were found nearby in the last 10 years` : "no earthquake records were found nearby");
  if (l) parts.push(l.length ? `${l.length} landslide record(s) were found nearby` : "no landslide records were found");
  return `This land is located in ${place}.` + (parts.length ? " In the records we checked, " + parts.join(" and ") + "." : "");
}
$("go").onclick = async () => {
  try { localModel.initializeDeviceModel((v) => console.log(`On-device model download: ${Math.round(v * 100)}%`)); } catch (e) { console.warn(e); }
  const my = ++runId; cloud = null; news = null; openId = null; $("detail").hidden = true; $("tiles").hidden = false; $("ans").textContent = "";
  $("out").hidden = false; $("go").disabled = true; $("go").textContent = "Collecting data…"; $("summary").textContent = "Collecting records… this can take up to a minute."; $("tiles").innerHTML = "";
  const f = await collect(point); if (my !== runId) return; facts = f; A = assess(f); f.assessment = A; f.summary_start = startLine(f); f.extrasLoading = true;
  $("go").textContent = "Get land report"; $("go").disabled = false; renderTiles(); loadPlaces(f, my); loadExtras(f, my);
  $("summary").textContent = f.summary_start + "\n\nWriting the rest of the summary…"; $("out").scrollIntoView({ behavior: "smooth" });
  const data = JSON.stringify(f);
  ask(localModel, `Start with exactly this text: "${f.summary_start}" Then add 3 short, very simple sentences about the ground and soil, the rain, and whether the land suits farming and building. Do not mention anything not in the facts.\n\nFACTS:\n${data}`).then((r) => {
    if (my !== runId) return; $("summary").innerHTML = r.error ? esc(f.summary_start + `\n\nThe ground is ${A.slope || "not measured"}. ${A.soilType || ""}. ${A.build || ""}.`) : esc(r.text) + badge(r); });
  askRetry(cloudModel, `Write in very simple English with these headings and a matching emoji on each:\n🚜 Farming plan: ${A.farmOK ? "start with Best crop (one crop) and Irrigation need (" + A.irrigation + "). Then give crops for All year, and then for EACH season listed in the facts (use its name and months). 3 to 5 crops each with a few words on why. Say these are suggestions to confirm with a local agriculture office." : "explain simply that farming is not suitable here and why."}\n📝 Final verdict: 3 short lines on building and farming, using only the facts. Do not give a score.\n\nFACTS:\n${data}`).then((r) => { if (my !== runId) return; cloud = r; refresh(); });
};
$("ask").onclick = async () => {
  const q = $("q").value.trim(); if (!q || !facts) return; $("ans").textContent = "Working…";
  const r = await ask(localModel, `Answer in 2 or 3 very simple sentences using only the facts. Question: ${q}\n\nFACTS:\n${JSON.stringify(facts)}`);
  $("ans").textContent = r.error ? "The AI could not answer: " + r.error : r.text; $("b3").innerHTML = badge(r);
};
