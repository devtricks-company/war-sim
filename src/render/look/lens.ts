import * as THREE from "three";

/**
 * The last step of every 3D picture, as a camera would take it: the scene is drawn with its real range of light, what
 * is very bright (fire, the sun, a flash) spreads a glow around it, and then the picture is developed for the
 * screen. `full` off draws straight to the screen instead, for slow graphics cards; the colours stay the same.
 */
const STEPS = 6;
const VERT = /* glsl */ `varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Lens {
  /** With glow. Falls back to the plain way by itself where the graphics card cannot do it. */
  full = true;
  /** How much of the light spreads, and how dark the corners are. */
  glow = 0.055; corners = 0.22;
  private main: THREE.WebGLRenderTarget | null = null;
  private steps: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh; private scene = new THREE.Scene(); private camera = new THREE.Camera();
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private last: THREE.ShaderMaterial;
  private able: boolean; private w = 0; private h = 0;

  constructor(private r: THREE.WebGLRenderer) {
    this.able = r.extensions.has("EXT_color_buffer_float") || r.extensions.has("EXT_color_buffer_half_float");
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const make = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...more });
    this.down = make({ uMap: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, /* glsl */ `
varying vec2 vU; uniform sampler2D uMap; uniform vec2 uPx; uniform float uFirst;
vec3 at(float x, float y) { vec3 c = min(texture2D(uMap, vU + vec2(x, y) * uPx).rgb, vec3(80.0)); return c; }
float calm(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * uFirst); } // single bright dots must not flicker
void main() {
  vec3 a = at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0), b = at(-2.0, -2.0) + at(2.0, -2.0) + at(-2.0, 2.0) + at(2.0, 2.0), c = at(0.0, -2.0) + at(0.0, 2.0) + at(-2.0, 0.0) + at(2.0, 0.0), m = at(0.0, 0.0);
  vec3 s = a * 0.125 + b * 0.03125 + c * 0.0625 + m * 0.125; float k = calm(s);
  gl_FragColor = vec4(s * mix(1.0, k * 1.6, uFirst), 1.0);
}`);
    this.up = make({ uMap: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, /* glsl */ `
varying vec2 vU; uniform sampler2D uMap; uniform vec2 uPx; uniform float uK;
vec3 at(float x, float y) { return texture2D(uMap, vU + vec2(x, y) * uPx).rgb; }
void main() { gl_FragColor = vec4((at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0 + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) / 16.0 * uK, 1.0); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.last = make({ uMap: { value: null }, uGlow: { value: null }, uK: { value: 0 }, uCorner: { value: 0 }, uWide: { value: 1 } }, /* glsl */ `
varying vec2 vU; uniform sampler2D uMap, uGlow; uniform float uK, uCorner, uWide;
void main() {
  vec3 c = texture2D(uMap, vU).rgb; c = mix(c, texture2D(uGlow, vU).rgb, uK);
  vec2 q = (vU - 0.5) * vec2(mix(1.0, uWide, 0.4), 1.0); c *= 1.0 - uCorner * smoothstep(0.12, 0.62, dot(q, q));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A trace of grain, so that an even sky shows no steps.
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`);
    this.quad = new THREE.Mesh(g, this.last); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const r = this.r;
    if (!this.full || !this.able) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const s = r.getDrawingBufferSize(SIZE);
    if (s.x !== this.w || s.y !== this.h || !this.main) this.fit(s.x, s.y);
    const was = r.autoClear, main = this.main!, shadows = r.shadowMap.autoUpdate;
    r.setRenderTarget(main); r.render(scene, camera);
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    let from: THREE.WebGLRenderTarget = main;
    this.steps.forEach((t, i) => { this.pass(this.down, from, t, i ? 0 : 1); from = t; });
    for (let i = this.steps.length - 1; i > 0; i--) { this.up.uniforms["uK"]!.value = 1; this.pass(this.up, this.steps[i]!, this.steps[i - 1]!); }
    const u = this.last.uniforms; u["uMap"]!.value = main.texture; u["uGlow"]!.value = this.steps[0]?.texture ?? main.texture; u["uK"]!.value = this.glow / Math.max(1, this.steps.length * 0.55); u["uCorner"]!.value = this.corners; u["uWide"]!.value = this.w / this.h;
    this.quad.material = this.last; r.setRenderTarget(null); r.render(this.scene, this.camera);
    r.autoClear = was; r.shadowMap.autoUpdate = shadows;
  }
  /** Gets the graphics card ready for something new, without holding up the picture. */
  async warm(o: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene): Promise<void> {
    const r = this.r, was = r.getRenderTarget(); r.setRenderTarget(this.full && this.able ? this.main : null);
    const p = r.compileAsync(o, camera, scene); r.setRenderTarget(was); await p;
  }
  private pass(m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, first = 0): void {
    m.uniforms["uMap"]!.value = from.texture; m.uniforms["uPx"]!.value.set(1 / from.width, 1 / from.height); if (m.uniforms["uFirst"]) m.uniforms["uFirst"].value = first;
    this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.camera);
  }
  private fit(w: number, h: number): void {
    this.drop(); this.w = w; this.h = h;
    const make = (a: number, b: number, more: THREE.RenderTargetOptions) => { const t = new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, ...more }); return t; };
    this.main = make(w, h, { depthBuffer: true, samples: 4 });
    for (let i = 0, a = w, b = h; i < STEPS; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); if (Math.min(a, b) < 4) break; this.steps.push(make(a, b, {})); }
  }
  private drop(): void { this.main?.dispose(); this.main = null; this.steps.forEach((t) => t.dispose()); this.steps = []; }
  dispose(): void { this.drop(); this.quad.geometry.dispose(); this.down.dispose(); this.up.dispose(); this.last.dispose(); }
}
const SIZE = new THREE.Vector2();
