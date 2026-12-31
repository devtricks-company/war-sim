import { useMemo, useState } from "react";
import { EQUIPMENT_BY_ID, isControlled } from "../data";
import { equipmentIcon } from "../render";
import {
  busyCount, cargoBaseProblem, depotList, isSiteStore, isTransport, perAircraft, planCargo, weaponKg,
  type DBase, type DUnit,
} from "../sim";
import { inverse } from "../shared";
import { formatDuration } from "./deployView";
import { RowCancelButton } from "./CancelStrike";
import { useLocked } from "./Moves";
import { usePanel, usePick } from "./panel";
import { sidesOf } from "./store";
import { TypeIcon } from "./TypeIcon";
import { formatClock } from "./clock";

const n0 = (n: number) => n.toLocaleString("en-GB");
const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;

/** "Weapons stored here": the bombs and air-launched missiles this base holds, by country. */
export function WeaponsHere({ baseId }: { baseId: string }) {
  const { world, setup, deployment: d } = usePanel();
  const locked = useLocked();
  const list = depotList(world, baseId);
  const coming = Object.values(world.missions).filter((m) => m.cargo && m.cargo.to === baseId && !isSiteStore(m.cargo.weapon) && m.result === null && !(m.lost && m.lost.s <= world.timeS));
  const many = new Set(list.map((x) => x.country)).size > 1;
  return (
    <>
      <h3 className="sub-h">Aircraft weapons here</h3>
      {list.length === 0 ? <p className="hint">No bombs or air-launched missiles. Aircraft here can only load what this base holds: fly some in with C-17 or C-5 cargo aircraft.</p> : (
        <ul className="type-summary one-col">
          {list.map((x) => (
            <li key={`${x.country}:${x.weapon}`}>
              <TypeIcon eq={x.weapon} />
              <span className="nm">{eqName(x.weapon)}{many ? <span className="sub">{d.countries[x.country]?.name}</span> : null}</span>
              <span className="cnt">{n0(x.count)}</span>
            </li>
          ))}
        </ul>
      )}
      {coming.length > 0 && (
        <ul className="units">
          {coming.map((m) => (
            <li key={m.id} title={m.why}>
              <span className="cnt">{n0(m.cargo!.amount)}</span>
              <span className="nm">{eqName(m.cargo!.weapon)}<span className="sub">on the way by {m.name.split(": ")[1]} · arrives in {formatDuration(m.arriveS[m.targetIndex]! - world.timeS)}</span></span>
              {!m.cancelled && !locked && isControlled(setup, d.countries[m.country]?.mapId ?? "") && <RowCancelButton order={{ mission: m.id }} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface Source { country: string; weapon: string; base: string; count: number }

/**
 * Plans a cargo flight to or from this base. "to": bring weapons here from another base.
 * "from": send weapons stored here to another base. The planner suggests the cargo aircraft that
 * delivers soonest and how many aircraft the load needs; both can be changed.
 */
export function CargoPlanner({ baseId, mode }: { baseId: string; mode: "to" | "from" }) {
  const { world, setup, deployment: d } = usePanel();
  const sendCargo = usePick((s) => s.sendCargo);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState("");
  const [other, setOther] = useState("");
  const [amount, setAmount] = useState(0);
  const [unitId, setUnitId] = useState("");
  const [planes, setPlanes] = useState(0);
  const sideOf = sidesOf(setup);
  const here = d.bases[baseId]!;

  // What can be carried: weapon and country, with the bases that hold it.
  const sources = useMemo<Source[]>(() => {
    if (!open) return [];
    const out: Source[] = [];
    for (const b of Object.values(d.bases)) {
      if (mode === "from" ? b.id !== baseId : b.id === baseId) continue;
      if (b.atSea || b.kind !== "air") continue;
      for (const x of depotList(world, b.id)) {
        if (!isControlled(setup, d.countries[x.country]?.mapId ?? "") || !weaponKg(x.weapon)) continue;
        out.push({ country: x.country, weapon: x.weapon, base: b.id, count: x.count });
      }
    }
    return out;
  }, [open, world, d, setup, baseId, mode]);

  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sources) m.set(`${s.country}|${s.weapon}`, (m.get(`${s.country}|${s.weapon}`) ?? 0) + s.count);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [sources]);

  if (here.atSea || here.kind !== "air") return null;
  if (!open) return <button onClick={() => setOpen(true)}>{mode === "to" ? "Bring aircraft weapons here…" : "Send aircraft weapons…"}</button>;

  const key = pick || kinds[0]?.[0] || "";
  const [country, weapon] = key.split("|") as [string, string];
  // The other end: in "to" mode the bases holding this weapon; in "from" mode where it can go.
  // Nearest first: a short flight delivers sooner.
  const away = (id: string) => { const b = d.bases[id]!; return inverse({ lat: here.lat, lon: here.lon }, { lat: b.lat, lon: b.lon }).distanceM; };
  const holders = sources.filter((s) => `${s.country}|${s.weapon}` === key).map((s) => ({ ...s, km: Math.round(away(s.base) / 1000) })).sort((a, b) => a.km - b.km || b.count - a.count);
  const fromId = mode === "to" ? (holders.find((h) => h.base === other)?.base ?? holders[0]?.base ?? "") : baseId;
  const transports = Object.values(d.units).filter((u) => u.country === country && isTransport(u) && !u.move && isControlled(setup, u.mapId) && u.count - busyCount(world, u.id) > 0 && !d.bases[u.base]?.atSea);
  const destinations = mode === "from" && transports[0]
    ? Object.values(d.bases).filter((b) => b.id !== baseId && cargoBaseProblem(world, transports[0]!, b, sideOf) === null).sort(byName)
    : [];
  const toId = mode === "to" ? baseId : (destinations.find((b) => b.id === other)?.id ?? destinations[0]?.id ?? "");
  const have = mode === "to" ? holders.find((h) => h.base === fromId)?.count ?? 0 : holders[0]?.count ?? 0;
  const want = Math.max(1, Math.min(have, Math.round(amount) || Math.min(have, defaultLoad(transports, weapon))));

  // Every transport that could fly it, soonest delivery first.
  const options = transports.map((u) => {
    const per = perAircraft(u, weapon);
    const free = u.count - busyCount(world, u.id);
    const need = per > 0 ? Math.ceil(want / per) : Infinity;
    const p = planCargo(world, { unit: u.id, count: Math.min(free, need === Infinity ? 1 : need), from: fromId, to: toId, weapon, amount: want }, sideOf);
    return { u, per, free, need, p, at: p.ok ? p.value.missions[0]!.arriveS[p.value.missions[0]!.targetIndex]! : Infinity };
  }).sort((a, b) => a.at - b.at || (a.u.id < b.u.id ? -1 : 1));
  const chosen = options.find((o) => o.u.id === unitId) ?? options[0];
  const count = chosen ? Math.max(1, Math.min(chosen.free, Math.round(planes) || (chosen.need === Infinity ? 1 : chosen.need))) : 1;
  const plan = chosen ? planCargo(world, { unit: chosen.u.id, count, from: fromId, to: toId, weapon, amount: want }, sideOf) : null;
  const deliverS = plan?.ok ? plan.value.missions[0]!.arriveS[plan.value.missions[0]!.targetIndex]! : null;

  const send = () => {
    if (!chosen) return;
    if (sendCargo({ unit: chosen.u.id, count, from: fromId, to: toId, weapon, amount: want })) { setAmount(0); setPlanes(0); }
  };

  return (
    <div className="bring cargo">
      <div className="row-between">
        <h3 className="sub-h">{mode === "to" ? "Bring aircraft weapons here" : "Send aircraft weapons"}</h3>
        <button className="x" onClick={() => setOpen(false)} aria-label="Close">×</button>
      </div>
      {kinds.length === 0 ? <p className="hint">{mode === "to" ? "None of your other air bases holds bombs or missiles that aircraft carry." : "This base holds no bombs or missiles of yours."}</p> : (
        <div className="cargo-form">
          <label>Weapon
            <select value={key} onChange={(e) => { setPick(e.target.value); setOther(""); setAmount(0); setPlanes(0); }}>
              {kinds.map(([k, total]) => { const [c, wp] = k.split("|"); return <option key={k} value={k}>{eqName(wp!)} ({d.countries[c!]?.name}) · {n0(total)}{mode === "to" ? " elsewhere" : ""}</option>; })}
            </select>
          </label>
          {mode === "to" ? (
            <label>From
              <select value={fromId} onChange={(e) => { setOther(e.target.value); setAmount(0); setPlanes(0); }}>
                {holders.map((h) => <option key={h.base} value={h.base}>{d.bases[h.base]?.name} · {n0(h.count)} · {n0(h.km)} km</option>)}
              </select>
            </label>
          ) : (
            <label>To
              <select value={toId} onChange={(e) => { setOther(e.target.value); setPlanes(0); }}>
                {destinations.map((b) => <option key={b.id} value={b.id}>{b.name}{b.country !== country ? ` (${d.countries[b.country]?.name})` : ""}</option>)}
              </select>
            </label>
          )}
          <label>How many
            <span className="cargo-amt">
              <input className="count-in" type="number" min={1} max={have} value={want} onChange={(e) => { setAmount(Number(e.target.value)); setPlanes(0); }} />
              <span className="of">of {n0(have)}</span>
            </span>
          </label>
          {options.length === 0 ? <p className="hint">{d.countries[country]?.name} has no cargo aircraft free (C-17 or C-5). They fly from their home bases.</p> : (
            <>
              <label>Cargo aircraft
                <select value={chosen?.u.id ?? ""} onChange={(e) => { setUnitId(e.target.value); setPlanes(0); }}>
                  {options.map((o) => (
                    <option key={o.u.id} value={o.u.id}>
                      {o.u.name} · {o.free} free{o.at !== Infinity ? ` · delivers in ${formatDuration(o.at - world.timeS)}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {chosen && (
                <div className="cargo-plane">
                  <span className="unit-icon" dangerouslySetInnerHTML={{ __html: equipmentIcon(chosen.u.equipment) }} />
                  <input className="count-in" type="number" min={1} max={chosen.free} value={count} onChange={(e) => setPlanes(Number(e.target.value))} aria-label="Aircraft" />
                  <span className="of">aircraft · {chosen.per} {eqName(weapon)} each ({n0(Math.round((weaponKg(weapon) ?? 0)))} kg each)</span>
                </div>
              )}
              {plan && (plan.ok
                ? <p className="status-line" title={plan.why}>Delivered in {formatDuration(deliverS! - world.timeS)} ({formatClock(deliverS!)}). {plan.why}</p>
                : <p className="status-line warn">{plan.reason}</p>)}
              <button className="primary" disabled={!plan?.ok} onClick={send}>Send cargo flight</button>
            </>
          )}
        </div>
      )}
      <p className="hint">The weapons leave the store when the flight is ordered and reach the other base when it lands there. If it is shot down on the way, they are lost.</p>
    </div>
  );
}

function byName(a: DBase, b: DBase) { return a.name < b.name ? -1 : 1; }

/** A sensible first amount: what one aircraft of the first transport carries. */
function defaultLoad(transports: DUnit[], weapon: string): number {
  const u = transports[0];
  return u ? Math.max(1, perAircraft(u, weapon)) : 1;
}

