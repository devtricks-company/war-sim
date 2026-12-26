import * as THREE from "three";

/**
 * Satellite imagery: one picture of the whole Earth, plus sharper patches for the theatre.
 * The files live in public/imagery/ and ship with the game, so nothing depends on another
 * company's map server (see ROADMAP: CMO lost its imagery when a provider changed its terms).
 *
 * Source: NASA Blue Marble Next Generation (public domain), from NASA EOSDIS GIBS.
 * scripts/fetch-imagery.ts downloads and builds these files.
 */
export interface ImageryManifest {
  readonly credit: string;
  readonly global: { readonly file: string };
  readonly patches: readonly {
    readonly file: string;
    /** [west, south, east, north] in degrees. */
    readonly bbox: readonly [number, number, number, number];
  }[];
}

export interface Imagery {
  readonly credit: string;
  readonly global: THREE.Texture;
  /** Loads the sharper patches around this point that are not loaded yet; each is handed to `onPatch` when it is ready. */
  near(lat: number, lon: number): void;
  dispose(): void;
}

/** A patch is fetched when the middle of the map is this close to it, in degrees. */
const PATCH_MARGIN = 6;

/** Loads with fetch, which works in the browser and in the published preview. */
async function loadTexture(url: string, maxAnisotropy: number): Promise<THREE.Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load ${url}: ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob(), { imageOrientation: "flipY" });
  const t = new THREE.Texture(bitmap);
  t.flipY = false; // already flipped while decoding
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAnisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

export async function loadImagery(
  baseUrl: string,
  latLonToVec: (lat: number, lon: number, r: number) => THREE.Vector3,
  maxAnisotropy: number,
  onPatch: (mesh: THREE.Mesh) => void,
): Promise<Imagery> {
  const res = await fetch(`${baseUrl}manifest.json`);
  if (!res.ok) throw new Error(`no imagery manifest: ${res.status}`);
  const manifest = (await res.json()) as ImageryManifest;
  const global = await loadTexture(baseUrl + manifest.global.file, maxAnisotropy);
  // One patch per region, a few megabytes each: only the ones the player looks at are fetched.
  const asked = new Set<string>();
  const loaded: THREE.Mesh[] = [];
  let gone = false;
  const load = async (p: ImageryManifest["patches"][number]) => {
    const tex = await loadTexture(baseUrl + p.file, maxAnisotropy);
    if (gone) { tex.dispose(); return; }
    const mesh = new THREE.Mesh(
      patchGeometry(p.bbox, latLonToVec),
      new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    );
    mesh.renderOrder = 1;
    loaded.push(mesh);
    onPatch(mesh);
  };
  return {
    credit: manifest.credit,
    global,
    near(lat, lon) {
      for (const p of manifest.patches) {
        const [w, s, e, n] = p.bbox;
        if (asked.has(p.file) || lon < w - PATCH_MARGIN || lon > e + PATCH_MARGIN || lat < s - PATCH_MARGIN || lat > n + PATCH_MARGIN) continue;
        asked.add(p.file);
        // A patch that fails to load leaves the coarser picture of the whole Earth there; try again when the player comes back.
        load(p).catch(() => setTimeout(() => asked.delete(p.file), 10_000));
      }
    },
    dispose() {
      gone = true;
      global.dispose();
      for (const m of loaded) {
        m.geometry.dispose();
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    },
  };
}

/** A curved latitude/longitude rectangle on the sphere, about half a degree per segment. */
function patchGeometry(
  [w, s, e, n]: readonly [number, number, number, number],
  latLonToVec: (lat: number, lon: number, r: number) => THREE.Vector3,
): THREE.BufferGeometry {
  const nx = Math.ceil((e - w) * 2), ny = Math.ceil((n - s) * 2);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= ny; j++) {
    const lat = n - ((n - s) * j) / ny;
    for (let i = 0; i <= nx; i++) {
      const lon = w + ((e - w) * i) / nx;
      const v = latLonToVec(lat, lon, 1.00005);
      pos.push(v.x, v.y, v.z);
      uv.push(i / nx, 1 - j / ny);
    }
  }
  const row = nx + 1;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * row + i, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
