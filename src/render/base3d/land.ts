import * as THREE from "three";
import { GROUND_LAND, GROUND_PICTURE, GROUND_PLACES } from "../../data/ground-list";
import { isLand } from "../../sim";
import type { ImageryManifest } from "../imagery";
import { noise3, picture } from "../look/pictures";
import { PHOTO_GLSL, WAVES_GLSL } from "../look/surfaces";
import { grainTexture } from "./grain";

/**
 * The real ground around a base: a satellite picture, the hills, the water, and the runways, piers and
 * buildings that are on the map there. The files are made by scripts/fetch-ground.ts. A place that has none
 * (a base built during the war, a group in the open) gets plain ground in the colours of the wide picture.
 *
 * In the 3D view x is east, z is south and y is up, in metres from the base.
 */
export interface LandFile {
  height: { lo: number; step: number; data: string };
  runways: number[][];
  taxiways: number[][];
  aprons: number[][];
  piers: { p?: number[]; l?: number[] }[];
  buildings: number[][];
  water: { near: number[]; far: number[] } | null;
}
export interface Land {
  file: LandFile | null;
  /** Height above the base, metres. The ground is flat close in, where the base stands. */
  height(x: number, z: number): number;
  wet(x: number, z: number): boolean;
  near: THREE.Texture | null;
  far: THREE.Texture | null;
  mask: { near: THREE.Texture; far: THREE.Texture } | null;
  /** How uneven the picture is there, 0 to about 1: high where there are buildings and roads. */
  busy(x: number, z: number): number;
  /** Middle colour of the ground, for dust and for places without a picture. */
  colour: THREE.Color;
}

/** The place in the files that is this one, or none: within half a kilometre. */
export function groundPlace(lat: number, lon: number): number {
  const k = Math.cos((lat * Math.PI) / 180);
  let best = -1, least = 0.5;
  GROUND_PLACES.forEach((p, i) => { const km = Math.hypot(p[0] - lat, (p[1] - lon) * k) * 111; if (km < least) { least = km; best = i; } });
  return best;
}
/** Run lengths (land first) back into squares: 1 is water. */
export function unpackMask(runs: readonly number[], n: number): Uint8Array {
  const out = new Uint8Array(n * n);
  let at = 0, v = 0;
  for (const r of runs) { if (v) out.fill(1, at, at + r); at += r; v = 1 - v; }
  return out;
}

/**
 * Where the sea is around a place that has no file of its own (a base built during the war), from the country outlines
 * of the map: `n` squares to a side, `m` metres across, 1 is water. Null where there is none.
 */
export function seaMask(lat: number, lon: number, n: number, m: number): Uint8Array | null {
  // 65 looks to a side, as the outlines are no finer than that, and a smooth line between them.
  const c = 65, S = n / (c - 1), k = 111_320 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)), look = new Uint8Array(c * c), out = new Uint8Array(n * n);
  let any = false;
  for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) if (!isLand({ lat: lat - ((j / (c - 1) - 0.5) * m) / 111_320, lon: lon + ((i / (c - 1) - 0.5) * m) / k })) any = !!(look[j * c + i] = 1);
  if (!any) return null;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = Math.floor(i / S), b = Math.floor(j / S), u = (i + 0.5) / S - a, v = (j + 0.5) / S - b, at = (x: number, y: number) => look[y * c + x]!;
    out[j * n + i] = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v > 0.5 ? 1 : 0;
  }
  return out;
}

const jsons = new Map<string, Promise<unknown>>();
const json = <T>(url: string): Promise<T> => {
  if (!jsons.has(url)) jsons.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }).catch((e: unknown) => { jsons.delete(url); throw e; }));
  return jsons.get(url) as Promise<T>;
};
const texture = (c: HTMLCanvasElement, colours = true): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(c);
  if (colours) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
async function crop(url: string, sx: number, sy: number, sw: number, sh: number, size: number): Promise<HTMLCanvasElement> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const img = await createImageBitmap(await res.blob(), sx, sy, sw, sh);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, size, size);
  img.close();
  return c;
}
/** The land for tens of kilometres around, cut from the globe's own satellite pictures. */
async function wide(lat: number, lon: number): Promise<HTMLCanvasElement | null> {
  const m = await json<ImageryManifest>("./imagery/manifest.json");
  const dLat = GROUND_LAND.m / 2 / 111_320, dLon = dLat / Math.cos((lat * Math.PI) / 180);
  const p = m.patches.find(({ bbox: [w, s, e, n] }) => lon - dLon > w && lon + dLon < e && lat - dLat > s && lat + dLat < n);
  const [file, [w, s, e, n]] = p ? [p.file, p.bbox] as const : [m.global.file, [-180, -90, 180, 90]] as const;
  const blob = await (await fetch(`./imagery/${file}`)).blob(), whole = await createImageBitmap(blob), { width, height } = whole;
  whole.close();
  const x = ((lon - dLon - w) / (e - w)) * width, y = ((n - lat - dLat) / (n - s)) * height;
  return crop(`./imagery/${file}`, x, y, Math.max(2, ((2 * dLon) / (e - w)) * width), Math.max(2, ((2 * dLat) / (n - s)) * height), 256);
}
const mean = (c: HTMLCanvasElement, box: [number, number, number, number]): [number, number, number] => {
  const d = c.getContext("2d")!.getImageData(...box).data, s: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { s[0] += d[i]!; s[1] += d[i + 1]!; s[2] += d[i + 2]!; }
  return s.map((v) => v / (d.length / 4)) as [number, number, number];
};

export async function loadLand(lat: number, lon: number, atSea: boolean): Promise<Land> {
  const n = atSea ? -1 : groundPlace(lat, lon), { px, across, m: picM } = GROUND_PICTURE, G = GROUND_LAND;
  const per = across * across;
  const [file, near, far] = await Promise.all([
    n < 0 ? null : json<LandFile[]>(`./ground/land-${Math.floor(n / G.perFile)}.json`).then((a) => a[n % G.perFile] ?? null).catch(() => null),
    n < 0 || !GROUND_PLACES[n]![2] ? null : crop(`./ground/pictures-${Math.floor(n / per)}.jpg`, (n % across) * px, Math.floor((n % per) / across) * px, px, px, px).catch(() => null),
    atSea ? null : wide(lat, lon).catch(() => null),
  ]);
  if (far) {
    // The wide picture is older and has other light: shift its colours to those of the near one, so that the edge
    // does not show. Without a near one, make it as light as fields and steppe are: from space green land is nearly black.
    const k = Math.round((picM / G.m) * 256), b = mean(far, [128 - k / 2, 128 - k / 2, k, k]), grey = Math.max(6, b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11), up = Math.max(1, 104 / grey);
    const a = near ? mean(near, [0, 0, px, px]) : ([0, 1, 2] as const).map((i) => b[i] * up * 0.3 + (up > 1 ? [118, 110, 80][i]! : grey * [1.12, 1, 0.8][i]!) * 0.7);
    const g = far.getContext("2d")!, d = g.getImageData(0, 0, 256, 256), f = a.map((v, i) => Math.min(near ? 2.2 : 8, Math.max(0.5, v / Math.max(6, b[i]!))));
    for (let i = 0; i < d.data.length; i += 4) for (let c = 0; c < 3; c++) d.data[i + c] = d.data[i + c]! * f[c]!;
    g.putImageData(d, 0, 0);
  }
  const heights = file ? Uint8Array.from(atob(file.height.data), (c) => c.charCodeAt(0)) : null;
  const raw = (x: number, z: number): number => {
    if (!heights || !file) return 0;
    const u = Math.min(G.grid - 1.001, Math.max(0, (x / G.m + 0.5) * (G.grid - 1))), v = Math.min(G.grid - 1.001, Math.max(0, (z / G.m + 0.5) * (G.grid - 1)));
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, at = (a: number, b: number) => heights[b * G.grid + a]!;
    return ((at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv) * file.height.step + file.height.lo;
  };
  const here = raw(0, 0), flat = file?.runways.length ? 3300 : 1500;
  // Made from the outlines, the coast can be drawn finer than the files have it.
  const farN = file ? G.far : 512;
  let nearWet = file?.water ? unpackMask(file.water.near, G.near) : null, farWet = file?.water ? unpackMask(file.water.far, G.far) : null;
  if (!file && !atSea) {
    nearWet = seaMask(lat, lon, G.near, G.nearM); farWet = seaMask(lat, lon, farN, G.m);
    if (nearWet || farWet) { nearWet ??= new Uint8Array(G.near * G.near); farWet ??= new Uint8Array(farN * farN); }
  }
  const maskTexture = (m: Uint8Array, size: number) => {
    const d = new Uint8Array(size * size);
    m.forEach((v, i) => (d[i] = v * 255));
    const t = new THREE.DataTexture(d, size, size, THREE.RedFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  // The spread of brightness in squares of 80 m: open desert is even, a camp is not.
  const Q = 5, qn = px / Q, uneven = new Float32Array(qn * qn);
  if (near) {
    const d = near.getContext("2d")!.getImageData(0, 0, px, px).data;
    for (let j = 0; j < qn; j++) for (let i = 0; i < qn; i++) {
      let a = 0, b = 0;
      for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) { const k = ((j * Q + y) * px + i * Q + x) * 4, v = (d[k]! + d[k + 1]! + d[k + 2]!) / 765; a += v; b += v * v; }
      uneven[j * qn + i] = Math.sqrt(Math.max(0, b / (Q * Q) - (a / (Q * Q)) ** 2)) * 12;
    }
  }
  const tone = near ? mean(near, [0, 0, px, px]) : far ? mean(far, [118, 118, 20, 20]) : null;
  return {
    file,
    height: (x, z) => { const r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (r - flat) / 3500)); return k <= 0 ? 0 : (raw(x, z) - here) * k * k * (3 - 2 * k); },
    wet: (x, z) => {
      if (atSea) return true;
      const at = (m: Uint8Array | null, size: number, w: number) => { const i = Math.floor((x / w + 0.5) * size), j = Math.floor((z / w + 0.5) * size); return !!m && i >= 0 && j >= 0 && i < size && j < size && m[j * size + i] === 1; };
      return Math.max(Math.abs(x), Math.abs(z)) < G.nearM / 2 ? at(nearWet, G.near, G.nearM) : at(farWet, farN, G.m);
    },
    busy: (x, z) => { const i = Math.floor((x / picM + 0.5) * qn), j = Math.floor((z / picM + 0.5) * qn); return i < 0 || j < 0 || i >= qn || j >= qn ? 0 : uneven[j * qn + i]!; },
    near: near ? texture(near) : null,
    far: far ? texture(far) : null,
    mask: nearWet && farWet ? { near: maskTexture(nearWet, G.near), far: maskTexture(farWet, farN) } : null,
    colour: tone ? new THREE.Color().setRGB(tone[0] / 255, tone[1] / 255, tone[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(0x8a7f66),
  };
}

// ------------------------------------------------------------------ drawing it
export interface GroundLook { sky: { top: THREE.Color; low: THREE.Color }; sunDir: THREE.Vector3; sun: THREE.Color; time: { value: number }; /** How fast the water goes past, m/s. */ flow: THREE.Vector2 }

/** The ground and the water in one piece: one shape, with the picture on it and the water where the map has water. */
export function buildGround(land: Land, atSea: boolean, look: GroundLook): THREE.Mesh {
  const N = 150, half = 30_000, pos: number[] = [], idx: number[] = [];
  const spread = (i: number) => { const u = (i / N) * 2 - 1; return Math.sign(u) * (Math.abs(u) * 0.12 + Math.abs(u) ** 2.6 * 0.88) * half; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = spread(i), z = spread(j); pos.push(x, land.height(x, z) - (land.wet(x, z) && Math.hypot(x, z) > 7000 ? 4 : 0), z); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color: 0xffffff });
  const one = new THREE.DataTexture(new Uint8Array([atSea ? 255 : 0]), 1, 1, THREE.RedFormat);
  one.needsUpdate = true;
  const green = land.colour.g > land.colour.r * 0.96;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uNear: { value: land.near }, uFar: { value: land.far }, uGrain: { value: grainTexture() }, uTone: { value: land.colour }, uHas: { value: new THREE.Vector2(land.near ? 1 : 0, land.far ? 1 : 0) },
      uMaskNear: { value: land.mask?.near ?? one }, uMaskFar: { value: land.mask?.far ?? one }, uSpan: { value: new THREE.Vector4(GROUND_PICTURE.m, GROUND_LAND.m, GROUND_LAND.nearM, 0) },
      uTop: { value: look.sky.top }, uLow: { value: look.sky.low }, uSunDir: { value: look.sunDir }, uSunCol: { value: look.sun }, uTime: look.time, uFlow: { value: look.flow }, uTint: { value: green ? 0.3 : 0.85 }, uNoise: noise3(), uWaves: picture("waves"), uA: picture(green ? "grass" : "earth"), uAn: picture(green ? "grass-n" : "earth-n"),
    });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
varying vec3 vW;
uniform sampler2D uNear, uFar, uGrain, uMaskNear, uMaskFar; uniform vec3 uTone, uTop, uLow, uSunDir, uSunCol; uniform vec2 uHas; uniform vec4 uSpan; uniform float uTime, uTint; uniform vec2 uFlow; uniform sampler3D uNoise; uniform sampler2D uWaves, uA, uAn;
float gWet; vec2 gSlope;
float big(vec2 p) { return texture(uNoise, vec3(p, 0.37)).r; }
${PHOTO_GLSL}
${WAVES_GLSL}`)
      .replace("#include <map_fragment>", /* glsl */ `
vec2 w = vW.xz; float away = max(abs(w.x), abs(w.y)), dist = length(vW - cameraPosition);
vec2 un = vec2(w.x / uSpan.x + 0.5, 0.5 - w.y / uSpan.x), uf = vec2(w.x / uSpan.y + 0.5, 0.5 - w.y / uSpan.y);
float inner = (1.0 - smoothstep(uSpan.x * 0.40, uSpan.x * 0.495, away)) * uHas.x;
vec3 wideCol = mix(uTone, texture2D(uFar, clamp(uf, 0.004, 0.996)).rgb, uHas.y);
vec2 nu = clamp(un, 0.001, 0.999);
// Close by, a square of the picture is wider than a lorry: soften it there and let the fine ground take over.
float close = 1.0 - smoothstep(250.0, 1500.0, dist);
vec3 c = mix(wideCol, mix(texture2D(uNear, nu).rgb, texture2D(uNear, nu, 3.5).rgb, close * 0.6), inner);
c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.18);
// Real ground close by: a photo at three sizes takes over from the satellite picture.
float wide_ = texture2D(uGrain, w / 900.0).g, mid = texture2D(uGrain, w / 210.0).r, fine = texture2D(uGrain, w / 34.0).r, here = 1.0 - smoothstep(700.0, 4200.0, dist);
vec3 rel = photo(uA, uAn, w, 4.6, smoothstep(24.0, 260.0, dist), gSlope); rel = mix(vec3(dot(rel, vec3(0.3, 0.59, 0.11))), rel, uTint); gSlope *= 0.95 * here * (1.0 - smoothstep(300.0, 2500.0, dist));
c *= mix(vec3(1.0), rel, 0.92 * here) * (1.0 + (mid - 0.5) * 0.5 * (1.0 - smoothstep(900.0, 5000.0, dist)) + (fine - 0.5) * 0.35 * here); c *= 1.0 + (wide_ - 0.5) * mix(0.35, 0.0, inner);
vec2 mn = vec2(w.x / uSpan.z + 0.5, w.y / uSpan.z + 0.5), mf = vec2(w.x / uSpan.y + 0.5, w.y / uSpan.y + 0.5);
float m = mix(texture2D(uMaskFar, clamp(mf, 0.0, 1.0)).r, texture2D(uMaskNear, clamp(mn, 0.0, 1.0)).r, 1.0 - step(uSpan.z * 0.495, away));
gWet = smoothstep(0.42, 0.58, m + (fine - 0.5) * 0.1);
vec3 sea = mix(vec3(0.012, 0.05, 0.075), wideCol * 0.25, 0.25);
diffuseColor.rgb = mix(c * vec3(0.93, 0.9, 0.85), sea, gWet);`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (gWet < 0.5) normal = normalize(normal + (viewMatrix * vec4(gSlope.x, 0.0, gSlope.y, 0.0)).xyz);")
      .replace("#include <opaque_fragment>", /* glsl */ `
if (gWet > 0.01) {
  float high; vec2 sl = waves(w - uFlow * uTime, uTime, dist, high) * 0.85;
  vec3 nn = normalize(vec3(-sl.x, 1.0, -sl.y));
  vec3 view = normalize(cameraPosition - vW); float up = max(0.02, dot(nn, view));
  vec3 re = reflect(-view, nn); re.y = abs(re.y);
  vec3 sky = mix(uLow, uTop, pow(clamp(re.y, 0.0, 1.0), 0.5));
  float fres = 0.03 + 0.97 * pow(1.0 - up, 5.0);
  float glint = pow(max(0.0, dot(re, uSunDir)), 420.0) * 34.0 + pow(max(0.0, dot(re, uSunDir)), 30.0) * 0.18;
  outgoingLight = mix(outgoingLight, outgoingLight * (1.0 - fres) + sky * min(fres, 0.75) + uSunCol * glint * 0.2, gWet);
}
#include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.name = "ground";
  return mesh;
}
