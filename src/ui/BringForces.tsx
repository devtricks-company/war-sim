import { useMemo, useState } from "react";
import { isControlled } from "../data";
import { equipmentIcon } from "../render";
import { arrivalsFor, type Arrival, type DUnit } from "../sim";
import { formatClock, formatDuration } from "./deployView";
import { usePanel, usePick } from "./panel";
import { sidesOf } from "./store";
import { opensSpec, useSpecSelected } from "./opensSpec";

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
 * with how many and how long. Pick a number and press Bring.
 */
export function BringForces({ baseId }: { baseId: string }) {
  const { world, setup, deployment: d } = usePanel();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(0);
  const list = useMemo(
    () => (open ? arrivalsFor(world, baseId, sidesOf(setup), (u) => isControlled(setup, u.mapId)) : []),
    [open, world, baseId, setup],
  );
  if (!open) return <button className="primary" onClick={() => setOpen(true)}>Bring forces here…</button>;
  const shown = list.filter((a) => FILTERS[filter]![1](a.unit));
  return (
    <div className="bring">
      <div className="row-between">
        <h3 className="sub-h">Bring forces here</h3>
        <button className="x" onClick={() => setOpen(false)} aria-label="Close">×</button>
      </div>
      <select className="bring-filter" value={filter} onChange={(e) => setFilter(Number(e.target.value))} aria-label="Show">
        {FILTERS.map(([name], i) => <option key={name} value={i}>{name}</option>)}
      </select>
      {shown.length === 0 ? <p className="hint">Nothing of yours can come here now: no room left, or nothing that may be kept at this kind of base.</p> : (
        <ul className="units bring-list">
          {shown.slice(0, 200).map((a) => <BringRow key={a.unit.id} a={a} baseId={baseId} fromName={d.bases[a.from]?.name ?? ""} now={world.timeS} />)}
        </ul>
      )}
      <p className="hint">Soonest first. The number is how many are free and fit in the room left (or all that are free, when the base is full); lower it to send only part of a squadron.</p>
    </div>
  );
}

function BringRow({ a, baseId, fromName, now }: { a: Arrival; baseId: string; fromName: string; now: number }) {
  const moveUnitTo = usePick((s) => s.moveUnitTo);
  const openSpec = usePick((s) => s.openSpec);
  const specSelected = useSpecSelected(a.unit.equipment, a.unit.id);
  const [n, setN] = useState(a.count);
  const count = Math.max(1, Math.min(a.count, Math.round(n) || 1));
  return (
    <li title={a.why}>
      <button className={`unit-icon${specSelected ? " selected" : ""}`} {...opensSpec(() => openSpec(a.unit.equipment, a.unit.id))} title="Show its specification" aria-label="Specification" dangerouslySetInnerHTML={{ __html: equipmentIcon(a.unit.equipment) }} />
      <span className="nm">{a.unit.name}<span className="sub">from {fromName} · arrives in {formatDuration(a.arriveS - now)} ({formatClock(a.arriveS)})</span>{a.overRoom && <span className="sub over-room" title={a.overRoom}>Over this base's limit: you will be asked to confirm.</span>}</span>
      <span className="acts">
        <input className="count-in" type="number" min={1} max={a.count} value={Math.min(n, a.count)} onChange={(e) => setN(Number(e.target.value))} aria-label="How many" title={`Up to ${a.count}`} />
        <span className="of">of {a.count}</span>
        <button className="mini go" onClick={() => moveUnitTo(a.unit.id, baseId, count)}>Bring</button>
      </span>
    </li>
  );
}
