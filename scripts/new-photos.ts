/**
 * Downloads every photo that is chosen but not here yet: equipment types without a picture, then the bases.
 * Wikimedia wants to know who asks, so it first asks you for a contact email (unless WIKIMEDIA_CONTACT is set).
 * The address goes only into the requests to Wikimedia; it is not saved anywhere.
 *
 * Run: `npm run new-photos`. A second run fetches only what is still missing.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

let contact = process.env.WIKIMEDIA_CONTACT?.trim() ?? "";
if (!contact) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  while (!/^\S+@\S+\.\S+$|^https?:\/\/\S+$/.test(contact)) {
    contact = (await ask.question("Wikimedia asks for a contact email with each download. Type your email and press Enter: ")).trim();
  }
  ask.close();
}

const run = (script: string, args: string[] = []) =>
  spawnSync(process.execPath, [`scripts/${script}`, ...args], { stdio: "inherit", env: { ...process.env, WIKIMEDIA_CONTACT: contact } }).status === 0;

const articles: Record<string, string | null> = JSON.parse(readFileSync("scripts/photo-articles.json", "utf8"));
const missing = Object.keys(articles).filter((id) => articles[id]?.startsWith("File:") && !existsSync(`public/photos/${id}.jpg`));
const ok = [missing.length === 0 || run("fetch-photos.ts", missing), run("fetch-base-photos.ts")].every(Boolean);
console.log(ok ? "\nDone. Tell Claude that the photos are here." : "\nSome photos did not arrive. Run the same command again.");
