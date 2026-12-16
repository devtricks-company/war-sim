import * as THREE from "three";
import { PbfReader } from "pbf";
import { VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import { latToY, lonToX, xToLon, yToLat, type LatLon } from "../shared";

/**
 * Street map from OpenStreetMap, drawn on the globe when you zoom in: streets, buildings, water,
 * parks, airports and names.
 *
 * Tiles come from two places:
 * - packs in public/streets/ that ship with the game (a few cities, so the preview link shows them),
 * - OpenFreeMap (free OpenStreetMap tiles, no key) for everywhere else, when the internet is reachable.
 * Data: © OpenStreetMap contributors (ODbL), schema by OpenMapTiles, tiles by OpenFreeMap.
 */

export const STREETS_CREDIT = "Streets: © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap";
const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
/** Highest zoom the data has. Closer views redraw these tiles sharper. */
const DATA_MAX_Z = 14;
const MIN_Z = 10;
const MAX_Z = 17;
const TILE_PX = 512;
/** Only show streets below this height above the ground, in metres. */
const SHOW_BELOW_M = 300_000;
const EARTH_R = 6_371_000;

// ---------------------------------------------------------------- tile source

interface PackInfo { file: string; minZoom: number; maxZoom: number; bbox: [number, number, number, number] }
/** A city pack: every tile gzipped and base64-encoded, so it ships as a plain .json file. */
interface Pack { tiles: Record<string, string> }

export class TileSource {
  private packs: PackInfo[] = [];
  private loadedPacks = new Map<string, Promise<Pack | null>>();
  private template: string | null = null;
  private ready: Promise<void>;
  private remoteFailed = false;

  constructor(private baseUrl: string) {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}manifest.json`);
      if (res.ok) this.packs = ((await res.json()) as { packs: PackInfo[] }).packs;
    } catch { /* no packs */ }
    try {
      const res = await fetch(TILEJSON_URL);
      if (res.ok) this.template = ((await res.json()) as { tiles: string[] }).tiles[0] ?? null;
    } catch { /* offline, or the preview link, which cannot reach other sites */ }
  }

  /** The raw vector tile, or null when no source has it. */
  async get(z: number, x: number, y: number): Promise<ArrayBuffer | null> {
    await this.ready;
    const [lon, lat] = tileCenter(z, x, y);
    for (const p of this.packs) {
      if (z < p.minZoom || z > p.maxZoom) continue;
      if (lon < p.bbox[0] || lon > p.bbox[2] || lat < p.bbox[1] || lat > p.bbox[3]) continue;
      const pack = await this.loadPack(p.file);
      const b64 = pack?.tiles[`${z}/${x}/${y}`];
      if (b64) return gunzip(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
    }
    if (!this.template || this.remoteFailed) return null;
    try {
      const res = await fetch(this.template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)));
      return res.ok ? await res.arrayBuffer() : null;
    } catch {
      this.remoteFailed = true;
      return null;
    }
  }

  private loadPack(file: string): Promise<Pack | null> {
    let p = this.loadedPacks.get(file);
    if (!p) {
      p = (async () => {
        const res = await fetch(this.baseUrl + file);
        if (!res.ok) return null;
        return (await res.json()) as Pack;
      })().catch(() => null);
      this.loadedPacks.set(file, p);
    }
    return p;
  }
}

async function gunzip(blob: Blob): Promise<ArrayBuffer> {
  return new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

function tileCenter(z: number, x: number, y: number): [number, number] {
  return [xToLon(x + 0.5, z), yToLat(y + 0.5, z)];
}

/** The zoom level whose pixels are about the size of screen pixels at this height. */
export function zoomForHeight(heightM: number, lat: number, vfovDeg: number, viewportPx: number): number {
  const metresPerScreenPx = (2 * heightM * Math.tan((vfovDeg * Math.PI) / 360)) / viewportPx;
  const metresPerTilePxAtZ0 = (2 * Math.PI * EARTH_R * Math.cos((lat * Math.PI) / 180)) / TILE_PX;
  return Math.log2(metresPerTilePxAtZ0 / metresPerScreenPx);
}

// ---------------------------------------------------------------- painting

/** "photos": over close-up satellite photos, which already show roads and buildings, so only names. */
export type StreetStyle = "map" | "satellite" | "photos";
type Style = StreetStyle;

const ROAD: Record<string, { color: string; width: number; minZ: number }> = {
  motorway: { color: "#e8a74e", width: 3.2, minZ: 0 },
  trunk: { color: "#e3bd6a", width: 2.8, minZ: 0 },
  primary: { color: "#e6d08a", width: 2.4, minZ: 0 },
  secondary: { color: "#d9dde0", width: 2, minZ: 11 },
  tertiary: { color: "#cfd5d9", width: 1.6, minZ: 12 },
  minor: { color: "#b4bec5", width: 1.1, minZ: 13 },
  service: { color: "#9eaab2", width: 0.8, minZ: 14 },
  track: { color: "#9a8f7a", width: 0.7, minZ: 14 },
  path: { color: "#8f9a92", width: 0.6, minZ: 15 },
  rail: { color: "#9aa0a6", width: 1, minZ: 11 },
  transit: { color: "#9aa0a6", width: 1, minZ: 12 },
};

function nameOf(f: VectorTileFeature): string {
  const p = f.properties;
  return String(p["name:en"] ?? p["name:latin"] ?? p["name"] ?? "");
}

/**
 * Draws one tile at zoom `z`, using data from its ancestor at `dataZ`. When z is above the data's
 * zoom, only the matching part of the data tile is drawn, at full sharpness.
 */
function paintTile(ctx: CanvasRenderingContext2D, tile: VectorTile, z: number, x: number, y: number, dataZ: number, style: Style): void {
  const dz = z - dataZ;
  const sub = 2 ** dz;
  const ox = x - Math.floor(x / sub) * sub;
  const oy = y - Math.floor(y / sub) * sub;
  ctx.clearRect(0, 0, TILE_PX, TILE_PX);
  const sat = style !== "map";
  const namesOnly = style === "photos";

  const each = (layerName: string, fn: (f: VectorTileFeature, k: number) => void) => {
    const layer = tile.layers[layerName];
    if (!layer) return;
    const k = (TILE_PX / layer.extent) * sub;
    for (let i = 0; i < layer.length; i++) fn(layer.feature(i), k);
  };
  const path = (f: VectorTileFeature, k: number) => {
    ctx.beginPath();
    for (const ring of f.loadGeometry()) {
      ring.forEach((p, i) => {
        const px = p.x * k - ox * TILE_PX, py = p.y * k - oy * TILE_PX;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (f.type === 3) ctx.closePath();
    }
  };

  if (!sat) {
    each("landcover", (f, k) => {
      const c = f.properties["class"];
      if (c !== "grass" && c !== "wood" && c !== "farmland" && c !== "wetland") return;
      path(f, k);
      ctx.fillStyle = "rgba(70, 110, 80, 0.35)";
      ctx.fill("evenodd");
    });
    each("landuse", (f, k) => {
      const c = String(f.properties["class"]);
      const fill = c === "residential" ? "rgba(120, 135, 145, 0.22)"
        : c === "industrial" || c === "commercial" || c === "retail" ? "rgba(150, 130, 120, 0.25)"
        : c === "military" ? "rgba(170, 90, 80, 0.25)" : null;
      if (!fill) return;
      path(f, k);
      ctx.fillStyle = fill;
      ctx.fill("evenodd");
    });
    each("park", (f, k) => {
      path(f, k);
      ctx.fillStyle = "rgba(80, 130, 90, 0.35)";
      ctx.fill("evenodd");
    });
    each("water", (f, k) => {
      path(f, k);
      ctx.fillStyle = "#0e2638";
      ctx.fill("evenodd");
    });
  }
  if (!namesOnly) paintGround();
  function paintGround(): void {
    each("waterway", (f, k) => {
      path(f, k);
      ctx.strokeStyle = sat ? "rgba(120, 180, 230, 0.7)" : "#2b5a7a";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
    each("aeroway", (f, k) => {
      const c = f.properties["class"];
      path(f, k);
      if (f.type === 3) {
        ctx.fillStyle = sat ? "rgba(255, 255, 255, 0.10)" : "rgba(160, 170, 180, 0.25)";
        ctx.fill("evenodd");
      } else {
        ctx.strokeStyle = sat ? "rgba(255, 255, 255, 0.85)" : "#c4ccd2";
        ctx.lineWidth = c === "runway" ? 2 * Math.min(sub * 2, 8) : Math.min(sub, 4);
        ctx.stroke();
      }
    });
    if (z >= 13) {
      each("building", (f, k) => {
        path(f, k);
        ctx.fillStyle = sat ? "rgba(255, 255, 255, 0.10)" : "rgba(150, 165, 175, 0.55)";
        ctx.fill("evenodd");
        ctx.strokeStyle = sat ? "rgba(255, 255, 255, 0.45)" : "rgba(190, 205, 215, 0.7)";
        ctx.lineWidth = 0.6;
        ctx.stroke();
      });
    }
    // Roads: smaller first, so big roads stay on top. Widths grow a little as you zoom closer.
    const grow = 1 + Math.max(0, z - 13) * 0.35;
    const roads: [VectorTileFeature, number, (typeof ROAD)[string]][] = [];
    each("transportation", (f, k) => {
      const r = ROAD[String(f.properties["class"])];
      if (r && z >= r.minZ && f.type === 2) roads.push([f, k, r]);
    });
    roads.sort((a, b) => a[2].width - b[2].width);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [f, k, r] of roads) {
      path(f, k);
      ctx.strokeStyle = sat ? withAlpha(r.color, 0.8) : r.color;
      ctx.lineWidth = r.width * grow;
      ctx.stroke();
    }
  }

  // Names. Drawn last, with a dark halo so they read on any background.
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
  const placed: [number, number, number, number][] = [];
  const label = (text: string, px: number, py: number, size: number, color: string) => {
    if (!text) return;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    // Skip names that would be cut by the tile edge; the neighbouring tile cannot finish them.
    const half = ctx.measureText(text).width / 2 + 3;
    if (px - half < 0 || px + half > TILE_PX || py - size < 0 || py + size > TILE_PX) return;
    // Skip names that would overlap one already drawn.
    const box: [number, number, number, number] = [px - half, py - size * 0.7, px + half, py + size * 0.7];
    if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
    placed.push(box);
    ctx.strokeText(text, px, py);
    ctx.fillStyle = color;
    ctx.fillText(text, px, py);
  };
  const point = (f: VectorTileFeature, k: number): [number, number] | null => {
    const p = f.loadGeometry()[0]?.[0];
    return p ? [p.x * k - ox * TILE_PX, p.y * k - oy * TILE_PX] : null;
  };
  each("aerodrome_label", (f, k) => {
    const p = point(f, k);
    if (p) label(nameOf(f), p[0], p[1], 13, "#ffe2a8");
  });
  each("place", (f, k) => {
    const c = String(f.properties["class"]);
    const size = c === "city" ? 16 : c === "town" ? 14 : c === "suburb" || c === "village" ? 12 : c === "neighbourhood" || c === "quarter" ? 11 : 0;
    if (!size || (size < 12 && z < 14)) return;
    const p = point(f, k);
    if (p) label(nameOf(f), p[0], p[1], size, "#ffffff");
  });
  if (z >= 16) {
    each("transportation_name", (f, k) => {
      const c = String(f.properties["class"]);
      if (z < 17 && c !== "primary" && c !== "secondary" && c !== "tertiary" && c !== "trunk") return;
      const line = f.loadGeometry()[0];
      const mid = line?.[Math.floor(line.length / 2)];
      if (mid) label(nameOf(f), mid.x * k - ox * TILE_PX, mid.y * k - oy * TILE_PX, 11, "#f2f2f2");
    });
  }
}

function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// ---------------------------------------------------------------- layer on the globe

interface Entry {
  key: string;
  z: number;
  state: "loading" | "ready" | "empty";
  mesh?: THREE.Mesh;
  canvas?: HTMLCanvasElement;
  lastUsed: number;
}

export class StreetLayer {
  readonly group = new THREE.Group();
  private entries = new Map<string, Entry>();
  private data = new Map<string, Promise<VectorTile | null>>();
  private style: Style = "map";
  private visible = new Set<string>();
  private frame = 0;
  private disposed = false;

  constructor(
    private source: TileSource,
    private latLonToVec: (lat: number, lon: number, r: number) => THREE.Vector3,
    private anisotropy: number,
    /** Called when tiles finish loading, so the globe redraws. */
    private onChange: () => void,
  ) {}

  /** Whether street tiles are on screen now (to show the credit line). */
  get showing(): boolean {
    return this.group.visible && this.visible.size > 0;
  }

  setStyle(style: Style): void {
    if (style === this.style) return;
    this.style = style;
    // Redraw every tile we have in the new style.
    for (const e of this.entries.values()) if (e.state === "ready") void this.paint(e);
  }

  /** Picks the tiles for the current view. Call each frame; it does little when nothing changed. */
  update(camera: THREE.PerspectiveCamera, viewportPx: number, center: LatLon): void {
    this.frame++;
    const heightM = (camera.position.length() - 1) * EARTH_R;
    if (heightM > SHOW_BELOW_M) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const z = Math.max(MIN_Z, Math.min(MAX_Z, Math.ceil(zoomForHeight(heightM, center.lat, camera.fov, viewportPx) - 0.2)));
    const cx = Math.floor(lonToX(center.lon, z)), cy = Math.floor(latToY(center.lat, z));
    const n = 2 ** z;
    const want: string[] = [];
    const R = 2;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const ty = cy + dy;
        if (ty < 0 || ty >= n) continue;
        const tx = (((cx + dx) % n) + n) % n;
        want.push(`${z}/${tx}/${ty}`);
      }
    }

    let allReady = true;
    for (const key of want) {
      let e = this.entries.get(key);
      if (!e) {
        e = { key, z, state: "loading", lastUsed: this.frame };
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
    const dataZ = Math.min(z, DATA_MAX_Z);
    const s = 2 ** (z - dataZ);
    const dataKey = `${dataZ}/${Math.floor(x / s)}/${Math.floor(y / s)}`;
    let p = this.data.get(dataKey);
    if (!p) {
      p = this.source
        .get(dataZ, Math.floor(x / s), Math.floor(y / s))
        .then((buf) => (buf ? new VectorTile(new PbfReader(buf)) : null))
        .catch(() => null);
      this.data.set(dataKey, p);
    }
    const tile = await p;
    if (this.disposed || !this.entries.has(e.key)) return;
    if (!tile) {
      e.state = "empty";
      return;
    }
    e.canvas = document.createElement("canvas");
    e.canvas.width = e.canvas.height = TILE_PX;
    const tex = new THREE.CanvasTexture(e.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.anisotropy;
    e.mesh = new THREE.Mesh(
      tileGeometry(z, x, y, this.latLonToVec),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    e.mesh.renderOrder = 10 + z;
    e.mesh.visible = false;
    this.group.add(e.mesh);
    await this.paint(e, tile);
    e.state = "ready";
    this.onChange();
  }

  private async paint(e: Entry, tile?: VectorTile | null): Promise<void> {
    const [z, x, y] = e.key.split("/").map(Number) as [number, number, number];
    const dataZ = Math.min(z, DATA_MAX_Z);
    const s = 2 ** (z - dataZ);
    const t = tile ?? (await this.data.get(`${dataZ}/${Math.floor(x / s)}/${Math.floor(y / s)}`));
    if (!t || !e.canvas || !e.mesh) return;
    paintTile(e.canvas.getContext("2d")!, t, z, x, y, dataZ, this.style);
    ((e.mesh.material as THREE.MeshBasicMaterial).map as THREE.Texture).needsUpdate = true;
    this.onChange();
  }

  /** Frees tiles not used for a while, keeping memory steady. */
  private evict(): void {
    if (this.entries.size <= 150) return;
    const old = [...this.entries.values()]
      .filter((e) => !this.visible.has(e.key) && e.state !== "loading")
      .sort((a, b) => a.lastUsed - b.lastUsed);
    for (const e of old.slice(0, this.entries.size - 120)) {
      this.free(e);
      this.entries.delete(e.key);
    }
    if (this.data.size > 80) {
      const keys = [...this.data.keys()];
      for (const k of keys.slice(0, keys.length - 60)) this.data.delete(k);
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

/** A tile as a curved patch on the sphere. Rows are even in Mercator, so the picture lines up exactly. */
export function tileGeometry(
  z: number, x: number, y: number,
  latLonToVec: (lat: number, lon: number, r: number) => THREE.Vector3,
  radius = 1.00025,
): THREE.BufferGeometry {
  const seg = z >= 13 ? 4 : 8;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const lat = yToLat(y + j / seg, z);
    for (let i = 0; i <= seg; i++) {
      const lon = xToLon(x + i / seg, z);
      const v = latLonToVec(lat, lon, radius);
      pos.push(v.x, v.y, v.z);
      uv.push(i / seg, 1 - j / seg);
    }
  }
  const row = seg + 1;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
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
