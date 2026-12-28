import * as THREE from "three";
import type { Look } from "./catalog";

/** The places an item is shown in: sky, apron, field, sea, deep water and space. All worked out on the graphics card; only the Earth uses the game's own satellite picture. */
export type SceneKind = Look["scene"];
export const SUN = new THREE.Vector3(0.52, 0.62, 0.46).normalize();
const NOISE = /* glsl */ `
float sHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y); }
float sFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * sNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.1; a *= 0.5; } return s; }`;

interface Air { top: number; low: number; sun: number; sunPower: number; sky: number; ground: number; fill: number; env: number; exposure: number }
const AIR: Record<SceneKind, Air> = {
  sky: { top: 0x1f57a6, low: 0xaccbe3, sun: 0xfff1dc, sunPower: 3.5, sky: 0xdde5ec, ground: 0xb3bcc4, fill: 0.4, env: 0.8, exposure: 1.0 },
  apron: { top: 0x3b74b8, low: 0xc6d6e0, sun: 0xffefd6, sunPower: 3.3, sky: 0xdde4ea, ground: 0x8f8a7e, fill: 0.45, env: 0.7, exposure: 0.98 },
  field: { top: 0x3b74b8, low: 0xd0d8dc, sun: 0xffecd0, sunPower: 3.3, sky: 0xdde4ea, ground: 0x9a8a6c, fill: 0.45, env: 0.65, exposure: 0.98 },
  sea: { top: 0x356fb2, low: 0xc0d3de, sun: 0xfff1dc, sunPower: 3.3, sky: 0xdde4ea, ground: 0x4a6a78, fill: 0.45, env: 0.75, exposure: 0.98 },
  deep: { top: 0x3f93b0, low: 0x0f4459, sun: 0xc4f0f6, sunPower: 4.6, sky: 0xa5dfea, ground: 0x2a6478, fill: 2.6, env: 1.3, exposure: 1.15 },
  space: { top: 0x000000, low: 0x000000, sun: 0xffffff, sunPower: 4.2, sky: 0x223044, ground: 0x4d7fb0, fill: 0.55, env: 0.8, exposure: 1.0 },
};
const KIND: Record<SceneKind, number> = { sky: 0, apron: 1, field: 1, sea: 2, deep: 3, space: 4 };

export interface Surroundings { group: THREE.Group; air: Air; fog: THREE.Color | null; /** Turns with the time and lets the sea and the clouds move. */ time: { value: number }; /** The light that falls on the item from all sides. */ glow: THREE.Mesh; dispose(): void }

/** `soft`: the same sky as light on the item, a little greyer, so that shadows do not turn blue. */
function domeOf(kind: SceneKind, sand: boolean, time: { value: number }, soft = 0): THREE.Mesh {
  const a = AIR[kind], floor = kind === "sea" ? 0x2c5262 : kind === "apron" ? 0x8d8d87 : sand ? 0xb5a27e : 0x6f7a50;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTop: { value: new THREE.Color(a.top) }, uLow: { value: new THREE.Color(a.low) }, uSun: { value: new THREE.Color(a.sun) }, uFloor: { value: new THREE.Color(floor) }, uDir: { value: SUN }, uKind: { value: KIND[kind] }, uTime: time, uSoft: { value: soft } },
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uTop, uLow, uSun, uFloor, uDir; uniform int uKind; uniform float uTime, uSoft;
${NOISE}
void main() {
  vec3 d = normalize(vD); float s = max(0.0, dot(d, uDir)); vec3 c;
  if (uKind == 4) {
    vec2 g = vec2(atan(d.z, d.x) * 120.0 * max(0.2, sqrt(1.0 - d.y * d.y)), asin(d.y) * 120.0), id = floor(g); float r = sHash(id + 3.7);
    float dim = 0.25 + 0.75 * sHash(id + 7.0), star = step(0.965, r) * smoothstep(0.16 * dim + 0.06, 0.0, length(fract(g) - 0.5 - (vec2(sHash(id + 1.3), sHash(id + 2.9)) - 0.5) * 0.6));
    c = vec3(0.004, 0.005, 0.009) + mix(vec3(1.0, 0.86, 0.72), vec3(0.8, 0.88, 1.0), sHash(id + 11.0)) * star * dim + uSun * (pow(s, 2200.0) * 40.0 + pow(s, 60.0) * 0.12);
  } else if (uKind == 3) {
    float up = d.y * 0.5 + 0.5; c = mix(uLow * 0.35, uTop, pow(up, 2.6));
    vec2 p = d.xz / max(0.12, d.y + 0.25); float ray = pow(sNoise(p * 5.0 + uTime * 0.12) * sNoise(p * 7.0 - uTime * 0.09), 1.6);
    c += vec3(0.5, 0.85, 0.9) * ray * smoothstep(0.35, 0.95, d.y) * 1.4;
  } else {
    float h = max(0.0, d.y); c = mix(uLow, uTop, pow(h, 0.42));
    c += uSun * (pow(s, 8.0) * 0.13 + pow(s, 120.0) * 0.35 + smoothstep(0.9996, 0.99992, s) * 18.0);
    if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.12) * 0.8 + vec2(0.0, -uTime * 0.0022); float n = sFbm(p * 1.4 + 3.0), a = smoothstep(0.5, 0.82, n) * smoothstep(0.01, 0.2, d.y) * (uKind == 0 ? 0.3 : 0.62); c = mix(c, mix(vec3(0.72, 0.77, 0.83), vec3(1.0), smoothstep(0.5, 0.9, n)), a); }
    if (d.y < 0.0) {
      if (uKind == 0) { // far below: a layer of clouds over blue haze
        float q = -d.y + 0.02; vec2 p = d.xz / q * 0.55 + vec2(0.0, -uTime * 0.012);
        float n = sFbm(p * 1.1 + 9.0), lit = sFbm(p * 1.1 + 9.0 + uDir.xz * 0.12), a = smoothstep(0.38, 0.62, n);
        vec3 deep = mix(vec3(0.12, 0.27, 0.42), vec3(0.2, 0.36, 0.46), sNoise(p * 0.4)), cloud = mix(vec3(0.62, 0.7, 0.79), vec3(1.0, 0.99, 0.97), clamp(0.55 + (n - lit) * 5.0, 0.0, 1.0));
        c = mix(mix(deep, cloud, a), uLow, exp(-q * 7.0));
      } else c = mix(uFloor, uLow, exp(d.y * 14.0));
    }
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

/** The ground under it: concrete plates, sand or grass; it fades into the haze. */
function floorOf(kind: "apron" | "field", sand: boolean, R: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms["uSize"] = { value: R };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform float uSize;\n${NOISE}`).replace("#include <color_fragment>", kind === "apron" ? /* glsl */ `
vec2 p = vW.xz; vec2 slab = vec2(7.5), id = floor(p / slab), f = abs(fract(p / slab + 0.5) - 0.5) * slab; vec2 wide = vec2(0.035) + fwidth(p) * 0.7;
float joint = max((1.0 - smoothstep(wide.x * 0.5, wide.x * 1.5, f.x)) * min(1.0, 0.05 / max(fwidth(p.x), 1e-4)), (1.0 - smoothstep(wide.y * 0.5, wide.y * 1.5, f.y)) * min(1.0, 0.05 / max(fwidth(p.y), 1e-4)));
float n = sFbm(p * 0.35), fine = sFbm(p * 9.0);
vec3 g = vec3(0.4, 0.395, 0.375) * (0.9 + 0.16 * sHash(id)) * (0.82 + 0.3 * n) * (0.92 + 0.14 * fine);
g *= 1.0 - 0.5 * joint; g *= 1.0 - 0.3 * smoothstep(0.62, 0.8, sFbm(p * 0.8 + 31.0));
float line = 1.0 - smoothstep(0.075, 0.075 + fwidth(p.x) * 1.4 + 0.01, abs(p.x)); g = mix(g, vec3(0.72, 0.55, 0.12) * (0.75 + 0.3 * fine), line * 0.8);
diffuseColor.rgb = g;` : /* glsl */ `
vec2 p = vW.xz; float n = sFbm(p * 0.12), m = sFbm(p * 0.9 + 5.0), fine = sFbm(p * 11.0);
vec3 g = ${sand ? "mix(vec3(0.55, 0.43, 0.28), vec3(0.68, 0.56, 0.38), n) * (0.86 + 0.2 * m) * (0.84 + 0.3 * fine); g = mix(g, vec3(0.42, 0.33, 0.22), smoothstep(0.66, 0.78, sFbm(p * 2.6 + 9.0)) * 0.4)" : "mix(vec3(0.13, 0.155, 0.065), vec3(0.22, 0.22, 0.1), n) * (0.75 + 0.45 * m) * (0.6 + 0.75 * fine); g = mix(g, vec3(0.27, 0.21, 0.13), smoothstep(0.58, 0.74, sFbm(p * 0.35 + 41.0)) * 0.8)"};
diffuseColor.rgb = g;`);
  };
  mat.customProgramCacheKey = () => `floor${kind}${sand}`;
  const m = new THREE.Mesh(new THREE.CircleGeometry(R * 60, 64).rotateX(-Math.PI / 2), mat);
  m.receiveShadow = true;
  return m;
}

/** Water around a ship: waves that move, foam along its side and behind it. */
function seaOf(look: Look, time: { value: number }, R: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0x12384a, roughness: 0.16, metalness: 0.05, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: time, uShip: { value: new THREE.Vector2(look.len, look.span) }, uSub: { value: look.floor > 0 ? 1 : 0 } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
varying vec3 vW; uniform float uTime, uSub; uniform vec2 uShip;
${NOISE}
float wave(vec2 p) { vec2 q = p + vec2(0.0, uTime * 3.2); return sFbm(q * 0.045 + uTime * 0.03) * 2.6 + sFbm(q * vec2(0.24, 0.2) - uTime * vec2(0.12, 0.05)) * 0.75 + sNoise(q * 1.5 + uTime * 0.6) * 0.07; }
float foamAt(vec2 p) {
  float t = p.y / uShip.x + 0.5, s = clamp(t, 0.0, 1.0), half_ = uShip.y * 0.47 * (uSub > 0.5 ? 0.8 : 1.0) * (s > 0.6 ? pow(max(0.0, 1.0 - pow((s - 0.6) / 0.4, 2.1)), 0.8) : 1.0);
  float side = abs(p.x) - half_, w = 0.35 + uShip.y * 0.05, along = step(0.0, t) * step(t, 1.0) * smoothstep(w * (1.0 + (1.0 - s) * 1.6), 0.0, side) * smoothstep(-w * 3.0, 0.0, side + w);
  float back = max(0.0, -t) * uShip.x, wide = uShip.y * 0.42 + back * 0.1, wake = step(t, 0.0) * smoothstep(wide, wide * 0.35, abs(p.x)) * exp(-back / (uShip.x * 0.9));
  float arm = uShip.x * (1.0 - t), bow = smoothstep(1.4 + arm * 0.02, 0.0, abs(abs(p.x) - uShip.y * 0.1 - arm * 0.3)) * step(t, 1.0) * exp(-arm / (uShip.x * 0.32)) * 0.8;
  return clamp(along + wake + bow, 0.0, 1.0);
}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
float gone = length(vW.xz - cameraPosition.xz), step_ = 0.12 + gone * 0.0035, h0 = wave(vW.xz), hx = wave(vW.xz + vec2(step_, 0.0)), hz = wave(vW.xz + vec2(0.0, step_));
vec3 wn = normalize(vec3((h0 - hx) / step_, 1.0 / (0.55 + 0.0), (h0 - hz) / step_)); normal = normalize((viewMatrix * vec4(mix(wn, vec3(0.0, 1.0, 0.0), clamp(gone / 6000.0, 0.0, 0.7)), 0.0)).xyz);`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
float crest = wave(vW.xz); diffuseColor.rgb = mix(vec3(0.012, 0.05, 0.075), vec3(0.03, 0.13, 0.155), smoothstep(1.2, 2.6, crest));
vec2 fp = vec2(vW.x, vW.z + uTime * 3.2); float lace = sFbm(fp * 0.9) * 0.6 + sFbm(fp * 3.1) * 0.4, foam = smoothstep(0.78 - foamAt(vW.xz) * 0.62, 0.92 - foamAt(vW.xz) * 0.5, lace) * step(0.02, foamAt(vW.xz));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.88), foam * 0.85);`);
  };
  mat.customProgramCacheKey = () => "sea";
  const m = new THREE.Mesh(new THREE.CircleGeometry(R * 60, 96).rotateX(-Math.PI / 2), mat);
  m.receiveShadow = true;
  return m;
}

/** The Earth below a satellite, with the game's satellite picture on it and clouds over it. */
function earthOf(R: number, time: { value: number }): THREE.Mesh {
  const r = R * 40, map = { value: null as THREE.Texture | null }, has = { value: 0 };
  new THREE.TextureLoader().load("./imagery/earth.jpg", (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; map.value = t; has.value = 1; }, undefined, () => {});
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: map, uHas: has, uDir: { value: SUN }, uTime: time },
    vertexShader: /* glsl */ `varying vec3 vN, vW; varying vec2 vU; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vW; varying vec2 vU; uniform sampler2D uMap; uniform float uHas, uTime; uniform vec3 uDir;
${NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float day = smoothstep(-0.12, 0.45, dot(n, uDir));
  vec3 land = uHas > 0.5 ? texture2D(uMap, vU).rgb * 1.6 : vec3(0.03, 0.09, 0.2); vec2 p = vU * vec2(46.0, 23.0); float c = smoothstep(0.54, 0.8, sFbm(p + sFbm(p * 0.6) * 1.6 + uTime * 0.004));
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

/** Everything around the item. `R`: how large it is (half its longest side). */
export function surround(look: Look, R: number): Surroundings {
  const time = { value: 0 }, group = new THREE.Group(), kind = look.scene, air = AIR[kind], dome = domeOf(kind, look.sand, time);
  group.add(dome);
  if (kind === "apron" || kind === "field") { const f = floorOf(kind, look.sand, R); f.position.y = look.floor; group.add(f); }
  if (kind === "sea") { const s = seaOf(look, time, R); s.position.y = look.floor; group.add(s); }
  if (kind === "space") group.add(earthOf(R, time));
  if (kind === "deep") group.add(specks(R));
  return {
    group, air, time, glow: domeOf(kind, look.sand, time, 0.55), fog: kind === "sky" || kind === "space" ? null : new THREE.Color(kind === "deep" ? 0x0f4459 : air.low),
    dispose: () => group.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }),
  };
}
