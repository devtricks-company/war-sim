import { ISO3_TO_NUMERIC, ScenarioSchema, tidy, type Scenario } from "../data";

/**
 * Links that hold a whole scenario (step 13). No server is needed: everything is in the link itself, packed
 * small. A link comes from anybody, so what is read from it passes the schema first, and unpacking stops at a limit.
 */
const MAX_BYTES = 200_000;
const NUMERIC_TO_ISO3: ReadonlyMap<string, string> = new Map(Object.entries(ISO3_TO_NUMERIC).map(([iso, id]) => [id, iso]));
export const tidied = (s: Scenario): Scenario => tidy(s, (id) => NUMERIC_TO_ISO3.get(id));

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromBase64Url(code: string): Uint8Array<ArrayBuffer> {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

/** Runs bytes through a (de)compression stream, and gives up when too much comes out. */
export async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, most = MAX_BYTES): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { await reader.cancel(); throw new Error("too large"); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** The scenario as a code for a link: "z" and packed text, or "j" and plain text in a browser that cannot pack. */
export async function scenarioCode(s: Scenario): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(tidied(s)));
  if (typeof CompressionStream === "undefined") return `j${toBase64Url(bytes)}`;
  return `z${toBase64Url(await through(bytes, new CompressionStream("deflate-raw")))}`;
}

/** Reads a scenario from its code, or null when it is not one. */
export async function readScenario(code: string): Promise<Scenario | null> {
  try {
    const bytes = fromBase64Url(code.slice(1));
    const text = code[0] === "z" ? await through(bytes, new DecompressionStream("deflate-raw")) : code[0] === "j" && bytes.length <= MAX_BYTES ? bytes : null;
    if (!text) return null;
    const r = ScenarioSchema.safeParse(JSON.parse(new TextDecoder().decode(text)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export type SharedKind = "scenario" | "war";
/** The link that opens a scenario or a war in this game, wherever it is hosted. */
export const linkTo = (kind: SharedKind, code: string): string => `${location.origin}${location.pathname}#${kind}=${code}`;

/** The game runs on somebody's own computer or inside another page: its links do not open for others. */
export function linksStayHere(): boolean {
  if (/^(localhost|127\.|\[::1\]|$)/.test(location.hostname)) return true;
  try { return window.top !== window.self; } catch { return true; }
}

/** What somebody pasted: a whole link of either kind, its last part, or the bare code of a scenario. */
export function codeIn(text: string): { kind: SharedKind; code: string } | null {
  const m = /#?(scenario|war)=([A-Za-z0-9_-]+)/.exec(text);
  if (m) return { kind: m[1] as SharedKind, code: m[2]! };
  const bare = text.trim();
  return /^[zj][A-Za-z0-9_-]{20,}$/.test(bare) ? { kind: "scenario", code: bare } : null;
}
