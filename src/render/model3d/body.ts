import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { modelFor } from "../base3d/models";
import { noShade, type Shade } from "../look/shade";
import type { Look } from "./catalog";
import type { Built, Mat } from "./kit";
import { markOf } from "./marks";
import { flame, surface, type Dress, type Surface, type Wear } from "./paint";

/** From the shapes of a model to what is drawn: one mesh for every material, in the colours and with the marks of its country. */
const BASE: Record<Surface, () => THREE.MeshStandardMaterial> = {
  paint: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  glass: () => new THREE.MeshStandardMaterial({ color: 0x4c595e, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.5, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.5 }),
  metal: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.38, metalness: 0.85 }),
  rubber: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }),
  plain: () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, metalness: 0.03 }),
};
const isLight = (m: Mat): boolean => m === "light" || m === "flame";
type Skin = Pick<Look, "marks" | "coat" | "panel" | "lines" | "scene" | "sand" | "floor">;
const WEAR: Record<Look["scene"], Wear> = { sky: "air", apron: "air", field: "land", sea: "sea", deep: "sea", space: "clean" };

export function meshes(b: Built, l: Skin, country: string, shade: Shade = noShade()): THREE.Mesh[] {
  const mark = l.marks.length ? markOf(country) : null, wear = WEAR[l.scene], dress: Dress = { shade, wear, base: wear === "land" || l.scene === "sea" ? l.floor : -1e6, dust: l.sand ? 0xb49a70 : 0x7f7257 };
  return [...b].map(([mat, geo]) => {
    let m: THREE.Material;
    if (mat === "light") m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) });
    else if (mat === "flame") m = flame();
    else if (mat === "blur") m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    else {
      const s = BASE[mat]();
      if (mat === "paint") { s.roughness = l.coat.rough ?? 0.56; s.metalness = l.coat.metal ?? 0.06; }
      m = surface(s, mat, dress, mat === "paint" ? { scheme: l.coat, panel: l.panel, lines: l.lines, marks: mark ? l.marks.map((x) => ({ ...x, texture: mark })) : [] } : undefined);
    }
    const o = new THREE.Mesh(geo, m), solid = !isLight(mat) && mat !== "blur";
    o.castShadow = solid && mat !== "glass"; o.receiveShadow = solid; o.userData["soft"] = isLight(mat);
    if (mat === "flame") o.renderOrder = 8;
    return o;
  });
}
/** Aircraft that stand on the deck, put where they stand and joined: they share the shade of their ship. */
function parked(look: Look): THREE.BufferGeometry | null {
  if (!look.parked.length || look.deck) return look.deck ?? null;
  const list = look.parked.map((p) => { const m = modelFor(p.id, "grey"), g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(n)) g.deleteAttribute(n); return g.applyMatrix4(new THREE.Matrix4().makeRotationY((p.turn * Math.PI) / 180).setPosition(p.x, p.z + m.sits, look.len / 2 - p.y)); });
  const g = mergeGeometries(list); list.forEach((x) => x.dispose());
  return (look.deck = g);
}
/** What gives shade: everything solid of one item. Kept with its shapes, so that the same item is worked out once. */
export interface Solid { key: object; shapes: THREE.BufferGeometry[]; shade: Shade; floor?: number }
export const solidOf = (g: THREE.Object3D): Solid => g.userData["solid"] as Solid;

/** The whole item, with the aircraft that stand on its deck. */
export function bodyOf(look: Look, country: string): THREE.Group {
  const g = new THREE.Group(), shade = noShade(), deck = parked(look), stands = look.scene === "apron" || look.scene === "field" || look.scene === "sea";
  g.add(...meshes(look.built, look, country, shade));
  if (deck) { const o = new THREE.Mesh(deck, surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }), "plain", { shade, wear: "clean", base: 0, dust: 0x888888 })); o.castShadow = o.receiveShadow = true; g.add(o); }
  g.userData["solid"] = { key: look.built, shapes: [...[...look.built].filter(([m]) => !isLight(m) && m !== "blur" && m !== "glass").map(([, x]) => x), ...(deck ? [deck] : [])], shade, ...(stands ? { floor: look.floor } : {}) } satisfies Solid;
  return g;
}
export function drop(g: THREE.Object3D): void { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
