/**
 * Builds src/data/cities.json: cities and towns for map labels.
 * Source: Natural Earth 1:10m Populated Places, release v5.1.2 (public domain),
 * https://github.com/nvkelso/natural-earth-vector. Downloaded 16 Dec 2026.
 * Keeps every place with at least 100,000 people, plus every national capital.
 * Run: `npm run fetch-cities` (behind a proxy: NODE_USE_ENV_PROXY=1 npm run fetch-cities).
 */
import { writeFileSync } from "node:fs";

const URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places_simple.geojson";
const MIN_POP = 100_000;

interface Props {
  name: string; featurecla: string; adm0cap: number; iso_a2: string;
  latitude: number; longitude: number; pop_max: number; min_zoom: number;
}

const res = await fetch(URL);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const data = (await res.json()) as { features: { properties: Props }[] };

const rows = data.features
  .map((f) => f.properties)
  .filter((p) => p.pop_max >= MIN_POP || p.adm0cap === 1)
  .sort((a, b) => b.pop_max - a.pop_max)
  .map((p) => [
    p.name,
    Math.round(p.latitude * 1e4) / 1e4,
    Math.round(p.longitude * 1e4) / 1e4,
    p.pop_max,
    p.adm0cap === 1 ? 2 : p.featurecla.startsWith("Admin-1") ? 1 : 0,
    p.min_zoom,
    p.iso_a2,
  ]);

const out = {
  source: "Natural Earth 1:10m Populated Places v5.1.2 (public domain), downloaded 16 Dec 2026",
  columns: ["name", "lat", "lon", "population", "capital (2 national, 1 province, 0 none)", "minZoom", "iso2"],
  rows,
};
writeFileSync("src/data/cities.json", JSON.stringify(out).replace(/\],\[/g, "],\n["));
console.log(`${rows.length} places written to src/data/cities.json`);
