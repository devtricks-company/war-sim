import * as THREE from "three";

/**
 * Stones, tufts of grass and low bushes on open ground: without them it says nothing about size or speed. Thinner
 * farther out. Around a middle, or (`ahead`) along a way in +z.
 */
export interface Scrub { n: number; sand: boolean; /** Nothing nearer than this to the middle, or to the line of the way; nothing at all inside `box` (half its width and length). */ clear: number; box?: readonly [number, number]; /** As far as this. */ out: number; /** Larger, for pictures taken from farther away. */ tall?: number; ahead?: number }

const wild = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
/** A tuft: bent blades, dark at the foot. */
function tuft(blades: number, seed: number, spread: number): THREE.BufferGeometry {
  const r = wild(seed), pos: number[] = [], col: number[] = [], nor: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = r() * 6.283, lean = 0.12 + spread * r(), h = 0.55 + 0.45 * r(), w = 0.035 + 0.04 * r(), x = Math.cos(a), z = Math.sin(a), bx = x * 0.12 * r(), bz = z * 0.12 * r(), px = -z * w, pz = x * w, mid = [bx + x * lean * 0.45, h * 0.62, bz + z * lean * 0.45], tip = [bx + x * lean, h, bz + z * lean];
    const v = [[bx - px, 0, bz - pz], [bx + px, 0, bz + pz], [mid[0]! - px * 0.7, mid[1]!, mid[2]! - pz * 0.7], [mid[0]! + px * 0.7, mid[1]!, mid[2]! + pz * 0.7], tip] as number[][], c = [0.4, 0.4, 0.9, 0.9, 1.25];
    for (const k of [0, 1, 2, 1, 3, 2, 2, 3, 4]) { pos.push(...v[k]!); col.push(c[k]!, c[k]!, c[k]!); nor.push(x * 0.35, 0.9, z * 0.35); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
function stone(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute("position"), k = (a: number, b: number, c: number) => 0.74 + 0.42 * Math.abs(Math.sin(a * 12.9 + b * 78.2 + c * 37.7 + seed));
  for (let i = 0; i < p.count; i++) { const x = Math.round(p.getX(i) * 1e3) / 1e3, y = Math.round(p.getY(i) * 1e3) / 1e3, z = Math.round(p.getZ(i) * 1e3) / 1e3, f = k(x, y, z); p.setXYZ(i, x * f, y * f * 0.66, z * f); }
  g.deleteAttribute("uv"); g.computeVertexNormals();
  return g;
}
export function scrub(o: Scrub): THREE.Group {
  const g = new THREE.Group(), r = wild(9), m = new THREE.Object3D(), c = new THREE.Color(), stones = Math.round(o.n * (o.sand ? 0.62 : 0.14));
  const place = (): [number, number] => {
    for (let k = 0; k < 14; k++) {
      let x: number, z: number;
      if (o.ahead) { x = (r() - 0.5) * o.out * 2 * (0.25 + 0.75 * r()); z = r() * (o.ahead + o.out * 1.6) - o.out * 0.8; if (Math.abs(x) <= o.clear) continue; }
      else { const a = r() * 6.283, d = o.clear + (o.out - o.clear) * r() ** 0.9; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      if (!o.box || Math.abs(x) > o.box[0] || Math.abs(z) > o.box[1]) return [x, z];
    }
    return [o.out, o.out];
  };
  const lay = (shape: THREE.BufferGeometry, n: number, blade: boolean, size: () => number, color: () => number) => {
    const im = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: blade, flatShading: !blade, side: blade ? THREE.DoubleSide : THREE.FrontSide }), n);
    for (let i = 0; i < n; i++) { const [x, z] = place(), h = size() * (o.tall ?? 1); m.position.set(x, blade ? -0.01 : h * 0.12, z); m.rotation.set(0, r() * 6.283, 0); m.scale.set(h * (0.8 + 0.7 * r()), h * (0.75 + 0.5 * r()), h * (0.8 + 0.7 * r())); m.updateMatrix(); im.setMatrixAt(i, m.matrix); im.setColorAt(i, c.set(color()).multiplyScalar(0.75 + 0.5 * r())); }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(im);
  };
  lay(stone(1), stones, false, () => 0.03 + 0.3 * r() ** 5, () => (o.sand ? 0xa38a66 : 0x7d7a70));
  lay(tuft(26, 3, 0.55), Math.round((o.n - stones) * 0.62), true, () => (o.sand ? 0.14 : 0.1) + 0.24 * r() ** 2, () => (o.sand ? (r() < 0.5 ? 0xb39a5c : 0x8a8450) : r() < 0.3 ? 0xa79a5a : 0x5f7a30));
  lay(tuft(46, 8, 1.05), Math.round((o.n - stones) * 0.38), true, () => 0.16 + 0.36 * r() ** 3, () => (o.sand ? 0x7d7a4a : 0x49632a));
  g.name = "scrub";
  return g;
}
