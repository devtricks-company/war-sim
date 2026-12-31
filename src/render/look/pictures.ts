import * as THREE from "three";

/**
 * The pictures of surfaces that all 3D views share: photos of earth, grass and rock, scratched metal, and waves,
 * clouds and smoke that were worked out before (scripts/make-surfaces.py). Until one has arrived, and where it
 * cannot be loaded, an even grey stands in for it, so that nothing waits and nothing turns black.
 */
export type PictureName = "earth" | "earth-n" | "grass" | "grass-n" | "rock" | "rock-n" | "litter" | "litter-n" | "metal" | "waves" | "clouds" | "deck" | "puffs-a" | "puffs-b";
const COLOUR: ReadonlySet<PictureName> = new Set(["earth", "grass", "rock", "litter"]);
/** What stands in for it: red, green, blue. */
const PLAIN: Partial<Record<PictureName, string>> = { earth: "rgb(188,188,188)", grass: "rgb(188,188,188)", rock: "rgb(188,188,188)", litter: "rgb(188,188,188)", metal: "rgb(110,110,110)", clouds: "rgb(120,160,0)", deck: "rgb(0,190,0)", "puffs-a": "rgb(150,150,200)", "puffs-b": "rgb(90,130,90)" };

export interface Picture { value: THREE.Texture }
const all = new Map<PictureName, { pic: Picture; ready: Promise<void> }>();

/** A picture, to be handed to a shader as it is. */
export function picture(name: PictureName): Picture {
  const had = all.get(name);
  if (had) return had.pic;
  const t = new THREE.Texture(), pic: Picture = { value: t };
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = name === "deck" || name === "clouds" || name.startsWith("puffs") ? 1 : 4;
  if (COLOUR.has(name)) t.colorSpace = THREE.SRGBColorSpace;
  // The clouds go round the horizon, but not over the top.
  if (name === "clouds") t.wrapT = THREE.ClampToEdgeWrapping;
  if (name.startsWith("puffs")) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  let ready = Promise.resolve();
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas"); c.width = c.height = 4;
    const g = c.getContext("2d")!; g.fillStyle = PLAIN[name] ?? "rgb(128,128,200)"; g.fillRect(0, 0, 4, 4);
    t.image = c; t.needsUpdate = true;
    // `dispose` only takes the stand-in off the graphics card: a picture of another size needs new room there.
    ready = new Promise((done) => new THREE.ImageLoader().load(`./surface/${name}.jpg`, (img) => { t.dispose(); t.image = img; t.needsUpdate = true; done(); }, undefined, () => done()));
  }
  all.set(name, { pic, ready });
  return pic;
}
/** When all pictures that were asked for have arrived. */
export const picturesReady = (): Promise<unknown> => Promise.all([...all.values()].map((x) => x.ready));

let noise: { value: THREE.Data3DTexture } | null = null;
/**
 * Unevenness in space that repeats after 1: red and green in large waves (4, 8, 16 and 32 to one repeat), blue fine
 * (16 to 32), alpha a number for each grain. Reading it costs the graphics card far less than working it out.
 */
export function noise3(): { value: THREE.Data3DTexture } {
  if (noise) return noise;
  const N = 64, out = new Uint8Array(N * N * N * 4);
  const layer = (cells: number, seed: number): Float32Array => {
    const v = new Float32Array(cells ** 3), o = new Float32Array(N * N * N), f = N / cells;
    let s = seed; for (let i = 0; i < v.length; i++) v[i] = ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const i0 = new Int32Array(N), i1 = new Int32Array(N), w = new Float32Array(N);
    for (let i = 0; i < N; i++) { const u = i / f, k = Math.floor(u), t = u - k; i0[i] = k; i1[i] = (k + 1) % cells; w[i] = t * t * (3 - 2 * t); }
    let n = 0;
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) {
      const a = (i0[z]! * cells + i0[y]!) * cells, b = (i0[z]! * cells + i1[y]!) * cells, c = (i1[z]! * cells + i0[y]!) * cells, d = (i1[z]! * cells + i1[y]!) * cells, wy = w[y]!, wz = w[z]!;
      for (let x = 0; x < N; x++) {
        const p = i0[x]!, q = i1[x]!, wx = w[x]!, l = (at: number) => v[at + p]! + (v[at + q]! - v[at + p]!) * wx, lo = l(a), hi = l(c), e = lo + (l(b) - lo) * wy, g = hi + (l(d) - hi) * wy;
        o[n++] = e + (g - e) * wz;
      }
    }
    return o;
  };
  const r = [layer(4, 11), layer(8, 23), layer(16, 37), layer(32, 41)], g = [layer(4, 53), layer(8, 59), layer(16, 61), layer(32, 67)], b = [layer(16, 71), layer(32, 73)];
  let s = 5;
  const sum = (l: Float32Array[], i: number) => l[0]![i]! * 0.5 + l[1]![i]! * 0.27 + l[2]![i]! * 0.15 + l[3]![i]! * 0.08;
  for (let i = 0; i < N * N * N; i++) { out[i * 4] = sum(r, i) * 255; out[i * 4 + 1] = sum(g, i) * 255; out[i * 4 + 2] = (b[0]![i]! * 0.6 + b[1]![i]! * 0.4) * 255; out[i * 4 + 3] = ((s = (s * 16807) % 2147483647) / 2147483647) * 255; }
  const t = new THREE.Data3DTexture(out, N, N, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (noise = { value: t });
}
