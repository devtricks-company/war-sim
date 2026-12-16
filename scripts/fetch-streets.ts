/**
 * Builds the street map packs in public/streets/ from OpenFreeMap (free OpenStreetMap tiles).
 * These cities ship with the game, so the preview link shows streets there without internet.
 * Everywhere else the game loads tiles from OpenFreeMap while it runs.
 * Run: `npm run fetch-streets`. Data © OpenStreetMap contributors (ODbL).
 *
 * Pack format: JSON {name, tiles: {"z/x/y": base64 of the gzipped tile}}, a plain .json file so any
 * web host serves it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { latToY, lonToX } from "../src/shared/tiles.ts";

interface City { file: string; name: string; bbox: [number, number, number, number] }
const CITIES: City[] = [
  { file: "abu-dhabi.json", name: "Abu Dhabi and Al Dhafra Air Base", bbox: [54.3, 24.18, 54.66, 24.52] },
  { file: "doha.json", name: "Doha", bbox: [51.4, 25.2, 51.62, 25.42] },
];
const MIN_Z = 10, MAX_Z = 14;
const OUT = "public/streets";

const tilejson = (await (await fetch("https://tiles.openfreemap.org/planet")).json()) as { tiles: string[] };
const template = tilejson.tiles[0]!;

async function get(z: number, x: number, y: number): Promise<Buffer | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)));
    if (res.status === 404 || res.status === 204) return null;
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`tile ${z}/${x}/${y} failed`);
}

mkdirSync(OUT, { recursive: true });
const packs = [];
for (const c of CITIES) {
  const keys: [number, number, number][] = [];
  for (let z = MIN_Z; z <= MAX_Z; z++) {
    const [w, s, e, n] = c.bbox;
    for (let x = Math.floor(lonToX(w, z)); x <= Math.floor(lonToX(e, z)); x++) {
      for (let y = Math.floor(latToY(n, z)); y <= Math.floor(latToY(s, z)); y++) keys.push([z, x, y]);
    }
  }
  const tiles: Record<string, string> = {};
  for (let i = 0; i < keys.length; i += 8) {
    const batch = keys.slice(i, i + 8);
    const got = await Promise.all(batch.map(([z, x, y]) => get(z, x, y)));
    got.forEach((buf, j) => {
      if (!buf) return;
      const [z, x, y] = batch[j]!;
      tiles[`${z}/${x}/${y}`] = gzipSync(buf, { level: 9 }).toString("base64");
    });
  }
  const pack = JSON.stringify({ name: c.name, tiles });
  writeFileSync(`${OUT}/${c.file}`, pack);
  console.log(`${c.file}: ${Object.keys(tiles).length} tiles, ${(pack.length / 1e6).toFixed(1)} MB`);
  packs.push({ file: c.file, name: c.name, minZoom: MIN_Z, maxZoom: MAX_Z, bbox: c.bbox });
}
writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ credit: "© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap", packs }, null, 2) + "\n");
