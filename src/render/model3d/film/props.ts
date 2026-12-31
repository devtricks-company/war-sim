import type { Look } from "../catalog";
import { landCoat, onSand } from "../coats";
import { at, Kit } from "../kit";
import { truck, tubes } from "../parts";

/**
 * What stands around the equipment in a film: the parts of a base that weapons hit, a ship's helicopter, a round
 * from a gun. Their names start with "@". Buildings are of no real place; they only show which part was hit.
 */
const WALL = 0xb9ad94, ROOF = 0x8f8674, CONCRETE = 0x9d9a91, DARKER = 0x5e5a50, EARTH = 0x8f7d5c, STEEL = 0xc9cdcc, DOOR = 0x5b605c;
type Make = (k: Kit) => void;
interface Prop { len: number; span: number; make: Make }

const windows = (k: Kit, x: number, y0: number, y1: number, z: number, step = 2.6) => { for (let y = y0; y < y1; y += step) k.box("metal", [0.06, 1.3, 1.1], [x, y, z], { color: 0x2a343a, both: true, edge: 0 }); };
const house = (k: Kit, w: number, y0: number, y1: number, h: number, floors: number) => {
  k.box("plain", [w * 2, y1 - y0, h], [0, (y0 + y1) / 2, 0], { color: WALL, edge: 0.05 }).box("plain", [w * 2 + 0.3, y1 - y0 + 0.3, 0.5], [0, (y0 + y1) / 2, h - 0.1], { color: ROOF, edge: 0.04 });
  for (let f = 0; f < floors; f++) { const z = 1.1 + f * (h / floors); windows(k, w + 0.01, y0 + 1.6, y1 - 1, z); for (let x = -w + 1.5; x < w - 1; x += 2.6) k.box("metal", [1.3, 0.06, 1.1], [x, y0 - 0.01, z], { color: 0x2a343a, edge: 0 }); }
  k.box("plain", [1.6, 0.1, 2.3], [w * 0.35, y0 - 0.02, 0], { color: DOOR }).box("plain", [2.2, 2.6, 1.3], [-w * 0.4, (y0 + y1) / 2, h + 0.3], { color: 0xa7aaa8, edge: 0.05 });
};
const mast = (k: Kit, x: number, y: number, z: number, h: number) => { for (const [a, b] of [[0.6, 0.6], [0.6, -0.6], [-0.6, 0.6], [-0.6, -0.6]] as const) k.bar("plain", [x + a, y + b, z], [x + a * 0.2, y + b * 0.2, z + h], 0.06, { color: STEEL, sides: 6 }); for (let i = 1; i < 9; i++) { const f = i / 9, r = 0.6 * (1 - f * 0.8); for (const s of [1, -1]) k.bar("plain", [x - r * s, y - r, z + h * f], [x + r * s, y + r, z + h * (f + 0.08)], 0.035, { color: STEEL, sides: 5 }); } k.bar("plain", [x, y, z + h], [x, y, z + h + 2.4], 0.04, { color: STEEL, sides: 5 }); };
const dish = (k: Kit, x: number, y: number, z: number, r: number) => k.bar("plain", [x, y, z], [x, y, z + r * 1.1], r * 0.14, { color: STEEL }).hull("plain", [[y - r * 0.55, r, r, r, 2, z + r * 1.7, x], [y - r * 0.3, r * 0.86, r * 0.86, r * 0.86, 2, z + r * 1.6, x], [y, r * 0.12, r * 0.12, r * 0.12, 2, z + r * 1.4, x]], { color: 0xe3e5e3 }).ball("plain", [x, y - r * 1.0, z + r * 1.95], r * 0.1, { color: 0x3b4043 });

/** The small missile of a helicopter, like the Hellfire. */
const LIGHT: Prop = { len: 1.63, span: 0.33, make: (k) => { k.turned("plain", [[0, 0.02], [0.12, 0.07], [0.2, 0.089], [1.63, 0.089], [1.63, 0]], { color: 0x4e5348 }); for (const a of [0, 90, 180, 270]) { const x = Math.cos((a * Math.PI) / 180), z = Math.sin((a * Math.PI) / 180); k.blade("plain", [[x * 0.08, z * 0.08, 1.25, 1.6, 0.012], [x * 0.17, z * 0.17, 1.4, 1.6, 0.006]], { color: 0x4e5348 }); } k.turned("flame", [[1.64, 0.05], [1.9, 0.06], [2.6, 0]], { color: 0xffc27a, soft: true }); } };
const PROPS: Readonly<Record<string, Prop>> = {
  // A concrete shelter for one or two aircraft, half open.
  "@shelter": { len: 32, span: 22, make: (k) => {
    k.hull("plain", [[0, 10.5, 7.6, 0.1, 2.3], [32, 10.5, 7.6, 0.1, 2.3]], { color: CONCRETE, sides: 48, steps: 1 }).hull("plain", [[-0.05, 9.0, 6.4, 0.1, 2.3], [-0.02, 9.0, 6.4, 0.1, 2.3]], { color: 0x23221f, sides: 40, steps: 1 });
    for (const x of [-5.2, 5.2]) k.box("plain", [4.6, 0.4, 5.6], [x, -0.6, 0], { color: DOOR, edge: 0.04 }); for (let y = 3; y < 32; y += 4) k.hull("plain", [[y, 10.62, 7.72, 0.1, 2.3], [y + 0.4, 10.62, 7.72, 0.1, 2.3]], { color: 0x8b887f, sides: 48, steps: 1 });
  } },
  "@tanks": { len: 46, span: 34, make: (k) => {
    for (const [x, y, r, h] of [[-9, 10, 7, 8], [9, 10, 7, 8], [-9, 30, 7, 8], [9, 30, 7, 8]] as const) { k.bar("plain", [x, y, 0], [x, y, h], r, { color: 0xd9dad5, sides: 40 }).bar("plain", [x, y, h], [x, y, h + 0.8], r, { r2: r * 0.12, color: 0xc9cac4, sides: 40 }); for (let i = 1; i < 4; i++) k.bar("plain", [x, y, h * i / 4], [x, y, h * i / 4 + 0.12], r + 0.05, { color: 0xb1b3ae, sides: 40 }); k.bar("plain", [x + r, y, 0], [x + r, y, h + 1], 0.05, { color: 0x777b7a, sides: 6 }); }
    for (const x of [-17, 17]) k.box("plain", [0.4, 44, 1.3], [x, 20, 0], { color: CONCRETE }); for (const y of [-2, 42]) k.box("plain", [34, 0.4, 1.3], [0, y, 0], { color: CONCRETE }); k.bar("plain", [0, -4, 0.6], [0, 42, 0.6], 0.22, { color: STEEL }).bar("plain", [-9, 20, 0.6], [9, 20, 0.6], 0.18, { color: STEEL });
  } },
  // Under a mound of earth.
  "@bunker": { len: 34, span: 36, make: (k) => {
    k.slab("plain", [[-18, 0], [18, 0], [18, 34], [-18, 34]], 0, 6.5, { color: EARTH, top: [[-9, 5], [9, 5], [9, 27], [-9, 27]] }).box("plain", [16, 1.2, 6], [0, -0.2, 0], { color: CONCRETE, edge: 0.1 });
    for (const x of [-3.6, 3.6]) k.box("plain", [5.6, 0.2, 4.4], [x, -0.86, 0], { color: DOOR, edge: 0.05 }); for (const x of [-8, 8]) k.box("plain", [0.8, 7, 3.6], [x, -3, 0], { color: CONCRETE, edge: 0.06, turn: x < 0 ? 20 : -20 }); for (const y of [12, 21]) k.bar("plain", [0, y, 6.2], [0, y, 8.2], 0.45, { color: STEEL });
  } },
  "@tunnel": { len: 46, span: 60, make: (k) => {
    k.slab("plain", [[-32, 4], [32, 4], [36, 60], [-36, 60]], 0, 24, { color: EARTH, top: [[-14, 22], [12, 20], [16, 48], [-18, 50]] });
    for (const x of [-15, 0, 15]) k.hull("plain", [[-1, 5.2, 7.4, 0.1, 2.6, 0, x], [12, 5.2, 7.4, 0.1, 2.6, 0, x]], { color: CONCRETE, sides: 36, steps: 1 }).hull("plain", [[-1.06, 4.1, 6.2, 0.1, 2.6, 0, x], [-1.02, 4.1, 6.2, 0.1, 2.6, 0, x]], { color: 0x1c1b19, sides: 32, steps: 1 });
    k.box("plain", [58, 14, 0.12], [0, -8, 0], { color: 0x8a867b, edge: 0 });
  } },
  "@pad": { len: 34, span: 34, make: (k) => { k.bar("plain", [0, 17, 0], [0, 17, 0.35], 16, { color: CONCRETE, sides: 48 }).bar("plain", [0, 17, 0.34], [0, 17, 0.38], 4.4, { color: 0x4b4842, sides: 40 }).box("plain", [6, 26, 0.2], [0, 46, 0], { color: 0x8a867b, edge: 0 }); for (const a of [40, 160, 280]) { const x = Math.cos((a * Math.PI) / 180) * 19, y = 17 + Math.sin((a * Math.PI) / 180) * 19; mast(k, x, y, 0, 15); } } },
  "@hq": { len: 26, span: 30, make: (k) => { house(k, 14, 0, 22, 10.5, 3); mast(k, 9, 12, 10.6, 13); dish(k, -8, 5, 10.8, 1.6); k.box("plain", [8, 12, 4.2], [20, 9, 0], { color: WALL, edge: 0.06 }); } },
  "@comms": { len: 30, span: 30, make: (k) => { house(k, 7, 12, 26, 4.4, 1); mast(k, 9, 6, 0, 30); mast(k, -9, 9, 0, 22); dish(k, -4, 2, 0, 3.4); dish(k, 4, 0, 0, 2.4); } },
  "@hangar": { len: 44, span: 40, make: (k) => { k.box("plain", [38, 40, 9], [0, 21, 0], { color: 0xa9b0ae, edge: 0.1 }).slab("plain", [[-19.6, 0.6], [0, 0.6], [0, 41.4], [-19.6, 41.4]], 9, 9.1, { color: 0x7c8583, lift: (x) => (x + 19.6) * 0.16 }).slab("plain", [[0, 0.6], [19.6, 0.6], [19.6, 41.4], [0, 41.4]], 9, 9.1, { color: 0x7c8583, lift: (x) => (19.6 - x) * 0.16 }); k.box("plain", [22, 0.3, 7.4], [0, 0.95, 0], { color: 0x26282a }); for (const x of [-13.5, 13.5]) k.box("plain", [8, 0.3, 7.4], [x, 0.7, 0], { color: 0x8d9694 }); windows(k, 19.05, 5, 40, 5.6, 4); } },
  // One end of a runway, with its markings.
  "@runway": { len: 420, span: 60, make: (k) => { k.box("plain", [46, 420, 0.1], [0, 210, -0.04], { color: 0x4a4b4a, edge: 0 }).box("plain", [60, 420, 0.06], [0, 210, -0.04], { color: 0x7d7a70, edge: 0 }); for (const x of [4, 8, 12, 16]) k.box("plain", [1.8, 30, 0.03], [x, 24, 0.05], { color: 0xdedfda, both: true, edge: 0 }); for (let y = 60; y < 420; y += 50) k.box("plain", [0.9, 30, 0.03], [0, y + 15, 0.05], { color: 0xdedfda, edge: 0 }); for (const x of [21.5]) k.box("plain", [0.5, 420, 0.03], [x, 210, 0.05], { color: 0xdedfda, both: true, edge: 0 }); } },
  "@dump": { len: 22, span: 22, make: (k) => { const at = [[-7, 3], [-2, 3], [3, 3], [8, 4], [-7, 9], [-2, 10], [4, 10], [-6, 16], [0, 16], [6, 17]] as const; at.forEach(([x, y], i) => { for (let h = 0; h < 1 + (i % 3); h++) k.box("plain", [3.4, 4.4, 1.2], [x, y, h * 1.24], { color: [0x6d6a4a, 0x7c7355, 0x5b6144][(i + h) % 3]!, edge: 0.05, turn: (i * 37) % 9 }); }); for (const x of [-9.5, 10]) k.bar("plain", [x, 20, 0.45], [x + 2.5, 20, 0.45], 0.45, { color: 0x6b3d2b }).bar("plain", [x, 21.2, 0.45], [x + 2.5, 21.2, 0.45], 0.45, { color: 0x4d5a63 }); } },
  "@plant": { len: 50, span: 44, make: (k) => { for (const [x, y, r, h] of [[-12, 10, 1.6, 26], [-6, 14, 1.2, 20], [4, 9, 2.1, 17], [12, 14, 1.3, 30]] as const) { k.bar("plain", [x, y, 0], [x, y, h], r, { color: STEEL, sides: 24 }); for (let z = 4; z < h; z += 4.5) k.bar("plain", [x, y, z], [x, y, z + 0.2], r + 0.9, { color: 0x8d9291, sides: 20 }); } for (let i = 0; i < 6; i++) k.bar("plain", [-16 + i * 6, 24, 0], [-16 + i * 6, 24, 6], 0.16, { color: DARKER }); for (const z of [4.4, 5.2, 6]) k.bar("plain", [-18, 24, z], [18, 24, z], 0.3, { color: STEEL }); for (const x of [-9, 9]) k.bar("plain", [x - 5, 36, 3], [x + 5, 36, 3], 2.6, { color: 0xdfe0dc }); } },
  "@pier": { len: 90, span: 22, make: (k) => { k.box("plain", [18, 90, 3], [0, 45, -1], { color: CONCRETE, edge: 0.1 }); for (let y = 4; y < 90; y += 9) for (const x of [-8, 8]) k.bar("plain", [x, y, -6], [x, y, 1], 0.6, { color: DARKER }); for (let y = 8; y < 86; y += 12) k.bar("plain", [8.3, y, 2], [8.3, y, 2.8], 0.35, { color: 0x2b2d2e, both: true }); k.box("plain", [3, 3, 9], [2, 40, 2], { color: 0xd4a53a }).bar("plain", [2, 40, 11], [2, 16, 21], 0.5, { color: 0xd4a53a }).box("plain", [6, 14, 5], [-4, 66, 2], { color: WALL }); } },
  // A place in the open that its launchers have left: low walls of earth on three sides.
  "@empty": { len: 20, span: 22, make: (k) => { for (const x of [-9, 9]) k.slab("plain", [[x - 2, 0], [x + 2, 0], [x + 2, 20], [x - 2, 20]], 0, 1.7, { color: EARTH, top: [[x - 0.4, 1.2], [x + 0.4, 1.2], [x + 0.4, 18.8], [x - 0.4, 18.8]] }); k.slab("plain", [[-11, 18], [11, 18], [11, 22], [-11, 22]], 0, 1.7, { color: EARTH, top: [[-9.8, 19.6], [9.8, 19.6], [9.8, 20.4], [-9.8, 20.4]] }); for (const x of [-1.1, 1.1]) k.box("plain", [0.5, 26, 0.04], [x, 4, 0], { color: 0x6f5f45, edge: 0 }); } },
  "@truck": { len: 7.4, span: 2.5, make: (k) => { const b = truck(k, { len: 7.4, w: 1.25, r: 0.55, cab: "nose", axles: [1.3, 4.7, 6.0] }); k.box("plain", [2.5, 7.3 - b, 1.9], [0, (b + 7.3) / 2, 1.42], { color: 0x6c6b52, edge: 0.18 }); } },
  "@post": { len: 12, span: 12, make: (k) => { for (const [x, y] of [[-4, 4], [3, 5]] as const) k.slab("plain", [[x - 2.6, y - 3.4], [x + 2.6, y - 3.4], [x + 2.6, y + 3.4], [x - 2.6, y + 3.4]], 0, 2.6, { color: 0x72704f, top: [[x - 0.15, y - 2.8], [x + 0.15, y - 2.8], [x + 0.15, y + 2.8], [x - 0.15, y + 2.8]] }); mast(k, 0, 10, 0, 9); } },
  "@dish": { len: 16, span: 16, make: (k) => { k.box("plain", [6, 5, 3.4], [0, 13, 0], { color: WALL }); dish(k, 0, 7, 0.5, 5.4); } },
  // The round of a tank gun or a howitzer: small and very fast, so it is drawn a little larger.
  "@shell": { len: 0.9, span: 0.2, make: (k) => { k.turned("light", [[0, 0.01], [0.3, 0.07], [0.9, 0.05], [0.9, 0]], { color: 0xffd9a0 }); } },
  "@hellfire": LIGHT, "@missile": LIGHT,
  // The helicopter of a warship, like the Seahawk: it has no figures of its own in the game.
  "@helicopter": { len: 15.4, span: 16.4, make: (k) => {
    const g = 0x9aa3a8; k.hull("plain", [[0, 0.1, 0.1, 0.2, 2.2, -0.35], [0.7, 0.75, 0.45, 0.55, 2.6, -0.2], [1.9, 1.1, 1.05, 0.95, 3, 0], [3.2, 1.15, 1.15, 1.0, 3.4, 0], [6.6, 1.15, 1.15, 1.0, 3.4, 0], [8.4, 0.75, 1.0, 0.6, 2.8, 0.15], [10.2, 0.4, 0.55, 0.4, 2.4, 0.4], [14.4, 0.22, 0.32, 0.26, 2.2, 0.62]], { color: g, sides: 36 });
    k.patch("metal", [[0, 0.1, 0.1, 0.2, 2.2, -0.35], [0.7, 0.75, 0.45, 0.55, 2.6, -0.2], [1.9, 1.1, 1.05, 0.95, 3, 0], [3.2, 1.15, 1.15, 1.0, 3.4, 0]], 0.85, 2.0, 22, 82, { color: 0x1f272c, both: true, lift: 0.02 });
    k.hull("plain", [[3.0, 0.3, 0.2, 0.1, 2.6, 1.25], [3.8, 0.8, 0.5, 0.2, 2.8, 1.35], [6.6, 0.8, 0.5, 0.2, 2.8, 1.35], [8.4, 0.2, 0.2, 0.1, 2.4, 1.1]], { color: 0x8c959a, sides: 28 }).bar("metal", [0, 5.0, 1.8], [0, 5.0, 2.55], 0.17, { color: 0x4d5357 }).bar("plain", [0, 5.0, 2.45], [0, 5.0, 2.65], 0.5, { color: 0x3b4043 });
    for (let i = 0; i < 4; i++) { const a = (i * 90 + 25) * (Math.PI / 180); k.blade("plain", [[Math.cos(a) * 0.5, 2.58, 5.0 - 0.26 + Math.sin(a) * 0.5, 5.0 + 0.27 + Math.sin(a) * 0.5, 0.05], [Math.cos(a) * 8.1, 2.42, 5.0 - 0.26 + Math.sin(a) * 8.1, 5.0 + 0.27 + Math.sin(a) * 8.1, 0.03]], { color: 0x2e3336 }); }
    k.disc("blur", [0, 5.0, 2.52], 8.2, { color: 0x3b4043, flat: true });
    k.blade("plain", [[0, 0.7, 13.2, 14.6, 0.16], [0, 2.7, 14.3, 15.4, 0.08]], { color: g }).blade("plain", [[0.1, 0.75, 13.6, 14.6, 0.12], [2.2, 0.75, 13.8, 14.6, 0.06]], { both: true, color: g }).box("plain", [0.05, 3.2, 0.16], [-0.3, 14.9, 2.5], { color: 0x2e3336, up: 35 }).box("plain", [0.05, 3.2, 0.16], [-0.3, 14.9, 2.5], { color: 0x2e3336, up: 125 });
    for (const x of [1.3]) k.bar("plain", [x, 2.6, -0.8], [x, 2.6, -1.45], 0.07, { both: true, color: 0x6e767a }).wheel(x + 0.05, 2.6, -1.85, 0.33, 0.2, { both: true }); k.bar("plain", [0, 9.9, -0.2], [0, 10.3, -1.45], 0.06, { color: 0x6e767a }).wheel(0, 10.3, -1.5, 0.22, 0.16).box("plain", [0.5, 1.4, 0.1], [1.35, 4.4, -0.1], { both: true, color: 0x8c959a });
    for (const x of [1.75, -1.75]) k.put(tubes({ n: 2, rows: 2, r: 0.09, len: 1.63, gap: 0.24, row: 0.24, rings: 0, open: true }), at(x, 4.4, -0.55, 15.4));
    k.ball("plain", [0, 0.5, -0.75], 0.24, { color: 0x23282b });
  } },
};

/** A prop as a model, or null when this is a real type of the catalogue. */
export function propLook(id: string, country: string): Look | null {
  const p = PROPS[id];
  if (!p) return null;
  const k = new Kit(p.len), air = id === "@helicopter" || id === "@shell" || id === "@hellfire" || id === "@missile";
  p.make(k);
  return { built: k.build(), len: p.len, span: p.span, scene: air ? "sky" : "field", sand: onSand(country), floor: 0, sized: false, coat: landCoat(country), panel: 2, lines: 0, marks: [], mouths: [], parked: [], person: [0, 0, 0] };
}
export const PROP_IDS = Object.keys(PROPS);
