/**
 * Packs plain data as text and keeps what is shared. A saved war holds the world at every game hour, and most of
 * one hour is the very same object as in the hour before. Plain JSON would write it out again each time (150 MB for
 * a war of seven days); here every shared object is written once and pointed at, and is shared again after reading.
 */
type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
const REF = "$ref", NUM = "$num";

export function packText(root: unknown): string {
  const seen = new Set<object>(), shared = new Map<object, number>();
  const look = (x: unknown): void => {
    if (typeof x !== "object" || x === null) return;
    if (seen.has(x)) { shared.set(x, -1); return; }
    seen.add(x);
    for (const y of Array.isArray(x) ? x : Object.values(x)) look(y);
  };
  look(root);
  const table: Json[] = [];
  const write = (x: unknown): Json => {
    if (typeof x === "number") return Number.isFinite(x) ? x : { [NUM]: String(x) };
    if (typeof x !== "object" || x === null) return (x ?? null) as Json;
    const at = shared.get(x);
    if (at !== undefined && at >= 0) return { [REF]: at };
    const out: Json = Array.isArray(x) ? x.map(write) : Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).map(([k, y]) => [k, write(y)]));
    if (at === undefined) return out;
    shared.set(x, table.length);
    table.push(out);
    return { [REF]: table.length - 1 };
  };
  const main = write(root); // fills the table first: what is in it only points at places before its own
  return JSON.stringify({ table, root: main });
}

/** Reads it back. Throws when the text is not a pack. */
export function unpackText(text: string): unknown {
  const p = JSON.parse(text) as { table: Json[]; root: Json };
  if (!p || !Array.isArray(p.table) || !("root" in p)) throw new Error("not a pack");
  const done: unknown[] = [];
  const read = (x: Json): unknown => {
    if (typeof x !== "object" || x === null) return x;
    if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = read(x[i]!) as Json; return x; }
    const ref = x[REF], num = x[NUM];
    if (typeof ref === "number") { if (!(ref in done)) throw new Error("bad pointer"); return done[ref]; }
    if (typeof num === "string") return Number(num);
    for (const k of Object.keys(x)) x[k] = read(x[k]!) as Json;
    return x;
  };
  for (const x of p.table) done.push(read(x));
  return read(p.root);
}
