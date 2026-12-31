import * as THREE from "three";

/** National marks on wings and tails, drawn here in simple shapes. Only marks that are easy to draw right; other countries' aircraft go without. */
type Draw = (c: CanvasRenderingContext2D) => void;
const TAU = Math.PI * 2;
const disc = (c: CanvasRenderingContext2D, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };
const star = (c: CanvasRenderingContext2D, r: number, color: string, points = 5, inner = 0.382) => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < points * 2; i++) { const a = (i / (points * 2)) * TAU - Math.PI / 2, q = i % 2 ? r * inner : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); };
const rings = (...l: [number, string][]): Draw => (c) => { for (const [r, col] of l) disc(c, r, col); };
const MARKS: Record<string, Draw> = {
  // The grey marks that US aircraft carry today.
  USA: (c) => { c.fillStyle = "#5b6266"; c.fillRect(-0.98, -0.2, 1.96, 0.4); disc(c, 0.52, "#5b6266"); star(c, 0.5, "#a9b0b4"); },
  RUS: (c) => { star(c, 0.95, "#1f3f8f"); star(c, 0.86, "#f2f2f2"); star(c, 0.74, "#c8202c"); },
  ISR: (c) => { disc(c, 0.95, "#f3f4f4"); for (const f of [1, -1]) { c.strokeStyle = "#1f55b5"; c.lineWidth = 0.13; c.beginPath(); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU - (Math.PI / 2) * f; c.lineTo(Math.cos(a) * 0.66, Math.sin(a) * 0.66); } c.closePath(); c.stroke(); } },
  CHN: (c) => { c.fillStyle = "#e9c62f"; c.fillRect(-0.98, -0.2, 1.96, 0.4); c.fillStyle = "#c8202c"; c.fillRect(-0.95, -0.15, 1.9, 0.3); star(c, 0.66, "#e9c62f"); star(c, 0.58, "#c8202c"); },
  IRN: rings([0.95, "#2f8f4e"], [0.64, "#f2f2f2"], [0.33, "#c8202c"]), IND: rings([0.95, "#e58a2e"], [0.64, "#f2f2f2"], [0.33, "#2f8f4e"]), JPN: rings([0.92, "#c8202c"]), FRA: rings([0.95, "#c8202c"], [0.66, "#f2f2f2"], [0.35, "#21479b"]), UKR: rings([0.95, "#e7c52e"], [0.62, "#2d66b8"]), FIN: rings([0.95, "#21479b"], [0.62, "#f2f2f2"]), GBR: rings([0.95, "#21407f"], [0.45, "#b3283a"]),
  PAK: (c) => { disc(c, 0.95, "#f2f2f2"); disc(c, 0.8, "#1f6b43"); disc(c, 0.5, "#f2f2f2"); c.save(); c.translate(0.14, -0.12); disc(c, 0.44, "#1f6b43"); star(c, 0.2, "#f2f2f2"); c.restore(); },
  TWN: (c) => { disc(c, 0.95, "#1d3f94"); star(c, 0.72, "#f2f2f2", 12, 0.56); disc(c, 0.4, "#1d3f94"); disc(c, 0.34, "#f2f2f2"); },
  POL: (c) => { for (const [x, y, col] of [[-1, -1, "#f4f4f4"], [0, 0, "#f4f4f4"], [0, -1, "#c8202c"], [-1, 0, "#c8202c"]] as const) { c.fillStyle = col; c.fillRect(x * 0.72, y * 0.72, 0.72, 0.72); } },
  DEU: (c) => { for (const [w, col] of [[0, "#f1f1f1"], [0.1, "#1c1d1e"]] as const) { c.fillStyle = col; for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 2); c.beginPath(); c.moveTo(-0.13 + w * 0.5, 0); c.lineTo(-0.46 + w, -0.92 + w); c.lineTo(0.46 - w, -0.92 + w); c.lineTo(0.13 - w * 0.5, 0); c.fill(); c.restore(); } } },
};
const cache = new Map<string, THREE.Texture | null>();
export function markOf(country: string): THREE.Texture | null {
  if (!cache.has(country)) {
    const draw = MARKS[country];
    if (!draw) cache.set(country, null);
    else { const e = document.createElement("canvas"); e.width = e.height = 256; const c = e.getContext("2d")!; c.translate(128, 128); c.scale(127, 127); draw(c); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(country, t); }
  }
  return cache.get(country) ?? null;
}
export const hasMark = (country: string): boolean => country in MARKS;
