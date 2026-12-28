import { useEffect, useRef, useState } from "react";
import { EQUIPMENT_BY_ID } from "../data";
import type * as Catalog from "../render/model3d/catalog";
import type { Look, Pose } from "../render/model3d/catalog";
import type { ModelView, Side } from "../render/model3d/view";
import { elsewhere, modelOf, type ModelOf } from "./modelView";
import { usePanel } from "./panel";
import { useUi } from "./store";

/**
 * The 3D view of one aircraft, weapon, vehicle, ship or satellite: opened with "View in 3D" in its drawer. It
 * covers the map beside the drawer, so the figures stay in sight. Models are drawn by the game itself
 * (src/render/model3d) and load only when this is opened for the first time.
 */
export function ModelView3D() {
  const s = usePanel();
  const what = s.model3d ? modelOf(s) : null;
  return what ? <Stage what={what} /> : null;
}

const SIDES: { id: Side; label: string }[] = [{ id: "side", label: "Side" }, { id: "front", label: "Front" }, { id: "top", label: "Top" }, { id: "back", label: "Back" }];
const metres = (v: number) => (v < 9.95 ? v.toFixed(1) : Math.round(v).toLocaleString("en-GB"));
type Kit = { catalog: typeof Catalog; View: typeof ModelView };

function Stage({ what }: { what: ModelOf }) {
  const host = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), view = useRef<ModelView | null>(null);
  const [kit, setKit] = useState<Kit | "failed" | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  const [turning, setTurning] = useState(true);
  const [person, setPerson] = useState(false);
  // What was chosen here counts only for the item it was chosen for.
  const key = `${what.id}|${what.country}|${what.missile}|${what.weapon ?? ""}`;
  const [chosen, choose] = useState<{ key: string; pose?: Pose; weapon?: string }>({ key });
  const close = useUi((s) => s.close3dModel);
  const tools = kit && kit !== "failed" ? kit.catalog : null;
  const mine = chosen.key === key ? chosen : { key };
  const poses = tools?.posesOf(what.id) ?? [], arms = tools?.armsOf(what.id).filter((a) => what.arms.includes(a.weapon)) ?? [], inside = !!tools?.armsInside(what.id);
  const pose = mine.pose ?? (what.missile && poses.includes("missile") ? "missile" : poses[0]);
  const weapon = mine.weapon ?? (what.weapon && arms.some((a) => a.weapon === what.weapon) ? what.weapon : arms[0]?.weapon ?? "");
  const name = EQUIPMENT_BY_ID.get(what.id)?.name ?? what.id;

  useEffect(() => {
    let gone = false;
    void Promise.all([import("../render/model3d/catalog"), import("../render/model3d/view")]).then(([catalog, { ModelView: View }]) => {
      if (gone || !host.current) return;
      view.current = new View(host.current, () => setTurning(false));
      (window as unknown as { __warsimModel?: unknown }).__warsimModel = view.current; // test hook, as the map has
      setKit({ catalog, View });
    }).catch(() => { if (!gone) setKit("failed"); });
    return () => { gone = true; view.current?.dispose(); view.current = null; };
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || !tools || !pose) return;
    const fresh = !v.look;
    const l = v.show(what.id, { pose, weapon: weapon || null, country: what.country });
    setLook(l);
    if (fresh) setTurning(v.turning);
  }, [tools, what.id, what.country, pose, weapon]);
  // Another item turns again until it is touched.
  useEffect(() => { if (view.current) setTurning(view.current.turning); }, [what.id]);
  useEffect(() => view.current?.person(person), [person, tools]);

  // The item stays above the buttons, whatever room they take.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const fit = new ResizeObserver(() => view.current?.room(el.offsetHeight + 34));
    fit.observe(el);
    view.current?.room(el.offsetHeight + 34);
    return () => fit.disconnect();
  }, [tools]);

  // "Sail to…" and "New target…" in the drawer need a click on the map, and the buttons on top open other windows.
  useEffect(() => {
    const at = elsewhere(useUi.getState());
    return useUi.subscribe((s) => { if (s.model3d && elsewhere(s) !== at) s.close3dModel(); });
  }, []);

  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const s = useUi.getState();
      if (s.view3d || s.resultsOpen || s.roomConfirm) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); s.close3dModel(); return; }
      if (!(e.target instanceof HTMLElement) || !box.current?.contains(e.target) || e.target instanceof HTMLSelectElement) return;
      const move: Record<string, [number, number, number]> = { ArrowLeft: [-0.2, 0, 1], ArrowRight: [0.2, 0, 1], ArrowUp: [0, 0.12, 1], ArrowDown: [0, -0.12, 1], "+": [0, 0, 0.85], "=": [0, 0, 0.85], "-": [0, 0, 1.18] };
      const m = move[e.key];
      if (m) { e.preventDefault(); e.stopImmediatePropagation(); view.current?.nudge(...m); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); if (before instanceof HTMLElement && document.contains(before)) before.focus(); };
  }, []);

  const wide = look && look.span > 0.4 && look.scene !== "space";
  const space = look?.scene === "space", stands = look?.scene === "apron" || look?.scene === "field" || look?.scene === "sea";
  return (
    <div className="view3d model3d" role="dialog" aria-label={`3D view of ${name}`} tabIndex={-1} ref={box}>
      <div className="view3d-canvas" ref={host} />
      <div className="view3d-head">
        <div className="view3d-name">
          <b>{name}</b>
          {look?.sized && <span>{space ? "Body " : ""}{metres(look.len)} m long{wide ? `, ${metres(look.span)} m wide` : ""}</span>}
        </div>
      </div>
      <button className="view3d-close" onClick={close} title="Back to the map (Esc)">← Back to the map</button>
      {!look && <div className="view3d-wait">{kit === "failed" ? "This browser cannot show the 3D view." : "Making the 3D model…"}</div>}
      <div className="view3d-foot">
        {look && <span className="view3d-hint">Drag to turn it, scroll to come closer</span>}
        <div className="view3d-bar" ref={bar}>
          {poses.length > 1 && (
            <div className="seg" role="radiogroup" aria-label="How it is shown">
              {poses.map((p) => <button key={p} role="radio" aria-checked={p === pose} onClick={() => choose({ ...mine, pose: p })}>{tools?.POSE_LABEL[p]}</button>)}
            </div>
          )}
          {arms.length > 0 && (inside
            ? <span className="view3d-inside">Carries its weapons inside the body</span>
            : (
              <label className="view3d-arms">Weapons
                <select value={weapon} onChange={(e) => choose({ ...mine, weapon: e.target.value })}>
                  {arms.map((a) => <option key={a.weapon} value={a.weapon}>{a.count} × {EQUIPMENT_BY_ID.get(a.weapon)?.name ?? a.weapon}</option>)}
                  <option value="">None</option>
                </select>
              </label>
            ))}
          {(poses.length > 1 || arms.length > 0) && <span className="divider" />}
          <div className="seg" role="group" aria-label="Look from">
            {SIDES.map((x) => <button key={x.id} onClick={() => { view.current?.view(x.id); setTurning(false); }}>{x.label}</button>)}
          </div>
          <button aria-pressed={turning} onClick={() => { view.current?.turn(!turning); setTurning(!turning); }}>{turning ? "Stop turning" : "Turn by itself"}</button>
          {stands && <button aria-pressed={person} onClick={() => setPerson(!person)} title="A person of 1.8 m beside it">Person for size</button>}
        </div>
      </div>
      <span className="view3d-credit">{space ? "Drawn for this game after published drawings" : "Drawn for this game from published sizes and photos"}</span>
    </div>
  );
}
