/**
 * Deterministic random numbers. CLAUDE.md rule 3: never Math.random. Every roll is a pure function
 * of the battle's seed and a key that names what is being decided (which drone, which battery,
 * which five-minute tick), so the same war and orders always give the same rolls, however the
 * clock is stepped.
 */

/** 32-bit FNV-1a hash of a string. */
function fnv(s: string, h = 0x811c9dc5): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Final mixing step of splitmix32, so nearby keys give unrelated numbers. */
function mix(x: number): number {
  x = (x + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}

/** A number from 0 (inclusive) to 1 (exclusive) for this seed and key. */
export function roll(seed: number, ...key: (string | number)[]): number {
  return mix(fnv(key.join("|"), mix(seed >>> 0))) / 4294967296;
}
