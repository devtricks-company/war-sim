import * as THREE from "three";

/**
 * Soft shade in corners, under wings, between wheels and on the ground below. For one item it is worked out once, on
 * the graphics card: how much of the open sky every spot in and around it sees, and from which side. That is kept as
 * a small block of values in space, so it costs one look-up for each point of the picture, however complicated
 * the item is.
 */
export interface Shade { uVis: THREE.IUniform<THREE.Texture>; uVMin: THREE.IUniform<THREE.Vector3>; uVSize: THREE.IUniform<THREE.Vector3>; uVCell: THREE.IUniform<number> }

let open: THREE.Data3DTexture | null = null;
/** Nothing in the way. */
export function noShade(): Shade {
  if (!open) { open = new THREE.Data3DTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); open.format = THREE.RGBAFormat; open.needsUpdate = true; }
  return { uVis: { value: open }, uVMin: { value: new THREE.Vector3() }, uVSize: { value: new THREE.Vector3(1, 1, 1) }, uVCell: { value: 0 } };
}
/** To be put into a shader: `sees(place, side)` gives 0 (closed in) to 1 (open), both as the model has them. */
export const SHADE_GLSL = /* glsl */ `
uniform sampler3D uVis; uniform vec3 uVMin, uVSize; uniform float uVCell;
vec4 seenAt(vec3 p, vec3 n) { return texture(uVis, clamp((p + n * uVCell * 1.35 - uVMin) / uVSize, 0.0, 1.0)); }
float sees(vec4 v, vec3 n) { return clamp(v.a + dot(v.rgb - 0.50196, n), 0.0, 1.0); }
float mirrors(vec4 v, vec3 r) { return clamp(v.a * 1.05 + dot(v.rgb - 0.50196, r) * 1.7, 0.0, 1.0); }`;

const WAYS = 40, ACROSS = 7, DOWN = 6, TILE = 192;
const DIRS = Array.from({ length: WAYS }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / WAYS, a = i * 2.399963, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });

export class Shader3 {
  private done = new Map<object, { rt: THREE.WebGL3DRenderTarget; min: THREE.Vector3; size: THREE.Vector3; cell: number }>();
  private quad: THREE.Mesh; private flat = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private look: THREE.ShaderMaterial; private fill: THREE.ShaderMaterial; private solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0 });
  constructor(private r: THREE.WebGLRenderer, /** Values in one block. */ private cells = 380_000) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const vertexShader = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
    this.look = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader, uniforms: { uDeep: { value: null }, uM: { value: DIRS.map(() => new THREE.Matrix4()) }, uD: { value: DIRS }, uMin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3() }, uDims: { value: new THREE.Vector3() }, uZ: { value: 0 }, uFloor: { value: -1e9 }, uSoft: { value: 0.002 } }, fragmentShader: /* glsl */ `
uniform highp sampler2D uDeep; uniform mat4 uM[${WAYS}]; uniform vec3 uD[${WAYS}]; uniform vec3 uMin, uSize, uDims; uniform float uZ, uFloor, uSoft;
void main() {
  vec3 p = uMin + vec3(gl_FragCoord.xy, uZ + 0.5) / uDims * uSize; float a = 0.0; vec3 v = vec3(0.0);
  for (int i = 0; i < ${WAYS}; i++) {
    vec3 q = (uM[i] * vec4(p, 1.0)).xyz; float s = step(q.z - uSoft, texture2D(uDeep, q.xy).r);
    // The ground below gives back less light than the sky, and hardly any right under something.
    if (uFloor > -1e8 && uD[i].y < 0.0) s *= 0.5 * (1.0 - exp(-max(0.0, p.y - uFloor) / (0.12 * uSize.x)));
    a += s; v += s * uD[i];
  }
  gl_FragColor = vec4(0.50196 + 2.0 * v / ${WAYS}.0, a / ${WAYS}.0);
}` });
    // Spots inside the body see nothing. They take over what their neighbours outside see, or their dark would shine through the skin.
    this.fill = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader, uniforms: { uFrom: { value: null }, uDims: { value: new THREE.Vector3() }, uZ: { value: 0 } }, fragmentShader: /* glsl */ `
uniform sampler3D uFrom; uniform vec3 uDims; uniform float uZ;
void main() {
  ivec3 p = ivec3(gl_FragCoord.xy, uZ), top = ivec3(uDims) - 1; vec4 c = texelFetch(uFrom, p, 0);
  if (c.a < 0.04) { vec4 s = vec4(0.0); float n = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec4 q = texelFetch(uFrom, clamp(p + ivec3(x, y, z), ivec3(0), top), 0); if (q.a >= 0.04) { s += q; n += 1.0; } } if (n > 0.0) c = s / n; }
  gl_FragColor = c;
}` });
    this.quad = new THREE.Mesh(g, this.look); this.quad.frustumCulled = false; this.flat.add(this.quad);
  }

  /** Works it out for these shapes (kept under `key`) and hands it to the materials that use `to`. `floor`: height of the ground, if it stands on any. */
  put(key: object, shapes: readonly THREE.BufferGeometry[], to: Shade, floor?: number, /** Room around it, as a share of its length. */ room = 0.07): void {
    const had = this.done.get(key) ?? this.make(shapes, room, floor);
    this.done.set(key, had);
    to.uVis.value = had.rt.texture; to.uVMin.value.copy(had.min); to.uVSize.value.copy(had.size); to.uVCell.value = had.cell;
  }
  private make(shapes: readonly THREE.BufferGeometry[], room: number, floor?: number) {
    const box = new THREE.Box3(), r = this.r;
    for (const g of shapes) { if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox!); }
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    const s = box.getSize(new THREE.Vector3()), most = Math.max(s.x, s.y, s.z), air = most * room;
    const min = box.min.clone().subScalar(air), max = box.max.clone().addScalar(air); if (floor !== undefined) min.y = Math.min(min.y, floor - most * 0.01);
    const size = max.sub(min), cell = Math.max(Math.cbrt((size.x * size.y * size.z) / this.cells), Math.max(size.x, size.y, size.z) / 192), dims = new THREE.Vector3(...([size.x, size.y, size.z] as const).map((v) => Math.max(6, Math.round(v / cell))) as [number, number, number]);
    // One picture of how deep it is from each side, all on one sheet.
    const sheet = new THREE.WebGLRenderTarget(TILE * ACROSS, TILE * DOWN, { depthTexture: new THREE.DepthTexture(TILE * ACROSS, TILE * DOWN, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const scene = new THREE.Scene(); for (const g of shapes) { const m = new THREE.Mesh(g, this.solid); m.frustumCulled = false; scene.add(m); }
    const was = { t: r.getRenderTarget(), auto: r.autoClear, sh: r.shadowMap.autoUpdate }, mid = box.getCenter(new THREE.Vector3()), R = s.length() / 2 + cell, u = this.look.uniforms, M = u["uM"]!.value as THREE.Matrix4[];
    r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(sheet); r.clear();
    DIRS.forEach((d, i) => {
      const x = i % ACROSS, y = Math.floor(i / ACROSS), c = this.cam, up = Math.abs(d.y) > 0.9 ? X : Y; Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: 0, far: R * 4 });
      c.position.copy(mid).addScaledVector(d, R * 2); c.up.copy(up); c.lookAt(mid); c.updateMatrixWorld(); c.updateProjectionMatrix();
      sheet.viewport.set(x * TILE, y * TILE, TILE, TILE); sheet.scissor.copy(sheet.viewport); sheet.scissorTest = true; r.setRenderTarget(sheet); r.render(scene, c);
      // From the model to its place on the sheet.
      M[i]!.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).premultiply(T.set(0.5 / ACROSS, 0, 0, (x + 0.5) / ACROSS, 0, 0.5 / DOWN, 0, (y + 0.5) / DOWN, 0, 0, 0.5, 0.5, 0, 0, 0, 1));
    });
    const vol = () => { const t = new THREE.WebGL3DRenderTarget(dims.x, dims.y, dims.z, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); return t; }, a = vol(), b = vol();
    u["uDeep"]!.value = sheet.depthTexture; (u["uMin"]!.value as THREE.Vector3).copy(min); (u["uSize"]!.value as THREE.Vector3).copy(size); (u["uDims"]!.value as THREE.Vector3).copy(dims); u["uFloor"]!.value = floor ?? -1e9; u["uSoft"]!.value = (cell * 0.35) / (R * 4);
    this.quad.material = this.look; for (let z = 0; z < dims.z; z++) { u["uZ"]!.value = z; r.setRenderTarget(a, z); r.render(this.flat, this.cam); }
    const f = this.fill.uniforms; f["uFrom"]!.value = a.texture; (f["uDims"]!.value as THREE.Vector3).copy(dims);
    this.quad.material = this.fill; for (let z = 0; z < dims.z; z++) { f["uZ"]!.value = z; r.setRenderTarget(b, z); r.render(this.flat, this.cam); }
    r.setRenderTarget(was.t); r.autoClear = was.auto; r.shadowMap.autoUpdate = was.sh; sheet.depthTexture?.dispose(); sheet.dispose(); a.dispose();
    return { rt: b, min, size, cell };
  }
  /** The soft dark on the ground below an item, as a sheet that moves with it. */
  under(of: Shade, floor: number, /** Many of the same item: one sheet below each, wherever they are put. */ copies?: THREE.InstancedMesh): THREE.Mesh {
    const s = of.uVSize.value, m = of.uVMin.value, g = new THREE.PlaneGeometry(s.x, s.z).rotateX(-Math.PI / 2).translate(m.x + s.x / 2, floor + 0.012, m.z + s.z / 2);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...of }, vertexShader: /* glsl */ `varying vec3 vAt;
#include <fog_pars_vertex>
void main() { vAt = position; vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vec4 mvPosition = modelViewMatrix * p; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: /* glsl */ `varying vec3 vAt;
#include <fog_pars_fragment>
${SHADE_GLSL}
void main() {
  vec3 q = (vAt - uVMin) / uVSize; vec2 e = min(q.xz, 1.0 - q.xz) * uVSize.xz; float rim = smoothstep(0.0, uVCell * 6.0, min(e.x, e.y)), k = 1.0;
  vec4 v = seenAt(vAt, vec3(0.0, 1.0, 0.0)); float a = clamp(1.0 - sees(v, vec3(0.0, 1.0, 0.0)) * 1.06, 0.0, 1.0);
  #if defined(USE_FOG) && !defined(FOG_EXP2)
  k = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  // In the sun only the light of the sky is missing: weak where it is half open, strong right under it.
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * (0.3 + 0.62 * a) * rim * k);
}` });
    let mesh: THREE.Mesh = new THREE.Mesh(g, mat); if (copies) { const m = new THREE.InstancedMesh(g, mat, copies.count); m.instanceMatrix = copies.instanceMatrix; m.count = copies.count; m.frustumCulled = false; mesh = m; }
    mesh.renderOrder = -5; mesh.name = "under"; mesh.userData["soft"] = true;
    return mesh;
  }
  /** Forgets one item, or all. */
  drop(key?: object): void { for (const [k, v] of this.done) if (!key || k === key) { v.rt.dispose(); this.done.delete(k); } }
  dispose(): void { this.drop(); this.quad.geometry.dispose(); this.look.dispose(); this.fill.dispose(); this.solid.dispose(); }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), T = new THREE.Matrix4();
