/** Pieces of shaders for ground and water, used by every 3D view. They need the pictures of ./pictures.ts. */

/** One photo at three sizes, turned against itself so that its repeats do not show; `far` (0 to 1) goes over to the larger ones. Colour around 1, and the slopes of its bumps. */
export const PHOTO_GLSL = /* glsl */ `
vec3 photo(sampler2D t, sampler2D tn, vec2 p, float size, float far, out vec2 slope) {
  vec2 a = vec2(p.x, -p.y) / size, r = vec2(p.x * 0.8 + p.y * 0.6, p.x * 0.6 - p.y * 0.8) / (size * 5.3); vec3 n = texture2D(tn, a).rgb, m = texture2D(tn, r).rgb, w = texture2D(t, vec2(p.y, p.x) / (size * 31.0)).rgb * 2.0, y = texture2D(t, r).rgb * 2.0;
  slope = (n.xy * 2.0 - 1.0) * (1.0 - far) + vec2(m.x * 2.0 - 1.0, 1.0 - m.y * 2.0) * mix(0.5, 1.0, far); slope.y = -slope.y;
  return mix(texture2D(t, a).rgb * 2.0 * (0.5 + 0.5 * y) * (0.55 + 0.45 * smoothstep(0.1, 0.7, n.b)), y * (0.2 + 0.8 * w) * (0.6 + 0.4 * smoothstep(0.1, 0.7, m.b)), far) * (0.72 + 0.28 * w);
}`;

/** Slopes of the water at a place, and how high it stands there (0 to 1). Needs `uniform sampler2D uWaves` and the function `big`. */
export const WAVES_GLSL = /* glsl */ `
vec2 waves(vec2 p, float t, float gone, out float high) {
  vec3 a = texture2D(uWaves, vec2(p.x, -p.y) / 61.0 + t * vec2(-0.021, 0.016)).rgb, b = texture2D(uWaves, vec2(p.y, p.x) / 17.3 + t * vec2(0.05, -0.043)).rgb, c = texture2D(uWaves, vec2(p.x * 0.8 + p.y * 0.6, p.x * 0.6 - p.y * 0.8) / 263.0 + t * vec2(-0.009, 0.007)).rgb;
  float gust = 0.55 + 0.9 * big(p / 900.0 + t * 0.002); vec2 s = (a.rg - 0.5) * 1.15 + (b.gr - 0.5) * 0.75 * (1.0 - smoothstep(60.0, 700.0, gone)) + (c.rg - 0.5) * 1.0;
  high = a.b * 0.5 + c.b * 0.32 + b.b * 0.18; return s * gust * (1.0 - 0.55 * smoothstep(300.0, 5000.0, gone));
}`;
