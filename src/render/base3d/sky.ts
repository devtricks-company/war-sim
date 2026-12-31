import * as THREE from "three";
import { noise3, picture } from "../look/pictures";

/**
 * Light and sky for a time and a place: where the sun stands, how blue or dark it is, the clouds of the
 * game's weather, and stars at night. At night the moon gives enough light to see what happens. By day the sun gives
 * several times as much light as the sky, so shadows are deep.
 */
export interface Weather { /** Local sun time, 0 to 24. */ hour: number; lat: number; /** Day of the year. */ day: number; cloudy: boolean }
export interface Light {
  /** Height of the sun above the horizon, degrees. */
  sunAlt: number;
  night: boolean;
  /** Towards the sun, or the moon at night. */
  dir: THREE.Vector3;
  sun: THREE.Color; sunPower: number;
  ambient: THREE.Color; groundLight: THREE.Color; ambientPower: number;
  top: THREE.Color; low: THREE.Color; fog: THREE.Color; fogK: number;
  exposure: number;
  /** Strength of the light that the sky throws from all sides. */
  env: number;
}

/** Where the sun is: height above the horizon and direction (0 north, 90 east), in degrees. */
export function sunAt({ hour, lat, day }: Weather): { alt: number; az: number } {
  const R = Math.PI / 180, dec = -23.44 * Math.cos(((day + 10) * 2 * Math.PI) / 365) * R, h = (hour - 12) * 15 * R, p = lat * R;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h) * Math.cos(dec), Math.cos(p) * Math.sin(dec) - Math.sin(p) * Math.cos(dec) * Math.cos(h));
  return { alt: alt / R, az: ((az / R) % 360 + 360) % 360 };
}
type Stop = [alt: number, top: number, low: number, sun: number, sunPower: number, ambient: number, ambientPower: number];
const STOPS: Stop[] = [
  [-14, 0x0a1122, 0x182338, 0x9fb6e0, 0.75, 0x4a5f88, 0.55],
  [-7, 0x0f1b3c, 0x303a5a, 0x9fb0d8, 0.6, 0x55658c, 0.7],
  [-1, 0x1d2f58, 0xc4714a, 0xff9a5a, 0.8, 0x7d86a8, 0.8],
  [5, 0x355a90, 0xe2a873, 0xffb877, 3.6, 0x9aa6c0, 0.9],
  [16, 0x3d74b8, 0xc3d3de, 0xffe6c4, 5.4, 0xb8cbe2, 0.75],
  [40, 0x2f6cb8, 0xb9d2e6, 0xfff4e2, 6.0, 0xc4d8ee, 0.7],
];
export function lightAt(w: Weather): Light {
  const { alt, az } = sunAt(w), night = alt < -4;
  let i = STOPS.findIndex((s) => s[0] > alt);
  if (i < 0) i = STOPS.length - 1;
  const b = STOPS[i]!, a = STOPS[Math.max(0, i - 1)]!, f = a === b ? 0 : Math.min(1, Math.max(0, (alt - a[0]) / (b[0] - a[0])));
  const col = (n: 1 | 2 | 3 | 5) => new THREE.Color(a[n]).lerp(new THREE.Color(b[n]), f), num = (n: 4 | 6) => a[n] + (b[n] - a[n]) * f;
  // The moon stands high in the south-east.
  const useAlt = night ? 38 : Math.max(alt, 4), useAz = night ? 140 : az, R = Math.PI / 180;
  const dir = new THREE.Vector3(Math.sin(useAz * R) * Math.cos(useAlt * R), Math.sin(useAlt * R), -Math.cos(useAz * R) * Math.cos(useAlt * R));
  const top = col(1), low = col(2), sun = col(3), grey = new THREE.Color(night ? 0x151b26 : 0x9aa7b2);
  if (w.cloudy) { top.lerp(grey, night ? 0.5 : 0.62); low.lerp(grey, 0.45); }
  const fog = low.clone().lerp(top, 0.12);
  return {
    sunAlt: alt, night, dir, sun, sunPower: num(4) * (w.cloudy ? 0.4 : 1), ambient: col(5), groundLight: new THREE.Color(night ? 0x20242c : 0x9b8a6c), ambientPower: num(6) * (w.cloudy ? 1.25 : 1),
    top, low, fog, fogK: w.cloudy ? 0.00008 : 0.00006, exposure: night ? 1.6 : 1.15 - 0.4 * Math.min(1, Math.max(0, (alt + 2) / 26)), env: night ? 0.6 : 0.85,
  };
}

/** Which way the sun shines in the picture of the clouds (scripts/make-surfaces.py), around the horizon. */
const BAKED = Math.atan2(0.52, 0.46);
/** A dome around everything, drawn behind it all. `ground`: for the light on things: without the disc of the sun, and with ground of this colour below. */
export function buildSky(l: Light, cloudy: boolean, time: { value: number }, ground?: THREE.Color): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTop: { value: l.top }, uLow: { value: l.low }, uSun: { value: l.sun }, uDir: { value: l.dir }, uNight: { value: l.night ? 1 : 0 }, uCloud: { value: cloudy ? 1 : 0.18 }, uPower: { value: l.sunPower }, uTime: time, uNoise: noise3(), uClouds: picture("clouds"), uTurn: { value: (BAKED - Math.atan2(l.dir.x, l.dir.z)) / (2 * Math.PI) }, uDisc: { value: ground ? 0 : 1 }, uGround: { value: ground ?? l.low } },
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
varying vec3 vD; uniform vec3 uTop, uLow, uSun, uDir; uniform float uNight, uCloud, uPower, uTime, uTurn, uDisc; uniform vec3 uGround; uniform sampler3D uNoise; uniform sampler2D uClouds;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vD); float h = max(0.0, d.y);
  vec3 c = mix(uLow, uTop, pow(h, 0.42));
  float s = max(0.0, dot(d, uDir));
  c += uSun * (pow(s, 7.0) * 0.16 * (1.0 - uNight * 0.7) + pow(s, 90.0) * 0.35 * (1.0 - uNight * 0.6)) * (1.0 - 0.7 * step(0.5, uCloud));
  c += uDisc * uSun * smoothstep(uNight > 0.5 ? 0.99985 : 0.99965, 0.99996, s) * (uNight > 0.5 ? 4.0 : 60.0) * (1.0 - 0.9 * step(0.5, uCloud));
  if (uNight > 0.5 && d.y > 0.0) {
    vec2 g = vec2(atan(d.z, d.x) * 160.0, asin(d.y) * 160.0), id = floor(g); float r = hash(id), sharp = clamp(fwidth(g.y) * 1.3, 0.02, 0.4);
    float star = step(0.985, r) * smoothstep(sharp, 0.0, length((fract(g) - 0.5) * vec2(cos(asin(d.y)), 1.0))) * (0.35 + 0.65 * hash(id + 7.0));
    c += vec3(0.85, 0.9, 1.0) * star * smoothstep(0.02, 0.35, d.y) * (1.0 - 0.9 * step(0.5, uCloud));
  }
  if (d.y > 0.0) {
    // Heaps of clouds from a picture, lit by the same sun; frayed, because the picture is coarse next to the screen. Bad weather: one grey cover instead.
    vec4 t = textureLod(uClouds, vec2(atan(d.x, d.z) / 6.283185 + uTurn + uTime * 0.00002, pow(asin(min(d.y, 1.0)) / 1.570796, 0.588)), 0.0);
    float n = texture(uNoise, d * 2.6).r * 0.6 + texture(uNoise, d * 9.0).b * 0.4, a = clamp(t.b + (n - 0.5) * 2.6 * t.b * (1.0 - t.b), 0.0, 1.0); vec3 lit = uSun * uPower * 0.235, shade = mix(uTop, uLow, 0.6) * 0.75;
    vec3 heap = lit * t.r * 1.05 + t.g * shade; vec2 p = d.xz / (d.y + 0.09) * 0.32 + uTime * 0.0004; float m = texture(uNoise, vec3(p, 0.3)).r * 0.6 + texture(uNoise, vec3(p * 2.3, 0.6)).g * 0.4;
    vec3 cover = mix(uLow * 1.02, uTop * 0.55 + uLow * 0.2, smoothstep(0.36, 0.64, m)) + lit * 0.1 * smoothstep(0.55, 0.4, m);
    c = mix(c, heap, a * (1.0 - 0.75 * uNight)); c = mix(c, cover, step(0.5, uCloud) * smoothstep(0.0, 0.12, d.y) * 0.96);
  }
  c = mix(c, uLow, smoothstep(0.06, 0.0, abs(d.y)) * 0.6);
  if (d.y < 0.0) c = mix(uGround, uLow, exp(d.y * (uDisc > 0.5 ? 200.0 : 30.0)) * step(0.0, uDisc));
  gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), uDisc > 0.5 ? 0.0 : 0.45), 1.0); // as light on things a little greyer, or shadows turn blue
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  m.name = "sky";
  return m;
}
