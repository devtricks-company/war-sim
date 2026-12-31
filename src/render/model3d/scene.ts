import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noise3, picture } from "../look/pictures";
import { scrub } from "../look/scrub";
import { PHOTO_GLSL, WAVES_GLSL } from "../look/surfaces";
import type { Look } from "./catalog";

/**
 * The places an item is shown in: sky, apron, field, sea, deep water and space. Ground, waves and clouds come from
 * the shared pictures of surfaces (../look/pictures.ts), the Earth from the game's own satellite picture; the rest
 * is worked out on the graphics card. All light is in real proportion: the sun gives about five times as much as
 * the whole sky, so shadows are deep and the lens (../look/lens.ts) has something to develop.
 */
export type SceneKind = Look["scene"];
/** The clouds and the smoke are lit from here already in their pictures (scripts/make-surfaces.py). */
export const SUN = new THREE.Vector3(0.52, 0.62, 0.46).normalize();
const NOISE = /* glsl */ `
uniform sampler3D uNoise;
float sHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Unevenness, in large waves and in small ones. One unit is four large ones.
float big(vec2 p) { return texture(uNoise, vec3(p, 0.37)).r; } float big2(vec2 p) { return texture(uNoise, vec3(p, 0.71)).g; } float fine(vec2 p) { return texture(uNoise, vec3(p, 0.19)).b; }`;

interface Air { top: number; low: number; sun: number; sunPower: number; sky: number; ground: number; fill: number; env: number; exposure: number }
const AIR: Record<SceneKind, Air> = {
  sky: { top: 0x17498f, low: 0xa9c8e0, sun: 0xfff0da, sunPower: 5.6, sky: 0xdde5ec, ground: 0xb3bcc4, fill: 0.1, env: 0.8, exposure: 0.74 },
  apron: { top: 0x2f69b0, low: 0xc3d3de, sun: 0xffeed4, sunPower: 5.6, sky: 0xdde4ea, ground: 0x8f8a7e, fill: 0.12, env: 0.8, exposure: 0.74 },
  field: { top: 0x2f69b0, low: 0xcdd6db, sun: 0xffebce, sunPower: 5.6, sky: 0xdde4ea, ground: 0x9a8a6c, fill: 0.12, env: 0.78, exposure: 0.74 },
  sea: { top: 0x2b65ab, low: 0xbdd1dd, sun: 0xfff0da, sunPower: 5.4, sky: 0xdde4ea, ground: 0x4a6a78, fill: 0.12, env: 0.85, exposure: 0.76 },
  deep: { top: 0x3f93b0, low: 0x0f4459, sun: 0xc4f0f6, sunPower: 5.2, sky: 0xa5dfea, ground: 0x2a6478, fill: 1.5, env: 1.2, exposure: 1.05 },
  space: { top: 0x000000, low: 0x000000, sun: 0xffffff, sunPower: 5.6, sky: 0x223044, ground: 0x4d7fb0, fill: 0.3, env: 0.7, exposure: 0.8 },
};
const KIND: Record<SceneKind, number> = { sky: 0, apron: 1, field: 1, sea: 2, deep: 3, space: 4 };

/** What the surroundings need to know: where it is, how high the ground or the water is, and the ship that leaves a wake. */
export type Spot = Pick<Look, "scene" | "sand" | "floor" | "len" | "span">;
/** Ships that leave foam behind them: length, width and whether it is a submarine (1); and where: x, z, and the way it looks (x, z). */
export interface Wakes { ships: THREE.Vector3[]; at: THREE.Vector4[] }
export const WAKES = 4;
export interface Surroundings { group: THREE.Group; air: Air; wakes: Wakes; fog: THREE.Color | null; /** Turns with the time and lets the sea and the clouds move. */ time: { value: number }; /** The light that falls on the item from all sides. */ glow: THREE.Mesh; dispose(): void }

/** What far ground fades into: the pale sky at the horizon with some of the ground's colour in it. */
const hazeOf = (kind: SceneKind, sand: boolean): THREE.Color => new THREE.Color(AIR[kind].low).lerp(new THREE.Color(sand ? 0xb9a27c : 0x77805f), kind === "apron" || kind === "field" ? 0.42 : 0);
/** `soft`: the same sky as light on the item: without the disc of the sun, a little greyer, and with bright ground below. */
function domeOf(kind: SceneKind, sand: boolean, time: { value: number }, soft = 0): THREE.Mesh {
  const a = AIR[kind], floor = new THREE.Color(kind === "sea" ? 0x2c5262 : kind === "apron" ? 0x9b9b94 : sand ? 0xc4ae86 : 0x76794f).multiplyScalar(kind === "sea" ? 1 : 1.35);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTop: { value: new THREE.Color(a.top) }, uLow: { value: new THREE.Color(a.low) }, uHaze: { value: hazeOf(kind, sand) }, uSun: { value: new THREE.Color(a.sun) }, uFloor: { value: floor }, uDir: { value: SUN }, uKind: { value: KIND[kind] }, uTime: time, uSoft: { value: soft }, uSand: { value: sand ? 1 : 0 }, uNoise: noise3(), uClouds: picture("clouds"), uDeck: picture("deck"), uEarth: picture("earth") },
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uTop, uLow, uHaze, uSun, uFloor, uDir; uniform int uKind; uniform float uTime, uSoft, uSand; uniform sampler2D uClouds, uDeck, uEarth;
${NOISE}
/** Clear air: whiter towards the horizon and around the sun. */
vec3 clear_(vec3 d) { float s = max(0.0, dot(d, uDir)); return mix(uLow, uTop, pow(max(0.0, d.y), 0.42)) + uSun * (pow(s, 6.0) * 0.12 + pow(s, 60.0) * 0.28); }
/** The clouds below at a place on the ground, seen from the middle of their picture. They pass by: two views of them, one fading in while the other has moved too far. */
vec4 deck(vec2 p) {
  float go = uTime * 190.0 / 5200.0, u = fract(go), w = abs(2.0 * u - 1.0); vec4 s = vec4(0.0);
  for (int i = 0; i < 2; i++) { vec3 e = normalize(vec3(p.x, -4900.0, p.y + (fract(go + 0.5 * float(i)) - 0.5) * 5200.0)); vec3 t = textureLod(uDeck, vec2(atan(e.x, e.z) / 6.283185, pow(asin(-e.y) / 1.570796, 0.6667)), 0.0).rgb; t.b = max(0.0, t.b - 0.07) / 0.93; s += vec4(t.rg * t.b, t.b, 0.0) * (i == 0 ? 1.0 - w : w); }
  return vec4(s.rg / max(s.b, 0.02), s.b, 0.0);
}
/** From an aircraft: clouds some kilometres below, and sea or desert under them. */
vec3 below(vec3 d) {
  float q = max(-d.y, 0.004), away = 7000.0 / q, s = max(0.0, dot(d, uDir)); vec2 dir = d.xz / q, go = vec2(0.0, uTime * 190.0), p1 = dir * 7000.0 + go;
  vec4 c = deck(dir * 4900.0); float dark = 1.0 - 0.62 * deck(dir * 7000.0 + uDir.xz / uDir.y * 2100.0 * step(0.06, q)).b * smoothstep(0.05, 0.15, q);
  vec3 r = normalize(vec3(d.x, -d.y, d.z)), sea = mix(vec3(0.008, 0.04, 0.072), clear_(r), 0.05 + 0.5 * pow(1.0 - q, 5.0)) * (0.55 + 0.45 * dark) + uSun * pow(max(0.0, dot(r, uDir)), 90.0) * 1.8 * dark * (0.6 + 0.8 * big2(p1 / 5000.0));
  vec3 land = mix(vec3(0.4, 0.29, 0.18), vec3(0.58, 0.45, 0.3), big(p1 / 60000.0)) * (0.35 + 1.3 * texture2D(uEarth, p1 / 8100.0).rgb) * (0.7 + 0.6 * big2(p1 / 17000.0)) * dark * 1.15;
  float coast = smoothstep(-0.012, 0.012, big2(p1 / 260000.0 + 0.11) - 0.53 + (big(p1 / 21000.0) - 0.5) * 0.1); vec3 g = mix(sea, land, uSand * coast);
  // The picture is coarse next to the screen: fray the edges and add small folds.
  vec2 p = dir * 4900.0 + go; float n = fine(p / 2100.0) * 0.55 + big(p / 1700.0) * 0.45, a = clamp(c.b + (n - 0.5) * 2.8 * c.b * (1.0 - c.b), 0.0, 1.0);
  vec3 cloud = uSun * pow(c.r * 1.3, 1.5) * (2.7 + (n - 0.5) * 1.1) + c.g * vec3(0.27, 0.34, 0.45) + uSun * 0.08 * pow(s, 3.0);
  g = mix(g, uLow * vec3(0.62, 0.78, 0.98), 1.0 - exp(-away / 30000.0)); g = mix(g, cloud, a);
  return mix(g, uLow, 1.0 - exp(-max(0.0, away - 6000.0) / 42000.0));
}
/** Far hills, two rows, paler the farther away. */
vec3 hills(vec3 c, vec3 d) {
  vec2 a = normalize(d.xz); float e = d.y;
  for (int i = 0; i < 2; i++) {
    float f = float(i), w = uSand > 0.5 ? 1.0 : 0.6, z = 0.2 + f * 0.33, n = texture(uNoise, vec3(a * (0.42 + f * 0.5), z)).r, fold = texture(uNoise, vec3(a * (2.1 + f * 1.7), z)).r, top = w * ((f < 0.5 ? 0.004 : 0.0015) + (f < 0.5 ? 0.15 : 0.07) * max(0.0, n - 0.36)) * (0.72 + 0.56 * fold);
    if (uSand < 0.5 && f > 0.5) top = 0.0035 + 0.005 * fold + 0.0035 * texture(uNoise, vec3(a * 9.0, 0.4)).b; // a line of trees
    float lit = 0.55 + 1.6 * (texture(uNoise, vec3(a * (2.1 + f * 1.7) + 0.02 * vec2(uDir.x, uDir.z), z + e)).r - fold) + 0.35 * dot(a, normalize(uDir.xz)) * -1.0;
    vec3 rock = (uSand > 0.5 ? vec3(0.34, 0.25, 0.18) : f > 0.5 ? vec3(0.06, 0.08, 0.035) : vec3(0.12, 0.15, 0.1)) * clamp(lit, 0.25, 1.3);
    c = mix(c, mix(rock, mix(uHaze, uLow, smoothstep(0.0, 0.012, e)), mix(1.0, f < 0.5 ? 0.74 : 0.45, smoothstep(-0.001, max(0.004, top * 0.8), e))), smoothstep(0.0006, -0.0006, e - top)); // haze lies at their feet
  }
  return c;
}
void main() {
  vec3 d = normalize(vD); float s = max(0.0, dot(d, uDir)), disc = uSoft > 0.0 ? 0.0 : smoothstep(0.99955, 0.99992, s) * 60.0; vec3 c;
  if (uKind == 4) {
    vec2 g = vec2(atan(d.z, d.x) * 120.0 * max(0.2, sqrt(1.0 - d.y * d.y)), asin(d.y) * 120.0), id = floor(g); float r = sHash(id + 3.7);
    float dim = 0.25 + 0.75 * sHash(id + 7.0), star = step(0.965, r) * smoothstep(0.16 * dim + 0.06, 0.0, length(fract(g) - 0.5 - (vec2(sHash(id + 1.3), sHash(id + 2.9)) - 0.5) * 0.6));
    c = vec3(0.004, 0.005, 0.009) + mix(vec3(1.0, 0.86, 0.72), vec3(0.8, 0.88, 1.0), sHash(id + 11.0)) * star * dim * (1.0 - step(0.001, uSoft)) + uSun * (disc * 1.5 + pow(s, 60.0) * 0.1);
  } else if (uKind == 3) {
    float up = d.y * 0.5 + 0.5; c = mix(uLow * 0.35, uTop, pow(up, 2.6));
    vec2 p = d.xz / max(0.12, d.y + 0.25); float ray = pow(big(p * 1.2 + uTime * 0.02) * big2(p * 1.7 - uTime * 0.016) * 1.5, 1.8);
    c += vec3(0.5, 0.85, 0.9) * ray * smoothstep(0.35, 0.95, d.y) * 1.6;
  } else {
    c = mix(uLow, clear_(d), smoothstep(-0.01, 0.09, d.y)) + uSun * disc;
    if (d.y > 0.0 && uKind > 0) {
      vec4 t = textureLod(uClouds, vec2(atan(d.x, d.z) / 6.283185 + uTime * 0.000012, pow(asin(min(d.y, 1.0)) / 1.570796, 0.588)), 0.0);
      // The picture is coarse next to the screen: fray its edges.
      float n = texture(uNoise, d * 2.6).r * 0.6 + texture(uNoise, d * 9.0).b * 0.4, a = clamp(t.b + (n - 0.5) * 2.6 * t.b * (1.0 - t.b), 0.0, 1.0);
      c = mix(c, uSun * t.r * (1.42 + (n - 0.5) * 0.35) + t.g * vec3(0.33, 0.42, 0.55), a);
    }
    // High thin ice clouds.
    if (d.y > 0.02 && uKind == 0) { vec2 p = d.xz / (d.y + 0.1); float n = big(p * vec2(0.5, 0.11) + 0.3) * 0.65 + big2(p * vec2(1.7, 0.4)) * 0.35; c = mix(c, uSun * 0.95 + uTop * 0.1, smoothstep(0.52, 0.74, n) * 0.42 * smoothstep(0.02, 0.25, d.y)); }
    if (uKind == 1 && d.y > -0.01 && d.y < 0.08) c = hills(c, d);
    if (d.y < 0.0) { if (uKind == 0) c = below(d); else if (uKind == 2 && uSoft > 0.0) c = mix(uFloor, clear_(vec3(d.x, -d.y, d.z)) * 0.8, 1.0 - 0.75 * smoothstep(0.0, -0.6, d.y)); /* steep waves mirror other waves, and those the sky */ else c = mix(uFloor, uHaze, exp(d.y * (uSoft > 0.0 ? 40.0 : 14.0))); }
  }
  gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), uSoft), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/** World place for the shaders of ground and water. */
const PLACE = (sh: { vertexShader: string }): void => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;"); };
/** The ground under it: a strip of concrete plates, sand or grass; it fades into the haze. */
function floorOf(kind: "apron" | "field", sand: boolean, R: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }), wide = Math.max(38, R * 3.2);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: noise3(), uA: picture(sand ? "earth" : "grass"), uAn: picture(sand ? "earth-n" : "grass-n"), uB: picture(sand ? "rock" : "litter"), uBn: picture(sand ? "rock-n" : "litter-n"), uWide: { value: wide } });
    PLACE(sh);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform sampler2D uA, uAn, uB, uBn; uniform float uWide; vec2 gSlope; float gRough;\n${NOISE}${PHOTO_GLSL}`).replace("#include <color_fragment>", /* glsl */ `
vec2 p = vW.xz, s1, s2; float far = smoothstep(18.0, 150.0, length(vW - cameraPosition)); vec3 a = photo(uA, uAn, p, ${sand ? "4.2" : "3.1"}, far, s1), b = photo(uB, uBn, p + 13.0, ${sand ? "6.5" : "3.6"}, far, s2);${sand ? "" : " a = mix(vec3(dot(a, vec3(0.3, 0.59, 0.11))), a, 0.45); b = mix(vec3(dot(b, vec3(0.3, 0.59, 0.11))), b, 0.6);"}
float n = big(p / 90.0), m = big2(p / 21.0), k = smoothstep(${sand ? "0.55, 0.63" : "0.53, 0.62"}, m * 0.6 + n * 0.4 + (a.g - 1.0) * 0.05);
vec3 g = ${sand ? "mix(mix(vec3(0.44, 0.33, 0.21), vec3(0.6, 0.47, 0.31), n) * a, vec3(0.4, 0.32, 0.23) * b, k * 0.75)" : "mix(mix(vec3(0.105, 0.12, 0.045), vec3(0.2, 0.185, 0.085), smoothstep(0.35, 0.65, n)) * a, vec3(0.19, 0.145, 0.09) * b, k * 0.8)"} * (0.8 + 0.4 * m);
gSlope = mix(s1, s2, k) * 0.9; gRough = 0.95;
${kind === "apron" ? /* glsl */ `
float edge = abs(p.x) - uWide + (big2(p / 9.0) - 0.5) * 0.5; if (edge < 0.4) {
  vec2 slab = vec2(7.5), q = p + vec2(3.75, 0.0), id = floor(q / slab), f = abs(fract(q / slab + 0.5) - 0.5) * slab, px = fwidth(p) + 1e-5; vec2 l = (1.0 - smoothstep(vec2(0.012), vec2(0.012) + px, f)) * min(vec2(1.0), 0.024 / px), w = 1.0 - smoothstep(0.0, 0.22, f);
  float joint = max(l.x, l.y), own = sHash(id), stain = smoothstep(0.52, 0.72, big(p / 26.0 + own * 3.0)), grain = fine(p / 1.1), fleck = fine(p / 0.23 + 0.4), track = exp(-pow((abs(p.x + 1.1 * (big(vec2(0.2, p.y / 160.0)) - 0.5)) - 2.3) / 0.42, 2.0)) * smoothstep(0.35, 0.7, big2(vec2(p.x / 3.0, p.y / 60.0)));
  vec3 c = vec3(0.39, 0.38, 0.35) * (0.86 + 0.2 * own) * (0.82 + 0.36 * m) * (0.86 + 0.28 * grain) * (0.93 + 0.14 * fleck); c *= 1.0 - 0.34 * stain; c *= 1.0 - 0.17 * max(w.x, w.y); c = mix(c, vec3(0.055, 0.053, 0.05), joint * 0.85); c *= 1.0 - 0.42 * track;
  float crack = 1.0 - smoothstep(0.0, 0.004 + px.x * 0.08, abs(big2(q / 11.0 + own) - 0.5)); c *= 1.0 - 0.5 * crack * step(0.72, own) * (1.0 - smoothstep(0.02, 0.09, px.x)); float oil = smoothstep(0.66, 0.74, big2(p / 5.5 + 0.23)) * smoothstep(14.0, 2.0, abs(p.x)); c *= 1.0 - 0.45 * oil;
  float line = (1.0 - smoothstep(0.075, 0.075 + px.x, abs(p.x))) + (1.0 - smoothstep(0.08, 0.08 + px.x, abs(abs(p.x) - uWide + 1.6))); c = mix(c, vec3(0.62, 0.42, 0.05) * (0.7 + 0.5 * grain), clamp(line, 0.0, 1.0) * smoothstep(0.26, 0.4, grain) * 0.85);
  float on = smoothstep(0.4, 0.0, edge); vec2 dent = vec2(fine((p + vec2(0.03, 0.0)) / 0.23 + 0.4) - fleck, fine((p + vec2(0.0, 0.03)) / 0.23 + 0.4) - fleck);
  g = mix(g, c, on); gSlope = mix(gSlope, dent * -0.55, on); gRough = mix(gRough, 0.86 - 0.3 * oil - 0.12 * track, on);
}` : ""}
diffuseColor.rgb = g;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(gSlope.x, 1.0, gSlope.y)), 0.0)).xyz);");
  };
  mat.customProgramCacheKey = () => `floor${kind}${sand}`;
  const m = new THREE.Mesh(new THREE.CircleGeometry(R * 200, 96).rotateX(-Math.PI / 2), mat);
  m.receiveShadow = true;
  return m;
}
/** What stands far behind an apron: hangars, a tower and light masts, in one piece. */
function yard(R: number, sand: boolean): THREE.Mesh {
  const wide = Math.max(38, R * 3.2), list: THREE.BufferGeometry[] = [], c = new THREE.Color(), put = (g: THREE.BufferGeometry, x: number, y: number, z: number, color: number) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute("uv"); c.set(color); f.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: f.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3)); list.push(f.translate(x, y, z)); };
  const wall = sand ? 0xb7a98c : 0x9aa19f, roof = sand ? 0x9c927c : 0x6f7b7c;
  for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const x = side * (wide + 62 + (i & 1) * 9), z = i * 74 + side * 21, h = 9.5 + ((i * 7 + 20) % 3);
    put(new THREE.BoxGeometry(44, h, 40), x, h / 2, z, wall); put(new THREE.CylinderGeometry(20.6, 20.6, 45, 40).rotateZ(Math.PI / 2).scale(1, 0.24, 1), x, h - 0.1, z, roof);
    put(new THREE.BoxGeometry(0.5, h * 0.8, 30), x - side * 22.1, h * 0.4, z, 0x2c3134); for (const d of [-9, 5]) put(new THREE.BoxGeometry(0.6, h * 0.8, 9), x - side * 22.3, h * 0.4, z + d, 0x8b9392);
    put(new THREE.CylinderGeometry(0.16, 0.3, 24, 8), side * (wide + 14), 12, z + 37, 0x8d9292); put(new THREE.BoxGeometry(0.5, 0.8, 3.4), side * (wide + 14), 24, z + 37, 0x5f6566);
  }
  put(new THREE.CylinderGeometry(3, 3.6, 27, 14), wide + 52, 13.5, -205, 0xc3beb0); put(new THREE.CylinderGeometry(6, 4.6, 5, 10), wide + 52, 29.5, -205, 0x31424a); put(new THREE.CylinderGeometry(6.6, 6.2, 1, 10), wide + 52, 32.4, -205, 0xb9b5a8);
  const g = mergeGeometries(list), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); list.forEach((x) => x.dispose()); m.name = "yard";
  return m;
}

/** Water around ships: waves of three sizes that run with the wind, gusts, white caps, foam along the ships and behind them. `flow`: how fast the water passes, metres per second. */
function seaOf(wakes: Wakes, time: { value: number }, R: number, flow: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0x12384a, roughness: 0.1, metalness: 0, envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: time, uShips: { value: wakes.ships }, uAt: { value: wakes.at }, uFlow: { value: flow }, uWaves: picture("waves"), uNoise: noise3() });
    PLACE(sh);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
varying vec3 vW; uniform float uTime, uFlow; uniform vec3 uShips[${WAKES}]; uniform vec4 uAt[${WAKES}]; uniform sampler2D uWaves; vec3 wSlope; float wFoam;
${NOISE}
${WAVES_GLSL}
float gCalm;
float foamOf(vec2 p, vec2 uShip, float uSub) {
  float t = p.y / uShip.x + 0.5, s = clamp(t, 0.0, 1.0), half_ = uShip.y * 0.47 * (uSub > 0.5 ? 0.8 : 1.0) * (s > 0.6 ? pow(max(0.0, 1.0 - pow((s - 0.6) / 0.4, 2.1)), 0.8) : 1.0);
  float side = abs(p.x) - half_, w = 0.35 + uShip.y * 0.05, along = smoothstep(-0.05, 0.03, t) * step(t, 1.0) * smoothstep(w * (1.0 + (1.0 - s) * 1.6), 0.0, side) * smoothstep(-w * 3.0, 0.0, side + w);
  float back = max(0.0, -t) * uShip.x, wide = uShip.y * 0.42 + back * 0.1, wake = step(t, 0.0) * smoothstep(wide, wide * 0.35, abs(p.x)) * exp(-back / (uShip.x * 0.9));
  float arm = uShip.x * (1.0 - t), bow = smoothstep(1.4 + arm * 0.02, 0.0, abs(abs(p.x) - uShip.y * 0.1 - arm * 0.3)) * step(t, 1.0) * exp(-arm / (uShip.x * 0.32)) * 0.8;
  gCalm = max(gCalm, step(t, 0.05) * smoothstep(wide * 1.5, wide * 0.7, abs(p.x)) * exp(-back / (uShip.x * 3.0)));
  return clamp(along + wake + bow, 0.0, 1.0);
}
float foamAt(vec2 p) {
  float f = 0.0; gCalm = 0.0;
  for (int i = 0; i < ${WAKES}; i++) { if (uShips[i].x < 0.5) continue; vec2 d = p - uAt[i].xy, a = uAt[i].zw; f = max(f, foamOf(vec2(dot(d, vec2(a.y, -a.x)), dot(d, a)), uShips[i].xy, uShips[i].z)); }
  return f;
}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
vec2 fp = vec2(vW.x, vW.z + uTime * uFlow); float gone = length(vW - cameraPosition), high, fm = foamAt(vW.xz); wSlope.xy = waves(fp, uTime, gone, high); wSlope.xy *= 1.0 - 0.62 * gCalm;
diffuseColor.rgb = mix(vec3(0.004, 0.022, 0.034), vec3(0.012, 0.075, 0.085), smoothstep(0.45, 0.85, high));
// Foam: torn into threads by the water; old foam is thinner.
float lace = big(fp / 9.0 + uTime * 0.012) * 0.42 + big2(fp / 3.1 - uTime * 0.02) * 0.33 + fine(fp / 2.3) * 0.25, cap = smoothstep(0.66, 0.84, high) * smoothstep(0.46, 0.62, big(fp / 130.0 + 0.4)) * (1.0 - smoothstep(500.0, 2600.0, gone));
wFoam = clamp(smoothstep(0.72 - fm * 0.42, 0.8 - fm * 0.24, lace) * smoothstep(0.02, 0.3, fm) + cap * smoothstep(0.4, 0.68, lace) * 0.7, 0.0, 1.0);
diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.05, 0.17, 0.18), fm * 0.7), vec3(0.72, 0.78, 0.8), wFoam * 0.92);`)
      // From afar the waves are smaller than a pixel: the water gets rougher instead.
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.07 + 0.2 * smoothstep(60.0, 2500.0, gone), 0.8, wFoam);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(-wSlope.x, 1.0, -wSlope.y)), 0.0)).xyz);");
  };
  mat.customProgramCacheKey = () => "sea";
  const m = new THREE.Mesh(new THREE.CircleGeometry(R * 150, 96).rotateX(-Math.PI / 2), mat);
  m.receiveShadow = true;
  return m;
}
/** How a ship's side looks in the water: its paint, half in the shade. */
export const toneOf = (l: Pick<Look, "coat">): THREE.Color => new THREE.Color(l.coat.main).multiplyScalar(0.62);
/** What of a ship mirrors in the water next to it: a dark, broken picture of its side, laid over the water. */
export function mirrorOf(under: THREE.Mesh, tone: THREE.Color, time: { value: number }, flow: number): void {
  const m = under.material as THREE.ShaderMaterial; Object.assign(m.uniforms, { uWaves: picture("waves"), uNoise: noise3(), uTone: { value: tone }, uTime: time, uFlow: { value: flow } });
  m.vertexShader = m.vertexShader.replace("varying vec3 vAt;", "varying vec3 vAt, vSee, vW;").replace("vAt = position;", "vAt = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; vSee = (cameraPosition - vW) * mat3(modelMatrix);");
  m.fragmentShader = m.fragmentShader.replace("varying vec3 vAt;", `varying vec3 vAt, vSee, vW; uniform sampler2D uWaves; uniform vec3 uTone; uniform float uTime, uFlow;\n${NOISE}\n${WAVES_GLSL}`).replace(/vec4 v = seenAt[^]*$/, /* glsl */ `
  float high; vec2 s = waves(vec2(vW.x, vW.z + uTime * uFlow), uTime, length(vSee), high); vec3 n = normalize(vec3(-s.x * 1.4, 1.0, -s.y * 1.4)), to_ = normalize(vSee), r = reflect(-to_, n); r.y = abs(r.y) + 0.02;
  // Two looks along the mirrored ray: at the water, and higher up where a tall ship still stands in the way.
  float hit = 1.0 - mirrors(seenAt(vAt, vec3(0.0, 1.0, 0.0)), r), far_ = 1.0 - mirrors(seenAt(vAt + r * uVSize.y * 0.35, r), r); hit = clamp(max(hit * 1.1, far_ * 0.9), 0.0, 1.0);
  float f = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(n, to_)), 4.0);
  #ifdef USE_FOG
  k = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(uTone * f, hit * hit * rim * k * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`);
}

/** The Earth below a satellite, with the game's satellite picture on it and clouds over it. */
function earthOf(R: number, time: { value: number }): THREE.Mesh {
  const r = R * 40, map = { value: null as THREE.Texture | null }, has = { value: 0 };
  new THREE.TextureLoader().load("./imagery/earth.jpg", (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; map.value = t; has.value = 1; }, undefined, () => {});
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: map, uHas: has, uDir: { value: SUN }, uTime: time, uNoise: noise3() },
    vertexShader: /* glsl */ `varying vec3 vN, vW; varying vec2 vU; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vW; varying vec2 vU; uniform sampler2D uMap; uniform float uHas, uTime; uniform vec3 uDir;
${NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float day = smoothstep(-0.12, 0.45, dot(n, uDir));
  vec3 land = uHas > 0.5 ? texture2D(uMap, vU).rgb * 1.6 : vec3(0.03, 0.09, 0.2); vec2 p = vU * vec2(46.0, 23.0); float c = smoothstep(0.5, 0.72, big(p * 0.25 + big2(p * 0.15) * 0.5 + uTime * 0.001) * 0.72 + big2(p * 1.9) * 0.28);
  vec3 col = mix(land, vec3(0.92), c * 0.85) * day; float rim = pow(1.0 - max(0.0, dot(n, v)), 6.0); col = mix(col, vec3(0.3, 0.58, 1.0) * (0.25 + 0.75 * day), clamp(0.08 + rim * 1.1, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 128, 96), mat);
  // The Middle East lies under it, the horizon runs through the picture.
  m.rotation.set(0.95, -2.35, 0, "XYZ"); m.position.set(0, -r - R * 2.6, 0);
  return m;
}
/** Small bits that drift past under water. */
function specks(R: number): THREE.Points {
  const n = 500, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; p[i] = (v - Math.floor(v) - 0.5) * R * 5; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfe6ea, size: R * 0.008, transparent: true, opacity: 0.35, depthWrite: false }));
}

/** Everything around the item. `R`: how large it is (half its longest side). `flow`: how fast the water passes a ship that stays in the middle. */
export function surround(look: Spot, R: number, flow = 3.2): Surroundings {
  const wakes: Wakes = { ships: Array.from({ length: WAKES }, () => new THREE.Vector3()), at: Array.from({ length: WAKES }, () => new THREE.Vector4(0, 0, 0, 1)) };
  if (look.scene === "sea" && look.len) wakes.ships[0]!.set(look.len, look.span, look.floor > 0 ? 1 : 0);
  const time = { value: 0 }, group = new THREE.Group(), kind = look.scene, air = AIR[kind], haze = hazeOf(kind, look.sand), dome = domeOf(kind, look.sand, time);
  group.add(dome);
  if (kind === "apron" || kind === "field") { const f = floorOf(kind, look.sand, R); f.name = "floor"; f.position.y = look.floor; group.add(f); }
  if (look.len && kind === "apron") { const y = yard(R, look.sand); y.position.y = look.floor; group.add(y); }
  if (look.len && kind === "field") { const s = scrub({ n: 1500, clear: 0.5, box: [look.span / 2 + 0.5, look.len / 2 + 0.5], out: Math.max(26, R * 5), sand: look.sand }); s.position.y = look.floor; group.add(s); }
  if (kind === "sea") { const s = seaOf(wakes, time, R, flow); s.name = "floor"; s.position.y = look.floor; group.add(s); }
  if (kind === "space") group.add(earthOf(R, time));
  if (kind === "deep") group.add(specks(R));
  return {
    group, air, time, wakes, glow: domeOf(kind, look.sand, time, 0.42), fog: kind === "sky" || kind === "space" ? null : haze,
    dispose: () => group.traverse((o) => { const m = o as THREE.Mesh; if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); if (m.geometry) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }),
  };
}
