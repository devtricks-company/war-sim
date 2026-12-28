import * as THREE from "three";
import { modelFor } from "../base3d/models";
import { lookOf, type Look, type Wish } from "./catalog";
import { Kit, type Built, type Mat } from "./kit";
import { markOf } from "./marks";
import { paintMaterial } from "./paint";
import { soldier } from "./parts";
import { SUN, surround, type Surroundings } from "./scene";

/**
 * The 3D view of one aircraft, weapon, vehicle, ship or satellite. The player turns it and comes closer; it turns
 * slowly by itself until it is touched. It draws only while it is open.
 */
export type Side = "start" | "side" | "front" | "back" | "top";
const FROM: Record<Side, readonly [turn: number, up: number]> = { start: [0.72, 0.17], side: [Math.PI / 2, 0.03], front: [0, 0.05], back: [Math.PI, 0.09], top: [Math.PI, 1.45] };

export class ModelView {
  look: Look | null = null;
  /** Turning by itself. */
  turning = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1000);
  private sun = new THREE.DirectionalLight();
  private fill = new THREE.HemisphereLight();
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private place: Surroundings | null = null;
  private body: THREE.Group | null = null;
  private man: THREE.Group | null = null;
  private wants = false;
  private R = 10;
  /** The outermost points of the item, seen from its middle: they must stay in the picture. */
  private rim: THREE.Vector3[] = [];
  /** Room at the bottom of the picture that the buttons need, in pixels. */
  private pad = 0;
  private at = new THREE.Vector3();
  /** Where the camera is and where it goes: around, up, and how far (1: it just fits). */
  private now = { a: FROM.start[0], e: FROM.start[1], d: 1.15 }; private to = { a: FROM.start[0], e: FROM.start[1], d: 1.0 };
  private id = "";
  private raf = 0; private last = 0; private t = 0; private slow = 0; private frames = 0; private scale = 1;
  private size: ResizeObserver; private off: (() => void)[] = []; private gone = false;

  constructor(private host: HTMLElement, private onTouch: () => void = () => {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target, this.fill);
    this.size = new ResizeObserver(() => this.fit());
    this.size.observe(host);
    this.fit();
    this.input();
  }

  /** Shows this item, in this way. The camera stays where it is while only the weapons or the place change. */
  show(id: string, wish: Wish): Look {
    const look = lookOf(id, wish);
    this.clear();
    this.look = look;
    const g = (this.body = new THREE.Group());
    g.add(...meshes(look.built, look, wish.country));
    if (look.scene === "space") g.rotation.x = Math.PI / 2 - 0.35; // looks down at the Earth
    for (const p of look.parked) { const m = modelFor(p.id, "grey"), o = new THREE.Mesh(m.geometry, DECK); o.position.set(p.x, p.z + m.sits, look.len / 2 - p.y); o.rotation.y = (p.turn * Math.PI) / 180; o.castShadow = o.receiveShadow = true; g.add(o); }
    this.scene.add(g);
    this.measure(g, look);
    this.surround(look);
    if (id !== this.id) { this.id = id; this.view("start", true); }
    this.person(this.wants);
    this.limit(); this.fit(); this.aim();
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
    return look;
  }
  /** Where the middle of the item is, how large it is and which points stand out. Flames, and what is under the sea, do not count. */
  private measure(g: THREE.Group, look: Look) {
    g.updateMatrixWorld(true);
    const box = new THREE.Box3(), far = DIRS.map(() => ({ d: -Infinity, p: new THREE.Vector3() })), v = new THREE.Vector3();
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData["soft"]) return;
      const p = m.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i += 2) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (look.scene === "sea" && v.y < look.floor) v.y = look.floor;
        box.expandByPoint(v);
        for (let k = 0; k < DIRS.length; k++) { const d = v.dot(DIRS[k]!), f = far[k]!; if (d > f.d) { f.d = d; f.p.copy(v); } }
      }
    });
    const s = box.getSize(v);
    this.R = Math.max(s.x, s.y, s.z, 0.3) / 2;
    box.getCenter(this.at);
    if (look.scene === "sea") this.at.y = box.min.y + (box.max.y - box.min.y) * 0.42;
    this.rim = far.map((f) => f.p.sub(this.at));
  }
  private surround(look: Look) {
    const p = (this.place = surround(look, this.R)), R = this.R;
    this.scene.add(p.group);
    this.scene.fog = p.fog ? new THREE.Fog(p.fog, R * (look.scene === "deep" ? 3 : 9), R * (look.scene === "deep" ? 14 : 46)) : null;
    this.renderer.toneMappingExposure = p.air.exposure;
    this.sun.color.set(p.air.sun); this.sun.intensity = p.air.sunPower;
    this.fill.color.set(p.air.sky); this.fill.groundColor.set(p.air.ground); this.fill.intensity = p.air.fill;
    this.sun.position.copy(this.at).addScaledVector(SUN, R * 4); this.sun.target.position.copy(this.at);
    const c = this.sun.shadow.camera, big = R > 40 && this.renderer.capabilities.maxTextureSize >= 8192;
    Object.assign(c, { left: -R * 1.5, right: R * 1.5, top: R * 1.5, bottom: -R * 1.5, near: R * 0.5, far: R * 9 }); c.updateProjectionMatrix();
    const px = big ? 4096 : 2048;
    if (this.sun.shadow.mapSize.x !== px) { this.sun.shadow.mapSize.set(px, px); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.normalBias = ((R * 3) / px) * 2.2; this.sun.shadow.bias = -0.0004;
    // What shines on it: the same sky, without the item.
    const sky = new THREE.Scene(); sky.add(p.glow); this.env?.dispose();
    const was = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; this.env = this.pmrem.fromScene(sky, 0.015, 0.1, 10); this.renderer.toneMapping = was;
    p.glow.geometry.dispose(); (p.glow.material as THREE.Material).dispose();
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = p.air.env;
  }
  /** A person of 1.8 m beside it, to see how large it is. */
  person(on: boolean): void {
    this.wants = on;
    if (this.man) { this.scene.remove(this.man); drop(this.man); this.man = null; }
    const l = this.look;
    if (!on || !l || !this.canStand()) return;
    const k = new Kit(l.len), [x, y, z] = l.person;
    soldier(k, x, y, z, "stand", { turn: -30, cloth: 0x4d5f73, vest: 0xc9d63f, helmet: 0xe8e8e4 });
    const g = (this.man = new THREE.Group());
    g.add(...meshes(k.build(), l, ""));
    this.scene.add(g);
  }
  canStand(): boolean { const s = this.look?.scene; return s === "apron" || s === "field" || s === "sea"; }

  view(side: Side, turn = false): void {
    const a = FROM[side][0], e = side === "start" && this.look?.scene === "space" ? 0.42 : FROM[side][1], round = Math.round((this.to.a - a) / (2 * Math.PI)) * 2 * Math.PI;
    this.to = { a: a + round, e, d: 1 };
    if (turn) this.now = { a: a + round - 0.35, e: e + 0.08, d: 1.25 };
    this.turning = turn && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.limit();
  }
  turn(on: boolean): void { this.turning = on; }
  /** Keeps the item above the buttons: they take this many pixels at the bottom. */
  room(pad: number): void { if (pad !== this.pad) { this.pad = pad; this.fit(); } }

  private clear() {
    if (this.body) { this.scene.remove(this.body); drop(this.body); }
    if (this.place) { this.scene.remove(this.place.group); this.place.dispose(); }
    this.body = null; this.place = null;
  }
  private fit() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.scale);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    if (this.pad) this.camera.setViewOffset(w, h, 0, this.pad / 2, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  /** How far the camera stands so that the whole item fits, from where it looks now. */
  private away(): number {
    const { a, e } = this.now, up = Math.tan((this.camera.fov * Math.PI) / 360), h = this.host.clientHeight || 1, high = up * Math.max(0.5, (h - this.pad) / h), wide = up * this.camera.aspect;
    const z = OUT.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), x = RIGHT.set(Math.cos(a), 0, -Math.sin(a)), y = UP.crossVectors(z, x);
    let d = 0;
    for (const p of this.rim) { const near = p.dot(z); d = Math.max(d, near + (Math.abs(p.dot(x)) * 1.1) / wide, near + (Math.abs(p.dot(y)) * 1.16) / high); }
    return Math.max(d, this.R * 1.2);
  }
  private limit() {
    const s = this.look?.scene, floor = s === "apron" || s === "field" || s === "sea";
    this.to.e = Math.min(1.5, Math.max(floor ? 0.012 : -1.4, this.to.e));
    this.to.d = Math.min(2.6, Math.max(0.16, this.to.d));
  }
  private aim() {
    const d = this.away() * this.now.d, { a, e } = this.now, l = this.look!;
    this.camera.position.set(this.at.x + Math.sin(a) * Math.cos(e) * d, this.at.y + Math.sin(e) * d, this.at.z + Math.cos(a) * Math.cos(e) * d);
    if (l.scene !== "sky" && l.scene !== "space" && l.scene !== "deep") this.camera.position.y = Math.max(this.camera.position.y, l.floor + Math.min(1.2, this.R * 0.12));
    this.camera.near = Math.max(0.01, d * 0.02); this.camera.far = Math.max(d * 4, this.R * 80); this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.at);
  }
  private tick = (now: number): void => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.step(dt);
    // On a slow computer: fewer pixels rather than jumps.
    if (++this.frames > 20 && this.scale > 0.5) { this.slow = this.slow * 0.95 + dt * 0.05; if (this.slow > 0.045) { this.scale = Math.max(0.5, this.scale - 0.2); this.slow = 0.02; this.frames = 0; this.fit(); } }
  };
  /** One picture, `dt` seconds later. */
  step(dt: number): void {
    if (!this.look || !this.place) return;
    this.t += dt;
    this.place.time.value = this.t;
    if (this.turning) this.to.a += dt * 0.16;
    const k = 1 - Math.exp(-dt * 7);
    for (const x of ["a", "e", "d"] as const) this.now[x] += (this.to[x] - this.now[x]) * k;
    const s = this.look.scene, b = this.body!;
    if (s === "sky") { b.position.y = Math.sin(this.t * 0.7) * this.R * 0.012; b.rotation.z = Math.sin(this.t * 0.45) * 0.018; }
    if (s === "sea") { b.rotation.x = Math.sin(this.t * 0.6) * Math.min(0.02, 0.6 / this.look.len); b.rotation.z = Math.sin(this.t * 0.47) * Math.min(0.03, 0.12 / this.look.span); if (this.man) this.man.rotation.copy(b.rotation); }
    this.aim();
    this.renderer.render(this.scene, this.camera);
  }

  private input() {
    const el = this.renderer.domElement, at = new Map<number, [number, number]>(); let gap = 0;
    const on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.addEventListener(n, f, o); this.off.push(() => el.removeEventListener(n, f)); };
    const touch = () => { if (this.turning) { this.turning = false; } this.onTouch(); };
    on("pointerdown", (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } at.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; touch(); });
    on("pointermove", (e) => {
      const p = at.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      p[0] = e.clientX; p[1] = e.clientY;
      if (at.size === 2) { const [a, b] = [...at.values()] as [[number, number], [number, number]], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.to.d *= gap / Math.max(1, g); gap = g; }
      else { this.to.a -= dx * 0.0065; this.to.e += dy * 0.005; }
      this.limit();
    });
    for (const n of ["pointerup", "pointercancel"] as const) on(n, (e) => { at.delete(e.pointerId); gap = 0; });
    on("wheel", (e) => { e.preventDefault(); this.to.d *= Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0016); this.limit(); touch(); }, { passive: false });
  }
  /** Turning and coming closer with the keyboard. */
  nudge(a: number, e: number, d: number): void { this.turning = false; this.to.a += a; this.to.e += e; this.to.d *= d; this.limit(); this.onTouch(); }

  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.size.disconnect();
    this.off.forEach((f) => f());
    this.clear(); this.person(false);
    this.env?.dispose(); this.pmrem.dispose(); this.sun.shadow.map?.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}

const OUT = new THREE.Vector3(), RIGHT = new THREE.Vector3(), UP = new THREE.Vector3();
/** 98 directions, evenly over a ball. */
const DIRS = Array.from({ length: 98 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 98, a = i * 2.39996, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
const DECK = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
/** Parked aircraft share their shapes with the view of a base, so those stay. */
function drop(g: THREE.Group) { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== DECK) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }

const PLAIN: Partial<Record<Mat, () => THREE.Material>> = {
  glass: () => new THREE.MeshPhysicalMaterial({ color: 0x5b6a70, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
  light: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  blur: () => new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
  metal: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.85 }),
  rubber: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0.02 }),
  plain: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.05 }),
};
function meshes(b: Built, l: Look, country: string): THREE.Mesh[] {
  const mark = l.marks.length ? markOf(country) : null;
  return [...b].map(([mat, geo]) => {
    const m = new THREE.Mesh(geo, mat === "paint" ? paintMaterial(l.coat, { panel: l.panel, lines: l.lines, marks: mark ? l.marks.map((x) => ({ ...x, texture: mark })) : [] }) : PLAIN[mat]!());
    m.castShadow = mat !== "glass" && mat !== "blur" && mat !== "light"; m.receiveShadow = mat !== "light" && mat !== "blur"; m.userData["soft"] = mat === "light";
    return m;
  });
}
