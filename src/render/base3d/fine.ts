import * as THREE from "three";
import type { Lens } from "../look/lens";
import { noShade, type Shader3 } from "../look/shade";
import { bodyOf, meshes, solidOf } from "../model3d/body";
import { lookOf, posesOf, type Look, type Pose } from "../model3d/catalog";
import { propLook } from "../model3d/film/props";
import { burnt, prepare, type Crowd, type Scorch } from "./crowd";

/**
 * The detailed models at a base, the same as in the 3D view of one item (../model3d): for what stands close to the
 * camera, and for what flies close to it. Each type is made when the camera first comes near, one at a time and
 * without holding up the picture; until then, and further away, the simple shapes stand there.
 */
const LEAST = 26, ROOM = 1_500_000;
interface Kind { crowd: Crowd; look: Look; parts: THREE.InstancedMesh[]; tris: number; lift: number; turn: number; ready: boolean }
interface Flyer { group: THREE.Group; flames: THREE.Mesh[]; /** How high its middle is above its wheels. */ stands: number; ready: boolean }
export interface Near { group: THREE.Group; flames: THREE.Mesh[]; stands: number }

const need = (id: string, kind: Crowd["kind"], raised: boolean): Pose => {
  const can = posesOf(id), want: Pose[] = kind === "aircraft" ? ["ground"] : kind === "ship" ? ["sea"] : raised ? ["ready", "ground"] : ["road", "ready", "ground"];
  return want.find((p) => can.includes(p)) ?? can[0]!;
};
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;

export class Fine {
  private kinds = new Map<Crowd, Kind>(); private flyers = new Map<string, Flyer>();
  private busy = false; private last = ""; private gone = false; private eye = new THREE.Vector3(1e9, 0, 0); private seen = -1;
  constructor(private o: { crowds: readonly Crowd[]; group: THREE.Group; country: string; time: { value: number }; scorch: Scorch; shade: Shader3; lens: Lens; scene: THREE.Scene }) {}

  /** True when everything that is close enough is there. */
  get settled(): boolean { return !this.busy; }

  /** Before every picture. `per`: pixels for one metre at one metre away. `share`: how much this graphics card can take, 0 to 1. */
  tick(camera: THREE.PerspectiveCamera, per: number, share: number): void {
    const at = camera.position, v = this.o.crowds.reduce((n, c) => n + c.version, 0) + this.kindsReady() * 1000 + Math.round(per) * 1e6 + share;
    if (v === this.seen && at.distanceTo(this.eye) < Math.max(1.5, at.y * 0.02)) return;
    this.seen = v; this.eye.copy(at);
    const list: { c: Crowd; i: number; px: number }[] = [];
    for (const c of this.o.crowds) c.at.forEach((p, i) => { const px = (c.size * per) / Math.max(c.size * 0.5, Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)); if (px > LEAST) list.push({ c, i, px }); });
    list.sort((a, b) => b.px - a.px);
    if (!this.busy) { const next = list.find((x) => !this.kinds.has(x.c)); if (next) this.make(next.c, camera); }
    let left = ROOM * share * share;
    const near = new Map<Crowd, number[]>();
    for (const { c, i } of list) { const k = this.kinds.get(c); if (!k?.ready || k.tris > left) continue; left -= k.tris; const l = near.get(c); if (l) l.push(i); else near.set(c, [i]); }
    const now = [...near].map(([c, l]) => `${this.o.crowds.indexOf(c)}:${[...l].sort((a, b) => a - b).join(",")}`).join(";") + `|${this.o.crowds.map((c) => c.version).join()}`;
    if (now === this.last) return;
    this.last = now;
    for (const c of this.o.crowds) {
      const k = this.kinds.get(c), l = near.get(c) ?? [], set = new Set(l);
      c.fill(c.simple, c.at.map((_, i) => i).filter((i) => !set.has(i)), c.sits);
      for (const m of k?.ready ? k.parts : []) c.fill(m, l, k!.lift, k!.turn);
    }
  }
  private kindsReady() { let n = 0; for (const k of this.kinds.values()) if (k.ready) n++; return n; }

  private make(c: Crowd, camera: THREE.Camera): void {
    const { group, country, time, scorch, shade: sh, lens, scene } = this.o, n = c.at.length;
    const look = propLook(c.id, country) ?? lookOf(c.id, { pose: need(c.id, c.kind, c.raised), country, cold: true }), shade = noShade(), floor = look.floor, holder = new THREE.Group();
    const parts = meshes(look.built, look, country, shade).map((m) => {
      const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a); g.setIndex(m.geometry.index);
      const x = new THREE.InstancedMesh(g, burnt(m.material as THREE.Material, time, floor, c.kind === "ship" ? scorch : undefined), n);
      prepare(x, n, c.kind === "ship" ? 0 : 0.35); x.count = 0; x.castShadow = m.castShadow; x.receiveShadow = m.receiveShadow; x.renderOrder = m.renderOrder;
      return x;
    });
    sh.put(look.built, [...look.built].filter(([m]) => m === "paint" || m === "plain" || m === "metal" || m === "rubber").map(([, g]) => g), shade, floor);
    if (c.kind !== "ship") { const u = sh.under(shade, floor + (c.kind === "aircraft" ? 0.15 : 0.25), parts[0]!) as THREE.InstancedMesh; u.count = 0; parts[0]!.userData["under"] = u; holder.add(u); }
    holder.add(...parts);
    // Launchers of some types fire backwards over their own truck: turned round, so that they point at the enemy.
    const back = c.kind === "launcher" && (look.mouths[0]?.dir.z ?? 1) < -0.15;
    const k: Kind = { crowd: c, look, parts, tris: [...look.built.values()].reduce((s, g) => s + tris(g), 0), lift: -floor, turn: back ? Math.PI : 0, ready: false };
    this.kinds.set(c, k); this.busy = true;
    for (const m of parts) m.count = 1;
    void lens.warm(holder, camera, scene).catch(() => undefined).then(() => { this.busy = false; if (this.gone) return; for (const m of parts) m.count = 0; group.add(holder); k.ready = true; });
  }

  /** One that flies close to the camera, or null while it is still being made. Each call gives a new one, with the shapes and colours of the others. */
  flyer(id: string, plane: boolean, rolling: boolean, burns: boolean, country: string, camera: THREE.Camera): Near | null {
    const key = `${id}|${plane ? (rolling ? "ground" : "air") : "missile"}|${burns}|${country}`; let f = this.flyers.get(key);
    if (!f) {
      if (this.busy) return null;
      let look: Look; try { look = lookOf(id, { pose: plane ? (rolling ? "ground" : "air") : "missile", country, cold: !burns }); } catch { this.flyers.set(key, { group: new THREE.Group(), flames: [], stands: 0, ready: false }); return null; }
      const group = bodyOf(look, country), s = solidOf(group); this.o.shade.put(s.key, s.shapes, s.shade);
      f = { group, flames: [], stands: -look.floor, ready: false }; this.flyers.set(key, f); this.busy = true; const made = f;
      void this.o.lens.warm(group, camera, this.o.scene).catch(() => undefined).then(() => { this.busy = false; made.ready = true; });
    }
    if (!f.ready) return null;
    const group = f.group.clone(); group.traverse((o) => { o.frustumCulled = false; });
    return { group, flames: group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.renderOrder === 8), stands: f.stands };
  }
  dispose(): void {
    this.gone = true;
    const drop = (m: THREE.Mesh) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); };
    for (const k of this.kinds.values()) for (const m of k.parts) { drop(m); m.dispose(); const u = m.userData["under"] as THREE.InstancedMesh | undefined; if (u) { drop(u); u.dispose(); } }
    for (const f of this.flyers.values()) f.group.traverse((o) => { if (o instanceof THREE.Mesh) drop(o); });
  }
}
