import * as THREE from "three";

let grain: THREE.Texture | null = null;
/** Fine unevenness that repeats, so the ground does not turn into a blur close by. Red: small, green: large, blue and alpha: slopes of waves. */
export function grainTexture(): THREE.Texture {
  if (grain) return grain;
  const S = 256, out = new Uint8Array(S * S * 4);
  const layer = (cells: number, seed: number) => {
    const v = new Float32Array(cells * cells);
    let s = seed;
    for (let i = 0; i < v.length; i++) v[i] = ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    return (x: number, y: number) => {
      const u = (x / S) * cells, w = (y / S) * cells, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
      const at = (p: number, q: number) => v[((q + cells) % cells) * cells + ((p + cells) % cells)]!;
      return (at(i, j) * (1 - sa) + at(i + 1, j) * sa) * (1 - sb) + (at(i, j + 1) * (1 - sa) + at(i + 1, j + 1) * sa) * sb;
    };
  };
  const fine = [layer(128, 11), layer(64, 23), layer(32, 37)], big = [layer(4, 41), layer(8, 43), layer(16, 47)], wave = [layer(16, 53), layer(32, 59), layer(64, 61)];
  const mix = (l: ((x: number, y: number) => number)[], w: number[]) => (x: number, y: number) => l.reduce((n, f, i) => n + f(x, y) * w[i]!, 0);
  const f = mix(fine, [0.45, 0.35, 0.2]), b = mix(big, [0.5, 0.3, 0.2]), h = mix(wave, [0.55, 0.3, 0.15]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out.set([f(x, y) * 255, b(x, y) * 255, 127 + (h(x + 1, y) - h(x - 1, y)) * 420, 127 + (h(x, y + 1) - h(x, y - 1)) * 420].map((v) => Math.min(255, Math.max(0, v))), (y * S + x) * 4);
  grain = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 8;
  grain.needsUpdate = true;
  return grain;
}
