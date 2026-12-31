/**
 * Builds the real ground of every base for the close 3D view (src/render/base3d): a picture from above, the
 * shape of the land, where the water is, and the runways, taxiways, piers and buildings.
 *
 * - Pictures: Copernicus Sentinel-2 (10 m per pixel, free to use with credit), from the open archive on AWS.
 * - Heights: Mapzen terrain tiles on AWS (SRTM, GMTED2010 and other public data).
 * - Runways, buildings, piers, water: OpenStreetMap (ODbL), served by OpenFreeMap.
 *
 * Writes public/ground/pictures-<n>.jpg (49 places each), public/ground/land-<n>.json and
 * src/data/ground-list.ts. What was fetched is kept in .ground-cache/, so it can be stopped and started again.
 *
 * Run: `NODE_USE_ENV_PROXY=1 npm run fetch-ground`, or with `-- --add` for new bases only: they are put behind
 * the places that are in the files already, which stay as they are.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { fromUrl } from "geotiff";
import { PbfReader } from "pbf";
import sharp from "sharp";
import { createServer } from "vite";
import { latToY, lonToX, xToLon, yToLat } from "../src/shared/tiles.ts";

/** Pixels and metres of one picture, and how many share a file (across and down). */
const PX = 400, PIC_M = 6400, ACROSS = 7;
/** The land around: grid points a side, and its width in metres. */
const GRID = 49, LAND_M = 36_000;
/** Water: the wide mask covers the land, the near one the middle. */
const FAR_N = 128, NEAR_N = 256, NEAR_M = 7000;
const FILES = 4, MAX_BUILDINGS = 220;
const OUT = "public/ground", CACHE = ".ground-cache";
type P = [x: number, y: number];

async function get(url: string): Promise<Buffer | null> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url).catch(() => null);
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
    if (res && [404, 403, 204].includes(res.status)) return null;
    if (attempt >= 5) throw new Error(`${res?.status ?? "no answer"} ${url}`);
    await new Promise((r) => setTimeout(r, 700 * attempt));
  }
}
const once = new Map<string, Promise<unknown>>();
const memo = <T>(key: string, make: () => Promise<T>): Promise<T> => {
  if (!once.has(key)) once.set(key, make());
  return once.get(key) as Promise<T>;
};

// ------------------------------------------------------------------ pictures
/** UTM (WGS84), good to a metre: enough for 10 m pixels. */
function utm(lat: number, lon: number, zone: number): { e: number; n: number } {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2), R = Math.PI / 180;
  const p = lat * R, l = (lon - (zone * 6 - 183)) * R;
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep * Math.cos(p) ** 2, A = Math.cos(p) * l;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  const e = 500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120);
  const n = k0 * (M + N * Math.tan(p) * (A * A / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720));
  return { e, n: lat < 0 ? n + 1e7 : n };
}
const COLS = ["STUVWXYZ", "ABCDEFGH", "JKLMNPQR"], ROWS = "ABCDEFGHJKLMNPQRSTUV", BANDS = "CDEFGHJKLMNPQRSTUVWX";
/** The Sentinel-2 squares (100 km, named as on military maps) that hold a whole picture around a place. */
function squares(lat: number, lon: number): { zone: number; id: string }[] {
  const own = Math.floor((lon + 180) / 6) + 1, out: { zone: number; id: string }[] = [];
  for (const zone of [own, own - 1, own + 1]) {
    const c = utm(lat, lon, zone), half = PIC_M / 2 + 100;
    const col = Math.floor((c.e - half) / 1e5), row = Math.floor((c.n + half) / 1e5);
    if (col < 1 || col > 8) continue;
    const letters = COLS[zone % 3]![col - 1]! + ROWS[(row + (zone % 2 ? 0 : 5)) % 20]!;
    const band = Math.max(0, Math.min(19, Math.floor((lat + 80) / 8)));
    for (const b of [band, band - 1, band + 1]) if (BANDS[b]) out.push({ zone, id: `${zone}/${BANDS[b]}/${letters}` });
  }
  return out;
}
const S2 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com";
interface Scene { url: string; cloud: number; shape: P[] }
const inside = (p: P, poly: readonly P[]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
/** Passes over one square in the dry, green half of the year, the clearest first. */
const scenes = (id: string, months: number[]) => memo(`s:${id}:${months}`, async (): Promise<Scene[]> => {
  const dirs = (await Promise.all(months.map(async (m) => {
    const xml = (await get(`${S2}/?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/${id}/2026/${m}/`))?.toString() ?? "";
    return [...xml.matchAll(/<Prefix>([^<]+_L2A)\/<\/Prefix>/g)].map((x) => x[1]!);
  }))).flat();
  const all = await Promise.all(dirs.map(async (d): Promise<Scene | null> => {
    const raw = await get(`${S2}/${d}/${d.split("/").at(-1)}.json`).catch(() => null);
    if (!raw) return null;
    const j = JSON.parse(raw.toString()) as { properties: { "eo:cloud_cover": number }; geometry: { type: string; coordinates: P[][] | P[][][] } };
    const shape = (j.geometry.type === "Polygon" ? j.geometry.coordinates[0] : (j.geometry.coordinates as P[][][])[0]?.[0]) as P[] | undefined;
    return shape ? { url: `${S2}/${d}`, cloud: j.properties["eo:cloud_cover"], shape } : null;
  }));
  return all.filter((x) => x !== null).sort((a, b) => a.cloud - b.cloud);
});

async function picture(lat: number, lon: number): Promise<Buffer | null> {
  const half = PIC_M / 2 / 111_000, k = Math.cos((lat * Math.PI) / 180);
  const corners: P[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [lon + (x! * half) / k, lat + y! * half]);
  let best: { px: Buffer; bad: number } | null = null, tried = 0;
  for (const months of [[6, 7, 8, 9], [4, 5, 10, 11]]) for (const { zone, id } of squares(lat, lon)) {
    const list = (await scenes(id, months)).filter((s) => corners.every((c) => inside(c, s.shape)));
    for (const s of list.slice(0, 3)) {
      try {
        // The raw bands (red, green, blue): the ready-made colour picture is burnt out over deserts.
        const bands = await Promise.all(["B04", "B03", "B02"].map(async (b) => (await memo(`${s.url}/${b}.tif`, () => fromUrl(`${s.url}/${b}.tif`))).getImage()));
        const img = bands[0]!;
        const [ox, oy] = img.getOrigin() as [number, number], res = 10;
        const c = utm(lat, lon, zone), east = utm(lat, lon + 0.01, zone);
        // The picture is made north-up around the place: the map grid is turned a little against true north.
        const turn = Math.atan2(east.n - c.n, east.e - c.e), cos = Math.cos(turn), sin = Math.sin(turn), r = Math.ceil((PIC_M / 2) * 1.08 / res);
        const cx = Math.round((c.e - ox) / res), cy = Math.round((oy - c.n) / res);
        const win = [cx - r, cy - r, cx + r, cy + r];
        if (win[0]! < 0 || win[1]! < 0 || win[2]! > img.getWidth() || win[3]! > img.getHeight()) continue;
        const d = await Promise.all(bands.map(async (b) => (await b.readRasters({ window: win }))[0] as unknown as Uint16Array)), w = 2 * r;
        const px = Buffer.alloc(PX * PX * 3);
        let bad = 0;
        for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
          const mx = ((x + 0.5) / PX - 0.5) * PIC_M, my = (0.5 - (y + 0.5) / PX) * PIC_M;
          const e = c.e + mx * cos - my * sin, n = c.n + mx * sin + my * cos;
          const u = (e - ox) / res - win[0]! - 0.5, v = (oy - n) / res - win[1]! - 0.5;
          const x0 = Math.max(0, Math.min(w - 2, Math.floor(u))), y0 = Math.max(0, Math.min(w - 2, Math.floor(v))), fx = u - x0, fy = v - y0;
          let sum = 0;
          for (let b = 0; b < 3; b++) {
            const at = (xx: number, yy: number) => d[b]![yy * w + xx]!;
            const val = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
            px[(y * PX + x) * 3 + b] = colour(val); sum += val;
          }
          if (sum < 3 || sum > 21_000) bad++; // nothing seen, or cloud
        }
        tried++;
        const score = bad / (PX * PX) + s.cloud / 200;
        if (!best || score < best.bad) best = { px, bad: score };
        if (best.bad < 0.04) break;
      } catch (err) { console.log(`  ${s.url}: ${(err as Error).message}`); }
    }
    if (tried) break;
  }
  if (!best) return null;
  return sharp(best.px, { raw: { width: PX, height: PX, channels: 3 } }).sharpen({ sigma: 0.8 }).png().toBuffer();
}
/** Light sent back by the ground (0 to 10,000) as a screen colour, so the 3D view can light it like everything else. */
const colour = (v: number): number => { const r = Math.min(1, Math.max(0, v / 9500)); return Math.round(255 * (r <= 0.0031308 ? 12.92 * r : 1.055 * r ** (1 / 2.4) - 0.055)); };

// ------------------------------------------------------------------ heights
const dem = (z: number, x: number, y: number) => memo(`d:${z}/${x}/${y}`, async () => {
  const png = await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
  return png ? sharp(png).removeAlpha().raw().toBuffer() : null;
});
async function heights(lat: number, lon: number): Promise<{ lo: number; step: number; data: string }> {
  const z = 11, h: number[] = [], k = Math.cos((lat * Math.PI) / 180);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const la = lat + (0.5 - j / (GRID - 1)) * LAND_M / 111_320, lo = lon + ((i / (GRID - 1) - 0.5) * LAND_M) / (111_320 * k);
    const x = lonToX(lo, z) * 256, y = latToY(la, z) * 256, t = await dem(z, Math.floor(x / 256), Math.floor(y / 256));
    const o = ((Math.floor(y) % 256) * 256 + (Math.floor(x) % 256)) * 3;
    h.push(t ? Math.max(-5, t[o]! * 256 + t[o + 1]! + t[o + 2]! / 256 - 32768) : 0);
  }
  const lo = Math.min(...h), step = Math.max(0.5, (Math.max(...h) - lo) / 255);
  return { lo: Math.round(lo * 10) / 10, step: Math.round(step * 1000) / 1000, data: Buffer.from(h.map((v) => Math.min(255, Math.round((v - lo) / step)))).toString("base64") };
}

// ------------------------------------------------------------------ OpenStreetMap
let template = "";
interface Feature { layer: string; cls: string; type: number; h: number; rings: P[][] }
const osm = (z: number, x: number, y: number) => memo(`o:${z}/${x}/${y}`, async (): Promise<Feature[]> => {
  const buf = await get(template.replace("{z}", `${z}`).replace("{x}", `${x}`).replace("{y}", `${y}`));
  if (!buf) return [];
  const t = new VectorTile(new PbfReader(buf)), out: Feature[] = [];
  for (const name of ["aeroway", "building", "water", "transportation"]) {
    const l = t.layers[name];
    for (let i = 0; l && i < l.length; i++) {
      const f = l.feature(i), cls = String(f.properties["class"] ?? "");
      if (name === "transportation" && cls !== "pier") continue;
      if (name === "building" && z < 14) continue;
      out.push({ layer: name, cls, type: f.type, h: Number(f.properties["render_height"] ?? 0), rings: f.loadGeometry().map((r) => r.map((p): P => [x + p.x / l.extent, y + p.y / l.extent])) });
    }
  }
  return out;
});
/** Features around a place, in metres east and north of it. */
async function around(lat: number, lon: number, z: number, half: number): Promise<{ f: Feature; m: P[][]; tile: [number, number] }[]> {
  const k = Math.cos((lat * Math.PI) / 180), dLat = half / 111_320, dLon = half / (111_320 * k), jobs: Promise<{ f: Feature; m: P[][]; tile: [number, number] }[]>[] = [];
  for (let x = Math.floor(lonToX(lon - dLon, z)); x <= Math.floor(lonToX(lon + dLon, z)); x++)
    for (let y = Math.floor(latToY(lat + dLat, z)); y <= Math.floor(latToY(lat - dLat, z)); y++)
      jobs.push(osm(z, x, y).then((fs) => fs.map((f) => ({ f, tile: [x, y] as [number, number], m: f.rings.map((r) => r.map(([u, v]): P => [(xToLon(u, z) - lon) * 111_320 * k, (yToLat(v, z) - lat) * 111_320])) }))));
  return (await Promise.all(jobs)).flat();
}
/** Which squares of a mask lie on water, as run lengths (land first). */
function mask(polys: P[][][], n: number, size: number): number[] {
  const cell = size / n, wet = new Uint8Array(n * n);
  for (const rings of polys) for (let j = 0; j < n; j++) {
    const y = size / 2 - (j + 0.5) * cell, cuts: number[] = [];
    for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
      const [x0, y0] = r[i]!, [x1, y1] = r[i + 1]!;
      if (y0 > y !== y1 > y) cuts.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) {
      const a = Math.max(0, Math.ceil((cuts[c]! + size / 2) / cell - 0.5)), b = Math.min(n - 1, Math.floor((cuts[c + 1]! + size / 2) / cell - 0.5));
      for (let i = a; i <= b; i++) wet[j * n + i] = 1;
    }
  }
  const runs: number[] = []; let now = 0, len = 0;
  for (const v of wet) { if (v === now) len++; else { runs.push(len); now = v; len = 1; } }
  runs.push(len);
  return runs;
}
const area = (r: P[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
/** Leaves out points that hardly bend a line (Douglas-Peucker). */
function thin(r: P[], tol: number): P[] {
  if (r.length < 3) return r;
  const [a, b] = [r[0]!, r.at(-1)!], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, at = 0;
  for (let i = 1; i < r.length - 1; i++) {
    const p = r[i]!, d = len < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len;
    if (d > far) { far = d; at = i; }
  }
  return far <= tol ? [a, b] : [...thin(r.slice(0, at + 1), tol).slice(0, -1), ...thin(r.slice(at), tol)];
}
/** The smallest turned box around a building: middle, width, depth and angle. */
function box(r: P[]): { x: number; y: number; w: number; d: number; a: number } {
  let best = { x: 0, y: 0, w: 0, d: 0, a: 0 }, least = Infinity;
  for (let i = 0; i < r.length - 1; i++) {
    const a = Math.atan2(r[i + 1]![1] - r[i]![1], r[i + 1]![0] - r[i]![0]), c = Math.cos(a), s = Math.sin(a);
    const u = r.map((p) => p[0] * c + p[1] * s), v = r.map((p) => p[1] * c - p[0] * s);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)], ar = (u1 - u0) * (v1 - v0);
    if (ar < least) { least = ar; const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; best = { x: mu * c - mv * s, y: mu * s + mv * c, w: u1 - u0, d: v1 - v0, a }; }
  }
  return best;
}
/** Joins pieces of runway cut by tile borders: each runway once, as [x1, y1, x2, y2, width]. */
function runways(lines: P[][], polys: P[][]): number[][] {
  const groups: { a: number; off: number; from: number; to: number }[] = [];
  const add = (p: P, q: P) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 60) return;
    let a = Math.atan2(q[1] - p[1], q[0] - p[0]); if (a < 0) a += Math.PI; if (a >= Math.PI - 0.02) a -= Math.PI;
    const c = Math.cos(a), s = Math.sin(a), off = p[1] * c - p[0] * s, u = [p[0] * c + p[1] * s, q[0] * c + q[1] * s];
    const g = groups.find((x) => Math.abs(x.a - a) < 0.05 && Math.abs(x.off - off) < 45);
    if (g) { g.from = Math.min(g.from, ...u); g.to = Math.max(g.to, ...u); } else groups.push({ a, off, from: Math.min(...u), to: Math.max(...u) });
  };
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) add(l[i]!, l[i + 1]!);
  const wide = polys.map(box).filter((b) => Math.max(b.w, b.d) > 200).map((b) => Math.min(b.w, b.d)).sort((x, y) => x - y);
  if (!lines.length) for (const b of polys.map(box)) { const a = b.w > b.d ? b.a : b.a + Math.PI / 2, l = Math.max(b.w, b.d) / 2; if (l > 150) add([b.x - Math.cos(a) * l, b.y - Math.sin(a) * l], [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l]); }
  const width = Math.max(30, Math.min(60, wide[Math.floor(wide.length / 2)] ?? 45));
  return groups.filter((g) => g.to - g.from > 500).sort((x, y) => y.to - y.from - (x.to - x.from)).slice(0, 5)
    .map((g) => { const c = Math.cos(g.a), s = Math.sin(g.a); return [g.from * c - g.off * s, g.from * s + g.off * c, g.to * c - g.off * s, g.to * s + g.off * c, width].map(Math.round); });
}

async function land(lat: number, lon: number) {
  const near = await around(lat, lon, 14, 3300), far = await around(lat, lon, 10, LAND_M / 2);
  const of = (layer: string, ...cls: string[]) => near.filter((x) => x.f.layer === layer && (!cls.length || cls.includes(x.f.cls)));
  const flat = (r: P[]) => r.flatMap((p) => [Math.round(p[0]), Math.round(p[1])]);
  const lines = (xs: typeof near) => xs.filter((x) => x.f.type === 2).flatMap((x) => x.m), polys = (xs: typeof near) => xs.filter((x) => x.f.type === 3).flatMap((x) => x.m);
  const close = (r: P[], km: number) => r.some((p) => Math.hypot(p[0], p[1]) < km * 1000);
  const wetNear = of("water").filter((x) => x.f.type === 3).map((x) => x.m), wetFar = far.filter((x) => x.f.layer === "water" && x.f.type === 3).map((x) => x.m);
  const strips = runways(lines(of("aeroway", "runway")), polys(of("aeroway", "runway")));
  const buildings = of("building").flatMap((x) => {
    const r = x.m[0]!, b = box(r), z = 14;
    const u = lonToX(lon + b.x / (111_320 * Math.cos((lat * Math.PI) / 180)), z), v = latToY(lat + b.y / 111_320, z);
    if (Math.floor(u) !== x.tile[0] || Math.floor(v) !== x.tile[1]) return []; // drawn by the tile its middle is in
    const a = area(r);
    return a < 110 || Math.hypot(b.x, b.y) > 3000 || a / (b.w * b.d) < 0.4 ? [] : [{ a, v: [b.x, b.y, b.w, b.d, (b.a * 180) / Math.PI, Math.min(60, x.f.h || 5)].map(Math.round) }];
  }).sort((x, y) => y.a - x.a).slice(0, MAX_BUILDINGS).map((x) => x.v);
  return {
    height: await heights(lat, lon),
    runways: strips,
    taxiways: lines(of("aeroway", "taxiway")).filter((r) => close(r, 3.6)).map((r) => flat(thin(r, 3))).filter((r) => r.length >= 4).slice(0, 160),
    aprons: polys(of("aeroway", "apron")).filter((r) => close(r, 3.4) && area(r) > 900).sort((a, b) => area(b) - area(a)).slice(0, 40).map((r) => flat(thin(r, 4))).filter((r) => r.length >= 8),
    piers: [...polys(of("transportation")).filter((r) => area(r) > 60).map((r) => ({ p: flat(thin(r, 1.5)) })), ...lines(of("transportation")).map((r) => ({ l: flat(thin(r, 1.5)) }))].slice(0, 60),
    buildings,
    water: wetFar.length || wetNear.length ? { near: mask(wetNear, NEAR_N, NEAR_M), far: mask(wetFar, FAR_N, LAND_M) } : null,
  };
}

// ------------------------------------------------------------------ all places
mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const keyOf = (p: { lat: number; lon: number }) => `${p.lat.toFixed(3)}_${p.lon.toFixed(3)}`;
/** Picture files that hold only places that were there before: they are not written again. */
let keep = 0;
/** Takes the places of the last run first, in the order of the files, and unpacks what is needed of them into the cache. */
async function addPlaces(): Promise<void> {
  const old = await import("../src/data/ground-list.ts"), had = old.GROUND_PLACES.map(([lat, lon]) => ({ lat, lon, kind: "" }));
  const near = (p: { lat: number; lon: number }) => had.some((q) => Math.hypot(p.lat - q.lat, (p.lon - q.lon) * Math.cos((p.lat * Math.PI) / 180)) * 111 < 0.4);
  const fresh = places.filter((p) => !near(p)), per = ACROSS * ACROSS;
  places.splice(0, places.length, ...had, ...fresh);
  keep = Math.floor(had.length / per);
  for (let f = 0; f < FILES; f++) (JSON.parse(readFileSync(`${OUT}/land-${f}.json`, "utf8")) as unknown[]).forEach((x, i) => writeFileSync(`${CACHE}/${keyOf(had[f * old.GROUND_LAND.perFile + i]!)}.json`, JSON.stringify(x)));
  for (const [i, p] of had.entries()) {
    const file = `${CACHE}/${keyOf(p)}.png`, n = i % per;
    if (!old.GROUND_PLACES[i]![2] || existsSync(file)) continue;
    await sharp(`${OUT}/pictures-${Math.floor(i / per)}.jpg`).extract({ left: (n % ACROSS) * PX, top: Math.floor(n / ACROSS) * PX, width: PX, height: PX }).png().toFile(file);
  }
  console.log(`${fresh.length} new: ${fresh.map(keyOf).join(", ")}`);
}
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const data = (await vite.ssrLoadModule("/src/data/index.ts")) as typeof import("../src/data/index.ts");
const places: { lat: number; lon: number; kind: string }[] = [];
for (const r of [data.WORLD, ...data.REGIONS]) for (const f of r.forces) for (const b of f.bases) {
  if (b.atSea || b.kind === "front") continue;
  const k = Math.cos((b.lat * Math.PI) / 180);
  // Two owners of one airfield share its ground.
  if (!places.some((p) => Math.hypot(p.lat - b.lat, (p.lon - b.lon) * k) * 111 < 0.4)) places.push({ lat: b.lat, lon: b.lon, kind: b.kind });
}
await vite.close();
places.sort((a, b) => a.lon - b.lon || a.lat - b.lat);
const add = process.argv.includes("--add");
if (add) await addPlaces();
console.log(`${places.length} places`);
template = (JSON.parse((await get("https://tiles.openfreemap.org/planet"))!.toString()) as { tiles: string[] }).tiles[0]!;
const only = process.argv.slice(2).filter((x) => x !== "--add");
const todo = places.filter((p) => !only.length || only.includes(keyOf(p)));
let n = 0;
await Promise.all(Array.from({ length: 10 }, async () => {
  for (let p = todo.shift(); p; p = todo.shift()) {
    const k = keyOf(p);
    try { if (!existsSync(`${CACHE}/${k}.json`)) writeFileSync(`${CACHE}/${k}.json`, JSON.stringify(await land(p.lat, p.lon))); } catch (err) { console.log(`! land ${k}: ${(err as Error).message}`); }
    try { if (!existsSync(`${CACHE}/${k}.png`)) { const b = await picture(p.lat, p.lon); if (b) writeFileSync(`${CACHE}/${k}.png`, b); else console.log(`! no picture ${k} ${p.kind}`); } } catch (err) { console.log(`! picture ${k}: ${(err as Error).message}`); }
    if (++n % 20 === 0) console.log(`${n} done`);
  }
}));
if (only.length) process.exit(0);

const have = places.filter((p) => existsSync(`${CACHE}/${keyOf(p)}.json`));
for (let f = keep; f * ACROSS * ACROSS < have.length; f++) {
  const part = have.slice(f * ACROSS * ACROSS, (f + 1) * ACROSS * ACROSS);
  const input = part.flatMap((p, i) => (existsSync(`${CACHE}/${keyOf(p)}.png`) ? [{ input: `${CACHE}/${keyOf(p)}.png`, left: (i % ACROSS) * PX, top: Math.floor(i / ACROSS) * PX }] : []));
  await sharp({ create: { width: ACROSS * PX, height: ACROSS * PX, channels: 3, background: { r: 0, g: 0, b: 0 } } }).composite(input).jpeg({ quality: 74, mozjpeg: true }).toFile(`${OUT}/pictures-${f}.jpg`);
}
const each = Math.ceil(have.length / FILES);
for (let f = 0; f < FILES; f++) writeFileSync(`${OUT}/land-${f}.json`, JSON.stringify(have.slice(f * each, (f + 1) * each).map((p) => JSON.parse(readFileSync(`${CACHE}/${keyOf(p)}.json`, "utf8")) as unknown)));
writeFileSync("src/data/ground-list.ts", `/** Written by scripts/fetch-ground.ts: the places with real ground for the close 3D view, in the order they are in the files. Do not edit by hand. */
export const GROUND_CREDIT = "Contains modified Copernicus Sentinel data 2026 · Terrain: Mapzen, SRTM, GMTED2010 · © OpenStreetMap contributors";
/** Pictures: pixels a side, metres a side, and how many are across one file. */
export const GROUND_PICTURE = { px: ${PX}, m: ${PIC_M}, across: ${ACROSS} } as const;
/** Heights: points a side and metres a side. Water: squares a side of the near and the far mask, and metres a side of the near one. */
export const GROUND_LAND = { grid: ${GRID}, m: ${LAND_M}, near: ${NEAR_N}, nearM: ${NEAR_M}, far: ${FAR_N}, perFile: ${each} } as const;
/** [latitude, longitude, 1 when there is a picture]. */
export const GROUND_PLACES: readonly (readonly [number, number, 0 | 1])[] = [
${have.map((p) => `  [${p.lat}, ${p.lon}, ${existsSync(`${CACHE}/${keyOf(p)}.png`) ? 1 : 0}],`).join("\n")}
];
`);
console.log(`${have.length} places written`);
process.exit(0);
