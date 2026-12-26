/**
 * Builds the satellite imagery in public/imagery/ from NASA's Blue Marble: Next Generation
 * (public domain), served by NASA EOSDIS GIBS. Run `npm run fetch-imagery` after adding an area:
 * it builds the pictures that are not there yet (`-- --all` builds every one again).
 *
 * GIBS tiles in latitude/longitude (EPSG:4326): 512 px tiles starting at 180°W, 90°N.
 * Level n has 0.5625 / 2^n degrees per pixel.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import sharp, { type OverlayOptions } from "sharp";

const LAYER = "BlueMarble_NextGeneration";
const URL = (z: number, y: number, x: number) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${LAYER}/default/500m/${z}/${y}/${x}.jpeg`;
const TILE = 512;
const degPerPx = (z: number) => 0.5625 / 2 ** z;
const OUT = "public/imagery";

/** One sharper picture per region; the bbox must lie on tile edges (multiples of 4.5 degrees at z 6). Only pictures near the camera are loaded. */
interface Area { file: string; z: number; bbox: [number, number, number, number]; size?: [number, number] }

const AREAS: Area[] = [
  // Whole Earth, about 10 km per pixel after resizing.
  { file: "earth.jpg", z: 3, bbox: [-180, -90, 180, 90], size: [4096, 2048] },
  // The Middle East theatre, about 1 km per pixel: Israel to eastern Iran, Yemen to Turkey.
  { file: "middle-east.jpg", z: 6, bbox: [27, 9, 63, 45] },
  // South Asia: Pakistan, India and the Arabian Sea.
  { file: "south-asia.jpg", z: 6, bbox: [63, 4.5, 99, 40.5] },
  // East Asia: China's coast, Taiwan, Japan's islands to Tokyo, and the Philippines.
  { file: "east-asia.jpg", z: 6, bbox: [108, 4.5, 144, 40.5] },
  // The Baltic: Germany and Denmark to Moscow, Czechia to the north of Norway.
  { file: "baltic.jpg", z: 6, bbox: [4.5, 45, 45, 72] },
  // The Caribbean: Florida and Cuba to Puerto Rico and Venezuela.
  { file: "caribbean.jpg", z: 6, bbox: [-90, 4.5, -58.5, 31.5] },
];

async function tile(z: number, y: number, x: number): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(URL(z, y, x));
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt >= 3) throw new Error(`tile ${z}/${y}/${x}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

async function build(a: Area): Promise<void> {
  const d = degPerPx(a.z) * TILE;
  const [w, s, e, n] = a.bbox;
  const x0 = Math.round((w + 180) / d), x1 = Math.round((e + 180) / d);
  const y0 = Math.round((90 - n) / d), y1 = Math.round((90 - s) / d);
  if (Math.abs(x0 * d - 180 - w) > 1e-9 || Math.abs(90 - y0 * d - n) > 1e-9) throw new Error(`${a.file}: bbox not on tile edges`);
  const width = (x1 - x0) * TILE, height = (y1 - y0) * TILE;
  console.log(`${a.file}: ${(x1 - x0) * (y1 - y0)} tiles, ${width}x${height}`);
  const parts: OverlayOptions[] = [];
  for (let y = y0; y < y1; y++) {
    const row = await Promise.all(Array.from({ length: x1 - x0 }, (_, i) => tile(a.z, y, x0 + i)));
    row.forEach((input, i) => parts.push({ input, left: i * TILE, top: (y - y0) * TILE }));
  }
  let img = sharp({ create: { width, height, channels: 3, background: "#000" } }).composite(parts);
  if (a.size) img = sharp(await img.png().toBuffer()).resize(a.size[0], a.size[1]);
  await img.jpeg({ quality: 86, mozjpeg: true }).toFile(`${OUT}/${a.file}`);
}

mkdirSync(OUT, { recursive: true });
for (const a of AREAS) if (process.argv.includes("--all") || !existsSync(`${OUT}/${a.file}`)) await build(a);
const [global, ...patches] = AREAS;
writeFileSync(
  `${OUT}/manifest.json`,
  JSON.stringify(
    {
      credit: "Imagery: NASA Blue Marble: Next Generation, via NASA EOSDIS GIBS",
      global: { file: global!.file },
      patches: patches.map((p) => ({ file: p.file, bbox: p.bbox })),
    },
    null,
    2,
  ) + "\n",
);
console.log("done");
