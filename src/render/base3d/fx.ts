import * as THREE from "three";
import { noise3, picture } from "../look/pictures";

/**
 * Smoke, fire, dust and sparks. Everything a clip will show is known before it starts, so every puff is
 * written into one buffer with the moment it is born, and the graphics card works out where it is and how it
 * looks at any time. That costs the processor nothing while it plays, and the clip can be paused, slowed
 * down, played again or moved to any moment.
 */
export type PuffKind = "smoke" | "fire" | "spark" | "flash" | "glow";
const KIND: Record<PuffKind, number> = { smoke: 0, fire: 1, spark: 2, flash: 3, glow: 4 };
export interface Puff {
  kind: PuffKind;
  /** Born at, and seconds it lasts. */
  t: number; life: number;
  at: readonly [number, number, number];
  v?: readonly [number, number, number];
  /** Metres across when born and when it is gone. */
  size: readonly [number, number];
  /** Smoke: 0 black to 1 white. Glow: how strong. */
  shade?: number;
  /** Smoke: how much of the ground's colour is in it (dust). */
  dust?: number;
  /** Pull of the ground, m/s². */
  g?: number;
  /** How fast it slows down, per second. */
  drag?: number;
  opacity?: number;
}

const VERT = /* glsl */ `
attribute vec3 aPos; attribute vec3 aVel; attribute vec4 aTime; attribute vec4 aSize; attribute vec4 aLook;
uniform float uT; uniform float uLoop; uniform vec3 uWind; uniform float uPx;
varying vec2 vUv; varying float vAge; varying vec4 vLook; varying float vSeed; varying float vFog; varying vec2 vUp; varying vec3 vSun; varying vec2 vSky;
uniform vec3 uDir;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  float t = uLoop > 0.0 ? mod(uT - aTime.x, uLoop) : uT - aTime.x;
  float age = t / aTime.y;
  vAge = age; vLook = aLook; vSeed = aSize.w; vUv = uv;
  if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = max(aTime.z, 0.001);
  vec3 p = aPos + aVel * (1.0 - exp(-k * t)) / k;
  p.y -= 0.5 * aTime.w * t * t;
  if (aLook.x < 1.5) p += uWind * t * smoothstep(0.0, 3.0, t);
  p.y = max(p.y, 0.4);
  float grow = aLook.x < 0.5 ? 1.0 - pow(1.0 - age, 2.2) : age;
  float size = mix(aSize.x, aSize.y, grow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // Far away a flash or a flame must not get smaller than a couple of pixels, or it would twinkle.
  if (aLook.x > 0.5) size = max(size, -mv.z * uPx * (aLook.x > 3.5 ? 26.0 : aLook.x > 2.5 ? 12.0 : 1.6));
  float a = aSize.w * 6.283 + (aLook.x < 1.5 ? t * (fract(aSize.w * 7.0) - 0.5) * 0.6 : 0.0);
  mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a)); vec2 c = turn * position.xy;
  mv.xy += c * size;
  vFog = length(mv.xyz);
  // Where the sun and the sky are for the picture of this puff, which has turned.
  vec3 sun = (viewMatrix * vec4(uDir, 0.0)).xyz; vSun = vec3(sun.xy * turn, sun.z); vSky = viewMatrix[1].xy * turn;
  vUp = vec2(p.y + size * (c.x * viewMatrix[1][0] + c.y * viewMatrix[1][1]), size * 0.3); // height above flat ground, and how softly it ends there
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTexA, uTexB; uniform vec3 uSun; uniform vec3 uAmb; uniform vec3 uDust; uniform vec3 uFog; uniform float uFogK; uniform float uGlow; uniform float uFlat;
varying vec2 vUv; varying float vAge; varying vec4 vLook; varying float vSeed; varying float vFog; varying vec2 vUp; varying vec3 vSun; varying vec2 vSky;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float kind = vLook.x; vec2 q = vUv - 0.5; float r = length(q) * 2.0;
  vec3 col; float a = 0.0, cover = 0.0; // colour, how much of it is seen, and how much it hides of what is behind
  if (kind < 1.5) {
    // Sixteen puffs, each lit once from every side: red, green, blue of the first picture from the right, the left and above; of the second from below, and through the middle; blue is how thick it is.
    float id = floor(fract(vSeed * 7.31) * 16.0); vec2 uv = (vec2(mod(id, 4.0), floor(id / 4.0)) + vUv * 0.97 + 0.015) * 0.25; vec3 A = texture2D(uTexA, uv).rgb, B = texture2D(uTexB, uv).rgb;
    float tex = max(0.0, B.b - 0.02) * 1.02;
    if (kind < 0.5) {
      // Getting old it frays from its edge.
      float thin = smoothstep(vAge * 0.3, 0.95 + vAge * 0.05, tex); a = thin * vLook.w * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 1.2);
      vec3 base = mix(vec3(0.018 + 0.8 * vLook.y), uDust, vLook.z), w = vSun * vSun; float lit = w.x * (vSun.x > 0.0 ? A.r : A.g) + w.y * (vSun.y > 0.0 ? A.b : B.r) + w.z * B.g, sky = mix(B.g, vSky.y > 0.0 ? A.b : B.r, 0.55 * abs(vSky.y));
      lit = mix(lit, 1.0, 0.12) + 0.35 * pow(max(0.0, -vSun.z), 4.0) * (1.0 - thin); // light shines through thin smoke in front of the sun
      col = base * (uAmb * (0.35 + 0.75 * sky) + uSun * lit);
      col += vec3(1.5, 0.3, 0.03) * exp(-vAge * 34.0) * (1.0 - vLook.z) * step(vLook.y, 0.4) * B.g * B.g; // lit by the fire it comes from
      col = mix(col, uFog, (1.0 - exp(-vFog * uFogK)) * 0.85); cover = a;
    } else {
      // The folds between the balls of fire are cooler; as it cools it turns to soot.
      float heat = clamp((1.3 - vAge * 1.55) * (0.32 + 1.0 * B.g) + (tex - 0.6) * 0.35, 0.0, 1.25);
      vec3 fire = mix(vec3(0.02, 0.012, 0.01), vec3(1.5, 0.16, 0.012), smoothstep(0.12, 0.38, heat)); fire = mix(fire, vec3(6.0, 1.75, 0.22), smoothstep(0.36, 0.7, heat)); fire = mix(fire, vec3(15.0, 8.8, 3.6), smoothstep(0.72, 1.12, heat));
      a = smoothstep(0.02 + vAge * 0.3, 0.85 + vAge * 0.15, tex) * vLook.w * pow(1.0 - vAge, 0.7);
      col = fire; cover = a * (0.45 + 0.5 * vAge);
    }
    #ifndef TONE_MAPPING
      // With the lens, smoke is mixed with the light behind it as in nature: that takes more of it to look as dense.
      if (kind < 0.5) { a = 1.0 - pow(1.0 - min(a, 0.995), 1.55); cover = a; }
    #endif
  } else if (kind < 2.5) {
    a = smoothstep(1.0, 0.0, r) * (1.0 - vAge);
    col = mix(vec3(7.0, 2.2, 0.4), vec3(16.0, 9.0, 4.0), smoothstep(0.6, 0.0, vAge));
  } else if (kind < 3.5) {
    a = pow(max(0.0, 1.0 - r), 2.8) * pow(1.0 - vAge, 2.0) * vLook.w;
    col = vec3(9.0, 6.2, 3.2) * uGlow;
  } else {
    a = pow(max(0.0, 1.0 - r), 3.0) * (1.0 - vAge) * vLook.y;
    col = vec3(3.6, 1.9, 0.75) * uGlow;
  }
  if (uFlat > 0.5) { float s = smoothstep(0.0, vUp.y, vUp.x); a *= s; cover *= s; }
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Only now mixed with what is behind: when drawn straight to the screen, thin smoke would come out far too light otherwise.
  gl_FragColor = vec4(gl_FragColor.rgb * a, cover);
}`;

/** The light and air the smoke is in. */
export interface Air { /** Towards the sun. */ dir: THREE.Vector3; sun: THREE.Color; ambient: THREE.Color; dust: THREE.Color; fog: THREE.Color; fogK: number; wind: THREE.Vector3; glow: number; /** The ground is flat, at height 0: smoke ends softly there instead of in a line. */ flat?: boolean }

export class Puffs {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  /** `loopS`: every puff comes again after this many seconds, for fires that burn all the time. */
  constructor(list: readonly Puff[], air: Air, loopS = 0) {
    const n = list.length, g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.setAttribute("position", quad.getAttribute("position"));
    g.setAttribute("uv", quad.getAttribute("uv"));
    g.setIndex(quad.getIndex());
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), time = new Float32Array(n * 4), size = new Float32Array(n * 4), look = new Float32Array(n * 4);
    list.forEach((p, i) => {
      pos.set(p.at, i * 3);
      vel.set(p.v ?? [0, 0, 0], i * 3);
      time.set([p.t, p.life, p.drag ?? 0, p.g ?? 0], i * 4);
      size.set([p.size[0], p.size[1], 0, ((i * 0.61803) % 1)], i * 4);
      look.set([KIND[p.kind], p.shade ?? 0.5, p.dust ?? 0, p.opacity ?? 1], i * 4);
    });
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(pos, 3));
    g.setAttribute("aVel", new THREE.InstancedBufferAttribute(vel, 3));
    g.setAttribute("aTime", new THREE.InstancedBufferAttribute(time, 4));
    g.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 4));
    g.setAttribute("aLook", new THREE.InstancedBufferAttribute(look, 4));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      // Colours come out already multiplied by how solid they are: smoke covers, fire only adds light, in one draw.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: {
        uT: { value: 0 }, uLoop: { value: loopS }, uWind: { value: air.wind }, uPx: { value: 0.001 }, uTexA: picture("puffs-a"), uTexB: picture("puffs-b"), uDir: { value: air.dir },
        uSun: { value: air.sun }, uAmb: { value: air.ambient }, uDust: { value: air.dust }, uFog: { value: air.fog }, uFogK: { value: air.fogK }, uGlow: { value: air.glow }, uFlat: { value: air.flat ? 1 : 0 },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }
  /** `px`: metres covered by one pixel at one metre away. */
  at(t: number, px: number): void { this.mat.uniforms["uT"]!.value = t; this.mat.uniforms["uPx"]!.value = px; }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ recipes
// ------------------------------------------------------------------ long trails
/** The smoke that a rocket motor leaves: one band along its path that widens, drifts and thins out. */
export interface Trail { at: (t: number) => readonly [number, number, number]; from: number; to: number; /** Metres wide at first and at the end. */ size: readonly [number, number]; life: number; shade: number; opacity: number }

export class Trails {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  constructor(list: readonly Trail[], air: Air, N = 56) {
    const pos: number[] = [], dir: number[] = [], info: number[] = [], look: number[] = [], idx: number[] = [];
    list.forEach((l, k) => {
      const seed = (k * 0.61803) % 1;
      let run = 0, before = l.at(l.from);
      for (let i = 0; i <= N; i++) {
        const t = l.from + ((l.to - l.from) * i) / N, p = l.at(t), q = l.at(t + 0.02), o = l.at(t - 0.02), n = pos.length / 3;
        run += Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]);
        before = p;
        for (const side of [-1, 1]) { pos.push(...p); dir.push(q[0] - o[0], q[1] - o[1], q[2] - o[2]); info.push(t, side, run, l.life); look.push(l.size[0], l.size[1], l.shade + seed * 1e-3, l.opacity); }
        if (i < N) idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aDir", new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute("aInfo", new THREE.Float32BufferAttribute(info, 4));
    g.setAttribute("aLook", new THREE.Float32BufferAttribute(look, 4));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: { uT: { value: 0 }, uPx: { value: 0.001 }, uWind: { value: air.wind }, uNoise: noise3(), uDir: { value: air.dir }, uSun: { value: air.sun }, uAmb: { value: air.ambient }, uFog: { value: air.fog }, uFogK: { value: air.fogK } },
      vertexShader: /* glsl */ `
attribute vec3 aDir; attribute vec4 aInfo; attribute vec4 aLook; uniform float uT, uPx; uniform vec3 uWind, uDir;
varying float vAge, vSide, vRun, vWide, vFog; varying vec2 vLook, vLit;
void main() {
  float t = uT - aInfo.x; vAge = t / aInfo.w; vSide = aInfo.y; vRun = aInfo.z; vLook = aLook.zw;
  vec3 p = position + uWind * max(0.0, t) * (0.6 + 0.8 * sin(aInfo.z * 0.004 + aLook.z * 900.0));
  vWide = mix(aLook.x, aLook.y, 1.0 - pow(1.0 - clamp(vAge, 0.0, 1.0), 2.0));
  vec3 see = cameraPosition - p, across = normalize(cross(normalize(aDir), see));
  // It is round: which part of it the sun shines on, sideways and from the front.
  vLit = vec2(dot(uDir, across), dot(uDir, normalize(cross(across, normalize(aDir))) * sign(dot(cross(across, normalize(aDir)), see))));
  float thin = distance(cameraPosition, p) * uPx * 1.1; // never thinner than a pixel or two
  p += across * vSide * max(vWide * 0.62, thin);
  vec4 mv = viewMatrix * vec4(p, 1.0); vFog = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform sampler3D uNoise; uniform vec3 uSun, uAmb, uFog; uniform float uFogK;
varying float vAge, vSide, vRun, vWide, vFog; varying vec2 vLook, vLit;
void main() {
  if (vAge < 0.0 || vAge > 1.0) discard;
  // Balls about as wide as the trail, with smaller ones on them.
  float w = max(vWide, 0.5), z = vLook.x * 700.0 + vAge * 0.25; vec2 q = vec2(vRun / (w * 7.0), vSide * 0.09);
  float n = texture(uNoise, vec3(q, z)).r * 0.6 + texture(uNoise, vec3(q * 2.7 + 0.3, z)).g * 0.4, b = texture(uNoise, vec3(q * 1.6, z + 0.5)).b, edge = 1.0 - vSide * vSide, torn = smoothstep(0.015, 0.3, vAge);
  float body = edge - (0.62 - n) * 2.6 * torn - (b - 0.5) * 0.5 * torn, a = vLook.y * smoothstep(0.0, 0.62, body) * smoothstep(0.0, 0.01, vAge) * pow(1.0 - vAge, 1.2);
  #ifndef TONE_MAPPING
    a = 1.0 - pow(1.0 - min(a, 0.995), 1.4);
  #endif
  if (a < 0.004) discard;
  float up = vSide + (b - 0.5) * 1.1, lit = clamp(0.5 + 0.5 * (vLit.x * up + vLit.y * sqrt(max(0.0, 1.0 - vSide * vSide))) + (n - 0.5) * 1.1, 0.06, 1.0);
  vec3 c = vec3(0.018 + 0.8 * vLook.x) * (uAmb * (0.6 + 0.4 * n) + uSun * (lit + pow(clamp(-vLit.y, 0.0, 1.0), 3.0) * (0.3 + 0.5 * vSide * vSide))); // in front of the sun it glows through
  gl_FragColor = vec4(mix(c, uFog, (1.0 - exp(-vFog * uFogK)) * 0.8), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }
  at(t: number, px: number): void { this.mat.uniforms["uT"]!.value = t; this.mat.uniforms["uPx"]!.value = px; }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

export type Rnd = () => number;
export const seeded = (seed: number): Rnd => { let s = (Math.abs(Math.round(seed)) % 2147483645) + 1; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
type At = readonly [number, number, number];
const out3 = (r: Rnd, up = 0): [number, number, number] => { const a = r() * 6.283, y = up + (1 - up) * (r() * 2 - 1), k = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * k, y, Math.sin(a) * k]; };

/** Something blows up on the ground. `s` is the size of the fireball in metres. */
export function groundBlast(o: Puff[], r: Rnd, t: number, at: At, s: number, wet = false): void {
  const [x, y, z] = at;
  o.push({ kind: "flash", t, life: 0.3, at: [x, y + s * 0.4, z], size: [s * 7, s * 5] }, { kind: "glow", t, life: 1.8, at: [x, y + s * 0.6, z], size: [s * 10, s * 7], shade: 0.55 });
  if (wet) {
    // In the water: a white column that goes up and falls back.
    for (let i = 0; i < 40; i++) { const d = out3(r, 0.3), v = s * (0.6 + 1.1 * r()); o.push({ kind: "smoke", t: t + r() * 0.12, life: 2.6 + 2.4 * r(), at: [x + d[0] * s * 0.3, y, z + d[2] * s * 0.3], v: [d[0] * v * 0.35, v * (1.1 + 1.1 * r()), d[2] * v * 0.35], size: [s * 0.4, s * 1.5], shade: 0.95, g: 9.8, drag: 0.35, opacity: 0.85 }); }
    return;
  }
  // The fireball rolls up, turns into dark smoke, and throws dust out along the ground.
  for (let i = 0; i < 26; i++) { const d = out3(r, 0.1), v = s * (0.6 + 1.7 * r()); o.push({ kind: "fire", t: t + r() * 0.12, life: 0.9 + 1.5 * r(), at: [x + d[0] * s * 0.3, y + s * 0.3, z + d[2] * s * 0.3], v: [d[0] * v, d[1] * v + s * 0.75, d[2] * v], size: [s * 0.9, s * (1.9 + 1.2 * r())], drag: 2 }); }
  for (let i = 0; i < 36; i++) { const d = out3(r, 0.2), v = s * (0.25 + 0.6 * r()); o.push({ kind: "smoke", t: t + 0.12 + r() * 1.3, life: 11 + 11 * r(), at: [x + d[0] * s * 0.5, y + s * 0.4, z + d[2] * s * 0.5], v: [d[0] * v, 6 + s * 0.62 * r() + v, d[2] * v], size: [s * 1.0, s * (3 + 2.6 * r())], shade: 0.02 + 0.16 * r(), dust: 0.08 + 0.2 * r(), drag: 0.3, opacity: 0.85 }); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, v = s * (1.6 + 2 * r()); o.push({ kind: "smoke", t, life: 4 + 4 * r(), at: [x, y + 1, z], v: [Math.cos(a) * v, 1.5 + 3 * r(), Math.sin(a) * v], size: [s * 0.5, s * (1.8 + 1.4 * r())], dust: 1, drag: 1.2, opacity: 0.6 }); }
  for (let i = 0; i < 40; i++) { const d = out3(r, 0.25), v = s * (1.6 + 2.8 * r()); o.push({ kind: "spark", t, life: 1 + 2 * r(), at: [x, y + s * 0.2, z], v: [d[0] * v, d[1] * v + s, d[2] * v], size: [1 + s * 0.03, 0.4], g: 9.8, drag: 0.25 }); }
}
/** Something is hit in the air: a flash, a dark ball of smoke, and burning pieces that fall. */
export function airBlast(o: Puff[], r: Rnd, t: number, at: At, s: number, v: At, wreck: boolean, bright = 1): void {
  const [x, y, z] = at, b = s * bright; // seen from close by, the flash must not fill the whole picture
  o.push({ kind: "flash", t, life: 0.4, at, size: [b * 12, b * 8] }, { kind: "glow", t, life: 1.1, at, size: [b * 12, b * 5], shade: 0.7 });
  for (let i = 0; i < 12; i++) { const d = out3(r), k = s * (0.8 + 1.8 * r()); o.push({ kind: "fire", t, life: 0.45 + 0.6 * r(), at, v: [d[0] * k + v[0] * 0.12, d[1] * k + v[1] * 0.12, d[2] * k + v[2] * 0.12], size: [s * 0.6, s * 1.7], drag: 3 }); }
  for (let i = 0; i < 16; i++) { const d = out3(r), k = s * (0.7 + 1.5 * r()); o.push({ kind: "smoke", t: t + 0.05 + r() * 0.2, life: 6 + 7 * r(), at, v: [d[0] * k + v[0] * 0.1, d[1] * k + v[1] * 0.1, d[2] * k + v[2] * 0.1], size: [s * 0.8, s * (2.6 + 2 * r())], shade: 0.18 + 0.4 * r(), drag: 1.5, opacity: 0.7 }); }
  if (!wreck) return;
  for (let i = 0; i < 5; i++) {
    // Each piece keeps some of the speed it had, and leaves its own thin trail.
    const d = out3(r), k = 18 + 45 * r(), pv = [v[0] * 0.28 + d[0] * k, v[1] * 0.18 + d[1] * k + 14, v[2] * 0.28 + d[2] * k] as const, fall = Math.min(9, 1.2 + Math.sqrt(Math.max(1, y) / 4.9));
    for (let j = 0; j < 16; j++) {
      const s0 = (j / 16) * fall * 0.8, slow = (1 - Math.exp(-0.25 * s0)) / 0.25, p: At = [x + pv[0] * slow, y + pv[1] * slow - 4.9 * s0 * s0, z + pv[2] * slow];
      if (p[1] < 0) break;
      o.push({ kind: "fire", t: t + s0, life: 0.45, at: p, size: [s * 0.32, s * 0.12] }, { kind: "smoke", t: t + s0, life: 2.6 + 2 * r(), at: p, v: [0, 1, 0], size: [s * 0.25, s * 0.95], shade: 0.35, opacity: 0.4 });
    }
  }
}
/** A fire that keeps burning from `t` until `end`, with its smoke. */
export function fire(o: Puff[], r: Rnd, t: number, end: number, at: At, s: number, every = 0.16): void {
  for (let x = t; x < end; x += every) {
    const j = (r() - 0.5) * s * 1.3, k = (r() - 0.5) * s * 1.3;
    o.push({ kind: "fire", t: x, life: 0.8 + 0.7 * r(), at: [at[0] + j, at[1] + s * 0.2, at[2] + k], v: [1, 6 + 6 * r(), 0.5], size: [s * 0.95, s * 0.35], opacity: 0.95 });
    if (r() < 0.7) o.push({ kind: "smoke", t: x + 0.35, life: 13 + 9 * r(), at: [at[0] + j, at[1] + s * 0.8, at[2] + k], v: [0, 9 + 4 * r(), 0], size: [s * 0.8, s * (3.6 + 2.6 * r())], shade: 0.02 + 0.07 * r(), drag: 0.08, opacity: 0.72 });
  }
}
