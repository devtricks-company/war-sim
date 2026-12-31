import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EQUIPMENT_BY_ID } from "../../data";
import { noise3 } from "../look/pictures";
import { noShade, SHADE_GLSL, type Shade } from "../look/shade";
import { Crowd, NEVER, noScorch, SCORCH_GLSL, SCORCHES, type CrowdKind, type Scorch, type Stand } from "./crowd";
import { landCoat } from "../model3d/coats";
import { grainTexture } from "./grain";
import type { Land } from "./land";
import { deckSpots, deckTop } from "./decks";
import { extraModel, isShipModel, modelFor, type Model, type Paint } from "./models";
import { seeded, type Puff, type Rnd, fire } from "./fx";
import { box, loft, merge, tube, type V3 } from "./shapes";

/**
 * Everything that stands on the ground at a base: the real runways, taxiways, piers and buildings from the
 * map, the parts of a base that the damage report names (weapon stores, fuel, launch pads, radars), and what
 * the player knows to be there. Real places of single stores and launchers are not known to the game, so
 * those stand in free spots near the middle.
 */
export interface PlaceSpec {
  lat: number; lon: number;
  /** Kind of base, "group" for a launcher group or battery in the open, or "field" where nothing stands. */
  kind: string;
  atSea: boolean;
  /** Colour of vehicles and launchers, and of aircraft. */
  coat: Paint; air: Paint;
  /** Whose it is, for the colours and marks of the detailed models. */
  country?: string;
  /** What stands there, as far as the player knows. Aircraft that are flying are not in it. */
  units: readonly { equipment: string; count: number }[];
  seed: number;
}
export interface Spot { x: number; y: number; z: number; r: number }
export interface Launcher { x: number; y: number; z: number; /** Degrees above the ground it fires at. */ lift: number; /** Where it points, radians from +z towards +x. */ turn: number }
export interface Battery { equipment: string; at: Spot; launchers: Launcher[] }
export interface Hit { t: number; x: number; y: number; z: number; size: number }
export interface Place {
  group: THREE.Group;
  parts: ReadonlyMap<string, Spot[]>;
  batteries: Battery[];
  /** Ships by type: middle and heading. */
  ships: { equipment: string; at: Spot; turn: number }[];
  /** Aircraft, launchers, vehicles and ships by type, with the soft shade each type still has to get (../look/shade.ts) and the height of the ground on its shape. */
  crowds: readonly { crowd: Crowd; shade: Shade; floor: number }[];
  /** Where ships are burnt. */
  scorch: Scorch;
  /** Middle and direction of the longest runway, if it has one. */
  runway: { x: number; z: number; turn: number; length: number } | null;
  /** What always smokes or burns there (the flame of an oil plant). */
  always: Puff[];
  /** What stands high enough to block the view: middle, half its width and its height. */
  tall: readonly { x: number; z: number; r: number; h: number }[];
  /** Middle of the life on the base. */
  heart: readonly [number, number];
  /** Marks what is hit when: it turns black and falls in at that moment of the clip. */
  setHits(hits: readonly Hit[]): void;
  time: { value: number };
  /** How the water flows past, m/s (ships at sea are under way). */
  flow: THREE.Vector2;
  dispose(): void;
}

const HALF = 2600, CELL = 20, N = (HALF * 2) / CELL;
type P2 = readonly [number, number];

/** Which ground is still free, in squares of 20 m. */
class Free {
  private taken = new Uint8Array(N * N);
  constructor(private wet: (x: number, z: number) => boolean) {}
  private i(x: number, z: number) { const a = Math.floor((x + HALF) / CELL), b = Math.floor((z + HALF) / CELL); return a < 0 || b < 0 || a >= N || b >= N ? -1 : b * N + a; }
  disc(x: number, z: number, r: number) { for (let a = -r; a <= r + 1; a += CELL / 2) for (let b = -r; b <= r + 1; b += CELL / 2) if (a * a + b * b <= (r + 5) ** 2) { const i = this.i(x + a, z + b); if (i >= 0) this.taken[i] = 1; } }
  line(a: P2, b: P2, w: number) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 15)); for (let i = 0; i <= n; i++) this.disc(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, w / 2); }
  area(pts: readonly P2[]) {
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]));
    for (let x = x0; x <= x1; x += CELL / 2) for (let z = z0; z <= z1; z += CELL / 2) if (inside(pts, x, z)) { const i = this.i(x, z); if (i >= 0) this.taken[i] = 1; }
  }
  free(x: number, z: number, r: number): boolean {
    for (let a = -r; a <= r; a += CELL * 0.8) for (let b = -r; b <= r; b += CELL * 0.8) { if (a * a + b * b > r * r) continue; const i = this.i(x + a, z + b); if (i < 0 || this.taken[i] || this.wet(x + a, z + b)) return false; }
    return true;
  }
  /** The free disc nearest to a point, from `from` metres out; taken at once. */
  find(at: P2, r: number, from: number, rnd: Rnd): P2 | null {
    const turn = rnd() * 6.283;
    for (let d = from; d < 2300; d += Math.max(18, r * 0.7)) {
      const n = Math.max(1, Math.ceil((2 * Math.PI * d) / Math.max(30, r * 1.4)));
      for (let k = 0; k < n; k++) { const a = turn + (k / n) * 6.283, x = at[0] + Math.sin(a) * d, z = at[1] + Math.cos(a) * d; if (this.free(x, z, r)) { this.disc(x, z, r); return [x, z]; } }
    }
    return null;
  }
}
export function inside(pts: readonly P2[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i]!, [p, q] = pts[j]!; if (b > z !== q > z && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; }
  return c;
}
const pairs = (flat: readonly number[]): P2[] => { const out: P2[] = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i]!, -flat[i + 1]!]); return out; };
const areaOf = (p: readonly P2[]) => Math.abs(p.reduce((n, [x, z], i) => { const q = p[(i + 1) % p.length]!; return n + x * q[1] - q[0] * z; }, 0)) / 2;

// ------------------------------------------------------------------ flat things on the ground
/** Triangles lying flat, with a colour each. */
class Flat {
  pos: number[] = []; col: number[] = [];
  private c = new THREE.Color();
  tri(a: P2, b: P2, c: P2, y: number, color: THREE.ColorRepresentation) {
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
    for (const p of up ? [a, b, c] : [a, c, b]) this.pos.push(p[0], y, p[1]);
    this.c.set(color);
    for (let i = 0; i < 3; i++) this.col.push(this.c.r, this.c.g, this.c.b);
  }
  poly(pts: readonly P2[], y: number, color: THREE.ColorRepresentation) {
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []) as [number, number, number][]) this.tri(pts[a]!, pts[b]!, pts[c]!, y, color);
  }
  strip(a: P2, b: P2, w: number, y: number, color: THREE.ColorRepresentation, stretch = 0) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = (-uz * w) / 2, nz = (ux * w) / 2, s = stretch;
    const q: P2[] = [[a[0] + nx - ux * s, a[1] + nz - uz * s], [b[0] + nx + ux * s, b[1] + nz + uz * s], [b[0] - nx + ux * s, b[1] - nz + uz * s], [a[0] - nx - ux * s, a[1] - nz - uz * s]];
    this.tri(q[0]!, q[1]!, q[2]!, y, color); this.tri(q[0]!, q[2]!, q[3]!, y, color);
  }
  way(pts: readonly P2[], w: number, y: number, color: THREE.ColorRepresentation) { for (let i = 1; i < pts.length; i++) this.strip(pts[i - 1]!, pts[i]!, w, y, color, w > 3 ? w * 0.3 : 0); }
  mesh(mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }
}

// ------------------------------------------------------------------ things that can burn
/**
 * Turns what is hit black at the moment it is hit, and lets buildings fall in. With `windows`, boxes get plaster, a
 * flat roof with a rim, and rows of windows that mirror the sky, some of them lit at night. With `shade`, an item
 * gets the soft shade that was worked out for its type. Everything is a little dirty, most of all near the ground.
 */
function burnable(mat: THREE.MeshStandardMaterial, time: { value: number }, night: boolean, windows = false, shade?: Shade, ship?: Scorch): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (s) => {
    s.uniforms["uT"] = time; s.uniforms["uNoise"] = noise3(); if (shade) Object.assign(s.uniforms, shade); if (ship) s.uniforms["uScorch"] = ship;
    const pass = `varying float vBurn, vLow; varying vec3 vPos, vNor, vOwn;${windows ? " varying vec3 vBox, vSize; varying float vId;" : ""}`;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aHit; attribute float aSoft; uniform float uT; ${pass} ${ship ? SCORCH_GLSL : ""}`)
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
vBurn = smoothstep(aHit, aHit + 0.5, uT); vNor = normal; vOwn = position;
float fallen = smoothstep(aHit + 0.1, aHit + 1.7, uT) * aSoft;
transformed.y *= 1.0 - fallen * (0.62 + 0.25 * sin(position.x * 3.7 + position.z * 5.1));
${windows ? "vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBox = position * vSize; vId = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);" : ""}
vPos = transformed;
#ifdef USE_INSTANCING
vPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
#endif
${ship ? "vBurn = max(vBurn, scorched(vPos, uT));" : ""}
vLow = ${windows ? "vBox.y" : "vPos.y"};`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${pass} uniform sampler3D uNoise; float gRough; ${shade ? SHADE_GLSL : ""}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
gRough = roughness; float seen_ = fwidth(vPos.x) + fwidth(vPos.y) + fwidth(vPos.z), dirt = texture(uNoise, vPos / 13.0).r, grit = texture(uNoise, vPos / 1.9).b, near_ = 1.0 - smoothstep(0.15, 0.9, seen_);
diffuseColor.rgb *= 0.86 + 0.28 * dirt + (grit - 0.5) * 0.16 * near_; gRough = clamp(gRough + (dirt - 0.5) * 0.3, 0.05, 1.0);
${windows ? /* glsl */ `float lit = 0.0;
if (abs(vNor.y) < 0.5) {
  float along = abs(vNor.x) > 0.5 ? vBox.z : vBox.x; vec2 g = vec2(along / 4.2, vBox.y / 3.4), f = fract(g), id = floor(g);
  float soft = fwidth(g.x) + fwidth(g.y), clear_ = (1.0 - smoothstep(0.25, 1.1, soft)) * step(0.3, vBox.y) * step(vBox.y, vSize.y - 0.7), win = step(0.28, f.x) * step(f.x, 0.72) * step(0.35, f.y) * step(f.y, 0.78) * clear_, frame = step(0.255, f.x) * step(f.x, 0.745) * step(0.315, f.y) * step(f.y, 0.81) * clear_ - win;
  float r = fract(sin(dot(id + vId * 91.0, vec2(12.9898, 78.233))) * 43758.5453), run = texture(uNoise, vec3(vPos.x / 5.0, vPos.y / 40.0, vPos.z / 5.0)).g;
  diffuseColor.rgb *= 1.0 - 0.24 * smoothstep(0.5, 0.7, run); // rain has run down the walls
  diffuseColor.rgb *= 1.0 - 0.28 * exp(-vBox.y / 0.7) - 0.25 * smoothstep(0.34, 0.2, f.y) * step(0.28, f.x) * step(f.x, 0.72) * clear_ * smoothstep(0.3, 0.7, dirt);
  diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.35, vSize.y - vBox.y) * step(0.25, vSize.y - vBox.y); // the edge of the roof stands out
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.39), frame * 0.6 * (1.0 - vBurn)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.028, 0.034), win * 0.93 * (1.0 - vBurn)); gRough = mix(gRough, 0.07, win * (1.0 - vBurn));
  lit = win * step(0.8, r) * (1.0 - vBurn);
} else if (vNor.y > 0.5) { vec2 e = vSize.xz * 0.5 - abs(vBox.xz); float rim = min(e.x, e.y); diffuseColor.rgb = mix(diffuseColor.rgb * 0.72 * (0.8 + 0.4 * dirt), diffuseColor.rgb * 1.08, step(rim, 0.4)); diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(1.6, 0.4, rim) * step(0.4, rim); }` : ""}
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.075, 0.068, 0.062), vBurn);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(gRough, 0.95, vBurn);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${windows && night ? "totalEmissiveRadiance += vec3(1.0, 0.66, 0.32) * lit * 2.6;" : ""}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${shade ? "{ vec3 n_ = normalize(vNor) * (gl_FrontFacing ? 1.0 : -1.0); float op = mix(sees(seenAt(vOwn, n_), n_), 1.0, vBurn); reflectedLight.indirectDiffuse *= op; reflectedLight.indirectSpecular *= op; reflectedLight.directDiffuse *= smoothstep(-0.05, 0.16, op); }" : "{ float op = 0.6 + 0.4 * smoothstep(0.0, 1.8, vLow); reflectedLight.indirectDiffuse *= op; reflectedLight.indirectSpecular *= op; }"}`);
  };
  mat.customProgramCacheKey = () => `burn${windows ? 1 : 0}${night ? 1 : 0}${shade ? 1 : 0}${ship ? 1 : 0}`;
  return mat;
}
/** Soft shade on the ground around the feet of buildings. */
function feet(walls: THREE.InstancedMesh): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
    vertexShader: "varying vec2 vP, vH; void main() { vec2 s = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vH = s * 0.5; vP = position.xz * (vH + 7.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vP.x / s.x, 0.0, vP.y / s.y, 1.0); gl_Position.z -= 0.00002 * gl_Position.w; }",
    fragmentShader: "varying vec2 vP, vH; void main() { float d = length(max(abs(vP) - vH, 0.0)); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * exp(-d / 1.7) * (1.0 - smoothstep(4.5, 7.0, d))); }",
  }), walls.count);
  const M = new THREE.Matrix4(); for (let i = 0; i < walls.count; i++) { walls.getMatrixAt(i, M); M.elements[13]! += 0.2; m.setMatrixAt(i, M); }
  m.frustumCulled = false; m.renderOrder = 2;
  return m;
}
/** Air conditioners and hatches on flat roofs. */
function roofs(real: readonly { x: number; z: number; w: number; d: number; a: number; h: number }[], land: Land, r: () => number): THREE.InstancedMesh | null {
  const list: THREE.Matrix4[] = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (const b of real) {
    const n = Math.min(5, Math.floor((b.w * b.d) / 170)), y = land.height(b.x, b.z) + b.h;
    for (let i = 0; i < n; i++) { const u = (r() - 0.5) * (b.w - 5), v = (r() - 0.5) * (b.d - 5), s = 0.9 + r() * 1.5; if (b.w < 7 || b.d < 7) continue; list.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x + Math.cos(b.a) * u + Math.sin(b.a) * v, y, b.z - Math.sin(b.a) * u + Math.cos(b.a) * v), q.setFromAxisAngle(up, b.a), new THREE.Vector3(s * 1.4, 0.7 + r() * 0.9, s))); }
  }
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xa9aba8, roughness: 0.6, metalness: 0.2 }), list.length);
  list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true;
  return m;
}

interface Thing { g: THREE.BufferGeometry; at: Spot; soft: number }

const CONCRETE = 0xa9a49a, DARKER = 0x7d7a73, WHITE = 0xd8d9d6, EARTH_K = 0.78;

export function buildPlace(spec: PlaceSpec, land: Land, night: boolean): Place {
  const r = seeded(spec.seed), group = new THREE.Group(), time = { value: -100 }, flow = new THREE.Vector2();
  const parts = new Map<string, Spot[]>(), batteries: Battery[] = [], ships: Place["ships"] = [], always: Puff[] = [], things: Thing[] = [];
  const add = (name: string, s: Spot) => { const l = parts.get(name); if (l) l.push(s); else parts.set(name, [s]); };
  const free = new Free(land.wet), f = land.file;
  const flat = new Flat(), marks = new Flat();
  const tan = land.colour.clone().multiplyScalar(EARTH_K), concrete = new THREE.Color(0x8f8c85).lerp(land.colour, 0.14), asphalt = new THREE.Color(0x4a4b4c).lerp(land.colour, 0.12);
  const kindOf = (id: string) => EQUIPMENT_BY_ID.get(id)?.kind;
  const coat = spec.coat, own = new THREE.Color(spec.country ? landCoat(spec.country).main : coat === "sand" ? 0xb7a88a : 0x5c674e), cab = own.clone().multiplyScalar(0.8);

  /** A thing made of pieces around its own middle, turned and put down. */
  const put = (pieces: THREE.BufferGeometry[], x: number, z: number, turn = 0, radius = 12, soft = 0.8, y = 0): Spot => {
    const g = merge(pieces).rotateY(turn).translate(x, y, z), at = { x, y, z, r: radius };
    things.push({ g, at, soft });
    return at;
  };

  // ---------------------------------------------------------------- runways, taxiways, aprons
  let runway: Place["runway"] = null;
  const runways: [P2, P2, number][] = (f?.runways ?? []).map(([x1, y1, x2, y2, w]) => [[x1!, -y1!], [x2!, -y2!], Math.max(18, w!)]);
  if (spec.kind === "air" && !spec.atSea && !runways.some(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 700)) {
    const a = r() * 3.14, dx = Math.sin(a) * 1350, dz = Math.cos(a) * 1350, ox = Math.cos(a) * 420, oz = -Math.sin(a) * 420;
    runways.push([[ox - dx, oz - dz], [ox + dx, oz + dz], 45]);
  }
  for (const [a, b, w] of runways) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    const at = (s: number, side: number): P2 => [a[0] + ux * s - uz * side, a[1] + uz * s + ux * side];
    flat.strip(a, b, w + 14, 0.18, asphalt.clone().multiplyScalar(1.25), 25);
    flat.strip(a, b, w, 0.26, asphalt);
    free.line(a, b, w + 90);
    if (l > 900) {
      for (const [from, dir] of [[0, 1], [l, -1]] as const) {
        for (let i = 0; i < 12; i++) { const side = (i < 6 ? -1 : 1) * (1.8 + (i % 6) * (w * 0.068)); marks.strip(at(from + dir * 8, side), at(from + dir * 38, side), w * 0.04, 0.33, WHITE); }
        for (const side of [-w * 0.2, w * 0.2]) marks.strip(at(from + dir * 400, side), at(from + dir * 445, side), 6, 0.33, WHITE);
        // Black rubber where wheels touch down.
        for (const side of [-4, 0, 4]) marks.strip(at(from + dir * 250, side), at(from + dir * 780, side), 2.6, 0.3, asphalt.clone().multiplyScalar(0.62));
      }
      for (let s = 80; s < l - 80; s += 60) marks.strip(at(s, 0), at(s + 32, 0), 0.9, 0.33, WHITE);
      for (const side of [-w / 2 + 1.5, w / 2 - 1.5]) marks.strip(at(0, side), at(l, side), 0.9, 0.33, WHITE);
      if (!runway || l > runway.length) runway = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(ux, uz), length: l };
      for (let s = l * 0.12; s < l * 0.9; s += l * 0.13) { const [x, z] = at(s, 0); add("Runway and taxiways", { x, y: 0, z, r: w / 2 }); }
    }
  }
  for (const t of f?.taxiways ?? []) { const p = pairs(t); flat.way(p, 23, 0.14, concrete); marks.way(p, 0.5, 0.24, 0xc9a634); for (let i = 1; i < p.length; i++) free.line(p[i - 1]!, p[i]!, 40); }
  const aprons = (f?.aprons ?? []).map(pairs).filter((p) => p.length > 2 && areaOf(p) > 900).sort((a, b) => areaOf(b) - areaOf(a));
  for (const p of aprons) { flat.poly(p, 0.1, concrete); free.area(p); }

  // ---------------------------------------------------------------- real buildings
  const real = (f?.buildings ?? []).map(([x, y, w, d, a, h]) => ({ x: x!, z: -y!, w: w!, d: d!, a: (a! * Math.PI) / 180, h: Math.max(3, h!) }));
  for (const b of real) free.disc(b.x, b.z, Math.hypot(b.w, b.d) / 2);
  // The map has few buildings of most bases, and the picture shows that there are more. Where it is uneven, put some: their number and size are made up.
  if (!spec.atSea && f && !["front", "group", "field", "air-defence"].includes(spec.kind)) {
    const turn = runways[0] ? Math.atan2(runways[0][1][0] - runways[0][0][0], runways[0][1][1] - runways[0][0][1]) : 0.2, spots: { x: number; z: number; v: number }[] = [];
    for (let x = -2300; x <= 2300; x += 80) for (let z = -2300; z <= 2300; z += 80) { const v = land.busy(x, z), d = Math.hypot(x, z); if (d < 2400 && d > 120 && v > 0.32) spots.push({ x, z, v: v * (1 - d / 5200) }); }
    let left = Math.max(0, 130 - real.length);
    for (const s of spots.sort((a, b) => b.v - a.v)) {
      if (left <= 0) break;
      const kind = r(), rows = kind < 0.3 ? 1 : 2, w = kind < 0.3 ? 34 + r() * 22 : 26 + r() * 12, d = kind < 0.3 ? 24 + r() * 12 : 11 + r() * 4, h = kind < 0.3 ? 8 + r() * 5 : 3.5 + 3.3 * Math.floor(r() * 3), a = turn + (r() < 0.35 ? Math.PI / 2 : 0);
      for (let i = 0; i < rows * 2 && left > 0; i++) {
        const u = ((i % 2) - 0.5) * (rows === 1 ? 0 : w + 8), v = (Math.floor(i / 2) - (rows - 1) / 2) * (d + 12), x = s.x + Math.cos(a) * u + Math.sin(a) * v, z = s.z - Math.sin(a) * u + Math.cos(a) * v;
        if (rows === 1 && i) break;
        if (!free.free(x, z, Math.hypot(w, d) / 2)) continue;
        real.push({ x, z, w, d, a, h }); left--;
      }
      free.disc(s.x, s.z, 44);
    }
  }
  let walls: THREE.InstancedMesh | null = null, top: THREE.InstancedMesh | null = null;
  if (real.length) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    walls = new THREE.InstancedMesh(g, burnable(new THREE.MeshStandardMaterial({ roughness: 0.9 }), time, night, true), real.length);
    const c = new THREE.Color();
    real.forEach((b, i) => {
      walls!.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, land.height(b.x, b.z), b.z), q.setFromAxisAngle(up, b.a), new THREE.Vector3(b.w, b.h, b.d)));
      walls!.setColorAt(i, c.set([0xc9c1b1, 0xb8b2a6, 0xd3cdbf, 0xa8a49c, 0xbfae92][Math.floor(r() * 5)]!).lerp(land.colour, 0.18));
    });
    g.setAttribute("aHit", new THREE.InstancedBufferAttribute(new Float32Array(real.length).fill(NEVER), 1));
    g.setAttribute("aSoft", new THREE.InstancedBufferAttribute(new Float32Array(real.length).fill(0.75), 1));
    walls.castShadow = walls.receiveShadow = true;
    group.add(walls, feet(walls));
    top = roofs(real, land, seeded(spec.seed + 5)); if (top) group.add(top);
  }
  const spot = (b: (typeof real)[number]): Spot => ({ x: b.x, y: 0, z: b.z, r: Math.max(b.w, b.d) / 2 });
  const near = real.filter((b) => Math.hypot(b.x, b.z) < 2000);
  const apronMid: P2 | null = aprons[0] ? [aprons[0].reduce((n, p) => n + p[0], 0) / aprons[0].length, aprons[0].reduce((n, p) => n + p[1], 0) / aprons[0].length] : null;
  // The middle of life on the base: beside the apron, or where the most buildings are.
  const heart: P2 = apronMid && Math.hypot(...apronMid) < 2200 ? apronMid : near.length > 4 ? [near.reduce((n, b) => n + b.x, 0) / near.length, near.reduce((n, b) => n + b.z, 0) / near.length] : [0, 0];

  // ---------------------------------------------------------------- pieces a base is made of
  const nearHeart = (radius: number, from: number): P2 | null => free.find(heart, radius, from, r);
  const block = (w: number, h: number, d: number, color: THREE.ColorRepresentation = 0xc2b8a4): THREE.BufferGeometry[] => [box([w, h, d], [0, 0, 0], color), box([w + 1, 0.6, d + 1], [0, h, 0], DARKER), box([w * 0.2, 2.2, d * 0.3], [w * 0.2, h + 0.6, 0], 0x9a9a96)];
  const shed = (w: number, h: number, d: number, open = true): THREE.BufferGeometry[] => {
    // A hangar: a half-round roof on low walls, doors open to the front.
    const cuts = 12, pos: number[] = [], out: THREE.BufferGeometry[] = [];
    for (let i = 0; i < cuts; i++) { const a = (i / cuts) * Math.PI, b = ((i + 1) / cuts) * Math.PI, p = (t: number, z: number) => [Math.cos(t) * (w / 2), Math.max(0, Math.sin(t)) ** 0.75 * h, z]; const A = p(a, -d / 2), B = p(b, -d / 2), C = p(b, d / 2), D = p(a, d / 2); pos.push(...A, ...B, ...C, ...A, ...C, ...D); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const col = new Float32Array(pos.length), c = new THREE.Color(0xaaa79c);
    for (let i = 0; i < pos.length; i += 3) col.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.push(g, box([w * 0.96, h * 0.72, 0.8], [0, 0, -d / 2 + 0.5], 0x8d8b83));
    out.push(open ? box([w * 0.94, h * 0.7, 0.4], [0, 0, d / 2 - 4], 0x1c1e20) : box([w * 0.94, h * 0.72, 0.6], [0, 0, d / 2 - 0.4], 0x8d8b83));
    return out;
  };
  /** A store under earth: a long mound with a concrete face and a steel door. */
  const mound = (w: number, h: number, d: number): THREE.BufferGeometry[] => [
    loft([{ z: -d / 2, w: w * 0.25, h: h * 0.15, y: 0 }, { z: -d * 0.32, w: w * 0.48, h: h * 0.85, y: 0 }, { z: 0, w: w * 0.5, h, y: 0 }, { z: d * 0.45, w: w * 0.46, h, y: 0 }], tan, 14),
    box([w * 0.8, h * 0.95, 1.2], [0, 0, d * 0.46], CONCRETE), box([w * 0.34, h * 0.62, 0.5], [0, 0, d * 0.46 + 0.7], 0x4a4f52), box([0.8, h * 0.6, 5], [w * 0.36, 0, d * 0.46 + 2], CONCRETE), box([0.8, h * 0.6, 5], [-w * 0.36, 0, d * 0.46 + 2], CONCRETE),
  ];
  const tank = (R: number, h: number, color = 0xcfd0cb): THREE.BufferGeometry[] => [tube(R, h, [0, h / 2, 0], color, "y", 0, R, 28), tube(R * 1.01, h * 0.1, [0, h, 0], 0xb9bab5, "y", 0, R * 0.2, 28)];
  const mast = (h: number): THREE.BufferGeometry[] => [tube(0.6, h, [0, h / 2, 0], 0x9a3b30, "y", 0, 0.25, 6), box([4, 1.4, 0.6], [0, h * 0.8, 0], 0xd0d0cc), tube(3.4, 0.8, [0, h * 0.45, 1.2], 0xe2e2de, "z", 20, 3.4, 16)];
  /** A wall of heaped earth around a launcher or a radar, open at the back. */
  const berm = (R: number): THREE.BufferGeometry[] => {
    const n = 44, pos: number[] = [], bump = Array.from({ length: n + 1 }, () => r()), row = (i: number): V3[] => {
      const a = 0.42 + (i / n) * 5.44, end = Math.min(1, Math.min(i, n - i) / 3), h = (2.1 + 0.5 * bump[i]!) * Math.sqrt(end), o = (bump[(i * 7) % n]! - 0.5) * 0.5, p = (d: number, y: number): V3 => [Math.sin(a) * (R + d), y, Math.cos(a) * (R + d)];
      return [p(-2.5, -0.2), p(-1.5 + o, h * 0.55), p(-0.55 + o, h * 0.96), p(0.5 + o, h), p(1.7 + o, h * 0.5), p(3.1, -0.2)];
    };
    for (let i = 0; i < n; i++) { const A = row(i), B = row(i + 1); for (let k = 0; k + 1 < A.length; k++) pos.push(...A[k]!, ...A[k + 1]!, ...B[k]!, ...B[k]!, ...A[k + 1]!, ...B[k + 1]!); }
    let g: THREE.BufferGeometry = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g = mergeVertices(g); g.computeVertexNormals(); g = g.toNonIndexed();
    const c = new Float32Array(pos.length), dark = tan.clone().multiplyScalar(0.86); for (let i = 0; i < pos.length; i += 3) c.set([dark.r, dark.g, dark.b], i); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return [g];
  };
  const trucks_: Stand[] = [];
  const truck = (long = 8): THREE.BufferGeometry[] => [box([2.5, 0.5, long], [0, 0.9, 0], 0x2a2c2d), box([2.5, 1.9, 2.1], [0, 1.2, long / 2 - 1.1], cab), box([2.5, 2, long - 2.8], [0, 1.4, -1.3], own), box([2.7, 1, 1.1], [0, 0, long / 2 - 1.3], 0x1b1c1d), box([2.7, 1, 2.2], [0, 0, -long / 2 + 1.8], 0x1b1c1d)];
  const tent = (): THREE.BufferGeometry[] => [loft([{ z: -6, w: 3, h: 3 }, { z: 6, w: 3, h: 3 }], own, 6)];
  const face = (x: number, z: number) => Math.atan2(heart[0] - x, heart[1] - z);

  const stores = (name: string, count: number, from: number) => { const at = nearHeart(24 + count * 16, from); if (!at) return; for (let i = 0; i < count; i++) { const a = (i / count) * 6.283, R = count > 1 ? 14 + count * 11 : 0, x = at[0] + Math.sin(a) * R, z = at[1] + Math.cos(a) * R; add(name, put(mound(17, 6.5, 26), x, z, a, 14, 0.5)); flat.strip([x, z], [at[0], at[1]], 7, 0.1, concrete); } };
  const fuel = (name = "Fuel store", count = 4, R = 9) => { const at = nearHeart(R * 4.2, 260); if (!at) return; for (let i = 0; i < count; i++) { const x = at[0] + ((i % 2) - 0.5) * R * 3, z = at[1] + (Math.floor(i / 2) - (count / 2 - 1) / 2) * R * 3; add(name, put(tank(R, R * 1.05), x, z, 0, R, 0.55)); } flat.poly([[at[0] - R * 4, at[1] - R * 3.6], [at[0] + R * 4, at[1] - R * 3.6], [at[0] + R * 4, at[1] + R * 3.6], [at[0] - R * 4, at[1] + R * 3.6]], 0.08, concrete); };
  const offices = (name: string, count: number, w = 38, h = 9, d = 18, from = 120) => { for (let i = 0; i < count; i++) { const p = nearHeart(Math.max(w, d) * 0.62, from); if (p) add(name, put(block(w, h, d), p[0], p[1], face(p[0], p[1]), w / 2)); } };
  const sheds = (name: string, count: number, w = 44, h = 15, d = 48) => { for (let i = 0; i < count; i++) { const p = nearHeart(w * 0.66, 130); if (p) add(name, put(shed(w, h, d), p[0], p[1], face(p[0], p[1]), w / 2, 0.7)); } };
  const mastAt = (name: string, count = 1) => { for (let i = 0; i < count; i++) { const p = nearHeart(16, 180); if (p) add(name, put(mast(32), p[0], p[1], r() * 6, 7, 0.8)); } };
  /** Large real buildings stand for hangars and offices; where there are none, some are built. */
  const useReal = (name: string, want: (b: (typeof real)[number]) => boolean, count: number): boolean => {
    const l = near.filter(want).sort((a, b) => Math.hypot(a.x - heart[0], a.z - heart[1]) - Math.hypot(b.x - heart[0], b.z - heart[1])).slice(0, count);
    l.forEach((b) => add(name, spot(b)));
    return l.length > 0;
  };

  // ---------------------------------------------------------------- the base, by its kind
  const aircraft = spec.units.filter((u) => ["aircraft", "drone"].includes(kindOf(u.equipment) ?? ""));
  const K = spec.kind, posts: Stand[] = [];
  if (!spec.atSea) {
    if (K === "air") {
      stores("Weapons store", 4, 700);
      fuel();
      if (!useReal("Hangars and workshops", (b) => b.w * b.d > 1100, 6)) sheds("Hangars and workshops", 3);
      if (!useReal("Command and operations", (b) => b.w * b.d > 250 && b.w * b.d < 1100, 3)) offices("Command and operations", 2);
      const tower = nearHeart(14, 130);
      if (tower) add("Command and operations", put([tube(4, 26, [0, 13, 0], 0xcac5b9, "y", 0, 3.2, 12), tube(5.5, 5, [0, 28, 0], 0x23303a, "y", 0, 6.8, 12), box([10, 0.8, 10], [0, 30.5, 0], DARKER)], tower[0], tower[1], 0, 6, 0.6));
    } else if (K === "naval") {
      stores("Missile and ammunition stores", 3, 350); fuel();
      if (!useReal("Workshops", (b) => b.w * b.d > 900, 5)) sheds("Workshops", 2);
      if (!useReal("Command", (b) => b.w * b.d > 200 && b.w * b.d <= 900, 3)) offices("Command", 1);
    } else if (K === "missile") {
      for (let i = 0; i < 4; i++) { const p = nearHeart(34, 120); if (!p) continue; flat.poly(Array.from({ length: 20 }, (_, k) => [p[0] + Math.sin((k / 20) * 6.283) * 26, p[1] + Math.cos((k / 20) * 6.283) * 26] as P2), 0.12, concrete); add("Launch pads", { x: p[0], y: 0, z: p[1], r: 18 }); flat.strip(p, heart, 7, 0.07, tan); }
      for (let i = 0; i < 5; i++) { const p = nearHeart(40, 260); if (p) { add("Tunnels and missile stores", put(mound(34, 13, 52), p[0], p[1], face(p[0], p[1]), 22, 0.4)); flat.strip(p, heart, 7, 0.07, tan); } }
      if (!useReal("Workshops", (b) => b.w * b.d > 500, 4)) sheds("Workshops", 2, 30, 10, 34);
      if (!useReal("Command", (b) => b.w * b.d > 150 && b.w * b.d <= 500, 2)) offices("Command", 1, 30, 7, 16);
    } else if (K === "artillery") {
      // Gun and launcher positions: levelled ground behind a wall of earth, open to the middle, with a track to it.
      for (let i = 0; i < 9; i++) {
        const p = nearHeart(30, 130); if (!p) continue;
        const [x, z] = p, a = face(x, z), out = a + Math.PI;
        flat.poly(Array.from({ length: 20 }, (_, k) => [x + Math.sin((k / 20) * 6.283) * 14, z + Math.cos((k / 20) * 6.283) * 14] as P2), 0.09, tan.clone().multiplyScalar(1.12)); flat.strip(p, heart, 6, 0.06, tan);
        put(berm(15), x, z, a, 10, 0.3); posts.push({ x, y: 0, z, turn: out });
        add("Gun and launcher positions", { x: p[0], y: 0, z: p[1], r: 14 });
      }
      stores("Ammunition stores", 3, 320);
      if (!useReal("Command", (b) => b.w * b.d > 150 && b.w * b.d <= 500, 2)) offices("Command", 1, 24, 7, 12);
    } else if (K === "command") {
      if (!useReal("Command buildings", (b) => b.w * b.d > 500, 5)) offices("Command buildings", 3, 56, 20, 24);
      mastAt("Communications", 2);
      const p = nearHeart(30, 150); if (p) add("Bunker", put(mound(30, 8, 40), p[0], p[1], face(p[0], p[1]), 18, 0.35));
    } else if (K === "nuclear") {
      for (let i = 0; i < 2; i++) { const p = nearHeart(70, 200); if (p) add("Underground halls", put([box([110, 4, 90], [0, -0.4, 0], tan), box([16, 6, 12], [30, 3, 20], CONCRETE), tube(2, 7, [-30, 7, -20], 0xb0b0aa, "y"), tube(2, 7, [-22, 7, -20], 0xb0b0aa, "y")], p[0], p[1], r() * 6, 45, 0.3)); }
      for (let i = 0; i < 3; i++) { const p = nearHeart(38, 260); if (p) add("Entrances and tunnels", put(mound(34, 12, 48), p[0], p[1], face(p[0], p[1]), 20, 0.4)); }
      if (!useReal("Power and support buildings", (b) => b.w * b.d > 400, 6)) { offices("Power and support buildings", 3, 46, 12, 24); fuel("Power and support buildings", 2, 8); }
    } else if (K === "oil") {
      for (let i = 0; i < 2; i++) fuel("Storage tanks", 6, 24);
      const p = nearHeart(90, 200);
      if (p) {
        const pieces: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 9; i++) { const x = -60 + (i % 3) * 55 + r() * 14, z = -50 + Math.floor(i / 3) * 45 + r() * 10, h = 14 + r() * 30; pieces.push(tube(2 + r() * 2.5, h, [x, h / 2, z], 0xb8bcbc, "y", 0, 1.8 + r(), 12), box([16, 5, 9], [x + 12, 0, z], 0x8d9294)); }
        for (const z of [-28, 18]) pieces.push(box([150, 1.6, 5], [0, 6, z], 0x9a9e9f));
        for (let x = -70; x <= 70; x += 20) for (const z of [-28, 18]) pieces.push(box([0.8, 6, 4], [x, 0, z], 0x7c8082));
        add("Processing plant", put(pieces, p[0], p[1], 0, 60, 0.6));
        const q = nearHeart(14, 420);
        if (q) { put([tube(1.4, 70, [0, 35, 0], 0x8a8f90, "y", 0, 0.8, 8)], q[0], q[1], 0, 6); fire(always, r, 0, 12, [q[0], 70, q[1]], 7, 0.12); }
      }
      const l = nearHeart(26, 60); if (l) add("Loading terminal", put([box([40, 9, 14], [0, 0, 0], 0xa5a9a9), tube(1, 30, [0, 11, 8], 0x8a8f90, "x"), tube(1, 30, [0, 13, 8], 0x8a8f90, "x")], l[0], l[1], r() * 6, 20));
    } else if (K === "air-defence" || K === "group" || K === "field") {
      if (K === "air-defence") offices("Command", 1, 24, 5, 12);
    } else if (K === "front") {
      for (let i = 0; i < 3; i++) { const p = nearHeart(26, 120); if (p) { for (let j = 0; j < 4; j++) put([box([5, 2.2, 5], [0, 0, 0], 0x5f6347), box([4, 1.6, 4], [0.4, 2.2, 0], 0x70684c)], p[0] + (j % 2) * 9 - 4, p[1] + Math.floor(j / 2) * 9 - 4, r(), 4); add("Supply dumps", { x: p[0], y: 0, z: p[1], r: 12 }); } }
      for (let i = 0; i < 2; i++) { const p = nearHeart(24, 200); if (p) { put(tent(), p[0], p[1], r() * 3, 7); put(tent(), p[0] + 12, p[1] + 3, r() * 3, 7); trucks_.push({ x: p[0] - 11, y: 0, z: p[1] + 5, turn: r() * 3 }); add("Field command posts", { x: p[0], y: 0, z: p[1], r: 10 }); } }
      // Trenches: two broken lines across the front of the position.
      const a = r() * 6.283, dir: P2 = [Math.sin(a), Math.cos(a)];
      for (const o of [330, 520]) for (let i = -14; i < 14; i++) { const p = (k: number): P2 => [dir[0] * (o + (k % 2 ? 9 : -9)) - dir[1] * k * 42, dir[1] * (o + (k % 2 ? 9 : -9)) + dir[0] * k * 42]; const A = p(i), B = p(i + 1); flat.strip(A, B, 9, 0.1, tan.clone().multiplyScalar(1.25)); flat.strip(A, B, 2.4, 0.2, 0x1f1a14); free.line(A, B, 20); }
    } else {
      if (!useReal("Barracks", (b) => b.w * b.d > 300, 8)) offices("Barracks", 5, 44, 10, 14);
      stores("Stores", 2, 300);
      if (!useReal("Command", (b) => b.w * b.d > 150 && b.w * b.d <= 300, 2)) offices("Command", 1, 34, 11, 18);
    }
    const trucks = K === "army" ? 14 : K === "group" ? 5 : 8, park = K === "field" ? null : nearHeart(30, 90);
    if (park) { for (let i = 0; i < trucks; i++) trucks_.push({ x: park[0] - 22 + (i % 7) * 7, y: 0.08, z: park[1] + (i < 7 ? -8 : 8), turn: (r() - 0.5) * 0.06 }); flat.strip([park[0] - 30, park[1]], [park[0] + 30, park[1]], 34, 0.08, concrete); add("Vehicle parks", { x: park[0], y: 0, z: park[1], r: 24 }); }
  }

  // ---------------------------------------------------------------- what the player knows to be there
  const crowds: { crowd: Crowd; shade: Shade; floor: number }[] = [], scorch = noScorch(), high: { x: number; z: number; r: number; h: number }[] = [];
  /** All of one type, wherever they stand: `y` is the height of the ground there. */
  const many = (m: Model, at: readonly Stand[], id: string, kind: CrowdKind, raised = true) => {
    if (!at.length) return;
    const shade = noShade(), ship = kind === "ship", mat = burnable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide }), time, night, false, shade, ship ? scorch : undefined);
    const mesh = new THREE.InstancedMesh(m.geometry.clone(), mat, at.length), floor = -m.sits;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = id; mesh.userData["half"] = Math.min(m.length, m.span) / 2;
    crowds.push({ crowd: new Crowd(id, kind, at, mesh, Math.max(m.length, m.span), m.sits, raised), shade, floor });
    if (kind !== "aircraft") { m.geometry.computeBoundingBox(); const h = m.geometry.boundingBox!.max.y; if (h > 3) for (const p of at) high.push({ x: p.x, z: p.z, r: ship ? Math.max(m.span, m.length * 0.18) : 6, h: p.y + h }); }
    group.add(mesh);
  };
  const reach = (c: Crowd) => (c.kind === "launcher" ? 6 : (c.simple.userData["half"] as number));

  if (!spec.atSea && aircraft.length) {
    // Aircraft stand in rows on the real aprons. No more are drawn than fit and can be told apart.
    const pads = [...aprons.filter((p) => areaOf(p) > 4000 && Math.hypot(p[0]![0], p[0]![1]) < 3000)].map((p) => { const m = p.reduce((n, q) => [n[0]! + q[0] / p.length, n[1]! + q[1] / p.length], [0, 0]); return { p, d: Math.hypot(m[0]! - heart[0], m[1]! - heart[1]) }; }).sort((a, b) => a.d - b.d).map((x) => x.p);
    const total = aircraft.reduce((n, u) => n + Math.min(24, u.count), 0);
    const room = pads.reduce((n, p) => n + areaOf(p), 0);
    if (room < total * 900) {
      const w = Math.min(420, 120 + total * 9), at = free.find(heart, w * 0.52, apronMid ? 200 : 0, r) ?? heart, q: P2[] = [[at[0] - w / 2, at[1] - 90], [at[0] + w / 2, at[1] - 90], [at[0] + w / 2, at[1] + 90], [at[0] - w / 2, at[1] + 90]];
      flat.poly(q, 0.1, concrete); pads.push(q);
    }
    const used: Spot[] = [];
    const clear = (x: number, z: number, R: number) => used.every((u) => Math.hypot(u.x - x, u.z - z) > (u.r + R) * 0.94);
    let left = 80;
    for (const u of [...aircraft].sort((a, b) => modelFor(b.equipment, spec.air).length - modelFor(a.equipment, spec.air).length)) {
      const m = modelFor(u.equipment, spec.air), want = Math.min(24, u.count, left), put: Stand[] = [];
      const R = Math.max(m.length, m.span) / 2 + 2;
      for (const p of pads) {
        if (put.length >= want) break;
        let e = 0, best = 0;
        p.forEach((a, i) => { const b = p[(i + 1) % p.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; e = i; } });
        const a = p[e]!, b = p[(e + 1) % p.length]!, ux = (b[0] - a[0]) / best, uz = (b[1] - a[1]) / best;
        let nx = -uz, nz = ux;
        if (!inside(p, (a[0] + b[0]) / 2 + nx * 6, (a[1] + b[1]) / 2 + nz * 6)) { nx = -nx; nz = -nz; }
        const turn = Math.atan2(nx, nz), stepX = m.span + 7, stepZ = m.length + 22;
        for (let row = 0; row < 8 && put.length < want; row++) for (let s = stepX / 2 + 4; s < best - stepX / 2 && put.length < want; s += stepX) {
          const o = m.length / 2 + 8 + row * stepZ, x = a[0] + ux * s + nx * o, z = a[1] + uz * s + nz * o;
          const fits = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].every(([i, j]) => inside(p, x + ux * i! * m.span + nx * j! * m.length, z + uz * i! * m.span + nz * j! * m.length));
          if (fits && clear(x, z, R * 0.8)) { put.push({ x, y: 0.15, z, turn }); used.push({ x, y: 0, z, r: R * 0.8 }); }
        }
      }
      left -= put.length;
      many(m, put, u.equipment, "aircraft");
      for (const s of put) for (const name of ["Aircraft shelters and parking", "Aircraft parking"]) add(name, { x: s.x, y: 0, z: s.z, r: R * 0.7 });
    }
  }
  if (K === "air" && !spec.atSea) {
    // Shelters of concrete under earth, for a few fighters each.
    const at = nearHeart(150, 420);
    if (at) for (let i = 0; i < 6; i++) { const x = at[0] + (i % 3 - 1) * 82, z = at[1] + (i < 3 ? -46 : 46); add("Aircraft shelters and parking", put([...shed(26, 9, 38), box([30, 1.2, 40], [0, -0.7, 0], CONCRETE)], x, z, i < 3 ? 0 : Math.PI, 16, 0.35)); flat.strip([x, z], [x, at[1]], 18, 0.09, concrete); }
    if (at) flat.strip([at[0] - 110, at[1]], [at[0] + 110, at[1]], 18, 0.1, concrete);
  }

  // Air defence batteries: a radar in the middle and its launchers around it.
  const batteryAt = (id: string, from: number) => {
    const p = nearHeart(75, from);
    if (!p) return;
    const m = modelFor(id, coat), turn0 = r() * 6.283, launchers: Launcher[] = [], stand: Stand[] = [];
    const big = m.length > 6, n = 5;
    for (let i = 0; i < n; i++) {
      const a = turn0 + (i / n) * 5.2 + 0.4, x = p[0] + Math.sin(a) * 52, z = p[1] + Math.cos(a) * 52, turn = a + (r() - 0.5) * 0.3;
      stand.push({ x, y: 0, z, turn });
      put(berm(big ? 11 : 8), x, z, turn + Math.PI, 5, 0);
      launchers.push({ x, y: Math.max(2.5, m.length * 0.32), z, lift: 60, turn });
      for (const name of ["Launcher positions"]) add(name, { x, y: 0, z, r: 8 });
    }
    many(m, stand, id, "launcher");
    const radar = put([...truck(9), box([3.4, 0.4, 3.4], [0, 3.4, -1.4], 0x4b4f50), box([4.6, 4.4, 0.7], [0, 3.8, -1.4], cab, 18)], p[0], p[1], turn0, 8, 0.5);
    trucks_.push({ x: p[0] + 14, y: 0, z: p[1] + 6, turn: turn0 }, { x: p[0] - 13, y: 0, z: p[1] + 9, turn: turn0 + 1 });
    add("Radar positions", radar); add("Radars", radar);
    batteries.push({ equipment: id, at: { x: p[0], y: 0, z: p[1], r: 60 }, launchers });
  };
  if (!spec.atSea) {
    const ad = spec.units.filter((u) => kindOf(u.equipment) === "air-defence");
    ad.forEach((u) => { for (let i = 0; i < Math.min(ad.length > 3 ? 1 : 2, u.count); i++) batteryAt(u.equipment, K === "group" || K === "air-defence" ? 40 : 420); });
    for (const u of spec.units.filter((x) => kindOf(x.equipment) === "radar")) for (let i = 0; i < Math.min(2, u.count); i++) {
      const p = nearHeart(26, 320), m = modelFor(u.equipment, coat);
      if (p) { const turn = r() * 6.283, s = put(berm(16), p[0], p[1], turn, 10, 0); many(m, [{ x: p[0], y: 0, z: p[1], turn }], u.equipment, "vehicle"); add("Radars", s); add("Radar positions", s); }
    }
    // Launchers of missiles: in the open some stand raised, ready to fire.
    let shown = 0;
    for (const u of spec.units.filter((x) => kindOf(x.equipment) === "missile" || kindOf(x.equipment) === "launcher")) { const stand: Stand[] = []; for (let i = 0; i < Math.min(6, u.count) && shown < 18; i++, shown++) {
      const post = posts.pop(), pad = post ?? parts.get("Launch pads")?.[shown], p: P2 | null = pad ? [pad.x, pad.z] : nearHeart(16, 60 + shown * 12);
      if (!p) break;
      const turn = post ? post.turn : r() * 6.283, up = i % 3 === 0;
      const s: Spot = { x: p[0], y: 0, z: p[1], r: 8 }; stand.push({ x: p[0], y: 0, z: p[1], turn });
      if (!pad) add("Launch pads", s);
      batteries.push({ equipment: u.equipment, at: s, launchers: [{ x: p[0], y: 6, z: p[1], lift: up ? 85 : 70, turn }] });
    } many(extraModel("tel_up", coat), stand, u.equipment, "vehicle"); }
    // Tanks, guns and other vehicles of the army.
    let rows = 0;
    for (const u of spec.units.filter((x) => kindOf(x.equipment) === "ground")) {
      const m = modelFor(u.equipment, coat), n = Math.min(K === "front" ? 14 : 10, u.count), p = nearHeart(K === "front" ? 70 : 40, 100 + rows++ * 30);
      if (!p) continue;
      const guns = /howitzer|artillery|gun|rocket/i.test(EQUIPMENT_BY_ID.get(u.equipment)?.name ?? "");
      const dir = r() * 6.283;
      many(m, Array.from({ length: n }, (_, i) => (guns && posts.length ? posts.pop()! : { x: p[0] + ((i % 5) - 2) * (K === "front" ? 26 : 11) + r() * 6, y: 0, z: p[1] + (Math.floor(i / 5) - 1) * (K === "front" ? 34 : 15) + r() * 6, turn: dir + (K === "front" ? r() * 0.5 : 0) })), u.equipment, "vehicle");
      add(guns ? "Artillery positions" : "Tanks and vehicles", { x: p[0], y: 0, z: p[1], r: 50 });
    }
    if (K === "front" && !rows) for (let i = 0; i < 2; i++) { const p = nearHeart(60, 120); if (p) { for (let j = 0; j < 6; j++) trucks_.push({ x: p[0] + (j % 3) * 24 - 24, y: 0, z: p[1] + (j < 3 ? -14 : 14), turn: r() * 6 }); add(i ? "Artillery positions" : "Tanks and vehicles", { x: p[0], y: 0, z: p[1], r: 45 }); } }
  }

  // ---------------------------------------------------------------- piers and ships
  const fleet = spec.units.filter((u) => kindOf(u.equipment) === "ship" || isShipModel(u.equipment)).flatMap((u) => Array.from({ length: Math.min(8, u.count) }, () => u.equipment)).sort((a, b) => modelFor(b).length - modelFor(a).length).slice(0, 24);
  const wakes: THREE.BufferGeometry[] = [];
  const docked = new Map<string, Stand[]>(), onDeck = new Map<string, Stand[]>(), into = (l: Map<string, Stand[]>, id: string, p: Stand) => { const x = l.get(id); if (x) x.push(p); else l.set(id, [p]); };
  const left = new Map(aircraft.map((u) => [u.equipment, u.count]));
  const sail = (id: string, x: number, z: number, turn: number, moving: boolean) => {
    const m = modelFor(id, "navy"), at: Spot = { x, y: 0, z, r: Math.max(m.span, m.length * 0.18) }, top = deckTop(id);
    into(docked, id, { x, y: 0, z, turn });
    ships.push({ equipment: id, at, turn });
    for (const name of ["Ships", "Piers and ships in port"]) for (const k of [0, 0.22, -0.2]) add(name, { x: x + Math.sin(turn) * k * m.length, y: top * 0.7, z: z + Math.cos(turn) * k * m.length, r: m.span * 0.4 });
    // Its own aircraft on the deck, as many as the player knows of: each place takes the type that belongs there, or else another one.
    for (const s of deckSpots(id)) { const has = (e: string) => (left.get(e) ?? 0) > 0, e = has(s.id) ? s.id : aircraft.find((u) => has(u.equipment) && modelFor(u.equipment, "grey").span < modelFor(s.id, "grey").span * 1.25)?.equipment; if (!e) continue; left.set(e, left.get(e)! - 1); into(onDeck, e, { x: x + Math.cos(turn) * s.x + Math.sin(turn) * s.z, y: top, z: z - Math.sin(turn) * s.x + Math.cos(turn) * s.z, turn: turn + s.turn }); }
    if (moving) {
      const L = m.length, w = m.span;
      wakes.push(wake(x, z, turn, L, w));
    }
  };
  if (spec.atSea) {
    const turn = r() * 6.283, place = (i: number): P2 => { if (!i) return [0, 0]; const ring = i <= 6 ? 1 : 2, a = turn + (i * 1.13 + (ring - 1) * 0.5), R = 420 + ring * 330 + r() * 160; return [Math.sin(a) * R, Math.cos(a) * R]; };
    (fleet.length ? fleet : []).forEach((id, i) => { const [x, z] = place(i); sail(id, x, z, turn + (r() - 0.5) * 0.05, true); });
    if (!fleet.length) add("Ships", { x: 0, y: 4, z: 0, r: 20 });
    flow.set(-Math.sin(turn) * 8, -Math.cos(turn) * 8);
  } else {
    const berths: { x: number; z: number; turn: number; room: number; side: P2 }[] = [];
    for (const p of f?.piers ?? []) {
      const line = p.l ? pairs(p.l) : null, poly = p.p ? pairs(p.p) : null;
      if (poly && poly.length > 2) flat.poly(poly, 1.7, concrete);
      if (line) flat.way(line, 9, 1.7, concrete);
      const edge = line ?? (poly ? [...poly, poly[0]!] : []);
      for (let i = 1; i < edge.length; i++) {
        const a = edge[i - 1]!, b = edge[i]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 40) continue;
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        for (const k of [1, -1]) { const side: P2 = [-uz * k, ux * k], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (land.wet(x + side[0] * 40, z + side[1] * 40) && Math.hypot(x, z) < 3300) berths.push({ x: x + side[0] * (line ? 5 : 0), z: z + side[1] * (line ? 5 : 0), turn: Math.atan2(ux, uz), room: l, side }); }
      }
      add("Piers and ships in port", { x: edge[0]?.[0] ?? 0, y: 1, z: edge[0]?.[1] ?? 0, r: 20 });
    }
    // A naval base built during the war has no piers on the map: two go out into the nearest water.
    if (K === "naval" && !f) quays: for (let d = 60; d < 3000; d += 30) for (let k = 0; k < 48; k++) {
      const turn = k * 0.1309, ux = Math.sin(turn), uz = Math.cos(turn), at = (s: number, side: number): P2 => [ux * s + uz * side, uz * s - ux * side];
      if (![0, 120, 240, 360].every((s) => [-140, 0, 140].every((side) => land.wet(...at(d + s, side))))) continue;
      for (const side of [-75, 75]) {
        flat.strip(at(d - 90, side), at(d + 330, side), 18, 1.7, concrete);
        for (const o of [-1, 1]) { const [x, z] = at(d + 170, side + o * 9); berths.push({ x, z, turn, room: 300, side: [uz * o, -ux * o] }); }
        const [x, z] = at(d + 160, side); add("Piers and ships in port", { x, y: 1, z, r: 20 });
      }
      break quays;
    }
    const taken: Spot[] = [];
    const seaRoom = (x: number, z: number, turn: number, L: number, w: number) => [-0.5, -0.25, 0, 0.25, 0.5].every((k) => land.wet(x + Math.sin(turn) * k * L, z + Math.cos(turn) * k * L)) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + Math.max(w, L * 0.42));
    fleet.forEach((id) => {
      const m = modelFor(id, "navy"), L = m.length, w = m.span;
      let at: { x: number; z: number; turn: number } | null = null;
      for (const b of berths) { if (b.room < L * 0.45) continue; const o = w / 2 + 3, x = b.x + b.side[0] * o, z = b.z + b.side[1] * o; if (seaRoom(x + b.side[0] * 4, z + b.side[1] * 4, b.turn, L, w)) { at = { x, z, turn: b.turn }; break; } }
      for (let d = 150; !at && d < 3300; d += 90) for (let k = 0; k < 24 && !at; k++) { const a = k * 0.2618 + d, x = heart[0] + Math.sin(a) * d, z = heart[1] + Math.cos(a) * d, turn = 0.6 + spec.seed % 3; if (seaRoom(x, z, turn, L * 1.25, w) && seaRoom(x, z, turn + 1.57, L * 0.6, w)) at = { x, z, turn }; }
      if (at) { taken.push({ x: at.x, y: 0, z: at.z, r: L * 0.42 }); sail(id, at.x, at.z, at.turn, false); }
    });
  }

  many({ geometry: merge(truck(7.4)), length: 7.4, span: 2.5, sits: 0, nozzles: [] }, trucks_, "@truck", "vehicle");
  for (const [id, l] of docked) many(modelFor(id, "navy"), l, id, "ship");
  for (const [id, l] of onDeck) many(modelFor(id, "grey"), l, id, "aircraft");

  // ---------------------------------------------------------------- into the scene
  const bank = burnable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide }), time, night);
  let solid: THREE.Mesh | null = null;
  const ranges: { from: number; to: number; at: Spot }[] = [];
  if (things.length) {
    let n = 0;
    const soft: number[] = [];
    for (const t of things) { const c = t.g.getAttribute("position").count; ranges.push({ from: n, to: n + c, at: t.at }); for (let i = 0; i < c; i++) soft.push(t.soft); n += c; }
    const g = merge(things.map((t) => t.g));
    g.setAttribute("aHit", new THREE.BufferAttribute(new Float32Array(n).fill(NEVER), 1));
    g.setAttribute("aSoft", new THREE.Float32BufferAttribute(soft, 1));
    solid = new THREE.Mesh(g, bank);
    solid.castShadow = solid.receiveShadow = true;
    solid.name = "solid";
    group.add(solid);
  }
  const lay = (x: Flat, k: number) => { if (!x.pos.length) return; const m = x.mesh(paving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 4 }))); m.renderOrder = k; group.add(m); };
  lay(flat, 1); lay(marks, 2);
  if (wakes.length) group.add(foam(wakes, time, night));
  if (night && runway) {
    // Lights along the runway.
    const pts: number[] = [], w = 27;
    for (let s = -runway.length / 2; s <= runway.length / 2; s += 60) for (const k of [-w, w]) pts.push(runway.x + Math.sin(runway.turn) * s + Math.cos(runway.turn) * k, 1, runway.z + Math.cos(runway.turn) * s - Math.sin(runway.turn) * k);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe2a8, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false })));
  }
  const burns = decals(time);
  group.add(burns.mesh);

  /** Anything within the blast, and always the thing that stands where it lands. */
  const hitAt = (s: Spot, hits: readonly Hit[]) => { let t = NEVER; for (const h of hits) if (h.t < t && Math.hypot(h.x - s.x, h.z - s.z) < h.size * 0.75 + s.r * 0.7) t = h.t; return t; };
  return {
    group, parts, batteries, ships, runway, always, time, flow, heart, crowds, scorch,
    tall: [...real.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2, h: b.h })), ...things.map((t) => { t.g.computeBoundingBox(); return { x: t.at.x, z: t.at.z, r: t.at.r, h: t.g.boundingBox?.max.y ?? 0 }; }).filter((t) => t.h > 3), ...high],
    setHits(hits) {
      if (walls) { const a = walls.geometry.getAttribute("aHit") as THREE.InstancedBufferAttribute; real.forEach((b, i) => a.setX(i, hitAt(spot(b), hits))); a.needsUpdate = true; }
      for (const { crowd: c } of crowds) { if (c.kind !== "ship") c.at.forEach((p, i) => { c.hit[i] = hitAt({ x: p.x, y: 0, z: p.z, r: reach(c) }, hits); }); c.version++; }
      const near = hits.filter((h) => ships.some((s) => Math.hypot(s.at.x - h.x, s.at.z - h.z) < modelFor(s.equipment, "navy").length * 0.6 + h.size)).sort((a, b) => a.t - b.t);
      scorch.value.forEach((v, i) => { const h = near[i]; if (h && i < SCORCHES) v.set(h.x, h.z, h.size * 0.8, h.t); else v.set(0, 0, 0, NEVER); });
      if (solid) { const a = solid.geometry.getAttribute("aHit") as THREE.BufferAttribute; for (const q of ranges) { const t = hitAt(q.at, hits); for (let i = q.from; i < q.to; i++) a.setX(i, t); } a.needsUpdate = true; }
      burns.set(hits.filter((h) => !land.wet(h.x, h.z)));
    },
    dispose() { group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose()); } }); },
  };
}

/** The white water behind a ship under way: a flat piece, with how far along and across it each corner is. */
function wake(x: number, z: number, turn: number, L: number, w: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w * 7, L * 3.6, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.3, -L * 1.25);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * 7, (1 - uv.getY(i)) * 3.6 - 0.05);
  return g.rotateY(turn).translate(x, 0, z);
}
function foam(list: THREE.BufferGeometry[], time: { value: number }, night: boolean): THREE.Mesh {
  const m = new THREE.Mesh(mergeGeometries(list), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uGrain: { value: grainTexture() }, uT: time, uK: { value: night ? 0.16 : 0.8 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D uGrain; uniform float uT, uK; varying vec2 vUv; void main() {
  float s = vUv.y, x = abs(vUv.x), n = texture2D(uGrain, vec2(vUv.x * 0.21, s * 0.55 - uT * 0.012)).r * 0.6 + texture2D(uGrain, vec2(vUv.x * 0.6, s * 1.9 - uT * 0.04)).r * 0.4;
  float mid = smoothstep(0.62 + s * 0.12, 0.3, x) * smoothstep(0.86, 1.0, s) * (1.0 - smoothstep(1.2, 3.5, s));
  float arm = 0.45 + s * 0.8, arms = smoothstep(0.34, 0.0, abs(x - arm)) * smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.7, 2.8, s)) * 0.75;
  float a = (mid * 0.85 + arms) * smoothstep(0.32, 0.72, n + mid * 0.18) * uK; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.8, 0.85, 0.87), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  m.renderOrder = 2;
  return m;
}

/** Concrete and asphalt: slabs with joints between them, cracks, stains and patches. */
function paving(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGrain: { value: grainTexture() }, uNoise: noise3() });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D uGrain; uniform sampler3D uNoise; float gRough;").replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
float dist = length(vW - cameraPosition); vec2 p = vW.xz, px = fwidth(p) + 1e-5;
vec2 slab = (0.5 - abs(fract(p / 7.6) - 0.5)) * 7.6, l = (1.0 - smoothstep(vec2(0.02), vec2(0.02) + px, slab)) * min(vec2(1.0), 0.04 / px); float joint = max(l.x, l.y);
vec2 id = floor(p / 7.6); float tint = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5), grain = texture(uNoise, vec3(p / 1.7, 0.2)).b, fleck = texture(uNoise, vec3(p / 0.4, 0.6)).b, spot = texture(uNoise, vec3(p / 47.0, 0.4)).r, blot = texture(uNoise, vec3(p / 330.0, 0.8)).g;
diffuseColor.rgb *= 0.9 + 0.18 * tint * (1.0 - smoothstep(300.0, 1600.0, dist)); diffuseColor.rgb *= (0.72 + 0.56 * blot) * (0.85 + 0.3 * mix(0.5, grain, 1.0 - smoothstep(20.0, 160.0, dist))) * (0.94 + 0.12 * mix(0.5, fleck, 1.0 - smoothstep(6.0, 45.0, dist)));
float wide = (1.0 - smoothstep(0.0, 0.5, min(slab.x, slab.y))) * (1.0 - smoothstep(80.0, 500.0, dist)), stain = smoothstep(0.54, 0.74, spot), crack = (1.0 - smoothstep(0.0, 0.006 + px.x * 0.1, abs(texture(uNoise, vec3(p / 14.0 + tint, 0.1)).g - 0.5))) * step(0.76, tint) * (1.0 - smoothstep(0.05, 0.2, px.x));
diffuseColor.rgb *= 1.0 - 0.2 * stain; diffuseColor.rgb *= 1.0 - 0.14 * wide; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), max(joint * 0.75, crack * 0.5)); gRough = 0.93 - 0.25 * stain;
diffuseColor.rgb *= 0.88 + 0.24 * texture2D(uGrain, p / 260.0).r;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;");
  };
  mat.customProgramCacheKey = () => "paving";
  return mat;
}

/** Burnt ground with a crater where a weapon hit, from the moment it hits. */
function decals(time: { value: number }): { mesh: THREE.InstancedMesh; set(h: readonly Hit[]): void } {
  const MAX = 96, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), when = new THREE.InstancedBufferAttribute(new Float32Array(MAX).fill(NEVER), 1);
  g.setAttribute("aWhen", when);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20,
    uniforms: { uT: time },
    vertexShader: `attribute float aWhen; uniform float uT; varying vec2 vUv; varying float vA; void main() { vUv = uv * 2.0 - 1.0; vA = smoothstep(aWhen, aWhen + 0.4, uT); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vA; void main() { float a = atan(vUv.y, vUv.x), d = length(vUv) * (1.0 + 0.16 * sin(a * 5.0 + 1.0) + 0.1 * sin(a * 11.0)); float k = smoothstep(1.0, 0.25, d) * 0.82; vec3 c = mix(vec3(0.02, 0.017, 0.014), vec3(0.10, 0.075, 0.05), smoothstep(0.16, 0.26, d) * (1.0 - smoothstep(0.3, 0.5, d))); if (vA < 0.01) discard; gl_FragColor = vec4(c * 0.6, k * vA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, MAX), M = new THREE.Matrix4();
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, set(h) { const l = h.slice(0, MAX); l.forEach((x, i) => { const s = x.size * 2.6; mesh.setMatrixAt(i, M.makeRotationY(i * 1.7).scale(new THREE.Vector3(s, 1, s)).setPosition(x.x, 0.36, x.z)); when.setX(i, x.t); }); mesh.count = l.length; mesh.instanceMatrix.needsUpdate = true; when.needsUpdate = true; } };
}
/** A spot as a point, for the camera and for weapons. */
export const pointOf = (s: Spot): V3 => [s.x, s.y, s.z];
