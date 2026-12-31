import { useMemo } from "react";
import { EQUIPMENT_BY_ID, isControlled, type Equipment, type KitLine } from "../data";
import { equipmentIcon } from "../render";
import {
  BOAT_RULES, atSea, helicoptersOf, isFlotilla, planRaid, raidArms, raidOf, raidProblem, raidStatus, raidTargets, seenShipsName,
  type DUnit, type Raid,
} from "../sim";
import { Num } from "./CapabilitySheet";
import { formatDuration } from "./deployView";
import { ago } from "./intelView";
import { usePanel, usePick } from "./panel";
import { intelSideOf, raidUnits, sidesOf } from "./store";
import { formatClock } from "./clock";

/**
 * The screen parts of fast attack boats and of ships that go out to attack other ships: planning an attack,
 * following it, and how it works in their drawers. Also the helicopters that warships send against boats.
 */

const n0 = (x: number) => Math.round(x).toLocaleString("en-GB");
const weaponName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
/** "6 boats" for a flotilla, "one ship" for a warship. */
const size = (u: DUnit) => (isFlotilla(u) ? `${u.count} boat${u.count === 1 ? "" : "s"}` : "one ship");

/** Plans an attack: the ships to go for, and who goes. Everything that goes fires at the same time. */
export function BoatPlanner() {
  const s = usePanel();
  const { raidDraft: d, world, setup, intelView, editRaid, sendRaid, cancelRaid } = s;
  const side = intelSideOf({ setup, intelView });
  const target = d?.target ?? null;
  const rows = useMemo(() => (d ? raidUnits({ world, setup, intelView }, target) : []), [!!d, world, setup, intelView, target]);
  const chosen = d?.units.join() ?? "";
  const plan = useMemo(() => (target && chosen ? planRaid(world, side, { units: chosen.split(","), target }, sidesOf(setup)) : null), [world, side, setup, target, chosen]);
  if (!d) return null;
  const targets = raidTargets(world, side);
  const nameOf = (id: string) => { const b = world.deployment.bases[id.replace(/^base:/, "")]; return b ? seenShipsName(b.name, world.intel[side].contacts[id]) : id; };
  const toggle = (id: string) => editRaid({ units: d.units.includes(id) ? d.units.filter((x) => x !== id) : [...d.units, id] });
  const fired = new Map<string, number>();
  if (plan?.ok) for (const x of plan.value.legs) fired.set(x.weapon, (fired.get(x.weapon) ?? 0) + x.weapons);
  return (
    <div className="card planner boat-planner">
      <div className="row-between">
        <div className="big">Attack ships</div>
        <button className="x" onClick={cancelRaid} aria-label="Cancel">×</button>
      </div>
      <div className="muted">Boats go out from port, fire once from close by, and run home.</div>

      {targets.length === 0 ? <p className="plan-warn">Your side knows of no enemy ships at sea now. Find them first: a spy plane, a drone or the coast watch has to see them.</p> : (
        <label className="field stack">Ships to attack
          <select value={target ?? ""} onChange={(e) => editRaid({ target: e.target.value })} aria-label="Ships to attack">
            {!target && <option value="">Choose…</option>}
            {targets.map((c) => <option key={c.id} value={c.id}>{nameOf(c.id)} · seen {ago(world, c.seenS)}</option>)}
          </select>
        </label>
      )}

      <h3 className="sub-h">Who goes</h3>
      {rows.length === 0 && <p className="hint">You command no fast boats and no ship with anti-ship missiles.</p>}
      <ul className="units boat-rows">
        {rows.map(({ unit: u, why, plan: p }) => {
          const a = raidArms(u)!;
          const on = d.units.includes(u.id);
          const leg = p?.legs[0];
          return (
            <li key={u.id} className={why ? "off" : ""}>
              <label title={why ?? undefined}>
                <input type="checkbox" checked={on} disabled={!!why && !on} onChange={() => toggle(u.id)} />
                <span className="unit-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(u.equipment) }} />
                <span className="nm">{u.name}
                  <span className="sub">{size(u)} · {n0(a.per * u.count)} × {weaponName(a.weapon)}{leg ? ` · ${n0(leg.km)} km, there in ${formatDuration(leg.fireS - world.timeS)}` : ""}</span>
                  {why && <span className="sub why-not">{why}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {plan && !plan.ok && <p className="plan-refused">Not possible: {plan.reason}</p>}
      {plan?.ok && (
        <div className="plan-ok">
          <p>All fire at about <b>{formatClock(plan.value.fireS)}</b>, in {formatDuration(plan.value.fireS - world.timeS)}: {[...fired].map(([w, n]) => `${n0(n)} × ${weaponName(w)}`).join(" and ")}.</p>
          {plan.value.legs.length > 1 && <ul className="plain-list">{plan.value.legs.map((x) => <li key={x.unit}>{x.name}: leaves at {formatClock(x.departS)}</li>)}</ul>}
          {plan.value.warnings.map((x) => <p key={x} className="plan-warn">{x}</p>)}
        </div>
      )}
      <p className="hint">Expect losses on the way. Warships see small boats from about {BOAT_RULES.warshipSeesKm} km, their helicopters earlier, and one helicopter can sink several boats. Speedboats with rockets draw that fire away from the missile boats, so send both together. Missiles that are fired still have to get past the ships' air defence.</p>
      <div className="row">
        <button className="primary" disabled={!plan?.ok} onClick={sendRaid}>Send them out</button>
        <button onClick={cancelRaid}>Cancel</button>
      </div>
    </div>
  );
}

/** An attack that is under way: what it is doing, what happened so far, and the button to call it back. */
export function RaidBlock({ r }: { r: Raid }) {
  const { world, setup, callRaidHome, war } = usePanel();
  const u = world.deployment.units[r.unit];
  if (!u) return null;
  const yours = isControlled(setup, u.mapId) && !(war && (war.phase === "ended" || war.phase === "replay"));
  return (
    <div className="spec-block raid-block">
      <h3 className="sub-h">{r.op}</h3>
      <div className="big-ish">{raidStatus(world, r)}</div>
      <table className="spec-table">
        <tbody>
          <tr><td>Going for</td><td>{r.targetName}</td></tr>
          {isFlotilla(u) && <tr><td>Boats</td><td>{u.count} of {r.boats} left</td></tr>}
          {r.fired && <tr><td>Fired</td><td>{n0(r.fired.count)} × {weaponName(r.fired.weapon)} at {formatClock(r.fired.s)}</td></tr>}
        </tbody>
      </table>
      <ul className="raid-log">{[...r.log].reverse().slice(0, 8).map((x, i) => <li key={i}><span className="when">{formatClock(x.s)}</span> {x.text}</li>)}</ul>
      {yours && (r.phase === "port" || r.phase === "out" || r.phase === "search") && <button onClick={() => callRaidHome(r.op)}>Call back</button>}
    </div>
  );
}

/** Orders for a flotilla, or the attack part of a warship's orders: send it out, or why it cannot go now. */
export function AttackShips({ u }: { u: DUnit }) {
  const { world, startRaid } = usePanel();
  if (!raidArms(u) || raidOf(world, u.id)) return null;
  const why = raidProblem(world, u);
  return (
    <>
      <button className="primary" onClick={() => startRaid({ unit: u.id })} disabled={!!why} title={why ?? "Choose enemy ships at sea; it goes there, fires and comes back"}>Attack ships…</button>
      {why && <p className="hint">{why}</p>}
    </>
  );
}

/** "2 helicopters ready" for a warship of yours, or when they are back. */
export function HelicopterLine({ u }: { u: DUnit }) {
  const world = usePick((s) => s.world);
  const h = helicoptersOf(world, u);
  if (!h) return null;
  return <p>Against fast boats: {h.busyUntilS ? `its ${h.name} helicopters were up and are ready again at ${formatClock(h.busyUntilS)}` : `${h.ready} ${h.name} ready to take off, with ${h.missiles} ${h.weapon} missiles${h.ready > 1 ? " each" : ""}`}.</p>;
}

function Kit({ rows }: { rows: readonly KitLine[] }) {
  return (
    <table className="spec-table weasel-kit">
      <tbody>{rows.map((k) => <tr key={k.name}><td><a href={k.source} target="_blank" rel="noreferrer">{k.name}</a></td><td>{k.does}</td></tr>)}</tbody>
    </table>
  );
}

/** How a fast boat fights and how it is stopped; what a warship fires at ships; and its helicopters. */
export function ShipSpecs({ e }: { e: Extract<Equipment, { kind: "ship" }> }) {
  const b = e.boat, a = e.antiShip, h = e.helicopters;
  const weapon = a ? EQUIPMENT_BY_ID.get(a.weapon) : undefined;
  const rockets = weapon?.kind === "missile" && weapon.threat === "rocket";
  return (
    <>
      {a && weapon?.kind === "missile" && (
        <>
          <h3 className="sub-h">Attacking ships</h3>
          <table className="spec-table">
            <tbody>
              <tr><td>{b ? "Each boat fires" : "It fires"}</td><td><Num s={a.perShip} /> × {weapon.name}</td></tr>
              <tr><td>{weapon.name} flies, km</td><td><Num s={weapon.rangeKm} /></td></tr>
              {b ? <tr><td>Fires from, km</td><td><Num s={b.fireKm} /></td></tr> : <tr><td>Fires from, km</td><td>{n0(weapon.rangeKm.value * BOAT_RULES.shipFireShare)} (game value)</td></tr>}
              {b && <tr><td>Sees a ship within, km</td><td><Num s={b.seesKm} /></td></tr>}
              {b && <tr><td>Goes out as far as, km</td><td><Num s={b.reachKm} /></td></tr>}
            </tbody>
          </table>
          {b && <Kit rows={b.kit} />}
          <p className="hint">In the game: press "Attack ships" on {b ? "a flotilla" : "this ship"} in port and pick enemy ships at sea. {b
            ? `The boats keep up about ${n0(BOAT_RULES.speedShare * 100)}% of their top speed, fire once and run home. Then they need ${BOAT_RULES.restH} hours in port. Flotillas that go together fire at the same moment. ${rockets
              ? `About ${n0(BOAT_RULES.rocketHit * 100)} rockets in 100 hit, and a hit does only ${n0((weapon.warheadKg.value / BOAT_RULES.fullHitKg) * 100)}% of the damage of a missile.`
              : "Their missiles must still get past the ships' air defence."}`
            : "It fires from much farther away than the boats do, then turns for home."}</p>
        </>
      )}
      {b && (
        <>
          <h3 className="sub-h">How the boats survive</h3>
          <Kit rows={b.tactics} />
          <h3 className="sub-h">How they are stopped</h3>
          <p className="hint">In the game: 1. Warships see them from about {BOAT_RULES.warshipSeesKm} km, their helicopters from about {BOAT_RULES.helicopterSeesKm} km, but not every time. Sea patrol drones find them from a shorter distance than ships, and the coast watch only within {BOAT_RULES.coastWatchKm} km. 2. Helicopters from the ships go for them first: a missile sinks a boat {n0(BOAT_RULES.helicopterHit * 100)} times in 100. After that they need about {BOAT_RULES.helicopterCycleH} hours to come back with new missiles. 3. Fighters on patrol within {BOAT_RULES.patrolKm} km fire {BOAT_RULES.patrolShots} shots each. 4. Within {BOAT_RULES.gunKm} km the ships' guns fire. A flotilla that has lost {n0((1 - BOAT_RULES.breakOff) * 100)}% of its boats turns back. In port they can be hit by a strike on the base.</p>
          <h3 className="sub-h">Size, crew and engine</h3>
          <table className="spec-table">
            <tbody>
              <tr><td>Length, m</td><td><Num s={b.lengthM} /></td></tr>
              <tr><td>Weight, tonnes</td><td><Num s={b.weightT} /></td></tr>
              <tr><td>Crew</td><td><Num s={b.crew} /></td></tr>
              <tr><td>Engine</td><td>{b.engines}</td></tr>
            </tbody>
          </table>
        </>
      )}
      {h && h.count.value > 0 && (
        <>
          <h3 className="sub-h">Helicopters against fast boats</h3>
          <table className="spec-table">
            <tbody>
              <tr><td><a href={h.source} target="_blank" rel="noreferrer">{h.name}</a> on board</td><td><Num s={h.count} /></td></tr>
              <tr><td>{h.weapon} missiles each</td><td><Num s={h.missiles} /></td></tr>
              <tr><td>Fight as far away as, km</td><td><Num s={h.reachKm} /></td></tr>
            </tbody>
          </table>
          <p className="hint">In the game: about half of them are ready to take off at once. They go for fast boats that your side has in sight, on their own, and are back with new missiles after about {BOAT_RULES.helicopterCycleH} hours.</p>
        </>
      )}
    </>
  );
}

/** Your side's attacks on ships for the Operations list: on their way now, or back within six hours. */
export function useRaids(): Raid[] {
  const { world, setup, intelView } = usePanel();
  const side = intelSideOf({ setup, intelView });
  return Object.values(world.boats?.raids ?? {}).filter((r) => r.side === side && (r.endS === undefined || world.timeS - r.endS < 6 * 3600))
    .sort((a, b) => Number(a.endS !== undefined) - Number(b.endS !== undefined) || a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** One flotilla or ship in the Operations list. */
export function RaidRow({ r }: { r: Raid }) {
  const { world, setup, deployment: d, callRaidHome, selectShip, selectBase, flyToPoint, war } = usePanel();
  const u = d.units[r.unit]!;
  const over = r.phase === "done" || r.phase === "lost";
  const mine = isControlled(setup, u.mapId);
  const yours = mine && !(war && (war.phase === "ended" || war.phase === "replay"));
  const sunk = r.boats - u.count;
  const PHASE: Record<Raid["phase"], string> = { port: "In port", out: "On the way", search: "Searching", home: "Going home", done: "Back", lost: "All lost" };
  const show = () => {
    const b = d.bases[r.group && atSea(r) ? r.group : r.home];
    if (!b) return;
    if (atSea(r)) selectShip(b.id, u.id); else selectBase(b.id);
    const p = b.move ? { lat: b.move.from.lat, lon: b.move.from.lon } : b;
    flyToPoint(p.lat, p.lon, 0.12);
  };
  return (
    <tr className={`${over ? "done" : ""} ${r.phase === "lost" ? "lost" : ""}`} onClick={show} title={r.log.at(-1)?.text}>
      <td><span className={`dot side-${r.side.toLowerCase()}`} /> <span className="unit-icon ops-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(u.equipment) }} /> {r.op}: {u.name}{!mine && war?.phase !== "replay" && <span className="ally-tag" title="An ally played by the computer ordered this">computer</span>}<span className="sub">{isFlotilla(u) ? `${u.count} of ${r.boats} boats left${sunk > 0 ? `, ${sunk} sunk` : ""}` : EQUIPMENT_BY_ID.get(u.equipment)?.name}</span></td>
      <td>{PHASE[r.phase]}</td>
      <td className="ops-next"><div><span className="place">{raidStatus(world, r)}</span></div></td>
      <td>{r.fired ? `fired ${n0(r.fired.count)} × ${weaponName(r.fired.weapon)}` : over ? "did not fire" : r.targetName}</td>
      <td></td>
      <td className="ops-act">{yours && (r.phase === "port" || r.phase === "out" || r.phase === "search") && <button className="mini danger" onClick={(e) => { e.stopPropagation(); callRaidHome(r.op); }} title={`Send everything of ${r.op} back to port`}>Call back</button>}</td>
    </tr>
  );
}
