import * as THREE from "three";
import { noise3, picture } from "../look/pictures";
import { SHADE_GLSL, type Shade } from "../look/shade";

/**
 * The surfaces of the models. Paint: up to three camouflage colours in soft or hard patches, a lighter underside,
 * thin lines and rivets between the plates, streaks along the airflow, dust on vehicles, rust and a wet band on
 * ships. Metal, rubber, glass and plain parts wear in the same way. All of it is worked out on the graphics card
 * from the place on the model, so models need no pictures of their own. Every surface also takes the soft shade of
 * its item (../look/shade.ts).
 */
export interface Scheme {
  /** Main colour, and up to two more with their share of the skin (0 to 1). */
  main: number; second?: readonly [color: number, share: number]; third?: readonly [color: number, share: number];
  /** Colour of the underside. */
  belly?: number;
  /** Size of the patches in metres, and how soft their edges are (0 hard, 1 soft). */
  patch?: number; soft?: number;
  /** Patches made of squares of this size, metres. */
  pixel?: number;
  rough?: number; metal?: number;
}
export interface Mark { texture: THREE.Texture; /** Middle in the model's own metres (screen axes), half size, and the side it is painted on. */ at: THREE.Vector3; size: number; on: "top" | "side" }
/** How it gets old: aircraft streak, vehicles collect dust from the ground up, ships rust and are wet at the water. */
export type Wear = "air" | "land" | "sea" | "clean";
export interface Dress { shade: Shade; wear: Wear; /** Height of the ground or the water on the model. */ base: number; /** Colour of the dust around it. */ dust: number }
export type Surface = "paint" | "plain" | "metal" | "rubber" | "glass";

const HEAD = /* glsl */ `
varying vec3 vAt, vFace, vEye; uniform sampler3D uNoise; uniform sampler2D uScratch; uniform vec3 uDust; uniform float uBase;
${SHADE_GLSL}
float mHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** The skin rises and falls by this much, metres: turns the normal without any picture. */
vec3 bumped(vec3 pos, vec3 n, float h, float face) {
  vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face;
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g);
}
float mark(float d, float wide, float px) { return (1.0 - smoothstep(wide * 0.5, wide * 0.5 + px, d)) * wide / (wide + px); }
// Plates: rows shifted against each other, some cut in two, some with a small hatch. x: line, y: rivet, z: a number for the plate, w: how close the line is.
vec4 plates(vec2 p, vec2 cell) {
  vec2 px = max(fwidth(p), vec2(1e-5)); float row = floor(p.x / cell.x), one = max(px.x, px.y); p.y += mHash(vec2(row, 3.0)) * cell.y * 3.0;
  vec2 id = vec2(row, floor(p.y / cell.y)), f = fract(p / cell) * cell, size = cell; float r = mHash(id + 0.5), cut = 0.3 + 0.4 * fract(r * 37.0);
  if (r < 0.36) { float s = cell.y * cut; if (f.y < s) size.y = s; else { f.y -= s; size.y -= s; id.y += 0.5; } }
  else if (r > 0.68) { float s = cell.x * cut; if (f.x < s) size.x = s; else { f.x -= s; size.x -= s; id.x += 0.5; } }
  vec2 d = min(f, size - f); float wide = 0.0045 + cell.x * 0.0012, line = max(mark(d.x, wide, px.x), mark(d.y, wide, px.y)), rivet = 0.0;
  float own = mHash(id + 7.0); vec2 h = size * (0.35 + 0.3 * vec2(own, fract(own * 13.0))), half_ = min(vec2(0.17, 0.11) * (0.7 + own), size * 0.28), o = abs(f - h) - half_ + 0.03;
  if (own > 0.62 && cell.x > 0.6) { float b = abs(length(max(o, 0.0)) + min(max(o.x, o.y), 0.0) - 0.03); line = max(line, mark(b, wide * 0.8, one)); }
  if (one < 0.006) { vec2 e = d.x < d.y ? vec2(d.x, f.y) : vec2(d.y, f.x); rivet = (1.0 - smoothstep(0.0032, 0.0032 + one, length(vec2(e.x - 0.02, (fract(e.y / 0.055) - 0.5) * 0.055)))) * (1.0 - smoothstep(0.003, 0.006, one)); }
  return vec4(line, rivet, mHash(id + 2.0), 1.0 - smoothstep(0.0, 0.05 + cell.x * 0.02, min(d.x, d.y)));
}
float mDirt, mFine, mHigh, mWet; vec3 sn;`;

/** Colours of the camouflage, before anything gets old. */
const COLOURS = /* glsl */ `
vec3 at_ = uPixel > 0.0 ? (floor(vAt / uPixel) + 0.5) * uPixel : vAt, mp = at_ * uPatch * 0.25; float n1 = texture(uNoise, mp * vec3(1.0, 0.7, 0.6) + 0.13).r, n2 = texture(uNoise, mp * vec3(0.9, 0.7, 0.7) + 0.57).g;
vec3 skin = uC1;
if (uShare.x > 0.0) skin = mix(skin, uC2, smoothstep(-uSoft, uSoft, n1 - (0.74 - uShare.x * 0.5)));
if (uShare.y > 0.0) skin = mix(skin, uC3, smoothstep(-uSoft, uSoft, n2 - (0.74 - uShare.y * 0.5)));
if (uHasBelly > 0.5) skin = mix(skin, uBelly, smoothstep(0.25, 0.45, -mn.y));
vec4 plate = uLines > 0.0 ? plates(q, vec2(uPanel, uPanel * 0.62)) : vec4(0.0, 0.0, 0.5, 0.0);`;
const AGE: Record<Wear, string> = {
  clean: `skin *= 0.96 + 0.08 * mDirt;`,
  // Air runs from the nose back: so do the streaks. The sun bleaches what faces up.
  air: /* glsl */ `
float streak = texture(uNoise, vec3(vAt.xy / 1.7, vAt.z / 16.0) + 0.31).g, blot = texture(uNoise, vec3(vAt.xy / 5.0, vAt.z / 9.0)).r;
skin *= 1.0 + (streak - 0.5) * 0.3 + (blot - 0.5) * 0.24 + (mFine - 0.5) * 0.07; skin *= 1.0 - 0.2 * smoothstep(0.5, 0.75, blot) * smoothstep(0.1, -0.7, mn.y);
float lum = dot(skin, vec3(0.3, 0.59, 0.11)); skin = mix(skin, vec3(lum) * 1.12, 0.22 * clamp(mn.y, 0.0, 1.0) * smoothstep(0.35, 0.7, mDirt)); mDirt = mix(mDirt, streak, 0.5);`,
  land: /* glsl */ `
float up = max(0.0, vAt.y - uBase), dust = exp(-up * 1.5) * (0.1 + 1.2 * mDirt) + smoothstep(0.55, 0.95, mn.y) * (0.12 + 0.5 * smoothstep(0.42, 0.7, mDirt)), drip = texture(uNoise, vec3(vAt.x / 1.3, vAt.y / 9.0, vAt.z / 1.3)).r;
float bend = length(fwidth(mn)) / max(length(fwidth(vAt)), 1e-5), worn = smoothstep(10.0, 34.0, bend) * smoothstep(0.44, 0.66, mFine) * (1.0 - smoothstep(0.004, 0.03, length(fwidth(vAt))));
skin *= 0.88 + 0.24 * mDirt + (mFine - 0.5) * 0.12; skin *= 1.0 - 0.22 * smoothstep(0.52, 0.72, drip) * step(an.y, 0.6); skin = mix(skin, vec3(0.17, 0.165, 0.155), worn * 0.55); skin = mix(skin, uDust * (0.8 + 0.4 * mFine), clamp(dust * 0.72, 0.0, 0.82)); mDirt = mix(mDirt, 1.0, clamp(dust, 0.0, 1.0) * 0.6);`,
  // Rust runs down from edges and openings; near the water the hull is dark and wet, with a line of salt above it.
  sea: /* glsl */ `
float down = vAt.y - uBase, drip = texture(uNoise, vec3(vAt.x / 2.6, vAt.y / 42.0, vAt.z / 2.6) + 0.2).g, spot = texture(uNoise, vAt / 15.0 + 0.6).r, thin = texture(uNoise, vec3(vAt.x / 0.9, vAt.y / 20.0, vAt.z / 0.9)).b, wall = 1.0 - smoothstep(0.3, 0.7, an.y);
skin *= 0.9 + 0.2 * mDirt + (mFine - 0.5) * 0.08; skin *= 1.0 - 0.16 * wall * smoothstep(0.45, 0.75, drip); skin *= 1.0 - 0.22 * (1.0 - wall) * smoothstep(0.48, 0.7, spot);
float rust = wall * smoothstep(0.56, 0.74, drip) * smoothstep(0.5, 0.66, spot) * smoothstep(0.35, 0.7, thin) + 0.35 * plate.w * smoothstep(0.6, 0.75, spot) * step(0.01, uLines);
skin = mix(skin, vec3(0.2, 0.085, 0.035), clamp(rust, 0.0, 1.0) * 0.6); mWet = wall * (1.0 - smoothstep(0.3, 1.5, down + (spot - 0.5) * 1.6)); skin = mix(skin, vec3(0.75), 0.14 * wall * smoothstep(1.0, 1.7, down) * (1.0 - smoothstep(1.7, 3.4, down)) * smoothstep(0.4, 0.7, thin)); skin *= 1.0 - 0.55 * mWet;
mHigh += wall * 0.012 * (texture(uNoise, vec3(vAt.x / 9.0, vAt.y / 7.0, vAt.z / 7.0)).g - 0.5);`,
};
const BODY: Record<Surface, (wear: Wear, marks: readonly Mark[]) => string> = {
  paint: (wear, marks) => `${COLOURS}
${AGE[wear]}
skin *= 1.0 + (plate.z - 0.5) * 0.13 * uLines; skin *= 1.0 - (plate.x * 0.62 + plate.y * 0.25) * min(1.0, uLines * 2.0); skin *= 1.0 - plate.w * 0.2 * uLines * smoothstep(0.35, 0.7, mFine);
mHigh += (plate.y * 0.0006 - plate.x * 0.0014) * step(0.01, uLines) + (texture(uNoise, vAt / 3.1).g - 0.5) * 0.004;
${marks.map((m, i) => `{ vec3 d = (vAt - uMat${i}.xyz) / uMat${i}.w; vec2 uv = ${m.on === "top" ? "vec2(-d.x, d.z)" : "vec2(d.z * -sign(mn.x), d.y)"} * 0.5 + 0.5; if (${m.on === "top" ? "mn.y > 0.5 && abs(d.y) < 1.0" : "an.x > 0.5 && abs(d.x) < 1.0"} && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 t = texture2D(uM${i}, uv); skin = mix(skin, t.rgb * (0.86 + 0.24 * mDirt), t.a * (0.92 - plate.x * 0.4)); } }`).join("\n")}
diffuseColor.rgb = skin * vColor.rgb * diffuse;`,
  plain: (wear) => `vec3 skin = diffuse * vColor.rgb; vec4 plate = vec4(0.0); const float uLines = 0.0;
${AGE[wear]}
mHigh += (texture(uNoise, vAt / 0.7).b - 0.5) * 0.0012 + (mDirt - 0.5) * 0.003;
diffuseColor.rgb = skin;`,
  metal: () => /* glsl */ `vec3 skin = diffuse * vColor.rgb; vec3 scr = texture2D(uScratch, q / 0.9).rgb; mDirt = mix(mDirt, scr.b, 0.4);
skin *= 0.8 + 0.4 * mDirt; mHigh += (scr.r - 0.5) * 0.0004; mFine = scr.g; diffuseColor.rgb = skin;`,
  rubber: (wear) => `vec3 skin = diffuse * vColor.rgb * (0.75 + 0.5 * mDirt); ${wear === "land" || wear === "clean" ? "skin = mix(skin, uDust * 0.8, clamp((0.06 + 0.6 * exp(-max(0.0, vAt.y - uBase) * 2.6)) * (0.15 + mDirt), 0.0, 0.55));" : ""}
mHigh += (mFine - 0.5) * 0.0025; diffuseColor.rgb = skin;`,
  glass: () => `diffuseColor.rgb = diffuse * vColor.rgb;`,
};

/** Gives a material one of these surfaces. `scheme`: only for paint. */
export function surface(mat: THREE.MeshStandardMaterial, kind: Surface, d: Dress, p?: { scheme: Scheme; panel: number; lines: number; marks: readonly Mark[] }): THREE.MeshStandardMaterial {
  const c = (v: number) => ({ value: new THREE.Color(v) }), marks = (p?.marks ?? []).slice(0, 5), s = p?.scheme;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: noise3(), uScratch: picture("metal"), uDust: c(d.dust), uBase: { value: d.base }, ...d.shade });
    if (p && s) Object.assign(sh.uniforms, {
      uC1: c(s.main), uC2: c(s.second?.[0] ?? s.main), uC3: c(s.third?.[0] ?? s.main), uShare: { value: new THREE.Vector2(s.second?.[1] ?? 0, s.third?.[1] ?? 0) },
      uBelly: c(s.belly ?? s.main), uHasBelly: { value: s.belly === undefined ? 0 : 1 }, uPatch: { value: 1 / (s.patch ?? 4) }, uSoft: { value: 0.004 + 0.07 * (s.soft ?? 0.3) }, uPixel: { value: s.pixel ?? 0 }, uPanel: { value: p.panel }, uLines: { value: p.lines },
    });
    marks.forEach((m, i) => { sh.uniforms[`uM${i}`] = { value: m.texture }; sh.uniforms[`uMat${i}`] = { value: new THREE.Vector4(m.at.x, m.at.y, m.at.z, m.size) }; });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vFace, vEye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vFace = normal; vEye = (cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz) * mat3(modelMatrix);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${HEAD}\n${kind === "paint" ? "uniform vec3 uC1, uC2, uC3, uBelly; uniform vec2 uShare; uniform float uHasBelly, uPatch, uSoft, uPixel, uPanel, uLines;" : ""}\n${marks.map((_, i) => `uniform sampler2D uM${i}; uniform vec4 uMat${i};`).join(" ")}`)
      .replace("#include <color_fragment>", `
vec3 mn = normalize(vFace), an = abs(mn); sn = gl_FrontFacing ? mn : -mn; vec2 q = an.y > an.x && an.y > an.z ? vAt.zx : an.x > an.z ? vAt.zy : vAt.xy;
mDirt = texture(uNoise, vAt / 4.3 + 0.4).r; mFine = texture(uNoise, vAt / 0.55).b; mHigh = 0.0; mWet = 0.0;
${BODY[kind](d.wear, marks)}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${kind === "glass" ? "" : `roughnessFactor = clamp(roughnessFactor + (mDirt - 0.5) * ${kind === "metal" ? "0.5" : "0.42"} + (mFine - 0.5) * ${kind === "metal" ? "0.3" : "0.12"} - mWet * 0.45, 0.06, 1.0);`}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${kind === "glass" ? "" : "normal = bumped(-vViewPosition, normal, mHigh, faceDirection);"}`)
      // Light from all sides only comes in where the sky is seen; between bright walls a little bounces on.
      .replace("#include <aomap_fragment>", /* glsl */ `#include <aomap_fragment>
{ vec4 v_ = seenAt(vAt, sn); float op = sees(v_, sn); vec3 al = material.diffuseColor; vec3 few = max(vec3(op), ((op * (2.0404 * al - 0.3324) + (-4.7951 * al + 0.6417)) * op + (2.7552 * al + 0.6903)) * op);
reflectedLight.indirectDiffuse *= few; reflectedLight.indirectSpecular *= mirrors(v_, reflect(-normalize(vEye), sn)) * mix(1.0, op, 0.5); reflectedLight.directDiffuse *= smoothstep(-0.05, 0.16, op); }`);
    // Clear glass shows what is behind it and still mirrors the sky at full strength.
    if (kind === "glass") sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `
{ float slant = 1.0 - abs(dot(normal, normalize(vViewPosition))); diffuseColor.a = clamp(diffuseColor.a + 0.55 * slant * slant * slant, 0.0, 1.0); outgoingLight = totalDiffuse + totalSpecular / max(diffuseColor.a, 0.05) + totalEmissiveRadiance; }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${kind}|${d.wear}|${marks.map((m) => m.on[0]).join("")}`;
  return mat;
}

/** The flame behind an engine: only adds light, soft at its sides, fading to its end. */
export function flame(): THREE.ShaderMaterial {
  const color = new THREE.Color(1, 1, 1), mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uC: { value: color } },
    vertexShader: "varying vec3 vN, vV, vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vC = color; gl_Position = projectionMatrix * p; }",
    fragmentShader: /* glsl */ `varying vec3 vN, vV, vC; uniform vec3 uC;
void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = vC * uC; gl_FragColor = vec4(c * (1.6 * f * f + 5.0 * pow(f, 6.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  // Burnt items turn dark through `color`, and so does this.
  return Object.assign(mat, { color });
}
