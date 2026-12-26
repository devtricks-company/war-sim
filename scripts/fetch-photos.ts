/**
 * Fetches a photo of each equipment type for the specification drawer: the lead picture of its
 * English Wikipedia article (scripts/photo-articles.json), when that picture is freely licensed on
 * Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA). An entry that starts with "File:" names
 * the Commons picture itself, for articles whose lead picture is not free. Saves public/photos/<id>.jpg (800 px
 * wide) and writes src/data/photos.ts with each picture's author, licence and Commons page.
 *
 * Run: `npm run fetch-photos` with WIKIMEDIA_CONTACT set (scripts/wikimedia.ts). Name equipment types to fetch
 * only those: `npm run fetch-photos -- typhoon gbu-31`. Needs en.wikipedia.org and upload.wikimedia.org.
 * Polite to the API: titles go 50 at a time, with waits and retries when it says "too many requests".
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { FREE, USER_AGENT, sleep, thumbUrl } from "./wikimedia.ts";

const ALL: Record<string, string | null> = JSON.parse(readFileSync("scripts/photo-articles.json", "utf8"));
const only = new Set(process.argv.slice(2));
const ARTICLES = only.size ? Object.fromEntries(Object.entries(ALL).filter(([id]) => only.has(id))) : ALL;
const API = "https://en.wikipedia.org/w/api.php";
const OUT = "public/photos";
const WIDTH = 800;

const LIST = "src/data/photos.ts";
const PHOTOS_BEFORE: Record<string, unknown> = (() => {
  const m = /export const PHOTOS[^=]*= (\{[\s\S]*\});\s*$/.exec(readFileSync(LIST, "utf8"));
  try { return m ? JSON.parse(m[1]!) : {}; } catch { return {}; }
})();

function writeList(out: Record<string, unknown>) {
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
  const ts = readFileSync(LIST, "utf8").replace(/export const PHOTOS[\s\S]*$/, `export const PHOTOS: Readonly<Record<string, Photo>> = ${JSON.stringify(sorted, null, 2)};\n`);
  writeFileSync(LIST, ts);
}

async function get(url: string, binary = false): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Api-User-Agent": USER_AGENT } });
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < 10) {
      const wait = Math.max(Number(res.headers.get("retry-after")) || 0, Math.min(300, 15 * 2 ** attempt));
      console.log(`  ${res.status} from ${new URL(url).host}; waiting ${wait} s`);
      await sleep(wait * 1000);
      continue;
    }
    throw new Error(`${res.status} ${binary ? "image" : "api"} ${url}`);
  }
}

// API answers are cached for a day, so a rerun after an interruption does not ask again.
const CACHE = "node_modules/.cache/fetch-photos.json";
const cache: Record<string, { t: number; v: unknown }> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};

async function api(params: Record<string, string>): Promise<any> {
  const q = new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params });
  const key = q.toString();
  const hit = cache[key];
  if (hit && Date.now() - hit.t < 86_400_000) return hit.v;
  const v = await (await get(`${API}?${q}`)).json();
  cache[key] = { t: Date.now(), v };
  mkdirSync("node_modules/.cache", { recursive: true });
  writeFileSync(CACHE, JSON.stringify(cache));
  return v;
}

const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const strip = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function main() {
  mkdirSync(OUT, { recursive: true });
  const names = [...new Set(Object.values(ARTICLES).filter((t): t is string => !!t).map((t) => t.replace(/_/g, " ")))];
  const titles = names.filter((t) => !t.startsWith("File:"));

  // 1. The lead picture of each article (following redirects).
  const leadOf = new Map<string, string>(names.filter((t) => t.startsWith("File:")).map((t) => [t, t]));
  for (const batch of chunks(titles, 50)) {
    const r = await api({ action: "query", prop: "pageimages", piprop: "name", redirects: "1", titles: batch.join("|") });
    const back = new Map<string, string>();
    for (const n of r.query?.normalized ?? []) back.set(n.to, n.from);
    for (const n of r.query?.redirects ?? []) back.set(n.to, back.get(n.from) ?? n.from);
    for (const p of r.query?.pages ?? []) if (p.pageimage) leadOf.set(back.get(p.title) ?? p.title, `File:${p.pageimage.replace(/_/g, " ")}`);
    await sleep(1500);
  }

  // 2. Licence, author and an 800 px copy of each picture.
  const files = [...new Set(leadOf.values())];
  const info = new Map<string, { url: string; author: string; license: string; licenseUrl: string | null; page: string }>();
  for (const batch of chunks(files, 50)) {
    const r = await api({ action: "query", prop: "imageinfo", iiprop: "url|size|mime|extmetadata", titles: batch.join("|") });
    for (const p of r.query?.pages ?? []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata ?? {};
      const license = strip(m.LicenseShortName?.value ?? "");
      const nonFree = m.NonFree?.value === "true" || /fair use|non-free/i.test(license);
      if (nonFree || !FREE.test(license)) { console.log(`  skip ${p.title}: ${license || "no licence"}`); continue; }
      if (!/^image\/(jpeg|png)$/.test(ii.mime)) { console.log(`  skip ${p.title}: ${ii.mime}`); continue; }
      info.set(p.title, {
        url: thumbUrl(ii.url, ii.width), author: strip(m.Artist?.value ?? "").slice(0, 120), license,
        licenseUrl: m.LicenseUrl?.value ?? null, page: ii.descriptionurl,
      });
    }
    await sleep(1500);
  }

  // 3. Download, resize, and write the list. Photos already saved from an earlier run are kept.
  const out: Record<string, unknown> = only.size ? { ...PHOTOS_BEFORE } : {};
  for (const [id, article] of Object.entries(ARTICLES)) {
    const file = article ? leadOf.get(article.replace(/_/g, " ")) : undefined;
    const meta = file ? info.get(file) : undefined;
    if (!file || !meta) { console.log(`- ${id}: no free photo`); continue; }
    const entry = { file: `photos/${id}.jpg`, title: file, author: meta.author, license: meta.license, licenseUrl: meta.licenseUrl, page: meta.page };
    if (existsSync(`${OUT}/${id}.jpg`) && (PHOTOS_BEFORE[id] as { title?: string } | undefined)?.title === file) { out[id] = entry; console.log(`= ${id}: kept`); continue; }
    // Types that share a picture (one missile fired from trucks, ships and aircraft) take it from the type that has it.
    const twin = Object.entries(out).find(([other, p]) => (p as { title?: string }).title === file && existsSync(`${OUT}/${other}.jpg`))?.[0];
    if (twin) { copyFileSync(`${OUT}/${twin}.jpg`, `${OUT}/${id}.jpg`); out[id] = entry; writeList(out); console.log(`= ${id}: the picture of ${twin}`); continue; }
    try {
      const buf = Buffer.from(await (await get(meta.url, true)).arrayBuffer());
      await sharp(buf).resize({ width: WIDTH, withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toFile(`${OUT}/${id}.jpg`);
      out[id] = entry;
      console.log(`✓ ${id}: ${file} (${meta.license})`);
      writeList(out);
    } catch (err) {
      console.log(`! ${id}: ${(err as Error).message}`);
    }
    await sleep(4000);
  }
  writeList(out);
  console.log(`${Object.keys(out).length} of ${Object.keys(ALL).length} equipment types have a photo.`);
}

await main();
