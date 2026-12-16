import * as THREE from "three";
import { latToY, lonToX, type LatLon } from "../shared";
import { tileGeometry, zoomForHeight } from "./streets";

/**
 * Close-up satellite photos (sharp enough to see houses), streamed from Esri World Imagery
 * when you zoom in on the Satellite view.
 *
 * Needs Jay's own ArcGIS Location Platform key in `.env.local` (never committed):
 *   VITE_ESRI_KEY=your-key
 * Without a key this layer stays off and the game uses the free NASA imagery and street map.
 *
 * Terms (checked 16 Dec 2026): 2 million basemap tiles a month free, then $0.15 per 1,000
 * (https://location.arcgis.com/pricing/). Tiles are not saved to disk; the credit line below
 * must stay on screen (https://developers.arcgis.com/documentation/mapping-apis-and-services/deployment/basemap-attribution/).
 * Tile address from https://developers.arcgis.com/openlayers/maps/raster-tile-basemaps/display-multiple-basemap-layers/
 */
export const PHOTOS_CREDIT = "Photos: Powered by Esri · Esri, Maxar, Earthstar Geographics, and the GIS User Community";
const TEMPLATE = "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=";
const MIN_Z = 8;
const MAX_Z = 19;
/** Only stream photos below this height above the ground, in metres. */
const SHOW_BELOW_M = 300_000;
const EARTH_R = 6_371_000;
/** Above the NASA patches (1.00005), below the coalition tint (1.0002). */
const RADIUS = 1.0001;
/** Tiles around the centre in each direction. 7 x 7 tiles of 256 px cover a large screen. */
const R = 3;

export type PhotoStatus = "off" | "ok" | "bad-key" | "unreachable";

interface Entry {
  key: string;
  state: "loading" | "ready" | "empty";
  mesh?: THREE.Mesh;
  lastUsed: number;
}

export class PhotoLayer {
  readonly group = new THREE.Group();
  private entries = new Map<string, Entry>();
  private visible = new Set<string>();
  private frame = 0;
  private disposed = false;
  private enabled = false;
  private failures = 0;
  /** The view must hold still this long before new tiles are fetched, so flying and zooming
   * through many levels does not use up the free tile allowance. */
  private settle = { key: "", since: 0 };
  private lastCam = new THREE.Vector3();
  status: PhotoStatus;

  constructor(
    private apiKey: string | undefined,
    private latLonToVec: (lat: number, lon: number, r: number) => THREE.Vector3,
    private anisotropy: number,
    /** Called when tiles finish loading or the status changes, so the globe redraws. */
    private onChange: () => void,
  ) {
    this.status = apiKey ? "ok" : "off";
  }

  /** Whether photo tiles are on screen now (to show the credit line). */
  get showing(): boolean {
    return this.group.visible && this.visible.size > 0;
  }

  /** Photos only on the Satellite view. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.group.visible = false;
  }

  /** Picks the tiles for the current view. Call each frame; it does little when nothing changed. */
  update(camera: THREE.PerspectiveCamera, viewportPx: number, center: LatLon): void {
    this.frame++;
    const heightM = (camera.position.length() - 1) * EARTH_R;
    if (!this.enabled || !this.apiKey || this.status === "bad-key" || heightM > SHOW_BELOW_M) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    // Esri tiles are 256 px, half the size zoomForHeight assumes, so one level more.
    const zf = zoomForHeight(heightM, center.lat, camera.fov, viewportPx) + 1;
    const z = Math.max(MIN_Z, Math.min(MAX_Z, Math.ceil(zf - 0.2)));
    const cx = Math.floor(lonToX(center.lon, z)), cy = Math.floor(latToY(center.lat, z));
    const n = 2 ** z;
    const want: string[] = [];
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const ty = cy + dy;
        if (ty < 0 || ty >= n) continue;
        want.push(`${z}/${(((cx + dx) % n) + n) % n}/${ty}`);
      }
    }
    const viewKey = `${z}/${cx}/${cy}`;
    const now = performance.now();
    const alt = camera.position.length() - 1;
    const moving = camera.position.distanceTo(this.lastCam) > alt * 0.003;
    this.lastCam.copy(camera.position);
    if (viewKey !== this.settle.key || moving) this.settle = { key: viewKey, since: now };
    const settled = now - this.settle.since > 250;
    let allReady = true;
    for (const key of want) {
      let e = this.entries.get(key);
      if (!e && !settled) {
        allReady = false;
        continue;
      }
      if (!e) {
        e = { key, state: "loading", lastUsed: this.frame };
        this.entries.set(key, e);
        void this.load(e);
      }
      e.lastUsed = this.frame;
      if (e.state === "loading") allReady = false;
    }
    // Keep the old tiles on screen until the new ones are ready, so nothing flickers.
    const next = new Set(want.filter((k) => this.entries.get(k)?.state === "ready"));
    if (!allReady) for (const k of this.visible) if (this.entries.get(k)?.state === "ready") next.add(k);
    for (const [k, e] of this.entries) if (e.mesh) e.mesh.visible = next.has(k);
    this.visible = next;
    this.evict();
  }

  private async load(e: Entry): Promise<void> {
    const [z, x, y] = e.key.split("/").map(Number) as [number, number, number];
    const url = TEMPLATE.replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(x)) + encodeURIComponent(this.apiKey!);
    let bitmap: ImageBitmap | null = null;
    try {
      const res = await fetch(url);
      if (res.status === 401 || res.status === 403 || res.status === 498 || res.status === 499) {
        this.setStatus("bad-key");
      } else if (res.ok) {
        // Esri answers some bad-token requests with 200 and a JSON error.
        const blob = await res.blob();
        if (blob.type.includes("json")) this.setStatus("bad-key");
        else bitmap = await createImageBitmap(blob, { imageOrientation: "flipY" });
      }
      if (bitmap) {
        this.failures = 0;
        if (this.status !== "ok") this.setStatus("ok");
      }
    } catch {
      if (++this.failures >= 6) this.setStatus("unreachable");
    }
    if (this.disposed || !this.entries.has(e.key) || !bitmap) {
      bitmap?.close();
      e.state = "empty";
      return;
    }
    const tex = new THREE.Texture(bitmap);
    tex.flipY = false; // already flipped while decoding
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.anisotropy;
    tex.needsUpdate = true;
    e.mesh = new THREE.Mesh(tileGeometry(z, x, y, this.latLonToVec, RADIUS), new THREE.MeshBasicMaterial({ map: tex }));
    e.mesh.renderOrder = 2 + z / 100;
    e.mesh.visible = false;
    this.group.add(e.mesh);
    e.state = "ready";
    this.onChange();
  }

  private setStatus(s: PhotoStatus): void {
    if (this.status === s) return;
    this.status = s;
    this.onChange();
  }

  /** Frees tiles not used for a while, keeping memory steady. */
  private evict(): void {
    if (this.entries.size <= 250) return;
    const old = [...this.entries.values()]
      .filter((e) => !this.visible.has(e.key) && e.state !== "loading")
      .sort((a, b) => a.lastUsed - b.lastUsed);
    for (const e of old.slice(0, this.entries.size - 200)) {
      this.free(e);
      this.entries.delete(e.key);
    }
  }

  private free(e: Entry): void {
    if (!e.mesh) return;
    this.group.remove(e.mesh);
    e.mesh.geometry.dispose();
    const m = e.mesh.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
  }

  dispose(): void {
    this.disposed = true;
    for (const e of this.entries.values()) this.free(e);
    this.entries.clear();
  }
}
