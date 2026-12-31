import * as THREE from "three";

/**
 * Many items of one type at a base. They are drawn in two ways: from afar as a simple shape, and close to the camera
 * with the detailed model of the 3D view of one item (./fine.ts). Which one is which changes with the camera, so
 * where they stand and when each one is hit is kept here, apart from what draws them.
 */
export const NEVER = 1e9;
export interface Stand { x: number; /** Height of the ground, the deck or the water there. */ y: number; z: number; turn: number }
export type CrowdKind = "aircraft" | "ship" | "launcher" | "vehicle";

export class Crowd {
  /** Seconds into the clip when each one is hit. */
  readonly hit: Float32Array;
  /** Goes up with every change of what is hit. */
  version = 0;
  constructor(readonly id: string, readonly kind: CrowdKind, readonly at: readonly Stand[], readonly simple: THREE.InstancedMesh, /** Longest side, metres. */ readonly size: number, /** How high its middle is above the ground on the simple shape. */ readonly sits: number, /** Some of the launchers stand raised. */ readonly raised = true) {
    this.hit = new Float32Array(at.length).fill(NEVER);
    prepare(simple, at.length, kind === "ship" ? 0 : 0.35);
    this.fill(simple, at.map((_, i) => i), sits);
  }
  /** Lets a mesh draw these ones. `lift`: how high the middle of its shape is above the ground. */
  fill(m: THREE.InstancedMesh, which: readonly number[], lift: number, turn = 0): void {
    const hit = m.geometry.getAttribute("aHit") as THREE.InstancedBufferAttribute;
    which.forEach((k, i) => { const p = this.at[k]!; m.setMatrixAt(i, M.compose(V.set(p.x, p.y + lift, p.z), Q.setFromAxisAngle(UP, p.turn + turn), ONE)); hit.setX(i, this.hit[k]!); });
    m.count = which.length; m.instanceMatrix.needsUpdate = true; hit.needsUpdate = true;
    const under = m.userData["under"] as THREE.InstancedMesh | undefined; if (under) under.count = m.count;
  }
}
const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
/** Gives a mesh of many what `burnt` needs: when each one is hit, and how far it falls in. */
export function prepare(m: THREE.InstancedMesh, n: number, soft: number): void {
  m.geometry.setAttribute("aHit", new THREE.InstancedBufferAttribute(new Float32Array(n).fill(NEVER), 1));
  m.geometry.setAttribute("aSoft", new THREE.InstancedBufferAttribute(new Float32Array(n).fill(soft), 1));
  m.frustumCulled = false;
}

/** Hits that burn only the part of a ship around them: x, z, reach and when. */
export const SCORCHES = 16;
export type Scorch = THREE.IUniform<THREE.Vector4[]>;
export const noScorch = (): Scorch => ({ value: Array.from({ length: SCORCHES }, () => new THREE.Vector4(0, 0, 0, NEVER)) });
export const SCORCH_GLSL = /* glsl */ `
uniform vec4 uScorch[${SCORCHES}];
float scorched(vec3 w, float t) {
  float k = 0.0, wild = 1.0 + 0.17 * sin(w.x * 0.9 + w.y * 1.3) + 0.13 * sin(w.z * 1.1 - w.y * 0.7) + 0.08 * sin(w.x * 2.9 - w.z * 2.3 + w.y * 3.1);
  for (int i = 0; i < ${SCORCHES}; i++) { vec4 h = uScorch[i]; if (h.z <= 0.0) break; k = max(k, smoothstep(h.w, h.w + 0.5, t) * smoothstep(h.z * 1.3, h.z * 0.6, distance(w.xz, h.xy) * wild)); }
  return k;
}`;

/** Lets a finished material turn black when its item is hit, and sink a little; ships burn only around the hit. */
export function burnt(mat: THREE.Material, time: { value: number }, floor: number, ship?: Scorch): THREE.Material {
  const was = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    was(s, r);
    Object.assign(s.uniforms, { uT: time, uFoot: { value: floor }, ...(ship ? { uScorch: ship } : {}) });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aHit, aSoft; uniform float uT, uFoot; varying float vBurnt; varying vec3 vPlace;")
      .replace("#include <project_vertex>", `vBurnt = smoothstep(aHit, aHit + 0.5, uT); transformed.y = uFoot + (transformed.y - uFoot) * (1.0 - smoothstep(aHit + 0.1, aHit + 1.7, uT) * aSoft * (0.62 + 0.25 * sin(position.x * 3.7 + position.z * 5.1)));
vPlace = transformed;
#ifdef USE_INSTANCING
vPlace = (instanceMatrix * vec4(transformed, 1.0)).xyz;
#endif
#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vBurnt; varying vec3 vPlace; uniform float uT; float gBurnt; ${ship ? SCORCH_GLSL : ""}`)
      .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>\ngBurnt = ${ship ? "max(vBurnt, scorched(vPlace, uT))" : "vBurnt"}; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.075, 0.068, 0.062), gBurnt);`)
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - gBurnt; roughnessFactor = mix(roughnessFactor, 0.95, gBurnt);");
  };
  mat.customProgramCacheKey = () => `${key()}|burnt${ship ? "S" : ""}`;
  return mat;
}
