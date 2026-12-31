/**
 * Makes one satellite picture of each friendly base on land, and of the ports of Iran's boats, for the base drawer. The pictures come from NASA's
 * Harmonized Landsat Sentinel-2 data (30 m per pixel, free to use), served by NASA EOSDIS GIBS.
 *
 * One pass can be cloudy, so each picture is built from all Sentinel-2 passes in SINCE..SINCE + DAYS: every
 * pixel takes the value 40% up from the darkest pass, which leaves out clouds (bright).
 *
 * Saves public/photos/bases/sat-<place>.jpg and writes src/data/base-satellite-list.ts.
 * Pictures already saved are kept; delete a file to make it again.
 *
 * Run: `NODE_USE_ENV_PROXY=1 npm run fetch-base-satellite`. Needs gibs.earthdata.nasa.gov.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import sharp, { type OverlayOptions } from "sharp";

/** Middle of the picture, by the base id without its country. Generic "air defence sites" have no place to show. */
const PLACES: Record<string, [lat: number, lon: number]> = {
  "al-udeid": [25.117, 51.315], "al-dhafra": [24.248, 54.548], "prince-sultan": [24.063, 47.581],
  "muwaffaq-salti": [31.826, 36.782], "ali-al-salem": [29.347, 47.52], "arifjan": [28.878, 48.158],
  "nsa-bahrain": [26.21, 50.61], "al-asad": [33.786, 42.441], "erbil": [36.236, 43.947], "akrotiri": [34.59, 32.988],
  "diego-garcia": [-7.313, 72.411], "home": [38.871, -77.056], "whiteman": [38.73, -93.548],
  "barksdale": [32.502, -93.663], "dyess": [32.421, -99.855], "ellsworth": [44.145, -103.104],
  "langley": [37.083, -76.36], "hill": [41.124, -111.973], "seymour-johnson": [35.339, -77.961],
  "shaw": [33.973, -80.473], "mcconnell": [37.623, -97.268], "tinker": [35.415, -97.387],
  "elmendorf": [61.251, -149.806], "eielson": [64.666, -147.101], "fort-bliss": [31.813, -106.422],
  "norfolk": [36.946, -76.313], "san-diego": [32.684, -117.129], "pearl-harbor": [21.355, -157.95],
  "andersen": [13.584, 144.93], "yuma": [32.657, -114.606], "cherry-point": [34.901, -76.881],
  "iwakuni": [34.144, 132.236], "charleston": [32.899, -80.04], "mcchord": [47.138, -122.476],
  "dover": [39.13, -75.466], "travis": [38.263, -121.927], "lakenheath": [52.409, 0.561],
  "mildenhall": [52.362, 0.486], "spangdahlem": [49.973, 6.692], "aviano": [46.032, 12.597],
  "rota": [36.645, -6.349], "yokosuka": [35.292, 139.665], "kadena": [26.356, 127.768], "misawa": [40.703, 141.368],
  "osan": [37.091, 127.03], "kunsan": [35.904, 126.616], "humphreys": [36.963, 127.031], "nevatim": [31.208, 35.012],
  "ramon": [30.776, 34.667], "hatzerim": [31.233, 34.663], "tel-nof": [31.84, 34.822],
  "ramat-david": [32.665, 35.18], "hatzor": [31.763, 34.727], "palmachim": [31.898, 34.691], "haifa": [32.82, 35],
  "kirya": [32.074, 34.787], "dimona": [31.001, 35.146], "al-minhad": [25.027, 55.366], "liwa": [23.651, 53.824],
  "sweihan": [24.527, 54.975], "abu-dhabi-naval": [24.52, 54.39], "ruwais": [24.11, 52.73],
  "dukhan": [25.468, 50.999], "ras-laffan": [25.92, 51.55], "doha-naval": [25.3, 51.55], "isa": [25.918, 50.591],
  "sitra": [26.15, 50.62], "adam": [22.492, 57.384], "thumrait": [17.666, 54.025], "masirah": [20.675, 58.89],
  "khasab": [26.171, 56.241], "ahmed-al-jaber": [28.935, 47.792], "mina-al-ahmadi": [29.07, 48.15],
  "dhahran": [26.265, 50.152], "tabuk": [28.371, 36.625], "khamis": [18.297, 42.804], "taif": [21.485, 40.544],
  "riyadh": [24.69, 46.72], "ras-tanura": [26.706, 50.053], "abqaiq": [25.935, 49.666],
  "prince-hassan": [32.161, 37.149], caoc: [25.104, 51.336], "sigonella": [37.402, 14.922], "mayport": [30.392, -81.424],
  "jacksonville": [30.234, -81.676], "whidbey-island": [48.35, -122.656],
  "guam-naval": [13.443, 144.665],
  "fort-bragg": [35.139, -78.999], "fort-sill": [34.671, -98.39], "creech": [36.587, -115.673], "holloman": [32.853, -106.107], "cannon": [34.383, -103.322], "camp-casey": [37.922, 127.071], "zarqa": [32.07, 36.09],
  // The ports of Iran's fast attack boats, for a player who commands Iran.
  "jask": [25.65, 57.772], "bushehr-naval": [28.879, 50.838], "bandar-lengeh": [26.548, 54.885],
};

const LAYER = "HLS_S30_Nadir_BRDF_Adjusted_Reflectance";
const Z = 11, TILE = 512, DEG = 0.5625 / 2 ** Z;
const SINCE = Date.UTC(2025, 5, 1), DAYS = 120;
/** Each Sentinel-2 satellite passes over the same place every 10 days. */
const REPEAT = 10;
const KM: [w: number, h: number] = [7.5, 5];
const SIZE: [w: number, h: number] = [720, 480];
const OUT = "public/photos/bases";
const LIST = "src/data/base-satellite-list.ts";

const day = (n: number) => new Date(SINCE + n * 86_400_000).toISOString().slice(0, 10);

async function tile(n: number, x: number, y: number): Promise<Buffer> {
  const url = `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${LAYER}/default/${day(n)}/31.25m/${Z}/${y}/${x}.png`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url).catch(() => null);
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt >= 4) throw new Error(`${res?.status ?? "no answer"} ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

/** One pass over the area, as RGBA pixels; where the satellite saw nothing the alpha is 0. */
async function pass(n: number, left: number, top: number, w: number, h: number): Promise<Buffer> {
  const parts: Promise<OverlayOptions>[] = [];
  const x0 = Math.floor(left / TILE), y0 = Math.floor(top / TILE);
  const x1 = Math.floor((left + w - 1) / TILE), y1 = Math.floor((top + h - 1) / TILE);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    parts.push(tile(n, x, y).then((input) => ({ input, left: (x - x0) * TILE, top: (y - y0) * TILE })));
  }
  const all = await sharp({ create: { width: (x1 - x0 + 1) * TILE, height: (y1 - y0 + 1) * TILE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(await Promise.all(parts)).png().toBuffer();
  return sharp(all).extract({ left: left - x0 * TILE, top: top - y0 * TILE, width: w, height: h }).ensureAlpha().raw().toBuffer();
}

/** Spreads light and dark over the full range and lifts dark ground. Works on brightness alone, so colours stay true. */
function brighten(px: Buffer): void {
  const light = (i: number) => 0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!;
  const sorted: number[] = [];
  for (let i = 0; i < px.length; i += 3) sorted.push(light(i));
  sorted.sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.floor((sorted.length - 1) * q)]!;
  // A plain desert has few tones: stretch it over at least 80 of 255, or its small differences turn harsh.
  const spread = Math.max(80, at(0.99) - at(0.01)), lo = Math.max(0, (at(0.99) + at(0.01) - spread) / 2);
  const middle = Math.min(0.95, Math.max(0.05, (at(0.5) - lo) / spread));
  const gamma = Math.min(1.2, Math.max(0.6, Math.log(0.5) / Math.log(middle)));
  for (let i = 0; i < px.length; i += 3) {
    const was = light(i), now = 255 * Math.min(1, Math.max(0, (was - lo) / spread)) ** gamma;
    const colour = Math.min(1.6, Math.max(1, now / Math.max(1, was)));
    for (let c = i; c < i + 3; c++) px[c] = Math.round(Math.min(255, Math.max(0, now + (px[c]! - was) * colour)));
  }
}

async function build(place: string): Promise<number> {
  const [lat, lon] = PLACES[place]!;
  const w = Math.round(KM[0] / (111.32 * Math.cos((lat * Math.PI) / 180) * DEG)), h = Math.round(KM[1] / (110.57 * DEG));
  const cx = (lon + 180) / DEG, cy = (90 - lat) / DEG;
  const left = Math.round(cx - w / 2), top = Math.round(cy - h / 2);
  const sees = async (n: number) => (await sharp(await tile(n, Math.floor(cx / TILE), Math.floor(cy / TILE))).ensureAlpha().stats()).channels[3]!.max > 0;
  // A day can be missing, so look in two rounds.
  const seen = await Promise.all(Array.from({ length: REPEAT }, async (_, n) => (await sees(n)) || sees(n + DAYS / 2)));
  const days = Array.from({ length: DAYS }, (_, n) => n).filter((n) => seen[n % REPEAT]);
  const passes = await Promise.all(days.map((n) => pass(n, left, top, w, h)));
  const out = Buffer.alloc(w * h * 3);
  let empty = 0;
  for (let i = 0; i < w * h; i++) {
    const there = passes.filter((p) => p[i * 4 + 3]! > 0);
    if (!there.length) { empty++; continue; }
    for (let c = 0; c < 3; c++) {
      const v = there.map((p) => p[i * 4 + c]!).sort((a, b) => a - b);
      out[i * 3 + c] = v[Math.floor((v.length - 1) * 0.4)]!;
    }
  }
  if (empty > w * h * 0.02) throw new Error(`${Math.round((100 * empty) / (w * h))}% of the picture was never seen`);
  brighten(out);
  await sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .resize(SIZE[0], SIZE[1], { fit: "fill", kernel: "lanczos3" }).sharpen({ sigma: 1.2 })
    .jpeg({ quality: 78, mozjpeg: true }).toFile(`${OUT}/sat-${place}.jpg`);
  return days.length;
}

mkdirSync(OUT, { recursive: true });
const todo = Object.keys(PLACES).filter((p) => !existsSync(`${OUT}/sat-${p}.jpg`));
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let p = todo.shift(); p; p = todo.shift()) {
    try { console.log(`✓ ${p}: ${await build(p)} passes`); } catch (err) { console.log(`! ${p}: ${(err as Error).message}`); }
  }
}));
const done = Object.keys(PLACES).filter((p) => existsSync(`${OUT}/sat-${p}.jpg`)).sort();
writeFileSync(LIST, `/** Written by scripts/fetch-base-satellite.ts: the places with a satellite picture. Do not edit by hand. */
export const BASE_SATELLITE_FROM = "${day(0)}";
export const BASE_SATELLITE_TO = "${day(DAYS - 1)}";
export const BASE_SATELLITE_LIST: readonly string[] = ${JSON.stringify(done, null, 2)};
`);
console.log(`${done.length} of ${Object.keys(PLACES).length} satellite pictures ready.`);
