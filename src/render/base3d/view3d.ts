import * as THREE from "three";
import { Lens } from "../look/lens";
import { Pace } from "../look/pace";
import { Shader3 } from "../look/shade";
import type { Clip } from "./clip";
import { Fine, type Near } from "./fine";
import { Puffs, Trails, type Air } from "./fx";
import { buildGround, loadLand, type Land } from "./land";
import { buildPlace, type Place, type PlaceSpec } from "./place";
import { buildSky, lightAt, type Light, type Weather } from "./sky";
import { stageClip, stageLaunch, stageTakeoff, type Actor, type Stage, type StageSound } from "./stage";

/**
 * The close 3D view of one base. It draws only while it is open. A clip plays on its own time, so it can be
 * stopped, slowed down and played again; the place itself (water, clouds, the flame of an oil plant) goes on.
 */
export type CameraMode = "auto" | "base" | "weapon" | "battery";
export interface Heard extends StageSound { /** Metres from the camera, and -1 left to 1 right. */ away: number; pan: number }
export interface ViewHooks {
  onSound(s: Heard): void;
  /** The clip is over. */
  onEnd(): void;
  /** Zoomed out as far as it goes, and further: back to the map. */
  onLeave(): void;
}
interface Playing { stage: Stage; puffs: Puffs; trails: Trails; bodies: { a: Actor; mesh: THREE.Mesh; near: { rolling?: Near; air?: Near } }[]; beams: THREE.Mesh[]; heard: number; clip: Clip | null; ended: boolean }

const V = () => new THREE.Vector3();
const MARK = { threat: new THREE.Color(1, 0.28, 0.2), ours: new THREE.Color(0.35, 0.9, 1), plane: new THREE.Color(0.75, 0.9, 1) };

export class BaseView {
  /** 0 stands still, 1 is real speed. */
  rate = 1;
  /** Seconds into the clip. */
  time = 0;
  markers = true;
  mode: CameraMode = "auto";
  /** The player moved the camera by hand. */
  free = false;
  light: Light | null = null;
  place: Place | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 1, 70_000);
  private sun = new THREE.DirectionalLight();
  private sky = new THREE.HemisphereLight();
  private lamps = [new THREE.PointLight(0xffb060, 0, 1400, 1.6), new THREE.PointLight(0xffb060, 0, 1400, 1.6)];
  private clock = { value: 0 };
  private land: Land | null = null;
  private play_: Playing | null = null;
  private always: Puffs | null = null;
  private fires: Puffs | null = null;
  private air: Air | null = null;
  private spec: PlaceSpec | null = null;
  private motors: THREE.Points;
  private marks: THREE.Points;
  private eye = V(); private look = V(); private fov = 50;
  /** Free camera: turn, height angle and distance around a point. */
  private hand = { a: 0.6, e: 0.32, d: 900, at: V() };
  private raf = 0; private last = 0;
  private pace = new Pace(); private lens: Lens; private shade: Shader3; private env: THREE.WebGLRenderTarget | null = null; private fine: Fine | null = null;
  private size: ResizeObserver;
  private gone = false;
  private leaving = 0;
  private off: (() => void)[] = [];

  constructor(private host: HTMLElement, private hooks: ViewHooks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.lens = new Lens(this.renderer); this.shade = new Shader3(this.renderer, 90_000);
    host.appendChild(this.renderer.domElement);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0003;
    this.scene.add(this.sun, this.sun.target, this.sky, ...this.lamps);
    this.motors = dots(160, `float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(mix(vCol, vec3(1.0), smoothstep(0.5, 0.0, d)) * a * 5.0, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`, true);
    this.marks = dots(160, `vec2 p = abs(gl_PointCoord - 0.5) * 2.0; float m = max(p.x, p.y), n = min(p.x, p.y); if (m < 0.82 || m > 0.98 || n < 0.42) discard; gl_FragColor = vec4(vCol, 0.75);`, false);
    this.scene.add(this.motors, this.marks);
    this.size = new ResizeObserver(() => this.fit());
    this.size.observe(host);
    this.fit();
    this.input();
  }

  /** Builds the place. `damage`: spots already burning when it is opened. */
  async open(spec: PlaceSpec, weather: Weather, damage = 0): Promise<void> {
    this.spec = spec;
    const land = await loadLand(spec.lat, spec.lon, spec.atSea);
    if (this.gone) return;
    this.land = land;
    const l = (this.light = lightAt(weather));
    this.renderer.toneMappingExposure = l.exposure;
    this.scene.fog = new THREE.FogExp2(l.fog.getHex(), l.fogK);
    this.sun.color.copy(l.sun); this.sun.intensity = l.sunPower; this.sky.color.copy(l.ambient); this.sky.groundColor.copy(l.groundLight); this.sky.intensity = l.ambientPower;
    const place = (this.place = buildPlace(spec, land, l.night));
    const ground = buildGround(land, spec.atSea, { sky: l, sunDir: l.dir, sun: l.sun, time: this.clock, flow: place.flow });
    this.scene.add(buildSky(l, weather.cloudy, this.clock), ground, place.group);
    // What stands there gets its own soft shade, and one on the ground below it.
    for (const { crowd: c, shade, floor } of place.crowds) {
      this.shade.put(c.simple, [c.simple.geometry], shade, floor);
      if (c.kind !== "ship") { const u = this.shade.under(shade, floor + (c.kind === "aircraft" ? 0.15 : 0.25), c.simple); c.simple.userData["under"] = u; place.group.add(u); }
    }
    this.fine = new Fine({ crowds: place.crowds.map((c) => c.crowd), group: place.group, country: spec.country ?? "", time: place.time, scorch: place.scorch, shade: this.shade, lens: this.lens, scene: this.scene });
    this.shine(l, weather.cloudy, land.colour);
    this.air = { dir: l.dir, sun: l.sun.clone().multiplyScalar(l.sunPower * 0.25), ambient: l.ambient.clone().multiplyScalar(l.night ? 0.22 : 0.45), dust: (spec.atSea ? new THREE.Color(0xb8c4c8) : land.colour.clone()).multiplyScalar(l.night ? 0.5 : 0.9), fog: l.fog, fogK: l.fogK * 0.5, wind: new THREE.Vector3(3.2, 0, 1.6), glow: l.night ? 1.6 : 1 };
    if (place.always.length) { this.always = new Puffs(place.always, this.air, 24); this.scene.add(this.always.mesh); }
    if (damage > 0) this.smoulder(damage);
    const h = this.hand;
    h.at.set(place.heart[0], 0, place.heart[1]);
    if (spec.atSea) { h.at.set(0, 12, 0); h.d = 620; h.e = 0.22; }
    this.clock.value = 1;
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }
  /** The light that the sky and the bright ground throw on everything. */
  private shine(l: Light, cloudy: boolean, ground: THREE.Color): void {
    const s = new THREE.Scene(), d = buildSky(l, cloudy, this.clock, ground.clone().multiply(l.sun).multiplyScalar((l.sunPower * Math.max(0.15, l.dir.y)) / Math.PI + 0.25 * l.ambientPower)), p = new THREE.PMREMGenerator(this.renderer);
    s.add(d); this.env?.dispose(); this.env = p.fromScene(s, 0.02, 0.1, 10); p.dispose(); d.geometry.dispose(); (d.material as THREE.Material).dispose();
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = l.env;
    this.lens.glow = l.night ? 0.1 : 0.055;
  }
  /** Old damage: smoke still stands over the base after recent hits. */
  private smoulder(share: number) {
    if (!this.place || !this.air || !this.land) return;
    const spots = [...this.place.parts.values()].flat(), list: ConstructorParameters<typeof Puffs>[0][number][] = [], n = Math.min(7, Math.ceil(share * 9));
    const hits = Array.from({ length: n }, (_, i) => spots[(i * 11 + 5) % Math.max(1, spots.length)]).filter((s) => !!s).map((s) => ({ t: -50, x: s.x, y: s.y, z: s.z, size: 15 }));
    this.old = hits;
    this.place.setHits(hits);
    hits.slice(0, 4).forEach((h, k) => { for (let i = 0; i < 26; i++) list.push({ kind: "smoke", t: -30 + i * 0.9 + k * 0.2, life: 19, at: [h.x, 3, h.z], v: [0, 6, 0], size: [5, 34], shade: 0.16, opacity: 0.35, drag: 0.08 }); });
    this.fires = new Puffs(list, this.air, 23.4);
    this.scene.add(this.fires.mesh);
  }
  private old: { t: number; x: number; y: number; z: number; size: number }[] = [];

  play(clip: Clip): void {
    if (!this.place || !this.land || !this.spec) return;
    const d = this.light!.dir;
    this.start(stageClip(clip, this.place, this.land, this.spec.atSea, [d.x, d.y, d.z]), clip);
  }
  takeoff(equipment: string, count: number): boolean { return this.scene_(this.place && this.land && this.spec ? stageTakeoff(this.place, this.land, equipment, count, this.spec.air, this.spec.seed + count) : null); }
  launch(equipment: string, count: number, bearing: number): boolean { return this.scene_(this.place && this.land && this.spec ? stageLaunch(this.place, this.land, equipment, count, this.spec.coat, bearing, this.spec.seed + count) : null); }
  private scene_(s: Stage | null): boolean { if (!s) return false; this.start(s, null); return true; }

  private start(stage: Stage, clip: Clip | null) {
    this.stop();
    const bodies = stage.actors.map((a) => { const mesh = new THREE.Mesh(a.geometry, this.metal); mesh.visible = false; mesh.castShadow = a.level === true; mesh.frustumCulled = false; this.scene.add(mesh); return { a, mesh, near: {} }; });
    const beams = stage.beams.map((b) => { const p = new THREE.Vector3(...b.from), q = new THREE.Vector3(...b.to), len = p.distanceTo(q), g = new THREE.CylinderGeometry(0.35, 0.35, len, 6).rotateX(Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(p).add(q).multiplyScalar(0.5); m.lookAt(q); m.visible = false; m.frustumCulled = false; this.scene.add(m); return m; });
    const puffs = new Puffs(stage.puffs, this.air!);
    const trails = new Trails(stage.trails, this.air!);
    this.scene.add(puffs.mesh, trails.mesh);
    this.place!.setHits([...this.old, ...stage.hits]);
    this.play_ = { stage, puffs, trails, bodies, beams, heard: -1, clip, ended: false };
    this.time = 0; this.rate = 1; this.free = false;
  }
  /** Ends what plays and puts the place back as it was. */
  stop(): void {
    const p = this.play_;
    if (!p) return;
    p.bodies.forEach((b) => { this.scene.remove(b.mesh); for (const n of [b.near.rolling, b.near.air]) if (n) this.scene.remove(n.group); });
    p.beams.forEach((b) => { this.scene.remove(b); b.geometry.dispose(); (b.material as THREE.Material).dispose(); });
    this.scene.remove(p.puffs.mesh, p.trails.mesh); p.puffs.dispose(); p.trails.dispose();
    this.play_ = null;
    this.place?.setHits(this.old);
  }
  seek(t: number): void { const p = this.play_; if (!p) return; this.time = Math.max(0, Math.min(p.stage.length, t)); p.heard = this.time; p.ended = false; }
  get length(): number { return this.play_?.stage.length ?? 0; }
  get cut(): string { const c = this.cutNow(); return this.free ? "Free" : this.mode === "auto" ? c?.name ?? "Base" : { base: "Base", weapon: "Weapon", battery: "Battery" }[this.mode]; }
  private cutNow() { const s = this.play_?.stage; return s?.cuts.find((c) => this.time >= c.from && this.time < c.to) ?? s?.cuts[s.cuts.length - 1]; }

  private metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });

  /** Draws nothing while something else covers it. */
  rest(on: boolean): void {
    if (this.gone) return;
    if (on) { cancelAnimationFrame(this.raf); this.raf = 0; } else if (!this.raf && this.place) { this.last = 0; this.raf = requestAnimationFrame(this.tick); }
  }

  // ---------------------------------------------------------------- one frame
  private tick = (now: number): void => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0.016);
    this.last = now;
    if (this.pace.took(dt)) this.fit();
    this.step(dt);
  };
  /** Moves on by `dt` real seconds and draws. */
  step(dt: number): void {
    if (!this.place || !this.land) return;
    const p = this.play_;
    this.clock.value += dt * (p && this.rate < 1 ? Math.max(0.02, this.rate) : 1);
    if (p) {
      const before = this.time;
      this.time = Math.min(p.stage.length, this.time + dt * this.rate);
      this.place.time.value = this.time;
      this.aim(dt);
      for (const s of p.stage.sounds) if (s.t > p.heard && s.t <= this.time && this.rate > 0) this.hooks.onSound(this.hear(s));
      if (this.time > before) p.heard = this.time;
      if (this.time >= p.stage.length && !p.ended) { p.ended = true; this.hooks.onEnd(); }
    } else { this.place.time.value = 0; this.aim(dt); }
    this.bodies();
    this.fine?.tick(this.camera, this.host.clientHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360)), this.pace.scale);
    const px = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.host.clientHeight);
    p?.puffs.at(this.time, px); p?.trails.at(this.time, px);
    this.always?.at(this.clock.value, px); this.fires?.at(this.clock.value, px);
    this.lens.full = this.pace.full; this.lens.render(this.scene, this.camera);
  }
  private hear(s: StageSound): Heard {
    const d = new THREE.Vector3(...s.at).sub(this.camera.position), away = d.length(), right = V().setFromMatrixColumn(this.camera.matrixWorld, 0);
    return { ...s, away, pan: Math.max(-0.9, Math.min(0.9, d.normalize().dot(right))) };
  }
  private bodies() {
    const p = this.play_, t = this.time, mp = this.motors.geometry, kp = this.marks.geometry;
    const pos = mp.getAttribute("position") as THREE.BufferAttribute, col = mp.getAttribute("aCol") as THREE.BufferAttribute, siz = mp.getAttribute("aSize") as THREE.BufferAttribute;
    const kpos = kp.getAttribute("position") as THREE.BufferAttribute, kcol = kp.getAttribute("aCol") as THREE.BufferAttribute, ksiz = kp.getAttribute("aSize") as THREE.BufferAttribute;
    let n = 0, k = 0;
    const h = this.host.clientHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    for (const { a, mesh, near } of p?.bodies ?? []) {
      mesh.visible = t >= a.from && t < a.to; if (near.rolling) near.rolling.group.visible = false; if (near.air) near.air.group.visible = false;
      if (!mesh.visible) continue;
      const at = a.at(t), next = a.at(t + 0.03), d = V().set(next[0] - at[0], next[1] - at[1], next[2] - at[2]);
      mesh.position.set(...at);
      // Something that still waits (an aircraft in the queue for the runway) already points where it will go.
      for (const later of [3, 12, 40]) { if (d.lengthSq() > 1e-8) break; const q = a.at(t + later); d.set(q[0] - at[0], 0, q[2] - at[2]); }
      if (d.lengthSq() <= 1e-8) d.set(0, 0, 1);
      if (a.level) { const lift = Math.min(0.22, Math.max(0, d.y / Math.max(1e-6, Math.hypot(d.x, d.z)))); d.y = Math.hypot(d.x, d.z) * (lift + (lift > 0.01 ? 0.07 : 0)); }
      mesh.lookAt(at[0] + d.x, at[1] + d.y, at[2] + d.z);
      const away = mesh.position.distanceTo(this.camera.position);
      if ((a.length * h) / away > 24) this.closer(a, mesh, near, t);
      const fine = !mesh.visible; // the detailed model has a flame of its own: less glare around it
      if (a.flame > t && n < 160) {
        d.normalize();
        const threat = a.side === "threat", w = (a.side === "plane" ? 1.1 : threat ? 1.4 : 2.6) * (fine ? (a.level ? 0.3 : 0.5) : 1);
        pos.setXYZ(n, at[0] - d.x * a.length * 0.52, at[1] - d.y * a.length * 0.52, at[2] - d.z * a.length * 0.52);
        col.setXYZ(n, 1, threat ? 0.55 : 0.72, threat ? 0.25 : 0.42); siz.setX(n++, Math.max(a.side === "plane" ? 0 : (threat ? 6 : 8) * (this.light!.night ? 2 : 1), Math.min(90, (w * a.length * 0.55 * h) / away)) * (0.88 + 0.24 * Math.random()));
      }
      if (this.markers && a.side !== "plane" && away > a.length * 14 && k < 160) { const c = MARK[a.side]; kpos.setXYZ(k, ...at); kcol.setXYZ(k, c.r, c.g, c.b); ksiz.setX(k++, a.side === "threat" ? 20 : 14); }
    }
    for (const x of [pos, col, siz, kpos, kcol, ksiz]) x.needsUpdate = true;
    const dpr = this.renderer.getPixelRatio();
    for (const m of [this.motors, this.marks]) (m.material as THREE.ShaderMaterial).uniforms["uPx"]!.value = dpr;
    mp.setDrawRange(0, n); kp.setDrawRange(0, k);
    p?.stage.beams.forEach((b, i) => { p.beams[i]!.visible = t >= b.t0 && t < b.t1; });
    // The two newest explosions light up what is around them.
    const lit = (p?.stage.flashes ?? []).filter((f) => t >= f.t && t < f.t + 1.6).slice(-2);
    this.lamps.forEach((l, i) => { const f = lit[i]; l.intensity = f ? f.power * (this.light!.night ? 60_000 : 26_000) * Math.exp(-(t - f.t) * 3.4) : 0; if (f) l.position.set(...f.at); });
  }

  /** What flies close to the camera gets its detailed model. */
  private closer(a: Actor, mesh: THREE.Mesh, near: { rolling?: Near; air?: Near }, t: number) {
    const rolling = a.level === true && a.at(t)[1] - a.at(a.from)[1] < 9, k = rolling ? "rolling" : "air";
    const n = near[k] ?? this.fine?.flyer(a.id, a.side === "plane", rolling, a.flame > 0, a.level ? this.spec?.country ?? "" : "", this.camera);
    if (!n) return;
    if (!near[k]) { near[k] = n; this.scene.add(n.group); }
    n.group.visible = true; mesh.visible = false; n.group.position.copy(mesh.position); n.group.quaternion.copy(mesh.quaternion);
    if (rolling) n.group.position.y += n.stands - (a.sits ?? 0);
    for (const f of n.flames) f.visible = t < a.flame;
  }

  // ---------------------------------------------------------------- the camera
  private aim(dt: number) {
    const p = this.play_, t = this.time, cut = this.cutNow();
    if (this.free || !p || !cut || this.mode === "base") {
      const { a, e, d, at } = this.hand;
      if (!this.free) this.hand.a += dt * 0.03 * (p ? this.rate : 1);
      this.look.copy(at);
      this.eye.set(at.x + Math.sin(a) * Math.cos(e) * d, at.y + Math.sin(e) * d, at.z + Math.cos(a) * Math.cos(e) * d);
      this.fov = 48;
    } else {
      let c = cut.at(t);
      const flying = (side: Actor["side"]) => p.stage.actors.filter((a) => a.side === side && a.from <= t - 0.2 && a.to > t).sort((a, b) => a.to - b.to)[0] ?? p.stage.actors.filter((a) => a.side === side && a.to > t).sort((a, b) => a.to - b.to)[0];
      const f = this.mode === "weapon" ? flying("threat") : this.mode === "battery" ? flying("ours") : undefined;
      if (f) {
        const x = Math.max(f.from, t), at = f.at(x), q = f.at(x + 0.05), d = new THREE.Vector3(q[0] - at[0], q[1] - at[1], q[2] - at[2]).normalize(), L = Math.max(4, f.length);
        if (this.mode === "weapon") c = { eye: [at[0] - d.x * L * 4 + d.z * L, at[1] - d.y * L * 4 + L, at[2] - d.z * L * 4 - d.x * L], look: [at[0] + d.x * 50, at[1] + d.y * 50, at[2] + d.z * 50], fov: 56 };
        else { const o = f.at(f.from); c = { eye: [o[0] - d.x * 60 + 40, this.land!.height(o[0], o[2]) + 7, o[2] - d.z * 60], look: at, fov: 54 }; }
      }
      this.eye.set(...c.eye); this.look.set(...c.look); this.fov = c.fov;
      // Remember it for when the player takes over.
      const ground = this.look.y > 400 ? V().set(this.place!.heart[0], 0, this.place!.heart[1]) : this.look.clone().setY(Math.max(0, Math.min(60, this.look.y))), o = this.eye.clone().sub(ground);
      this.hand.at.copy(ground); this.hand.d = Math.min(2600, Math.max(60, o.length())); this.hand.a = Math.atan2(o.x, o.z); this.hand.e = Math.max(0.05, Math.min(1.4, Math.asin(o.y / Math.max(1, o.length()))));
    }
    this.eye.y = Math.max(this.eye.y, this.land!.height(this.eye.x, this.eye.z) + 2.5);
    // Blasts shake the camera, more when they are close.
    let shake = 0;
    if (p && this.rate > 0) for (const h of p.stage.hits) { const s = t - h.t; if (s > 0 && s < 1.4) shake += (h.size * Math.exp(-s * 3.2)) / Math.max(60, Math.hypot(h.x - this.eye.x, h.z - this.eye.z)); }
    const c = this.camera, k = Math.min(0.02, shake * 0.055);
    c.position.copy(this.eye);
    c.up.set(0, 1, 0);
    c.lookAt(this.look);
    if (k > 0) { c.rotateX(Math.sin(t * 61) * k); c.rotateY(Math.sin(t * 47 + 1) * k); }
    c.fov = this.fov;
    c.near = Math.min(6, Math.max(0.4, this.eye.y * 0.03));
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    // The shadow follows what is looked at.
    const l = this.light!, up = this.look.y > 300, S = up ? Math.min(900, Math.max(150, this.eye.y * 14)) : Math.min(900, Math.max(110, this.eye.distanceTo(this.look) * 0.85)), at = up ? this.look.clone().sub(this.eye).setY(0).normalize().multiplyScalar(S * 0.6).add(this.eye).setY(0) : this.look.clone().setY(0), snap = (S * 2) / 2048;
    at.set(Math.round(at.x / snap) * snap, 0, Math.round(at.z / snap) * snap);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - S) > S * 0.12) { cam.left = cam.bottom = -S; cam.right = cam.top = S; cam.near = 10; cam.far = 5000; cam.updateProjectionMatrix(); this.sun.shadow.normalBias = Math.max(0.12, snap * 1.2); }
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(l.dir, 2500);
  }

  private input() {
    const el = this.renderer.domElement, pts = new Map<number, { x: number; y: number }>();
    el.style.touchAction = "none";
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void) => { el.addEventListener(type, f, { passive: false }); this.off.push(() => el.removeEventListener(type, f)); };
    const zoom = (k: number) => {
      const h = this.hand, d = h.d * k;
      if (d > 2600) { this.leaving += k - 1; if (this.leaving > 0.55) { this.leaving = 0; this.hooks.onLeave(); } } else this.leaving = 0;
      h.d = Math.min(2600, Math.max(25, d));
      this.free = true;
    };
    on("pointerdown", (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); });
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
    on("pointerup", up); on("pointercancel", up);
    on("contextmenu", (e) => e.preventDefault());
    on("pointermove", (e) => {
      const was = pts.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was.x, dy = e.clientY - was.y, h = this.hand;
      if (pts.size === 2) {
        const o = [...pts].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(was.x - o.x, was.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (a > 10 && b > 10) zoom(a / b);
      } else if (e.buttons & 2 || e.shiftKey) {
        const k = (h.d * 1.1) / this.host.clientHeight, s = Math.sin(h.a), c = Math.cos(h.a);
        h.at.x += (-dx * c - dy * s) * k; h.at.z += (dx * s - dy * c) * k;
        const far = Math.hypot(h.at.x, h.at.z); if (far > 3500) h.at.multiplyScalar(3500 / far);
        this.free = true;
      } else if (Math.abs(dx) + Math.abs(dy) > 0) { h.a -= dx * 0.005; h.e = Math.max(0.03, Math.min(1.5, h.e + dy * 0.004)); this.free = true; }
      was.x = e.clientX; was.y = e.clientY;
    });
    on("wheel", (e) => { e.preventDefault(); zoom(Math.exp(Math.sign(e.deltaY) * Math.min(80, Math.abs(e.deltaY)) * 0.0022)); });
  }
  private fit() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75) * this.pace.scale);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.stop();
    this.size.disconnect();
    this.off.forEach((f) => f());
    this.fine?.dispose(); this.place?.dispose(); this.always?.dispose(); this.fires?.dispose();
    this.land?.near?.dispose(); this.land?.far?.dispose(); this.land?.mask?.near.dispose(); this.land?.mask?.far.dispose();
    this.scene.traverse((o) => { if (o.name === "ground" || o.name === "sky") { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.metal.dispose(); this.lens.dispose(); this.shade.dispose(); this.env?.dispose(); this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Points of a fixed size on the screen, each with its own colour. */
function dots(n: number, shade: string, add: boolean): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setDrawRange(0, 0);
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uPx; varying vec3 vCol; void main() { vCol = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx; }`,
    fragmentShader: `varying vec3 vCol; void main() { ${shade} }`,
  }));
  p.frustumCulled = false;
  p.renderOrder = add ? 11 : 12;
  return p;
}
