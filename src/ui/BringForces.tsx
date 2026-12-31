import { useMemo, useState } from "react";
import { EQUIPMENT_BY_ID, isControlled } from "../data";
import { equipmentIcon } from "../render";
import { arrivalsFor, loadText, takesAlong, type Arrival, type DUnit } from "../sim";
import { formatDuration } from "./deployView";
import { usePanel, usePick } from "./panel";
import { sidesOf, type StoreKind } from "./store";
import { opensSpec, useSpecSelected } from "./opensSpec";
import { formatClock } from "./clock";

/** Launchers in one battery: the first number suggested. */
const LAUNCHER_BATTERY = 9;

const FILTERS: [string, (u: DUnit) => boolean][] = [
  ["All", () => true],
  ["Aircraft", (u) => u.cls === "aircraft"],
  ["Air defence", (u) => u.cls === "air-defence"],
  ["Launchers", (u) => u.cls === "launcher"],
  ["Ships", (u) => u.cls === "ship"],
  ["Army", (u) => u.cls === "ground"],
];

/**
 * "Bring forces here": every unit you control that could be sent to this base, soonest first,
 * with how many and how long. Pick a number and press Bring. `only` lists air defence alone, or rocket launchers alone.
 */
export function BringForces({ baseId, only }: { baseId: string; only?: StoreKind }) {
  const { world, setup, deployment: d } = usePanel();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(0);
  const [system, setSystem] = useState("");
  const list = useMemo(
    () => (open ? arrivalsFor(world, baseId, sidesOf(setup), (u) => isControlled(setup, u.mapId) && (!only || (only === "rockets" ? EQUIPMENT_BY_ID.get(u.equipment)?.kind === "launcher" : u.cls === only))) : []),
    [open, world, baseId, setup, only],
  );
  const title = only === "rockets" ? "Bring launchers here" : only ? "Bring a battery here" : "Bring forces here";
  if (!open) return <button className={only ? "" : "primary"} onClick={() => setOpen(true)}>{title}…</button>;
  const systems = only ? [...new Set(list.map((a) => a.unit.equipment))].map((id) => ({ id, name: EQUIPMENT_BY_ID.get(id)?.name ?? id })).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const shown = only ? list.filter((a) => !system || a.unit.equipment === system) : list.filter((a) => FILTERS[filter]![1](a.unit));
  return (
    <div className="bring">
      <div className="row-between">
        <h3 className="sub-h">{title}</h3>
        <button className="x" onClick={() => setOpen(false)} aria-label="Close">×</button>
      </div>
      {systems.length > 1 && <select className="bring-filter" value={system} onChange={(e) => setSystem(e.target.value)} aria-label="Which system">
        <option value="">All systems</option>
        {systems.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>}
      {!only && <select className="bring-filter" value={filter} onChange={(e) => setFilter(Number(e.target.value))} aria-label="Show">
        {FILTERS.map(([name], i) => <option key={name} value={i}>{name}</option>)}
      </select>}
      {shown.length === 0 ? <p className="hint">Nothing of yours can come here now: no room left, or nothing that may be kept at this kind of base.</p> : (
        <ul className="units bring-list">
          {shown.slice(0, 200).map((a) => <BringRow key={a.unit.id} a={a} baseId={baseId} fromName={d.bases[a.from]?.name ?? ""} now={world.timeS} first={only === "rockets" ? Math.min(a.count, LAUNCHER_BATTERY) : only ? 1 : a.count} />)}
        </ul>
      )}
      <p className="hint">{only === "rockets" ? "Soonest first. Each launcher takes one full load of every type along that lies there for it, and cannot fire on the way. HIMARS fits in a C-130; the heavier M270 needs a C-17 or C-5."
        : only ? "Soonest first. A battery takes its missiles along and cannot fire on the way. Raise the number to bring more than one."
        : "Soonest first. The number is how many are free and fit in the room left (or all that are free, when the base is full); lower it to send only part of a squadron."}</p>
    </div>
  );
}

function BringRow({ a, baseId, fromName, now, first }: { a: Arrival; baseId: string; fromName: string; now: number; first: number }) {
  const moveUnitTo = usePick((s) => s.moveUnitTo);
  const openSpec = usePick((s) => s.openSpec);
  const specSelected = useSpecSelected(a.unit.equipment, a.unit.id);
  const [n, setN] = useState(first);
  const count = Math.max(1, Math.min(a.count, Math.round(n) || 1));
  const along = usePick((s) => loadText(takesAlong(s.world, a.unit, count), "missiles"));
  return (
    <li title={a.why}>
      <button className={`unit-icon${specSelected ? " selected" : ""}`} {...opensSpec(() => openSpec(a.unit.equipment, a.unit.id))} title="Show its specification" aria-label="Specification" dangerouslySetInnerHTML={{ __html: equipmentIcon(a.unit.equipment) }} />
      <span className="nm">{a.unit.name}<span className="sub">from {fromName} · arrives in {formatDuration(a.arriveS - now)} ({formatClock(a.arriveS)})</span>{along && <span className="sub">takes {along} along</span>}{a.overRoom && <span className="sub over-room" title={a.overRoom}>Over this base's limit: you will be asked to confirm.</span>}</span>
      <span className="acts">
        <input className="count-in" type="number" min={1} max={a.count} value={Math.min(n, a.count)} onChange={(e) => setN(Number(e.target.value))} aria-label="How many" title={`Up to ${a.count}`} />
        <span className="of">of {a.count}</span>
        <button className="mini go" onClick={() => moveUnitTo(a.unit.id, baseId, count)}>Bring</button>
      </span>
    </li>
  );
}
