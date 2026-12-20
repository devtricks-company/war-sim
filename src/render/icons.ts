import { EQUIPMENT_BY_ID } from "../data";

/**
 * Top-down silhouettes for the map, drawn for this game (not copied from any icon set). Each shape
 * is the right half of the outline, nose up, in a 64 x 64 box; it is mirrored to make the whole
 * plane or ship. Close enough to tell an F-35 from an F-15 or a B-2, not exact drawings.
 */
type Pt = readonly [number, number];
interface Shape { half: readonly Pt[]; extra?: string }

const S: Record<string, Shape> = {
  // Fighters
  f35: { half: [[0, 4], [3, 10], [4, 20], [6, 25], [23, 37], [23, 41], [7, 42], [9, 47], [17, 53], [17, 57], [7, 56], [4, 59], [0, 59]] },
  f22: { half: [[0, 2], [3, 10], [5, 20], [7, 23], [27, 40], [27, 44], [9, 45], [20, 54], [20, 58], [8, 58], [4, 61], [0, 61]] },
  f15: { half: [[0, 2], [2, 10], [4, 17], [8, 19], [8, 24], [27, 37], [27, 42], [9, 44], [21, 54], [21, 58], [9, 58], [6, 62], [0, 62]] },
  f16: { half: [[0, 2], [2, 12], [3, 22], [6, 27], [20, 39], [21, 44], [7, 44], [6, 47], [15, 53], [15, 56], [5, 56], [3, 61], [0, 61]] },
  f18: { half: [[0, 2], [2, 12], [4, 20], [8, 27], [25, 37], [25, 42], [9, 44], [9, 47], [18, 53], [18, 57], [8, 57], [5, 60], [0, 60]] },
  canard: { half: [[0, 2], [2, 10], [3, 15], [10, 19], [10, 21], [3, 22], [4, 30], [26, 51], [26, 55], [5, 55], [3, 59], [0, 59]] },
  delta: { half: [[0, 2], [2, 12], [4, 24], [26, 52], [26, 55], [4, 55], [3, 59], [0, 59]] },
  swing: { half: [[0, 2], [2, 10], [5, 20], [8, 24], [27, 33], [27, 37], [9, 36], [9, 45], [20, 54], [20, 58], [7, 58], [4, 61], [0, 61]] },
  mig29: { half: [[0, 2], [2, 10], [4, 18], [8, 22], [25, 37], [25, 41], [9, 43], [20, 53], [20, 57], [8, 57], [6, 61], [0, 61]] },
  f4: { half: [[0, 2], [2, 10], [5, 20], [7, 26], [22, 37], [27, 40], [26, 43], [8, 43], [8, 47], [18, 52], [19, 56], [6, 56], [4, 60], [0, 60]] },
  su25: { half: [[0, 4], [2, 12], [4, 22], [28, 29], [28, 34], [5, 36], [4, 48], [14, 52], [14, 55], [4, 55], [2, 59], [0, 59]] },
  // Bombers
  b2: { half: [[0, 18], [32, 38], [31, 42], [24, 41], [17, 46], [11, 41], [5, 46], [0, 43]] },
  b52: { half: [[0, 2], [2, 7], [2, 25], [31, 43], [31, 46], [3, 37], [3, 52], [12, 57], [12, 60], [2, 60], [0, 62]] },
  b1: { half: [[0, 1], [3, 11], [4, 22], [8, 26], [28, 44], [28, 47], [6, 41], [5, 54], [14, 59], [14, 62], [0, 62]] },
  // Big aircraft
  airliner: { half: [[0, 2], [3, 6], [3, 25], [30, 40], [30, 42], [3, 36], [3, 53], [12, 59], [12, 61], [2, 61], [0, 63]] },
  cargo: { half: [[0, 3], [4, 7], [5, 22], [31, 36], [31, 40], [5, 34], [5, 52], [3, 56], [13, 57], [13, 60], [0, 60]] },
  awacs: { half: [[0, 2], [3, 6], [3, 25], [30, 40], [30, 42], [3, 36], [3, 53], [12, 59], [12, 61], [2, 61], [0, 63]], extra: `<ellipse cx="32" cy="34" rx="9" ry="9" fill="currentColor" stroke="#0008" stroke-width="1.5"/>` },
  e2: { half: [[0, 6], [3, 10], [3, 23], [30, 25], [30, 28], [3, 29], [3, 45], [11, 47], [11, 51], [0, 51]], extra: `<ellipse cx="32" cy="29" rx="8" ry="8" fill="currentColor" stroke="#0008" stroke-width="1.5"/>` },
  u2: { half: [[0, 8], [2, 14], [2, 25], [31, 27], [31, 29], [2, 31], [2, 50], [10, 52], [10, 55], [0, 56]] },
  // Drones and missiles
  mq9: { half: [[0, 14], [2, 17], [3, 25], [30, 27], [30, 29], [3, 31], [2, 44], [11, 51], [11, 53], [1, 49], [0, 49]] },
  rq4: { half: [[0, 10], [4, 16], [4, 26], [31, 29], [31, 31], [4, 33], [3, 46], [12, 53], [12, 55], [2, 51], [0, 51]] },
  shahed: { half: [[0, 6], [3, 14], [24, 46], [24, 51], [4, 49], [0, 49]] },
  ballistic: { half: [[0, 0], [3, 8], [4, 14], [4, 50], [9, 58], [9, 62], [0, 62]] },
  cruise: { half: [[0, 2], [2, 6], [2, 28], [12, 33], [12, 35], [2, 35], [2, 54], [7, 59], [7, 62], [0, 62]] },
  // Ships (hulls)
  carrier: { half: [[0, 0], [9, 6], [13, 14], [14, 30], [16, 34], [16, 46], [13, 58], [11, 64], [0, 64]], extra: `<path d="M14 6 L26 30 L22 34 L14 24 Z" fill="currentColor" stroke="#0008" stroke-width="1"/><rect x="34" y="34" width="4" height="12" fill="#0006"/>` },
  amphib: { half: [[0, 1], [8, 6], [12, 14], [13, 56], [11, 64], [0, 64]], extra: `<rect x="40" y="26" width="4" height="12" fill="#0006"/>` },
  destroyer: { half: [[0, 0], [4, 10], [6, 22], [6, 54], [5, 64], [0, 64]], extra: `<rect x="29" y="26" width="6" height="10" fill="#0006"/>` },
  frigate: { half: [[0, 6], [4, 14], [5, 24], [5, 54], [4, 60], [0, 60]], extra: `<rect x="29" y="28" width="6" height="8" fill="#0006"/>` },
  boat: { half: [[0, 14], [4, 22], [5, 30], [5, 50], [0, 50]] },
};

/** Ground things, drawn directly (not mirrored). */
const RAW: Record<string, string> = {
  // Missile launcher truck: cab, chassis and the missile along it.
  tel: `<rect x="22" y="6" width="20" height="10" rx="2"/><rect x="22" y="18" width="20" height="40" rx="2"/><rect x="29" y="14" width="6" height="46" rx="3" fill="#0007"/>`,
  // Air defence launcher: a box of tubes on a truck.
  sam: `<rect x="20" y="6" width="24" height="10" rx="2"/><rect x="18" y="20" width="28" height="36" rx="2"/><circle cx="26" cy="29" r="3" fill="#0007"/><circle cx="38" cy="29" r="3" fill="#0007"/><circle cx="26" cy="41" r="3" fill="#0007"/><circle cx="38" cy="41" r="3" fill="#0007"/>`,
  // Radar: a flat antenna face on a trailer.
  radar: `<rect x="22" y="24" width="20" height="32" rx="2"/><path d="M10 10 L54 10 L50 20 L14 20 Z"/>`,
  // Satellite: body and two solar wings.
  sat: `<rect x="26" y="24" width="12" height="16" rx="2"/><rect x="4" y="28" width="20" height="8"/><rect x="40" y="28" width="20" height="8"/>`,
};

/** Which silhouette each catalogue entry uses. Anything missing falls back by kind and role. */
const BY_ID: Readonly<Record<string, string>> = {
  "f-35a": "f35", "f-35b": "f35", "f-35c": "f35", "f-22a": "f22",
  "f-15e": "f15", "f-15c": "f15", "f-16": "f16", "fa-18ef": "f18", "fa-18cd": "f18", "ea-18g": "f18",
  rafale: "canard", typhoon: "canard", "mirage-2000-9": "delta",
  "tornado-ids": "swing", "f-14a": "swing", "su-24mk": "swing", "mig-29": "mig29", "f-4e": "f4", "su-25": "su25",
  "b-2a": "b2", "b-52h": "b52", "b-1b": "b1",
  "kc-135r": "airliner", "kc-46a": "airliner", "a330-mrtt": "airliner", "rc-135": "airliner", "globaleye": "airliner", "g550-eitam": "airliner",
  "e-3": "awacs", "c-17a": "cargo", "c-5m": "cargo", "e-2d": "e2", "u-2s": "u2",
  "mq-9a": "mq9", "rq-4b": "rq4", "heron-tp": "mq9", "hermes-900": "mq9", "wing-loong-2": "mq9", "shahed-129": "mq9", "mohajer-6": "mq9",
  "shahed-136": "shahed", "shahed-238": "shahed", "samad-3": "mq9",
  nimitz: "carrier", ford: "carrier", "america-lha": "amphib", "wasp-lhd": "amphib", "san-antonio-lpd": "amphib",
};

function keyFor(id: string): string {
  if (id === "__ballistic") return "ballistic";
  const k = BY_ID[id];
  if (k) return k;
  const e = EQUIPMENT_BY_ID.get(id);
  if (!e) return "f16";
  switch (e.kind) {
    case "aircraft": return e.role === "bomber" ? "b52" : e.role === "tanker" || e.role === "awacs" || e.role === "sigint" || e.role === "maritime" || e.role === "isr" ? "airliner" : "f16";
    case "drone": return e.role === "one-way-attack" ? "shahed" : "mq9";
    case "missile": return e.threat === "cruise" || e.launch === "air" ? "cruise" : "tel";
    case "air-defence": return "sam";
    case "radar": return "radar";
    case "satellite": return "sat";
    case "ship": return e.role === "carrier" ? "carrier" : e.role === "amphibious" ? "amphib" : e.role === "destroyer" || e.role === "cruiser" ? "destroyer" : e.role === "frigate" || e.role === "corvette" ? "frigate" : "boat";
  }
}

const pathOf = (half: readonly Pt[]): string => {
  const right = half.map(([x, y]) => `${32 + x} ${y}`);
  const left = [...half].reverse().map(([x, y]) => `${32 - x} ${y}`);
  return `M${[...right, ...left].join(" L")} Z`;
};

const cache = new Map<string, string>();

/** The silhouette of a catalogue entry as SVG markup, coloured with the CSS `color`. Nose points up. */
export function equipmentIcon(id: string): string {
  const key = keyFor(id);
  let svg = cache.get(key);
  if (!svg) {
    const shape = S[key];
    const body = shape
      ? `<path d="${pathOf(shape.half)}" fill="currentColor" stroke="#000a" stroke-width="1.5" stroke-linejoin="round"/>${shape.extra ?? ""}`
      : `<g fill="currentColor" stroke="#000a" stroke-width="1.5">${RAW[key] ?? RAW["tel"]}</g>`;
    svg = `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
    cache.set(key, svg);
  }
  return svg;
}

/** The silhouette for something in flight: a ballistic missile instead of its launcher truck. */
export function flightIcon(id: string): string {
  return keyFor(id) === "tel" ? equipmentIcon("__ballistic") : equipmentIcon(id);
}

/** Whether the silhouette has a nose to point along its course (aircraft, missiles and ships do; trucks and satellites don't need to). */
export function iconTurns(id: string): boolean {
  return !["tel", "sam", "radar", "sat"].includes(keyFor(id));
}

/** Most silhouettes drawn for one flight or move; bigger groups show this many. */
export const MAX_FORMATION = 24;
const formationCache = new Map<string, string>();

/** Where the i-th member (1 = first behind the lead) sits, in pixels from the lead, with the group pointing up. */
function formationSpot(i: number, n: number, kind: "aircraft" | "missile"): [number, number] {
  if (kind === "missile") return [(i % 2 ? -1 : 1) * 8, Math.ceil(i / 2) * 14]; // a stream, two abreast
  if (n <= 9) { const row = Math.ceil(i / 2); return [(i % 2 ? -1 : 1) * row * 11, row * 12]; } // a V
  const j = i - 1;
  return [((j % 4) - 1.5) * 13, (Math.floor(j / 4) + 1) * 13]; // larger groups: rows of four behind the lead
}

/**
 * One silhouette for each aircraft, missile or drone: the lead in the middle and the rest in formation behind it.
 * Drawn pointing up; turning the element turns the whole group. One of anything is just its silhouette.
 */
export function formationIcon(svg: string, count: number, kind: "aircraft" | "missile"): string {
  const n = Math.max(1, Math.min(MAX_FORMATION, Math.round(count)));
  if (n === 1) return svg;
  const k = `${kind}|${n}|${svg}`;
  const hit = formationCache.get(k);
  if (hit) return hit;
  const size = kind === "missile" ? 13 : 16;
  const parts = [svg];
  for (let i = 1; i < n; i++) {
    const [dx, dy] = formationSpot(i, n, kind);
    parts.push(`<span class="wing" style="width:${size}px;height:${size}px;left:calc(50% + ${dx - size / 2}px);top:calc(50% + ${dy - size / 2}px)">${svg}</span>`);
  }
  const html = `<span class="formation">${parts.join("")}</span>`;
  formationCache.set(k, html);
  return html;
}
