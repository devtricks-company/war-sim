import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/**
 * Building blocks for the detailed models of the 3D view of one piece of equipment. A model is made on a Kit:
 * every piece goes into the pile of its material (painted skin, bare metal, glass, rubber), and each pile
 * becomes one mesh. Measures are metres: `y` runs from the nose back, `x` to the side (both sides are the
 * same unless told otherwise) and `z` up from the middle of the body. On the screen the nose points to +z.
 */
export type Mat = "paint" | "plain" | "metal" | "rubber" | "glass" | "light" | "flame" | "blur";
export type Col = THREE.ColorRepresentation;
/** One cut through a body: where, half its width, how far it goes up and down from its middle, how square it is (2 round, 6 a box), and where its middle is. */
export type Cut = readonly [y: number, w: number, up: number, down: number, n?: number, z?: number, x?: number];
/** One cut through a wing, tail or fin: place out to the side and up, front edge, back edge, thickness. */
export type Rib = readonly [x: number, z: number, front: number, back: number, thick: number];
export type Spot3 = readonly [x: number, y: number, z: number];

export const DARK = 0x1b1e21, BLACK = 0x0c0d0e, STEEL = 0x7b8085, GUNMETAL = 0x3c4044, RUBBER = 0x1a1b1c, WHITE = 0xe4e6e5;
const F = [0, 0.012, 0.05, 0.13, 0.28, 0.48, 0.72, 1], T = [0, 0.33, 0.62, 0.88, 1, 0.88, 0.52, 0.03];

export type Built = Map<Mat, THREE.BufferGeometry>;
/** Where a weapon leaves the model: a tube, a rail, the end of a barrel. Seen from the middle of the model, nose to +z. */
export interface Mouth { kind: "missile" | "gun" | "close"; at: THREE.Vector3; dir: THREE.Vector3 }

export class Kit {
  private piles = new Map<Mat, THREE.BufferGeometry[]>();
  readonly mouths: Mouth[] = [];
  constructor(readonly len = 0) {}
  Z(y: number): number { return this.len / 2 - y; }

  /** Puts a finished piece on its pile, in one colour. For "paint" the colour only shades the paint (white: as it is). */
  add(mat: Mat, g: THREE.BufferGeometry, color: Col = 0xffffff, both = false): this {
    const flat = g.index ? g.toNonIndexed() : g;
    if (!flat.getAttribute("normal")) flat.computeVertexNormals();
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "color"].includes(name)) flat.deleteAttribute(name);
    if (!flat.getAttribute("color")) {
      const c = new THREE.Color(color), n = flat.getAttribute("position").count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      flat.setAttribute("color", new THREE.BufferAttribute(a, 3));
    }
    const pile = this.piles.get(mat) ?? [];
    this.piles.set(mat, pile);
    pile.push(flat);
    if (both) pile.push(mirror(flat));
    return this;
  }
  /** Another model on this one (a missile under a wing), moved and turned. */
  put(b: Built, m: THREE.Matrix4): this {
    for (const [mat, g] of b) this.add(mat, g.clone().applyMatrix4(m));
    return this;
  }
  /** Remembers where weapons leave: points of a part that was put on with `m`, all pointing the way that part points. */
  opens(kind: Mouth["kind"], m: THREE.Matrix4, points: readonly (readonly [number, number, number])[], dir = new THREE.Vector3(0, 0, 1)): this {
    for (const p of points) this.mouths.push({ kind, at: new THREE.Vector3(...p).applyMatrix4(m), dir: dir.clone().transformDirection(m) });
    return this;
  }
  build(): Built {
    const out: Built = new Map();
    for (const [mat, pile] of this.piles) { out.set(mat, mergeGeometries(pile)); pile.forEach((g) => g.dispose()); }
    this.piles.clear();
    return out;
  }

  // ------------------------------------------------------------------ round bodies
  /** A body through its cuts, made smooth between them. */
  hull(mat: Mat, cuts: readonly Cut[], o: { color?: Col; both?: boolean; sides?: number; steps?: number; open?: boolean } = {}): this {
    const rows = smooth(cuts, o.steps ?? 5), sides = o.sides ?? 32, pos: number[] = [], idx: number[] = [];
    for (const r of rows) for (let i = 0; i < sides; i++) { const [x, z] = around(r, (i / sides) * Math.PI * 2); pos.push(x, z, this.Z(r[0])); }
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
    if (!o.open) for (const [ring, flip] of [[0, true], [rows.length - 1, false]] as const) {
      const r = rows[ring]!, at = pos.length / 3;
      pos.push(r[6], r[5], this.Z(r[0]));
      for (let i = 0; i < sides; i++) { const [x, z] = around(r, (i / sides) * Math.PI * 2); pos.push(x, z, this.Z(r[0])); }
      for (let i = 0; i < sides; i++) { const a = at + 1 + i, b = at + 1 + ((i + 1) % sides); idx.push(...(flip ? [at, b, a] : [at, a, b])); }
    }
    return this.add(mat, outward(mesh(pos, idx)), o.color, o.both);
  }
  /** Part of a body's skin, a little above it: windows, a dark nose, a door. Angles in degrees: 0 is the side, 90 the top. */
  patch(mat: Mat, cuts: readonly Cut[], y0: number, y1: number, a0: number, a1: number, o: { color?: Col; both?: boolean; lift?: number; rows?: number; cols?: number; lean?: number } = {}): this {
    const all = smooth(cuts, 8), rows = o.rows ?? 5, cols = o.cols ?? 8, lift = o.lift ?? 0.012, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols, r = rowAt(all, y0 + (y1 - y0) * (j / rows) + (o.lean ?? 0) * u), a = ((a0 + (a1 - a0) * u) * Math.PI) / 180;
      const [x, z] = around(r, a), [cx, cz] = [r[6], r[5]], d = Math.hypot(x - cx, z - cz) || 1;
      pos.push(x + ((x - cx) / d) * lift, z + ((z - cz) / d) * lift, this.Z(r[0]));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1; idx.push(...((y1 - y0) * (a1 - a0) > 0 ? [a, c, b, b, c, c + 1] : [a, b, c, b, c + 1, c])); }
    return this.add(mat, mesh(pos, idx), o.color, o.both);
  }
  /** A body turned on a lathe around a line along the nose: [y, radius] from front to back. */
  turned(mat: Mat, line: readonly (readonly [number, number])[], o: { x?: number; z?: number; color?: Col; both?: boolean; sides?: number; soft?: boolean } = {}): this {
    const g = new THREE.LatheGeometry(line.map(([y, r]) => new THREE.Vector2(Math.max(0.0005, r), y)), o.sides ?? 28);
    // A flame is white hot where it leaves the engine and fades to nothing.
    if (mat === "flame") { const p = g.getAttribute("position"), c = new THREE.Color(o.color ?? 0xffffff), a = line[0]![0], l = line[line.length - 1]![0] - a || 1, out = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const u = (p.getY(i) - a) / l, k = (1 - u) ** 1.7 * 1.5, w = 0.7 * (1 - u) ** 5; out.set([(c.r + (1 - c.r) * w) * k, (c.g + (1 - c.g) * w) * k, (c.b + (1 - c.b) * w) * k], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(out, 3)); }
    g.rotateX(-Math.PI / 2).translate(o.x ?? 0, o.z ?? 0, this.len / 2);
    return this.add(mat, outward(o.soft ? g : crease(g)), o.color, o.both);
  }

  // ------------------------------------------------------------------ wings
  /** A wing, tail or fin through its ribs, with the shape of a real wing: round in front, sharp behind. */
  blade(mat: Mat, ribs: readonly Rib[], o: { color?: Col; both?: boolean; hinge?: readonly (readonly [from: number, to: number, at: number])[] } = {}): this {
    const n = F.length, w = n * 2 - 1, pos: number[] = [], idx: number[] = [];
    ribs.forEach((_, i) => { for (let k = 0; k < w; k++) { const f = k < n ? n - 1 - k : k - n + 1; pos.push(...onBlade(ribs, i, f, k < n - 1 ? -1 : 1, 0, this)); } });
    for (let i = 0; i + 1 < ribs.length; i++) for (let k = 0; k + 1 < w; k++) { const a = i * w + k, b = a + 1, c = a + w; idx.push(a, c, b, b, c, c + 1); }
    for (const [i, flip] of [[0, false], [ribs.length - 1, true]] as const) {
      const at = pos.length / 3;
      for (let k = 0; k < w; k++) { const f = k < n ? n - 1 - k : k - n + 1; pos.push(...onBlade(ribs, i, f, k < n - 1 ? -1 : 1, 0, this)); }
      for (let k = 0; k < n - 1; k++) { const a = at + k, b = at + k + 1, c = at + w - 1 - k, d = at + w - 2 - k; idx.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
    }
    this.add(mat, outward(mesh(pos, idx)), o.color, o.both);
    // Flaps, ailerons and rudders: the gap in front of them, and at both their ends.
    for (const [from, to, at] of o.hinge ?? []) for (const side of [1, -1] as const) {
      const wide = 0.012 + 0.0035 * Math.sqrt(Math.abs(ribs[0]![3] - ribs[0]![2])), strip = (pts: Spot3[], dx: Spot3): void => {
        const p: number[] = [], q: number[] = [];
        pts.forEach((s, i) => { p.push(s[0], s[1], s[2], s[0] + dx[0], s[1] + dx[1], s[2] + dx[2]); if (i) { const a = i * 2 - 2; q.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
        this.add("plain", mesh(p, q), 0x33383c, o.both);
      };
      const line = (u: number, f: number) => between(ribs, u, f, side, 0.008, this), us = Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8);
      strip(us.map((u) => line(u, at)), [0, 0, -wide]);
      for (const u of [from, to]) { const a = line(u, at), b = line(Math.min(1, u + 0.006), at); const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; strip([at, (at + 1) / 2, 1].map((f) => line(u, f)), [((b[0] - a[0]) / d) * wide, ((b[1] - a[1]) / d) * wide, 0]); }
    }
    return this;
  }

  // ------------------------------------------------------------------ boxes, tubes, bars, plates
  /** A box with worn, round edges: size [side, long, high], middle of its floor, and turns in degrees (nose up, to the side, roll). */
  box(mat: Mat, [w, l, h]: Spot3, [x, y, z]: Spot3, o: { color?: Col; both?: boolean; edge?: number; up?: number; turn?: number; roll?: number } = {}): this {
    const e = Math.min(o.edge ?? 0.03, w / 2.1, l / 2.1, h / 2.1), g = e > 0.004 ? new RoundedBoxGeometry(w, h, l, 2, e) : new THREE.BoxGeometry(w, h, l);
    if (o.roll) g.rotateZ((o.roll * Math.PI) / 180);
    if (o.up) g.rotateX((-o.up * Math.PI) / 180);
    if (o.turn) g.rotateY((o.turn * Math.PI) / 180);
    return this.add(mat, g.translate(x, z + h / 2, this.Z(y)), o.color, o.both);
  }
  /** A round bar between two points, thinner at its end if told. */
  bar(mat: Mat, a: Spot3, b: Spot3, r: number, o: { color?: Col; both?: boolean; r2?: number; sides?: number } = {}): this {
    const p = new THREE.Vector3(a[0], a[2], this.Z(a[1])), q = new THREE.Vector3(b[0], b[2], this.Z(b[1])), len = p.distanceTo(q);
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.sides ?? (r > 0.25 ? 28 : r > 0.06 ? 16 : 8));
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
    return this.add(mat, g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), o.color, o.both);
  }
  ball(mat: Mat, [x, y, z]: Spot3, r: number | Spot3, o: { color?: Col; both?: boolean; top?: boolean } = {}): this {
    const s = typeof r === "number" ? [r, r, r] : r, g = o.top ? new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.SphereGeometry(1, 24, 16);
    return this.add(mat, g.scale(s[0]!, s[2]!, s[1]!).translate(x, z, this.Z(y)), o.color, o.both);
  }
  /** A flat outline [x, y] with straight sides from one height to another; its top may be another outline (sloping walls). */
  slab(mat: Mat, foot: readonly (readonly [number, number])[], z0: number, z1: number, o: { color?: Col; both?: boolean; top?: readonly (readonly [number, number])[]; lift?: (x: number, y: number) => number } = {}): this {
    const top = o.top ?? foot, pos: number[] = [], up = o.lift ?? (() => 0);
    const P = (p: readonly [number, number], z: number) => [p[0], z + up(p[0], p[1]), this.Z(p[1])];
    const V = (l: readonly (readonly [number, number])[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), out = THREE.ShapeUtils.area(V(foot)) > 0 === z1 >= z0;
    const tri = (a: number[], b: number[], c: number[], turn: boolean) => pos.push(...a, ...(turn ? c : b), ...(turn ? b : c));
    for (const [ring, z, up_] of [[top, z1, z1 >= z0], [foot, z0, z1 < z0]] as const) for (const t of THREE.ShapeUtils.triangulateShape(V(ring), [])) {
      const [a, b, c] = t.map((i) => ring[i]!) as [readonly [number, number], readonly [number, number], readonly [number, number]];
      tri(P(a, z), P(b, z), P(c, z), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 !== up_);
    }
    for (let i = 0; i < foot.length; i++) {
      const j = (i + 1) % foot.length, a = P(foot[i]!, z0), b = P(foot[j]!, z0), c = P(top[j]!, z1), d = P(top[i]!, z1);
      tri(a, b, c, !out); tri(a, c, d, !out);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return this.add(mat, g, o.color, o.both);
  }
  /** A block with sloping walls: half width and ends at its foot, and how far each wall leans in at the top (side, front, back). */
  block(mat: Mat, w: number, y0: number, y1: number, z0: number, z1: number, o: { color?: Col; x?: number; both?: boolean; in?: readonly [side: number, front: number, back: number]; cut?: number } = {}): this {
    const [s, f, b] = o.in ?? [0, 0, 0], x = o.x ?? 0, c = o.cut ?? 0;
    const ring = (w1: number, a: number, e: number): [number, number][] => c > 0
      ? [[x - w1 + c, a], [x + w1 - c, a], [x + w1, a + c], [x + w1, e - c], [x + w1 - c, e], [x - w1 + c, e], [x - w1, e - c], [x - w1, a + c]]
      : [[x - w1, a], [x + w1, a], [x + w1, e], [x - w1, e]];
    return this.slab(mat, ring(w, y0, y1), z0, z1, { top: ring(w - s, y0 + f, y1 - b), ...(o.color !== undefined ? { color: o.color } : {}), ...(o.both ? { both: true } : {}) });
  }

  quad(mat: Mat, a: Spot3, b: Spot3, c: Spot3, d: Spot3, o: { color?: Col; both?: boolean } = {}): this {
    return this.add(mat, mesh([a, b, c, d].flatMap(([x, y, z]) => [x, z, this.Z(y)]), [0, 1, 2, 0, 2, 3]), o.color, o.both);
  }
  /** A round, flat disc across the direction of flight, or lying flat. */
  disc(mat: Mat, [x, y, z]: Spot3, r: number, o: { color?: Col; both?: boolean; flat?: boolean } = {}): this {
    const g = new THREE.CircleGeometry(r, 40);
    if (o.flat) g.rotateX(-Math.PI / 2);
    return this.add(mat, g.translate(x, z, this.Z(y)), o.color, o.both);
  }

  // ------------------------------------------------------------------ pieces of machines
  /** A wheel with its rim, standing on z = `ground`. `x` is its middle. */
  wheel(x: number, y: number, ground: number, r: number, w: number, o: { both?: boolean; rim?: Col } = {}): this {
    const g = new THREE.LatheGeometry([[0.0, -w / 2], [r * 0.6, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.34], [r, w * 0.34], [r * 0.93, w / 2], [r * 0.6, w / 2], [0, w / 2]].map(([a, b]) => new THREE.Vector2(Math.max(0.0005, a!), b!)), 26).rotateZ(Math.PI / 2);
    this.add("rubber", crease(g).translate(x, ground + r, this.Z(y)), RUBBER, o.both);
    const rim = new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 1.03, 20).rotateZ(Math.PI / 2), hub = new THREE.CylinderGeometry(r * 0.2, r * 0.26, w * 1.24, 12).rotateZ(Math.PI / 2);
    this.add("plain", rim.translate(x, ground + r, this.Z(y)), o.rim ?? 0x8f9498, o.both);
    return this.add("plain", hub.translate(x, ground + r, this.Z(y)), 0x4a4e52, o.both);
  }
  /** The end of a jet engine: a ring of petals, dark inside, with the glow of the fire when it runs. */
  nozzle(x: number, y: number, z: number, r0: number, r1: number, len: number, o: { hot?: boolean; petals?: number; color?: Col } = {}): this {
    const both = x !== 0, n = o.petals ?? 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 0.93) / n) * Math.PI * 2, m = (a + b) / 2, k = 1.012, p = (ang: number, r: number, yy: number) => [x + Math.cos(ang) * r, z + Math.sin(ang) * r, this.Z(yy)];
      const g = mesh([...p(a, r0, y), ...p(m, r0 * k, y), ...p(b, r0, y), ...p(a, r1, y + len), ...p(m, r1 * k, y + len), ...p(b, r1, y + len)], [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]);
      this.add("metal", g, i % 2 ? o.color ?? 0x6d6a66 : new THREE.Color(o.color ?? 0x6d6a66).multiplyScalar(0.82).getHex(), both);
    }
    this.turned("plain", [[y + len * 0.98, r1 * 0.97], [y, r0 * 0.93], [y - len * 0.6, r0 * 0.8], [y - len * 0.62, 0]], { x, z, color: 0x17120f, both });
    if (o.hot) this.turned("light", [[y - len * 0.5, r0 * 0.7], [y - len * 0.5, 0]], { x, z, color: 0xff8a3c, both });
    return this;
  }
  /** An air intake: its lip, a dark duct behind it, and a body that runs back into the aircraft. Cuts from the lip back. */
  scoop(cuts: readonly Cut[], o: { both?: boolean; lip?: number; color?: Col; rake?: number } = {}): this {
    const a = cuts[0]!, lip = o.lip ?? 0.035, inner = (y: number, k: number): Cut => [y, a[1] - lip * k, a[2] - lip * k, a[3] - lip * k, a[4] ?? 2, a[5] ?? 0, a[6] ?? 0];
    const lean = (g: Kit, m: Mat, c: readonly Cut[], color: Col | undefined, steps: number) => { // the lip leans: its top is farther forward
      const sub = new Kit(this.len);
      sub.hull(m, c, { open: true, steps, ...(color !== undefined ? { color } : {}) });
      for (const [mat, geo] of sub.build()) {
        if (o.rake) { const p = geo.getAttribute("position"), z0 = this.Z(a[0]), back = this.Z(cuts[cuts.length - 1]![0]); for (let i = 0; i < p.count; i++) { const f = Math.max(0, Math.min(1, (p.getZ(i) - back) / (z0 - back))); p.setZ(i, p.getZ(i) + (p.getY(i) - (a[5] ?? 0)) * o.rake * f * f); } geo.computeVertexNormals(); }
        g.add(mat, geo, 0xffffff, o.both);
      }
    };
    lean(this, "paint", cuts, o.color, 4);
    lean(this, "paint", [[a[0], a[1], a[2], a[3], a[4] ?? 2, a[5] ?? 0, a[6] ?? 0], inner(a[0] + 0.001, 1)], 0xb9bcbf, 1);
    const deep = Math.min(1.4, (cuts[cuts.length - 1]![0] - a[0]) * 0.3);
    lean(this, "plain", [inner(a[0] + 0.002, 1), inner(a[0] + deep * 0.35, 1.4), inner(a[0] + deep, 3)], 0x0e1012, 2);
    const e = inner(a[0] + deep * 0.86, 2.4);
    return this.hull("plain", [[e[0], e[1], e[2], e[3], e[4] ?? 2, e[5] ?? 0, e[6] ?? 0], [e[0] + 0.02, e[1], e[2], e[3], e[4] ?? 2, e[5] ?? 0, e[6] ?? 0]], { color: BLACK, both: !!o.both, steps: 1 });
  }
}

/** Two bodies of a model side by side, seen from the front: the left one is the right one's mirror image. */
export function mirror(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = g.clone();
  for (const name of ["position", "normal"] as const) { const a = m.getAttribute(name); for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  for (const a of Object.values(m.attributes) as THREE.BufferAttribute[]) { // the other way round, so that the outside stays outside
    const v = a.array;
    for (let i = 0; i + 8 < v.length; i += 9) for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]!; v[i + 3 + k] = v[i + 6 + k]!; v[i + 6 + k] = t; }
  }
  return m;
}
function mesh(pos: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Makes sure that the outside of a body is its outside: shadows and the light underside depend on it. */
function outward(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = from.index ? from.toNonIndexed() : from, p = g.getAttribute("position").array, n = g.getAttribute("normal").array, m = [0, 0, 0];
  for (let i = 0; i < p.length; i++) m[i % 3]! += p[i]! / (p.length / 3);
  let v = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [a, b, c, d, e, f, x, y, z] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => p[i + k]! - m[k % 3]!) as [number, number, number, number, number, number, number, number, number];
    v += a * (e * z - f * y) + b * (f * x - d * z) + c * (d * y - e * x);
  }
  if (v < 0) {
    for (let i = 0; i < n.length; i++) n[i] = -n[i]!;
    for (const q of [p, n]) for (let i = 0; i < q.length; i += 9) for (let k = 3; k < 6; k++) { const t = q[i + k]!; q[i + k] = q[i + k + 3]!; q[i + k + 3] = t; }
  }
  return g;
}
/** Sharp where a turned body bends sharply, round elsewhere: every band gets its own direction along the body. */
function crease(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.toNonIndexed(), p = f.getAttribute("position"), was = f.getAttribute("normal"), n = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    const face = b.cross(c).normalize();
    for (let k = 0; k < 3; k++) { const v = new THREE.Vector3().fromBufferAttribute(was, i + k); const w = face.lengthSq() < 0.5 ? v : v.dot(face) > 0.93 ? v : v.dot(face) < -0.93 ? v.negate() : face; n.set([w.x, w.y, w.z], (i + k) * 3); }
  }
  f.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  return f;
}

type Row = [y: number, w: number, up: number, down: number, n: number, z: number, x: number];
const full = (c: Cut): Row => [c[0], c[1], c[2], c[3], c[4] ?? 2, c[5] ?? 0, c[6] ?? 0];
/** A point of the outline of a cut. */
function around(r: Row, a: number): [number, number] {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / r[4];
  return [r[6] + r[1] * Math.sign(c) * Math.abs(c) ** e, r[5] + (s > 0 ? r[2] : r[3]) * Math.sign(s) * Math.abs(s) ** e];
}
/** Extra cuts between the given ones, along a curve that never swings past them. */
export function smooth(cuts: readonly Cut[], steps: number): Row[] {
  const c = cuts.map(full);
  if (steps <= 1 || c.length < 3) return c;
  const slope = (i: number, k: number): number => { // slope of a value at a cut, 0 at tops and bottoms
    const at = (j: number) => (c[j + 1]![k]! - c[j]![k]!) / Math.max(1e-4, c[j + 1]![0] - c[j]![0]);
    if (i === 0) return at(0);
    if (i === c.length - 1) return at(i - 1);
    const a = at(i - 1), b = at(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const out: Row[] = [];
  for (let i = 0; i + 1 < c.length; i++) {
    const a = c[i]!, b = c[i + 1]!, h = b[0] - a[0], n = h < 0.02 ? 1 : steps;
    for (let s = 0; s < n; s++) {
      // The nose is round, so its first cuts stand close together.
      const t = i === 0 ? (s / n) ** 1.6 : s / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2, 3, 4, 5, 6].map((k) => k === 0 ? a[0] + h * t : i === 0 && k >= 1 && k <= 3 && a[k]! < 0.3 * b[k]! ? a[k]! + (b[k]! - a[k]!) * (0.55 * Math.sqrt(t * (2 - t)) + 0.45 * t)
        : (2 * t3 - 3 * t2 + 1) * a[k]! + (t3 - 2 * t2 + t) * h * slope(i, k) + (3 * t2 - 2 * t3) * b[k]! + (t3 - t2) * h * slope(i + 1, k)) as Row);
    }
  }
  out.push(c[c.length - 1]!);
  return out;
}
export function rowAt(rows: readonly Row[], y: number): Row {
  const j = rows.findIndex((r) => r[0] >= y);
  if (j <= 0) return j === 0 ? rows[0]! : rows[rows.length - 1]!;
  const a = rows[j - 1]!, b = rows[j]!, f = (y - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return a.map((v, i) => v + (b[i]! - v) * f) as Row;
}
/** A point of a wing's skin: which rib, which place between its front and back edge, upper or lower side. */
function onBlade(ribs: readonly Rib[], i: number, f: number, side: 1 | -1, lift: number, k: Kit): Spot3 {
  return skin(ribs, i, i, 0, F[f]!, T[f]!, side, lift, k);
}
function between(ribs: readonly Rib[], u: number, f: number, side: 1 | -1, lift: number, k: Kit): Spot3 {
  const lens = ribs.slice(1).map((r, i) => Math.hypot(r[0] - ribs[i]![0], r[1] - ribs[i]![1])), all = lens.reduce((a, b) => a + b, 0);
  let d = u * all, i = 0;
  while (i < lens.length - 1 && d > lens[i]!) d -= lens[i++]!;
  const j = F.findIndex((x) => x >= f), a = F[Math.max(0, j - 1)]!, t = j <= 0 ? T[0]! : T[j - 1]! + (T[j]! - T[j - 1]!) * ((f - a) / (F[j]! - a));
  return skin(ribs, i, i + 1, Math.min(1, d / Math.max(1e-6, lens[i]!)), f, t, side, lift, k);
}
function skin(ribs: readonly Rib[], i: number, j: number, w: number, f: number, t: number, side: 1 | -1, lift: number, k: Kit): Spot3 {
  const p = ribs[i]!, q = ribs[j]!, m = (n: 0 | 1 | 2 | 3 | 4) => p[n] + (q[n] - p[n]) * w;
  const a = ribs[Math.max(0, i - (i === j ? 1 : 0))]!, b = ribs[Math.min(ribs.length - 1, i === j ? j + 1 : j)]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const h = (m(4) / 2) * t * side + lift * side;
  return [m(0) + (-dz / l) * h, m(1) + (dx / l) * h, k.Z(m(2) + (m(3) - m(2)) * f)];
}
export const at = (x: number, y: number, z: number, len: number, up = 0, turn = 0, roll = 0, size = 1): THREE.Matrix4 => new THREE.Matrix4().compose(
  new THREE.Vector3(x, z, len / 2 - y), new THREE.Quaternion().setFromEuler(new THREE.Euler((-up * Math.PI) / 180, (turn * Math.PI) / 180, (roll * Math.PI) / 180, "YXZ")), new THREE.Vector3(size, size, size));
