import { useMemo, useState } from "react";
import { BUILD_KINDS, EQUIPMENT, EQUIPMENT_BY_ID, SCENARIO_LIMITS, equipmentName, loadsFor, type BuildKind, type CheckedForces, type Equipment, type Scenario, type Side } from "../data";
import { canAdd, placeProblem } from "../sim";
import { equipmentIcon } from "../render";
import { BASE_KIND } from "./BaseDrawer";
import { BUILD_TEXT } from "./BuildBase";
import { SIDE_COLORS } from "./colors";
import {
  baseIn, baseName, changesOf, countriesIn, fileOf, isoOf, originalOf, resetCountry, unitRows, withAdded, withBaseName, withPlace, withStock, withUnit, withoutAdded, withoutBase, type UnitRow,
} from "./scenarioEdit";
import { usePanel } from "./panel";
import { useUi } from "./store";

/** Step 2 of the builder: the forces of one country, base by base, and its missiles and bombs. */
export function ForcesTab() {
  const { build, setBuild, selectedBaseId, select, flyToCountry } = usePanel();
  const s = build!.scenario;
  const all = countriesIn(s);
  const now = all.find((x) => x.f.id === build!.country) ?? all[0];
  if (!now) return <p className="empty">Choose the countries first, under 1 Sides.</p>;
  const iso = now.f.id;
  const changes = changesOf(s, iso);
  return (
    <>
      <p className="hint">All forces are as they really are, from public sources. Change what you like: numbers, places, new units.</p>
      <div className="country-chips" role="radiogroup" aria-label="Country">
        {all.map(({ f, side }) => (
          <button key={f.id} role="radio" aria-checked={f.id === iso} style={{ borderColor: SIDE_COLORS[side].you }} onClick={() => { setBuild({ country: f.id }); useUi.setState({ selectedBaseId: null }); select(f.mapId); flyToCountry(f.mapId); }}>
            {f.name}{s.changes[f.id] ? " •" : ""}
          </button>
        ))}
      </div>
      <Bases key={`${iso} ${selectedBaseId ?? ""}`} iso={iso} f={now.f} side={now.side} />
      <Stocks key={iso} iso={iso} f={now.f} />
      {changes.length > 0 && (
        <>
          <h2>What you changed in {now.f.name}</h2>
          <ul className="change-list">
            {changes.map((c, i) => <li key={i}><span>{c.text}</span><button className="mini" onClick={() => useUi.getState().changeScenario(c.undo)}>Undo</button></li>)}
          </ul>
          {changes.length > 1 && <button onClick={() => useUi.getState().changeScenario((x) => resetCountry(x, iso))}>Undo all of it</button>}
        </>
      )}
    </>
  );
}

/** Every base of the country, and those of allies where it has units, the fullest first. */
function basesOf(s: Scenario, iso: string, f: CheckedForces, rows: readonly UnitRow[]) {
  const n = new Map<string, number>();
  for (const b of f.bases) n.set(`${iso}:${b.id}`, 0);
  for (const u of rows) n.set(u.base, (n.get(u.base) ?? 0) + u.n);
  return [...n].filter(([ref]) => baseIn(s, ref)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function Bases({ iso, f, side }: { iso: string; f: CheckedForces; side: Side }) {
  const { build, selectedBaseId, selectBase, flyToPoint, changeScenario, startSail, startBuild, tool } = usePanel();
  const s = build!.scenario;
  const rows = unitRows(s, iso);
  const bases = basesOf(s, iso, f, rows);
  const picked = selectedBaseId && fileOf(s, isoOf(selectedBaseId))?.side === side && isoOf(selectedBaseId) === build!.country ? selectedBaseId : null;
  const ref = picked ?? bases[0]?.[0];
  const b = ref ? baseIn(s, ref) : undefined;
  const go = (id: string) => { const x = baseIn(s, id); selectBase(id); if (x) flyToPoint(x.lat, x.lon, 0.35); };
  if (!ref || !b) return null;
  const here = rows.filter((u) => u.base === ref);
  const made = isoOf(ref) === iso && !originalOf(s, iso)?.bases.some((x) => x.id === b.id);
  return (
    <>
      <h2>Base or group at sea</h2>
      <select className="add-country base-pick" value={ref} onChange={(e) => go(e.target.value)} aria-label="Base or group at sea">
        {bases.map(([id, n]) => <option key={id} value={id}>{baseName(s, id)}{n ? ` (${n})` : ""}</option>)}
      </select>
      <p className="hint">{b.atSea ? "Group at sea" : BASE_KIND[b.kind]}. You can also click a base on the map.</p>
      {made && <label className="field stack">Name of this extra base<input value={b.name} maxLength={60} onChange={(e) => { const name = e.target.value; if (name.trim()) changeScenario((x) => withBaseName(x, ref, name)); }} /></label>}
      <ul className="units builder-units">
        {here.map((u) => <Row key={u.ref} u={u} />)}
        {here.length === 0 && <li className="none">No units of {f.name} here.</li>}
      </ul>
      <AddUnit iso={iso} f={f} base={ref} />
      <div className="row">
        {b.atSea && isoOf(ref) === iso && <button aria-pressed={tool === "sail"} onClick={() => startSail(ref)} title="Then click a point at sea on the map">Start this group somewhere else…</button>}
        {b.atSea && s.changes[iso]?.places?.[ref] && <button onClick={() => changeScenario((x) => withPlace(x, ref, null))}>Put it back</button>}
        {made && <button onClick={() => { changeScenario((x) => withoutBase(x, ref)); useUi.setState({ selectedBaseId: null }); }}>Remove this base</button>}
        {tool === "build" ? <button aria-pressed onClick={() => startBuild(null)}>Cancel the new base</button> : (
          <select className="add-country add-base" value="" onChange={(e) => startBuild(iso, e.target.value as BuildKind)} aria-label="Add a base" title="Then click on the map, in this country or an allied one">
            <option value="" disabled>Add a base…</option>
            {BUILD_KINDS.map((k) => <option key={k} value={k}>{BUILD_TEXT[k].label}</option>)}
          </select>
        )}
      </div>
    </>
  );
}

function Row({ u }: { u: UnitRow }) {
  const { changeScenario, startMove, movingUnitId, setTool, openSpec } = usePanel();
  const moving = movingUnitId === u.ref;
  const set = (n: number) => changeScenario((x) => (u.was === null && n < 1 ? withoutAdded(x, u.ref) : withUnit(x, u.ref, { n })));
  return (
    <li className={`${moving ? "moving" : ""} ${u.n === 0 ? "off" : ""}`} draggable={!u.stays && u.n > 0} onDragStart={(e) => { e.dataTransfer.setData("text/plain", `unit:${u.ref}`); e.dataTransfer.effectAllowed = "move"; }}>
      <button className="unit-icon" onClick={() => openSpec(u.equipment)} title="Show its specification" aria-label={`Specification of ${equipmentName(u.equipment)}`} dangerouslySetInnerHTML={{ __html: equipmentIcon(u.equipment) }} />
      <span className="nm">{u.name}<span className="sub">{u.was === null ? "added by you" : equipmentName(u.equipment)}{u.was !== null && u.n !== u.was ? ` · was ${u.was}` : ""}</span></span>
      <Count n={u.n} label={u.name} set={set} {...(u.stays ? { max: Math.max(1, u.was ?? 1) } : {})} />
      {!u.stays && <button className="mini" disabled={u.n === 0} onClick={() => (moving ? setTool("select") : startMove(u.ref))} title="Start at another base: press, then click the base on the map. Or drag this line onto it.">{moving ? "Cancel" : "Move"}</button>}
    </li>
  );
}

/** A number with − and +, that can also be typed. */
function Count({ n, label, set, max = SCENARIO_LIMITS.count, step = 1 }: { n: number; label: string; set: (n: number) => void; max?: number; step?: number }) {
  return (
    <span className="stepper">
      <button className="mini" onClick={() => set(Math.max(0, n - step))} disabled={n <= 0} aria-label={`Fewer: ${label}`}>−</button>
      <input type="number" min={0} max={max} value={n} onChange={(e) => set(Math.min(max, Math.max(0, Number(e.target.value) || 0)))} aria-label={`Number: ${label}`} />
      <button className="mini" onClick={() => set(Math.min(max, n + step))} disabled={n >= max} aria-label={`More: ${label}`}>+</button>
    </span>
  );
}

const KIND_NAME: Record<Equipment["kind"], string> = {
  aircraft: "Aircraft", drone: "Drones", missile: "Missile launchers", launcher: "Rocket launchers (HIMARS, M270)", torpedo: "Torpedoes", "air-defence": "Air defence", ship: "Ships and boats", radar: "Radars", ground: "Tanks, artillery and infantry", satellite: "Satellites", "warning-satellite": "Satellites",
};
/** How many to add at first: a squadron, a few batteries, one ship. */
const FIRST: Partial<Record<Equipment["kind"], number>> = { aircraft: 12, drone: 6, missile: 6, launcher: 6, "air-defence": 2, ship: 1, radar: 1, ground: 40 };

function AddUnit({ iso, f, base }: { iso: string; f: CheckedForces; base: string }) {
  const { build, changeScenario } = usePanel();
  const s = build!.scenario;
  const b = baseIn(s, base);
  const types = useMemo(() => (b ? EQUIPMENT.filter((e) => canAdd(e) && !placeProblem(e.id, "", b)) : []), [b]);
  const own = useMemo(() => new Set(f.units.map((u) => u.equipment)), [f]);
  if (!types.length) return <p className="hint">Nothing can be added at this kind of place.</p>;
  const mine = types.filter((e) => own.has(e.id));
  const add = (id: string) => changeScenario((x) => withAdded(x, iso, id, FIRST[EQUIPMENT_BY_ID.get(id)!.kind] ?? 1, base));
  return (
    <select className="add-country" value="" onChange={(e) => add(e.target.value)} aria-label="Add a unit here">
      <option value="" disabled>Add a unit here…</option>
      {mine.length > 0 && <optgroup label={`${f.name} has these`}>{mine.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
      {[...new Set(types.map((e) => e.kind))].map((k) => (
        <optgroup key={k} label={`${KIND_NAME[k]}, from any country`}>
          {types.filter((e) => e.kind === k && !own.has(e.id)).sort((x, y) => x.name.localeCompare(y.name)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Stocks({ iso, f }: { iso: string; f: CheckedForces }) {
  const { build, changeScenario } = usePanel();
  const [open, setOpen] = useState(false);
  const s = build!.scenario;
  const set = s.changes[iso]?.stocks ?? {};
  const rows = f.stocks.map((x) => ({ id: x.equipment, n: Math.round(x.count.value), name: equipmentName(x.equipment) })).sort((a, b) => a.name.localeCompare(b.name));
  // What its aircraft could carry but the country has none of.
  const more = [...new Set(f.units.flatMap((u) => loadsFor(u.equipment).map((l) => l.weapon)))].filter((id) => !f.stocks.some((x) => x.equipment === id)).sort((a, b) => equipmentName(a).localeCompare(equipmentName(b)));
  return (
    <details className="stocks-box" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Missiles, bombs and drones in stock</summary>
      {open && (
        <>
          <p className="hint">At the start of the war. More launchers or batteries bring more missiles with them, unless you set the number here.</p>
          <ul className="change-list">
            {rows.map((x) => (
              <li key={x.id}><span>{x.name}</span>
                <Count n={x.n} label={x.name} max={SCENARIO_LIMITS.stock} step={x.n >= 200 ? 50 : x.n >= 40 ? 10 : 1} set={(n) => changeScenario((y) => withStock(y, iso, x.id, n))} />
                {set[x.id] !== undefined ? <button className="mini" onClick={() => changeScenario((y) => withStock(y, iso, x.id, null))}>Undo</button> : null}
              </li>
            ))}
          </ul>
          {more.length > 0 && (
            <select className="add-country" value="" onChange={(e) => { const id = e.target.value; changeScenario((y) => withStock(y, iso, id, 50)); }} aria-label="Add a weapon its aircraft can carry">
              <option value="" disabled>Add a weapon its aircraft can carry…</option>
              {more.map((id) => <option key={id} value={id}>{equipmentName(id)}</option>)}
            </select>
          )}
        </>
      )}
    </details>
  );
}
