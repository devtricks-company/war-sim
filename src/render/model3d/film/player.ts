import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Puffs, Trails, type Air } from "../../base3d/fx";
import type { SoundKind } from "../../base3d/stage";
import { Lens } from "../../look/lens";
import { Pace } from "../../look/pace";
import { scrub } from "../../look/scrub";
import { Shader3 } from "../../look/shade";
import { bodyOf, solidOf } from "../body";
import { mirrorOf, SUN, surround, toneOf, WAKES, type Surroundings } from "../scene";
import { clamp, heading, Wardrobe, type Actor, type Cut, type Film, type Line, type P3, type Wave } from "./cut";

/**
 * Plays a film: builds the place of each cut when it is needed, puts everybody where they are at this moment and
 * looks through the camera of the film. The player can stop it, slow it down, move to any moment, turn the camera and
 * come closer. It draws only while it is open.
 */
export interface Heard { kind: SoundKind; size: number; away: number; pan: number }
interface Hooks { onSound?: (s: Heard) => void; onEnd?: () => void; onTouch?: () => void }
interface Played { actor: Actor; body: THREE.Group; dark: boolean; /** Its soft shade on the ground, or its mirror in the water; how high its middle stands above that. */ under: THREE.Mesh | null; stands: number; mats: { m: THREE.MeshStandardMaterial; was: THREE.Color }[] }
interface Set_ { cut: Cut; scene: THREE.Scene; place: Surroundings; env: THREE.WebGLRenderTarget; sun: THREE.DirectionalLight; flash: THREE.PointLight; cast: Played[]; puffs: Puffs | null; trails: Trails | null; lines: { line: Line; mesh: THREE.Mesh }[]; waves: { wave: Wave; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[]; floor: THREE.Object3D | null }

const Y = new THREE.Vector3(0, 1, 0), v3 = (p: Readonly<P3>) => new THREE.Vector3(p[0], p[1], p[2]);

export class FilmPlayer {
  time = 0; length = 0; rate = 1;
  film: Film | null = null;
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1000);
  private pmrem: THREE.PMREMGenerator;
  private wear = new Wardrobe();
  private sets = new Map<number, Set_>();
  private starts: number[] = [];
  private todo: Actor[] = [];
  /** What the player added to the camera of the film: around, up, closer. */
  private own = { a: 0, e: 0, d: 1 }; private want = { a: 0, e: 0, d: 1 }; private shown = -1;
  private raf = 0; private last = 0; private pace = new Pace(); private lens: Lens; private shade: Shader3; private pad = 0; private ended = false; private gone = false;
  private size: ResizeObserver; private off: (() => void)[] = [];

  constructor(private host: HTMLElement, private hooks: Hooks = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping;
    this.lens = new Lens(r); this.shade = new Shader3(r);
    host.appendChild(r.domElement);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.size = new ResizeObserver(() => this.fit()); this.size.observe(host);
    this.fit(); this.input();
  }
  /** Models of the last films are kept while the view is open: the same item is in all of them. */
  get wardrobe(): Wardrobe { return this.wear; }

  play(film: Film): void {
    this.strike();
    this.film = film; this.time = 0; this.ended = false; this.shown = -1;
    let t = 0; this.starts = film.cuts.map((c) => { const at = t; t += c.length; return at; }); this.length = t;
    this.todo = film.cuts.slice(1).flatMap((c) => c.actors);
    this.own = { a: 0, e: 0, d: 1 }; this.want = { a: 0, e: 0, d: 1 };
    this.last = 0;
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }
  /** Nothing to play: the places are taken down, the models stay for the next film. */
  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; this.strike(); this.film = null; this.time = this.length = 0; this.todo = []; this.renderer.clear(); }
  cutAt(t = this.time): number { let i = 0; while (i + 1 < this.starts.length && t >= this.starts[i + 1]!) i++; return i; }
  get cut(): Cut | null { return this.film?.cuts[this.cutAt()] ?? null; }
  seek(t: number): void { this.time = clamp(t, 0, this.length); this.ended = this.time >= this.length; if (this.film && !this.raf) this.draw(); }
  again(): void { this.time = 0; this.ended = false; }
  room(pad: number): void { if (pad !== this.pad) { this.pad = pad; this.fit(); } }
  nudge(a: number, e: number, d: number): void { this.want.a += a; this.want.e += e; this.want.d *= d; this.limit(); }

  private tick = (now: number): void => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.tick);
    const real = this.last ? (now - this.last) / 1000 : 0, dt = Math.min(0.1, real);
    this.last = now;
    this.step(dt);
    if (this.pace.took(dt)) this.fit();
  };
  /** One picture, `dt` seconds later. */
  step(dt: number): void {
    const f = this.film;
    if (!f) return;
    // Models of the next cuts are made one by one while this one plays.
    const next = this.todo.shift(); if (next) this.wear.get(next.id, next.wish);
    if (!this.ended && this.rate > 0) {
      const before = this.time; this.time = Math.min(this.length, before + dt * this.rate);
      this.sound(before, this.time);
      if (this.time >= this.length) { if (f.loop) this.time = 0; else { this.ended = true; this.hooks.onEnd?.(); } }
    }
    this.draw(dt);
  }
  get over(): boolean { return this.ended; }

  private sound(a: number, b: number): void {
    if (this.rate !== 1 && this.rate !== 0.25) return;
    this.film!.cuts.forEach((c, i) => { const s0 = this.starts[i]!; for (const s of c.sounds) { const t = s0 + s.t; if (t > a && t <= b) { const cam = c.cam(s.t), e = v3(cam.eye), d = v3(s.at).sub(e), side = v3(cam.look).sub(e).normalize().cross(Y).normalize(); this.hooks.onSound?.({ kind: s.kind, size: s.size, away: Math.max(8, d.length()), pan: clamp(d.normalize().dot(side), -0.9, 0.9) }); } } });
  }

  // ---------------------------------------------------------------- one cut
  private stage(i: number): Set_ {
    const had = this.sets.get(i);
    if (had) return had;
    const cut = this.film!.cuts[i]!, R = cut.place.size, scene = new THREE.Scene(), place = surround(cut.place, R, cut.place.flow), a = place.air;
    scene.add(place.group);
    if (place.fog) { const deep = cut.place.scene === "deep"; scene.fog = new THREE.Fog(place.fog, R * (deep ? 0.8 : 12), R * (deep ? 5 : 120)); }
    const sun = new THREE.DirectionalLight(a.sun, a.sunPower), fill = new THREE.HemisphereLight(a.sky, a.ground, a.fill), flash = new THREE.PointLight(0xffb066, 0, 0, 1.6);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target, fill, flash);
    const sky = new THREE.Scene(); sky.add(place.glow);
    const was = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; const env = this.pmrem.fromScene(sky, 0.015, 0.1, 10); this.renderer.toneMapping = was;
    place.glow.geometry.dispose(); (place.glow.material as THREE.Material).dispose();
    scene.environment = env.texture; scene.environmentIntensity = a.env;
    const cast = cut.actors.map((actor): Played => {
      const body = bodyOf(this.wear.get(actor.id, actor.wish), actor.wish.country), mats: Played["mats"] = [];
      body.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color && actor.burnt !== undefined && !mats.some((x) => x.m === m)) mats.push({ m, was: m.color.clone() }); });
      scene.add(body);
      const l = this.wear.get(actor.id, actor.wish), solid = solidOf(body), kind = cut.place.scene, wet = kind === "sea" && l.scene === "sea", dry = (kind === "field" || kind === "apron") && (l.scene === "field" || l.scene === "apron"); let under: THREE.Mesh | null = null;
      this.shade.put(solid.key, solid.shapes, solid.shade, solid.floor, l.scene === "sea" ? 0.16 : undefined);
      if (wet || dry) { under = this.shade.under(solid.shade, l.floor); if (wet) mirrorOf(under, toneOf(l), place.time, cut.place.flow); scene.add(under); }
      return { actor, body, dark: false, mats, under, stands: l.floor };
    });
    const air: Air = { dir: SUN, sun: new THREE.Color(a.sun).multiplyScalar(a.sunPower * 0.25), ambient: new THREE.Color(a.sky).multiplyScalar(0.42), dust: new THREE.Color(cut.place.scene === "sea" ? 0x8d9496 : cut.place.sand ? 0xa98f66 : 0x7d735c), fog: place.fog ?? new THREE.Color(a.low), fogK: place.fog ? 0.35 / (R * 90) : 0, wind: new THREE.Vector3(cut.place.scene === "space" || cut.place.scene === "deep" ? 0 : 1.6, 0, 0.6), glow: 0.7, flat: ["field", "apron", "sea"].includes(cut.place.scene) };
    const puffs = cut.puffs.length ? new Puffs(cut.puffs, air) : null, trails = cut.trails.length ? new Trails(cut.trails, air) : null;
    if (trails) scene.add(trails.mesh); if (puffs) scene.add(puffs.mesh);
    if (cut.bushes) scene.add(scrub({ n: cut.bushes.ahead ? 2600 : 1500, tall: 1.9, sand: cut.place.sand, clear: cut.bushes.clear, out: cut.bushes.out, ...(cut.bushes.ahead ? { ahead: cut.bushes.ahead } : {}) }));
    const lines = cut.lines.map((line) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, line.kind === "solid" ? 12 : 8, 1, true), line.kind === "solid" ? new THREE.MeshStandardMaterial({ color: line.color, roughness: 0.5, metalness: 0.3 }) : dashes(line)); mesh.castShadow = line.kind === "solid"; mesh.frustumCulled = false; scene.add(mesh); return { line, mesh }; });
    const waves = cut.waves.map((wave) => { const mat = waveMat(wave), mesh = new THREE.Mesh(waveShape(wave), mat); mesh.frustumCulled = false; mesh.renderOrder = 12; scene.add(mesh); return { wave, mesh, mat }; });
    const s: Set_ = { cut, scene, place, env, sun, flash, cast, puffs, trails, lines, waves, floor: place.group.getObjectByName("floor") ?? null };
    this.sets.set(i, s);
    return s;
  }

  private draw(dt = 0): void {
    const f = this.film;
    if (!f || !f.cuts.length) return;
    const i = this.cutAt(), t = clamp(this.time - this.starts[i]!, 0, f.cuts[i]!.length), s = this.stage(i), c = s.cut;
    if (i !== this.shown) { this.shown = i; this.own = { a: 0, e: 0, d: 1 }; this.want = { a: 0, e: 0, d: 1 }; this.renderer.toneMappingExposure = s.place.air.exposure; this.renderer.domElement.style.filter = c.sensor ? "grayscale(1) contrast(1.45) brightness(0.95)" : ""; }
    s.place.time.value = this.time + 20;
    // Everybody at their place.
    let ships = 0;
    for (const p of s.cast) {
      const a = p.actor, on = t >= a.from && t <= a.to;
      p.body.visible = on; if (p.under) p.under.visible = on;
      if (!on) continue;
      const at = a.at(t), n = a.nose ? a.nose(t) : heading(a.at, t), z = v3(n).normalize(), x = new THREE.Vector3().crossVectors(Math.abs(z.y) > 0.999 ? new THREE.Vector3(1, 0, 0) : Y, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      p.body.position.set(...at); p.body.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z)); const roll = a.roll?.(t) ?? 0; if (roll) p.body.quaternion.multiply(Q.setFromAxisAngle(Z, -roll));
      if (p.under) { p.under.position.set(...at); p.under.rotation.y = Math.atan2(z.x, z.z); p.under.visible = Math.abs(at[1] + p.stands) < 0.6; }
      if (a.wake) { p.body.rotateX(Math.sin(t * 0.6) * Math.min(0.012, 0.6 / a.len)); if (ships < WAKES) { const l = this.wear.get(a.id, a.wish), h = Math.hypot(z.x, z.z) || 1; s.place.wakes.ships[ships]!.set(l.len, l.span, l.floor > 0 ? 1 : 0); s.place.wakes.at[ships++]!.set(at[0], at[2], z.x / h, z.z / h); } }
      const dark = a.burnt !== undefined && t >= a.burnt; if (dark !== p.dark) { p.dark = dark; for (const { m, was } of p.mats) m.color.copy(was).multiplyScalar(dark ? 0.16 : 1); }
    }
    if (c.place.scene === "sea") for (let k = ships; k < WAKES; k++) s.place.wakes.ships[k]!.set(0, 0, 0);
    for (const { line, mesh } of s.lines) { mesh.visible = t >= line.t0 && t <= line.t1; if (!mesh.visible) continue; const a = v3(line.from(t)), b = v3(line.to(t)), d = b.clone().sub(a), l = d.length(); mesh.position.copy(a).addScaledVector(d, 0.5); mesh.scale.set(line.r, l, line.r); mesh.quaternion.setFromUnitVectors(Y, d.normalize()); const u = (mesh.material as THREE.ShaderMaterial).uniforms; if (u?.["uT"]) { u["uT"].value = t; u["uL"]!.value = l; } }
    for (const { wave, mesh, mat } of s.waves) { mesh.visible = t >= wave.t0 && t <= wave.t1; if (!mesh.visible) continue; mesh.position.set(...wave.at(t)); mat.uniforms["uT"]!.value = t - wave.t0; if (wave.kind === "sweep") mesh.rotation.y = (t / wave.every) * Math.PI * 2; else mesh.quaternion.setFromUnitVectors(Z, v3(wave.dir(t)).normalize()); }
    let glow = 0; for (const b of c.flashes) { const u = t - b.t; if (u >= 0 && u < 0.7) { const k = b.power * (1 - u / 0.7) ** 2; if (k > glow) { glow = k; s.flash.position.set(b.at[0], b.at[1] + b.power * 0.6, b.at[2]); } } } s.flash.intensity = glow * 300;
    this.aim(s, t, dt);
    this.lens.full = this.pace.full; this.lens.render(s.scene, this.camera);
  }
  private aim(s: Set_, t: number, dt: number): void {
    const k = dt ? 1 - Math.exp(-dt * 8) : 1; for (const x of ["a", "e", "d"] as const) this.own[x] += (this.want[x] - this.own[x]) * k;
    const c = s.cut.cam(t), look = v3(c.look), o = v3(c.eye).sub(look), narrow = Math.max(1, 1.45 / this.camera.aspect), d = o.length() * narrow * this.own.d, e = clamp(Math.asin(clamp(o.y / (o.length() || 1), -1, 1)) + this.own.e, -1.5, 1.5), a = Math.atan2(o.x, o.z) + this.own.a, kind = s.cut.place.scene;
    this.camera.position.set(look.x + Math.sin(a) * Math.cos(e) * d, look.y + Math.sin(e) * d, look.z + Math.cos(a) * Math.cos(e) * d);
    if (kind === "field" || kind === "apron" || kind === "sea") this.camera.position.y = Math.max(this.camera.position.y, kind === "sea" ? 2 : 1);
    this.camera.fov = c.fov; this.camera.near = Math.max(0.05, d * 0.02); this.camera.far = Math.max(s.cut.place.size * 210, d * 6); this.camera.updateProjectionMatrix(); this.camera.lookAt(look);
    if (s.floor) { s.floor.position.x = this.camera.position.x; s.floor.position.z = this.camera.position.z; }
    // Under water the specks stay around the camera; the sun and its shadows stay where the camera looks.
    if (kind === "deep") s.place.group.children.forEach((x) => { if ((x as THREE.Points).isPoints) x.position.set(Math.round(look.x / 40) * 40, look.y, Math.round(look.z / 40) * 40); });
    const r = clamp(d * 0.75, 3, 420), sh = s.sun.shadow.camera; s.sun.target.position.copy(look); s.sun.position.copy(look).addScaledVector(SUN, r * 4);
    Object.assign(sh, { left: -r, right: r, top: r, bottom: -r, near: r * 0.4, far: r * 9 }); sh.updateProjectionMatrix(); s.sun.shadow.normalBias = ((r * 2) / 2048) * 2.2;
    const px = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.host.clientHeight);
    s.puffs?.at(t, px); s.trails?.at(t, px);
  }
  private limit(): void { this.want.d = clamp(this.want.d, 0.25, 3); this.want.e = clamp(this.want.e, -1.4, 1.4); }
  private fit(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.pace.scale); this.renderer.setSize(w, h); this.camera.aspect = w / h;
    if (this.pad) this.camera.setViewOffset(w, h, 0, this.pad / 2, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  private input(): void {
    const el = this.renderer.domElement, at = new Map<number, [number, number]>(); let gap = 0;
    const on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.addEventListener(n, f, o); this.off.push(() => el.removeEventListener(n, f)); };
    on("pointerdown", (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } at.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; this.hooks.onTouch?.(); });
    on("pointermove", (e) => { const p = at.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (at.size === 2) { const [a, b] = [...at.values()] as [[number, number], [number, number]], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.want.d *= gap / Math.max(1, g); gap = g; } else { this.want.a -= dx * 0.0065; this.want.e += dy * 0.005; } this.limit(); });
    for (const n of ["pointerup", "pointercancel"] as const) on(n, (e) => { at.delete(e.pointerId); gap = 0; });
    on("wheel", (e) => { e.preventDefault(); this.want.d *= Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0016); this.limit(); this.hooks.onTouch?.(); }, { passive: false });
  }
  /** Takes the places of the last film down. */
  private strike(): void {
    for (const s of this.sets.values()) {
      s.puffs?.dispose(); s.trails?.dispose(); s.place.dispose(); s.env.dispose(); s.sun.shadow.map?.dispose();
      for (const { mesh } of [...s.lines, ...s.waves]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
      s.scene.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) { const m = o as THREE.InstancedMesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } });
      for (const p of s.cast) { p.body.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); }); if (p.under) { p.under.geometry.dispose(); (p.under.material as THREE.Material).dispose(); } } // shapes stay in the wardrobe
    }
    this.sets.clear();
  }
  dispose(): void { this.gone = true; cancelAnimationFrame(this.raf); this.size.disconnect(); this.off.forEach((f) => f()); this.strike(); this.wear.dispose(); this.lens.dispose(); this.shade.dispose(); this.pmrem.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);

/** A line of light: a laser, or a radio link in moving dashes. */
const dashes = (l: Line): THREE.ShaderMaterial => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(l.color) }, uT: { value: 0 }, uL: { value: 1 }, uD: { value: l.kind === "dash" ? 1 : 0 }, uR: { value: l.r } },
  vertexShader: "varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "varying vec2 vU; uniform vec3 uC; uniform float uT, uL, uD, uR; void main() { float a = uD > 0.5 ? smoothstep(0.35, 0.5, abs(fract(vU.y * uL / (uR * 34.0) - uT * 1.6) - 0.5) + 0.12) * 0.85 : 0.95; gl_FragColor = vec4(uC * 1.5, a);\n#include <colorspace_fragment>\n }" });
const SHELLS = 6;
/** Shapes of waves, looking along +z (a sweep turns around y). */
function waveShape(w: Wave): THREE.BufferGeometry {
  const h = (w.half * Math.PI) / 180;
  if (w.kind === "cone") return new THREE.ConeGeometry(Math.tan(h) * w.reach, w.reach, 40, 1, true).translate(0, -w.reach / 2, 0).rotateX(-Math.PI / 2);
  if (w.kind === "sweep") { const g = new THREE.CircleGeometry(w.reach, 40, -h * 6, h * 6.001).rotateX(-Math.PI / 2); return g; }
  // Several shells, one after the other.
  const g = mergeGeometries(Array.from({ length: SHELLS }, (_, i) => { const s = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, h).rotateX(Math.PI / 2); s.setAttribute("aK", new THREE.Float32BufferAttribute(new Float32Array(s.getAttribute("position").count).fill(i), 1)); return s; }));
  return g;
}
function waveMat(w: Wave): THREE.ShaderMaterial {
  const shell = w.kind === "shell";
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(w.color) }, uT: { value: 0 }, uR: { value: w.reach }, uE: { value: w.every }, uH: { value: (w.half * Math.PI) / 180 } },
    vertexShader: shell
      ? `attribute float aK; varying vec3 vP; varying float vA; uniform float uT, uR, uE; void main() { float all = uE * ${SHELLS}.0, u = uT - aK * uE, f = u < 0.0 ? 1.0 : mod(u, all) / all; vA = (1.0 - f) * smoothstep(0.0, 0.08, f); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uR * f, 1.0); }`
      : `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vP; ${shell ? "varying float vA; " : ""}uniform vec3 uC; uniform float uT, uR, uE, uH; void main() { float a = 0.0; ${
      shell ? "float g = acos(clamp(normalize(vP).z, -1.0, 1.0)) / uH; a = vA * (0.04 + 0.2 * smoothstep(0.8, 1.0, g));" : w.kind === "sweep" ? "float d = length(vP) / uR, g = atan(-vP.z, vP.x) / (uH * 6.0) + 1.0; a = (0.04 + 0.3 * pow(clamp(g, 0.0, 1.0), 4.0)) * (1.0 - d * d) * (0.8 + 0.2 * step(0.5, fract(d * 6.0)));" : "float d = clamp(vP.z / uR, 0.0, 1.0); a = (0.085 * (1.0 - d * 0.75)) * (0.7 + 0.3 * step(0.5, fract(d * 9.0 - uT * 1.2)));"
    } gl_FragColor = vec4(uC, a);\n#include <colorspace_fragment>\n }`,
  });
}
