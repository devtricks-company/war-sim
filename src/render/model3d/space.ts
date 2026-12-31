import { Kit, at, type Col, type Spot3 } from "./kit";
import type { Machine } from "./launchers";
import { GLASS } from "./parts";

/** Satellites. Few photos of military ones exist, so these follow published drawings and sister satellites. The nose (y = 0) looks at the Earth. */
const GOLD = 0xd2a047, SILVER = 0xc9ced2, BLUE = 0x1c2c58, WHITE = 0xe6e8e7;
interface Sat {
  /** Body: length, half width, half depth, sides (0: a box). */
  body: readonly [len: number, w: number, d: number, sides?: number]; foil?: Col;
  /** Solar panels: length of each wing, width, number of parts, place along the body. */
  sun: readonly [reach: number, wide: number, parts: number, at?: number]; fixed?: boolean;
  /** What it looks with. */
  eye: "telescope" | "dish" | "flat" | "infrared" | "listen"; size?: number;
}
function wing(k: Kit, x0: number, y: number, reach: number, wide: number, parts: number, turn: number): void {
  const p = new Kit(0), one = reach / parts, t = Math.min(1, wide / 1.4), cell = Math.min(0.42, one / 3, wide / 3); // small satellites have thin panels
  p.bar("metal", [0, 0, 0], [one * 0.18, 0, 0], 0.05 * t, { color: 0x9aa0a4 });
  for (let i = 0; i < parts; i++) {
    const x = one * (i + 0.6);
    p.box("plain", [one * 0.94, wide, 0.05 * t], [x, 0, -0.025 * t], { color: 0xb9bdbf, edge: 0.01 }).box("metal", [one * 0.9, wide * 0.96, 0.02 * t], [x, 0, 0.022 * t], { color: BLUE, edge: 0 });
    const n = Math.max(3, Math.round(one / cell)), m = Math.max(4, Math.round(wide / cell));
    for (let a = 1; a < n; a++) p.box("plain", [0.016 * t, wide * 0.96, 0.004 * t], [x - one * 0.45 + (one * 0.9 * a) / n, 0, 0.042 * t], { color: 0x8fa2c4, edge: 0 });
    for (let a = 1; a < m; a++) p.box("plain", [one * 0.9, 0.016 * t, 0.004 * t], [x, -wide * 0.48 + (wide * 0.96 * a) / m, 0.042 * t], { color: 0x8fa2c4, edge: 0 });
  }
  // Both wings turn around their long axis, towards the sun.
  p.build().forEach((g, mat) => { for (const s of [1, -1]) k.add(mat, g.clone().rotateX((-turn * Math.PI) / 180).rotateY(s > 0 ? 0 : Math.PI).translate(x0 * s, 0, k.Z(y))); });
}
const small = (k: Kit, at0: Spot3, r: number) => k.turned("plain", [[at0[1], r], [at0[1] + r * 0.3, r * 0.7], [at0[1] + r * 0.45, r * 0.2], [at0[1] + r * 0.45, 0]], { x: at0[0], z: at0[2], color: WHITE, soft: true });
function satellite(o: Sat): Machine {
  const [L, w, d, sides = 0] = o.body, size = o.size ?? 1, k = new Kit(L), foil = o.foil ?? GOLD, front = o.eye === "telescope" ? L * 0.36 : o.eye === "infrared" ? L * 0.3 : 0;
  const lathe = (line: [number, number][], color: Col, mat: "metal" | "plain" = "metal") => k.turned(mat, line, { color, sides: sides || 32 });
  if (sides) { lathe([[front, w * 0.7], [front, w], [L * 0.96, w], [L, w * 0.8], [L, 0]], foil); for (const f of [0.02, 0.32, 0.62, 0.94]) { const y = front + (L * 0.96 - front) * f; lathe([[y, w * 1.01], [y + 0.07, w * 1.01]], SILVER, "plain"); } }
  else { k.box("metal", [w * 2, L - front, d * 2], [0, (L + front) / 2, -d], { color: foil, edge: 0.05 }); for (const [x, z] of [[w * 0.5, d], [-w * 0.45, -d - 0.03]] as const) k.box("plain", [w * 0.7, (L - front) * 0.4, 0.03], [x, front + (L - front) * 0.4, z], { color: 0x2b2f33, edge: 0.01 }); k.box("plain", [0.03, (L - front) * 0.5, d * 1.1], [w + 0.01, front + (L - front) * 0.55, -d * 0.6], { both: true, color: WHITE, edge: 0.01 }); }
  if (o.eye === "telescope") { // a long tube with an open lid, black inside, and the mirror at its end
    const r = Math.min(w, d) * 0.92 * size;
    k.turned("plain", [[0, r], [front * 1.05, r]], { color: 0x2c3034, sides: 40 }).turned("plain", [[0.0, r * 0.95], [front, r * 0.9], [front, 0]], { color: 0x08090a, sides: 40 }).turned("metal", [[front * 0.97, 0], [front * 0.965, r * 0.8]], { color: 0x8fa6b4, sides: 40 }).turned("plain", [[front * 0.35, r * 0.22], [front * 0.45, r * 0.22], [front * 0.45, 0]], { color: 0x1a1c1e });
    for (const f of [0.0, 0.5]) k.turned("plain", [[front * f, r * 1.02], [front * f + 0.06, r * 1.02]], { color: SILVER, sides: 40 });
    const lid = new Kit(0); lid.turned("plain", [[0, 0], [0, r], [0.06, r], [0.06, 0]], { color: 0x3a3f43, sides: 40 }); k.put(lid.build(), at(0, -r * 0.62, r * 1.72, L, 62));
  } else if (o.eye === "dish") { // a net of gold wires, opened like an umbrella
    const r = 3.2 * size, p = new Kit(0), n = 24, z = (q: number) => (q * q * r) / 3.6;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283; for (let j = 0; j < 6; j++) { const q0 = 0.08 + (0.92 * j) / 6, q1 = 0.08 + (0.92 * (j + 1)) / 6, P = (t: number, q: number): Spot3 => [Math.cos(t) * r * q, -z(q), Math.sin(t) * r * q]; p.bar("metal", P(a, q0), P(a, q1), 0.02, { color: GOLD, sides: 5 }).bar("metal", P(a, q1), P(b, q1), 0.012, { color: GOLD, sides: 4 }).quad("blur", P(a, q0), P(b, q0), P(b, q1), P(a, q1), { color: 0xe0b562 }); } }
    for (const t of [0.5, 2.6, 4.7]) p.bar("plain", [Math.cos(t) * r * 0.55, -z(0.55), Math.sin(t) * r * 0.55], [0, -r * 0.95, 0], 0.03, { color: 0x3a3f43 }); p.box("plain", [0.35, 0.4, 0.35], [0, -r * 0.95, -0.17], { color: WHITE }).bar("metal", [0, 0, 0], [0, 0.7, 0], 0.3, { color: SILVER });
    k.put(p.build(), at(0, -0.7, 0, L));
  } else if (o.eye === "flat") { // one long flat radar in several plates along the flight
    const r = 5.4 * size, h = 1.5 * Math.max(0.55, size), n = Math.max(3, Math.round(r / 1.3)); for (let i = 0; i < n; i++) { const x = -r / 2 + (r * (i + 0.5)) / n; k.box("plain", [(r / n) * 0.97, 0.12, h], [x, -0.12, -h / 2], { color: 0xd9dbd6, edge: 0.02 }); for (let a = 0; a < 5; a++) k.box("plain", [(r / n) * 0.9, 0.02, 0.03], [x, -0.19, -h * 0.4 + a * h * 0.2], { color: 0x8c9296, edge: 0 }); }
    k.bar("metal", [r * 0.4, 0, 0], [w * 0.6, L * 0.4, 0], 0.045, { both: true, color: 0x8f9599 });
  } else if (o.eye === "infrared") { // a short telescope that sweeps for the heat of a launch, under a sunshade
    const r = Math.min(w, d) * 0.62; k.turned("plain", [[0, r], [front * 1.05, r * 1.15]], { color: WHITE, sides: 36 }).turned("plain", [[0, r * 0.93], [front * 0.9, r * 0.8], [front * 0.9, 0]], { color: 0x090a0b, sides: 36 }).turned("glass", [[front * 0.2, 0], [front * 0.22, r * 0.9]], { color: GLASS }); k.quad("plain", [-r * 1.3, -front * 0.5, r * 1.5], [r * 1.3, -front * 0.5, r * 1.5], [r * 1.3, front, r * 1.35], [-r * 1.3, front, r * 1.35], { color: 0x35393d });
  } else for (const [x, z, r] of [[w * 0.55, d * 0.4, 0.5], [-w * 0.55, d * 0.4, 0.5], [w * 0.55, -d * 0.5, 0.36], [-w * 0.55, -d * 0.5, 0.36], [0, 0, 0.6]] as const) { small(k, [x, -r * size * 0.45, z], r * size); k.bar("metal", [x, 0, z], [x, -0.7 * size, z], 0.025, { color: 0x55595c }); }
  wing(k, (sides ? w : w) + 0.02, front + (L - front) * (o.sun[3] ?? 0.55), o.sun[0], o.sun[1], o.sun[2], o.fixed ? 90 : 38);
  // Aerials to the ground, star cameras, small thrusters.
  k.bar("metal", [w * 0.4, L, d * 0.3], [w * 0.7, L + w * 0.8, d * 0.6], w * 0.025, { color: 0x8f9599 }); small(k, [w * 0.7, L + w * 0.6, d * 0.6], w * 0.42);
  const c = w * 0.1, top = (sides ? w * 0.9 : d) + c * 0.7;
  for (const x of [1, -1]) { k.turned("plain", [[L * 0.8, c], [L * 0.8 + c * 3, c * 1.4]], { x: x * w * 0.36, z: top, color: 0x17191b }); if (!sides) for (const y of [front + w * 0.25, L - w * 0.25]) k.turned("metal", [[y, w * 0.03], [y + w * 0.1, w * 0.06]], { x: x * (w * 0.88), z: -d - w * 0.02, color: 0x73787b, sides: 12 }); }
  return { kit: k, len: L, span: (w + o.sun[0]) * 2 };
}
const SATS: Record<string, Sat> = {
  "kh-11": { body: [14, 1.55, 1.55, 12], foil: SILVER, sun: [6.5, 2.6, 4, 0.7], eye: "telescope" }, persona: { body: [7.0, 1.35, 1.35, 16], foil: 0xb9b6a8, sun: [6, 2.2, 4, 0.7], eye: "telescope" }, "ofek-optical": { body: [2.3, 0.6, 0.6, 8], sun: [1.9, 1.0, 2], eye: "telescope", size: 0.9 }, "yaogan-optical": { body: [4.6, 1.0, 1.0], sun: [4.2, 1.8, 3], eye: "telescope" }, "igs-optical": { body: [4.8, 0.95, 0.95], sun: [4.6, 1.7, 3], eye: "telescope" }, cartosat: { body: [3.6, 0.85, 0.85, 6], sun: [3.2, 1.5, 2], eye: "telescope" }, cso: { body: [4.2, 1.0, 1.0], sun: [3.6, 1.5, 3], eye: "telescope" }, "formosat-8": { body: [2.4, 0.6, 0.6, 8], sun: [1.8, 1.0, 2], eye: "telescope" }, "tee-01b": { body: [2.8, 0.7, 0.7], sun: [2.2, 1.2, 2], eye: "telescope" }, "prss-1": { body: [2.6, 0.7, 0.7], sun: [2.6, 1.2, 2], eye: "telescope" }, "noor-3": { body: [0.6, 0.12, 0.12], sun: [0.55, 0.22, 1], eye: "telescope" },
  topaz: { body: [5.5, 1.2, 1.2], foil: 0x3b3f42, sun: [5, 2, 3], eye: "dish", size: 1.4 }, "ofek-radar": { body: [2.5, 0.55, 0.55, 6], sun: [1.8, 0.95, 2], eye: "dish", size: 0.5 }, "kondor-fka": { body: [2.9, 0.65, 0.65, 8], sun: [2.6, 1.2, 2], eye: "dish", size: 0.94 }, risat: { body: [2.2, 0.6, 0.6], sun: [2.0, 1.1, 2], eye: "dish", size: 0.56 }, "igs-radar": { body: [4.2, 0.9, 0.9], sun: [4.6, 1.6, 3], eye: "flat", size: 1.4 }, "yaogan-radar": { body: [4.6, 1.0, 1.0], sun: [5, 1.8, 3], eye: "flat", size: 1.6 }, sarah: { body: [3.8, 0.9, 0.8, 6], sun: [2.6, 1.3, 2], eye: "flat", size: 0.95 }, iceye: { body: [0.9, 0.4, 0.3], foil: 0x34383b, sun: [0.9, 0.5, 1], eye: "flat", size: 0.6 },
  sbirs: { body: [5.2, 1.3, 1.2], sun: [6.2, 2.3, 4], eye: "infrared" }, "tundra-eks": { body: [5.0, 1.2, 1.2], foil: 0xb9b6a8, sun: [5.6, 2.2, 3], eye: "infrared" }, huoyan: { body: [5.0, 1.2, 1.2], sun: [6, 2.2, 4], eye: "infrared" }, emisat: { body: [1.6, 0.55, 0.55], sun: [1.8, 1.0, 2], eye: "listen", size: 0.7 },
};
export const SATELLITES: Readonly<Record<string, () => Machine>> = Object.fromEntries(Object.entries(SATS).map(([id, o]) => [id, () => satellite(o)]));
