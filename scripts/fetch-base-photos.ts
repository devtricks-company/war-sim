/**
 * Fetches the photos for the base drawer. The choices are in scripts/base-photos.json: which picture on
 * Wikimedia Commons, its author and licence, and our caption. Keys:
 *   "al-udeid", "al-udeid#2"   the base itself
 *   "USA:al-udeid|f-15e"       that equipment photographed at that base
 *   "SAU|typhoon"              that equipment in that country's service
 * Saves public/photos/bases/<key>.jpg (720 px wide) and writes src/data/base-photo-list.ts.
 * Pictures already saved are kept; delete a file to fetch it again.
 *
 * Run: `npm run new-photos`, or `npm run fetch-base-photos` with WIKIMEDIA_CONTACT set (scripts/wikimedia.ts).
 * Needs upload.wikimedia.org.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { FREE, USER_AGENT, sleep, thumbUrl } from "./wikimedia.ts";

/** `file` keeps an older file name when a key changes (the F-16 bases that became Wild Weasel bases, 24 Dec 2026). */
interface Choice { title: string; url: string; width: number; author: string; license: string; licenseUrl: string | null; page: string; caption: string; file?: string }
const CHOICES: Record<string, Choice> = JSON.parse(readFileSync("scripts/base-photos.json", "utf8"));
const OUT = "public/photos/bases";
const LIST = "src/data/base-photo-list.ts";
const WIDTH = 720;

const fileName = (key: string) => `${key.toLowerCase().replace(/[^a-z0-9-]+/g, "-")}.jpg`;

async function get(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if ((res.status !== 429 && res.status < 500) || attempt >= 8) throw new Error(`${res.status} ${url}`);
    const wait = Math.max(Number(res.headers.get("retry-after")) || 0, 5 * attempt);
    console.log(`  ${res.status}; waiting ${wait} s`);
    await sleep(wait * 1000);
  }
}

/** One picture can stand for a base and for its equipment; it is fetched once. */
const fetched = new Map<string, Buffer>();

mkdirSync(OUT, { recursive: true });
const list: Record<string, unknown> = {};
let failed = 0;
for (const [key, c] of Object.entries(CHOICES).sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (!FREE.test(c.license)) { console.log(`! ${key}: licence is not free: ${c.license}`); failed++; continue; }
  const name = c.file ?? fileName(key);
  const file = `${OUT}/${name}`;
  if (!existsSync(file)) {
    try {
      const url = thumbUrl(c.url, c.width);
      const buf = fetched.get(url) ?? await get(url);
      fetched.set(url, buf);
      await sharp(buf).rotate().resize({ width: WIDTH, withoutEnlargement: true }).jpeg({ quality: 74, mozjpeg: true }).toFile(file);
      console.log(`✓ ${key}: ${c.title}`);
      await sleep(400);
    } catch (err) { console.log(`! ${key}: ${(err as Error).message}`); failed++; continue; }
  }
  list[key] = { file: `photos/bases/${name}`, title: c.title, author: c.author, license: c.license, licenseUrl: c.licenseUrl, page: c.page, caption: c.caption };
}
writeFileSync(LIST, `import type { BasePhoto } from "./base-photos";

/** Written by scripts/fetch-base-photos.ts. Do not edit by hand; change scripts/base-photos.json and rerun it. */
export const BASE_PHOTO_LIST: Readonly<Record<string, BasePhoto>> = ${JSON.stringify(list, null, 2)};
`);
console.log(`${Object.keys(list).length} of ${Object.keys(CHOICES).length} photos ready${failed ? `, ${failed} failed` : ""}.`);
if (failed) process.exitCode = 1;
