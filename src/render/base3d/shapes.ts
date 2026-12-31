import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Small building blocks for the models of the 3D view. A model is one geometry with its colours in the
 * corners, so a whole flight line or missile battery can be drawn in one go (instancing).
 * Models stand on y = 0 and look along +z; their right side is -x. Units: metres.
 */
export type V3 = readonly [number, number, number];

/** One colour over a whole piece, and only the attributes every piece has. Flat pieces get one direction per face, round ones are smooth. */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, smooth = false): THREE.BufferGeometry {
  let out = g;
  if (smooth) out.computeVertexNormals();
  out = out.index ? out.toNonIndexed() : out;
  if (!smooth) out.computeVertexNormals();
  for (const name of Object.keys(out.attributes)) if (name !== "position" && name !== "normal") out.deleteAttribute(name);
  const c = new THREE.Color(color), n = out.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  out.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return out;
}
export function merge(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts as THREE.BufferGeometry[]);
  for (const p of parts) p.dispose();
  return g;
}
export const move = (g: THREE.BufferGeometry, [x, y, z]: V3): THREE.BufferGeometry => g.translate(x, y, z);

/** A box: size, middle of its floor, colour, and a turn that lifts its front (degrees). */
export function box([w, h, l]: V3, [x, y, z]: V3, color: THREE.ColorRepresentation, liftDeg = 0, turnDeg = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, l);
  if (liftDeg) g.rotateX((-liftDeg * Math.PI) / 180);
  if (turnDeg) g.rotateY((turnDeg * Math.PI) / 180);
  return paint(g.translate(x, y + h / 2, z), color);
}
/** A tube along an axis, by its middle. */
export function tube(r: number, len: number, [x, y, z]: V3, color: THREE.ColorRepresentation, axis: "x" | "y" | "z" = "z", liftDeg = 0, r2 = r, sides = 10): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r2, r, len, sides); // r2 is the far (front, top) end
  if (axis === "z") g.rotateX(Math.PI / 2);
  if (axis === "x") g.rotateZ(Math.PI / 2);
  if (liftDeg) g.rotateX((-liftDeg * Math.PI) / 180);
  return paint(g.translate(x, y, z), color, sides > 6);
}

/** One cut through a round body: where it is along z, half its width and height, and how high its middle is. */
export interface Cut { z: number; w: number; h: number; y?: number; x?: number }
/** A round body through its cuts, front to back. */
export function loft(cuts: readonly Cut[], color: THREE.ColorRepresentation, sides = 12): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const c of cuts) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    pos.push((c.x ?? 0) + Math.cos(a) * Math.max(c.w, 0.004), (c.y ?? 0) + Math.sin(a) * Math.max(c.h, 0.004), c.z);
  }
  for (let j = 0; j + 1 < cuts.length; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + ((i + 1) % sides), c = a + sides, d = b + sides;
    idx.push(a, b, c, b, d, c);
  }
  for (const [ring, flip] of [[0, true], [cuts.length - 1, false]] as const) {
    const c = cuts[ring]!, at = pos.length / 3;
    pos.push(c.x ?? 0, c.y ?? 0, c.z);
    for (let i = 0; i < sides; i++) { const a = ring * sides + i, b = ring * sides + ((i + 1) % sides); idx.push(...(flip ? [at, b, a] : [at, a, b])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return paint(g, color, true);
}

/** A flat plate from an outline in the ground plane [x, z], between two heights. `foot`: the outline of its underside, when that differs. */
export function plate(top: readonly (readonly [number, number])[], y0: number, y1: number, color: THREE.ColorRepresentation, foot = top): THREE.BufferGeometry {
  const n = top.length, pos: number[] = [];
  const shape = top.map(([x, z]) => new THREE.Vector2(x, z));
  const up = THREE.ShapeUtils.area(shape) < 0; // seen from above, x to the right and z towards the viewer
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, []) as [number, number, number][]) {
    const f = (ps: typeof top, y: number, order: number[]) => { for (const i of order) pos.push(ps[i]![0], y, ps[i]![1]); };
    f(top, y1, up ? [a, b, c] : [a, c, b]);
    f(foot, y0, up ? [a, c, b] : [a, b, c]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [ax, az] = top[i]!, [bx, bz] = top[j]!, [cx, cz] = foot[i]!, [dx, dz] = foot[j]!;
    const q = [[cx, y0, cz], [dx, y0, dz], [bx, y1, bz], [cx, y0, cz], [bx, y1, bz], [ax, y1, az]];
    for (const p of up ? q : [q[0]!, q[2]!, q[1]!, q[3]!, q[5]!, q[4]!]) pos.push(...p);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return paint(g, color);
}
/** An upright fin: root chord on the body, a shorter tip higher up and farther back. */
export function upright(x: number, y: number, zFront: number, zBack: number, height: number, color: THREE.ColorRepresentation, lean = 0, sweep = 0.55, thick = 0.12): THREE.BufferGeometry {
  const tip = zFront + (zBack - zFront) * sweep, back = zBack - Math.abs(zBack - zFront) * 0.02;
  const side = (o: number): V3[] => [[x + o, y, zFront], [x + o, y, zBack], [x + o * 0.4 + lean, y + height, back], [x + o * 0.4 + lean, y + height, tip]];
  const a = side(thick), b = side(-thick), pos: number[] = [];
  const quad = (p: V3, q: V3, r: V3, s: V3) => { for (const v of [p, q, r, p, r, s]) pos.push(...v); };
  quad(a[0]!, a[1]!, a[2]!, a[3]!); quad(b[3]!, b[2]!, b[1]!, b[0]!);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(b[i]!, b[j]!, a[j]!, a[i]!); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return paint(g, color);
}
