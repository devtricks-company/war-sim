import * as THREE from "three";

/**
 * The skin of the models: up to three camouflage colours in soft or hard patches, a lighter underside, the
 * lines between the panels, and a little dirt. All of it is worked out on the graphics card from the place on
 * the model, so no pictures have to be loaded.
 */
export interface Scheme {
  /** Main colour, and up to two more with their share of the skin (0 to 1). */
  main: number; second?: readonly [color: number, share: number]; third?: readonly [color: number, share: number];
  /** Colour of the underside. */
  belly?: number;
  /** Size of the patches in metres, and how soft their edges are (0 hard, 1 soft). */
  patch?: number; soft?: number;
  rough?: number; metal?: number;
}
export interface Mark { texture: THREE.Texture; /** Middle in the model's own metres (screen axes), half size, and the side it is painted on. */ at: THREE.Vector3; size: number; on: "top" | "side" }

const NOISE = /* glsl */ `
float mHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mHash(i), mHash(i + vec3(1,0,0)), f.x), mix(mHash(i + vec3(0,1,0)), mHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mHash(i + vec3(0,0,1)), mHash(i + vec3(1,0,1)), f.x), mix(mHash(i + vec3(0,1,1)), mHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float mFbm(vec3 p) { return mNoise(p) * 0.55 + mNoise(p * 2.1 + 7.3) * 0.3 + mNoise(p * 4.3 + 3.1) * 0.15; }
// Lines between panels: a grid whose rows are shifted against each other. Fades out when the lines get thinner than a pixel.
float mLines(vec2 p, vec2 cell, float wide) {
  float row = floor(p.x / cell.x); p.y += mHash(vec3(row, 3.0, 5.0)) * cell.y; 
  vec2 g = p / cell, d = abs(fract(g + 0.5) - 0.5) * cell, w = vec2(wide) + fwidth(p) * 0.7;
  vec2 l = (1.0 - smoothstep(w * 0.5, w * 1.5, d)) * clamp(vec2(wide) / max(fwidth(p) * 0.6, vec2(1e-5)), 0.0, 1.0);
  return max(l.x, l.y);
}`;

export function paintMaterial(s: Scheme, o: { panel: number; /** How dark the lines between the panels are (0: none). */ lines?: number; marks?: readonly Mark[]; side?: THREE.Side }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s.rough ?? 0.52, metalness: s.metal ?? 0.12, side: THREE.DoubleSide });
  const c = (v: number) => ({ value: new THREE.Color(v) }), marks = (o.marks ?? []).slice(0, 5);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uC1: c(s.main), uC2: c(s.second?.[0] ?? s.main), uC3: c(s.third?.[0] ?? s.main), uShare: { value: new THREE.Vector2(s.second?.[1] ?? 0, s.third?.[1] ?? 0) },
      uBelly: c(s.belly ?? s.main), uHasBelly: { value: s.belly === undefined ? 0 : 1 }, uPatch: { value: 1 / (s.patch ?? 4) }, uSoft: { value: 0.004 + 0.07 * (s.soft ?? 0.3) }, uPanel: { value: o.panel }, uLines: { value: o.lines ?? 0.42 },
    });
    marks.forEach((m, i) => { sh.uniforms[`uM${i}`] = { value: m.texture }; sh.uniforms[`uMat${i}`] = { value: new THREE.Vector4(m.at.x, m.at.y, m.at.z, m.size) }; });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying vec3 vFace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vFace = normal;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt; varying vec3 vFace; uniform vec3 uC1, uC2, uC3, uBelly; uniform vec2 uShare; uniform float uHasBelly, uPatch, uSoft, uPanel, uLines;\n${marks.map((_, i) => `uniform sampler2D uM${i}; uniform vec4 uMat${i};`).join(" ")}\n${NOISE}\nfloat mDirt;`)
      .replace("#include <color_fragment>", /* glsl */ `
vec3 mn = normalize(vFace), an = abs(mn);
vec3 mp = vAt * uPatch; float n1 = mFbm(mp * vec3(1.0, 0.7, 0.6) + 11.0), n2 = mFbm(mp * vec3(0.9, 0.7, 0.7) + 47.0);
vec3 skin = uC1;
if (uShare.x > 0.0) skin = mix(skin, uC2, smoothstep(-uSoft, uSoft, n1 - (0.74 - uShare.x * 0.5)));
if (uShare.y > 0.0) skin = mix(skin, uC3, smoothstep(-uSoft, uSoft, n2 - (0.74 - uShare.y * 0.5)));
if (uHasBelly > 0.5) skin = mix(skin, uBelly, smoothstep(0.25, 0.45, -mn.y));
vec2 q = an.y > an.x && an.y > an.z ? vAt.zx : an.x > an.z ? vAt.zy : vAt.xy;
float far = 1.0, line = mLines(q, vec2(uPanel, uPanel * 0.62), 0.004 + uPanel * 0.004);
vec2 cell = floor(q / vec2(uPanel, uPanel * 0.62)); float tone = mHash(vec3(cell, 2.0));
mDirt = mFbm(vec3(vAt.xy * 2.2 / max(0.4, uPanel), vAt.z * 0.45 / max(0.4, uPanel)) + 5.0);
skin *= 1.0 + (tone - 0.5) * 0.12 * uLines; skin *= 0.9 + 0.2 * mDirt; skin *= 1.0 - line * uLines;
${marks.map((m, i) => `{ vec3 d = (vAt - uMat${i}.xyz) / uMat${i}.w; vec2 uv = ${m.on === "top" ? "vec2(-d.x, d.z)" : "vec2(d.z * -sign(mn.x), d.y)"} * 0.5 + 0.5; if (${m.on === "top" ? "mn.y > 0.5 && abs(d.y) < 1.0" : "an.x > 0.5 && abs(d.x) < 1.0"} && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 t = texture2D(uM${i}, uv); skin = mix(skin, t.rgb, t.a * (0.94 - line * 0.4)); } }`).join("\n")}
diffuseColor.rgb = skin * vColor.rgb;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (mDirt - 0.5) * 0.3, 0.05, 1.0);");
  };
  mat.customProgramCacheKey = () => `skin${marks.map((m) => m.on[0]).join("")}`;
  return mat;
}
