import { isTorpedo, missionAt, opTargetOf, planCancel, strikesOnTheWay, type CancelOrder, type Mission, type World } from "../sim";
import { formatClock, formatDuration } from "./deployView";
import { usePanel } from "./panel";
import { intelSideOf } from "./store";

/**
 * Cancelling a strike on a target, or one mission. The button first shows what would happen (flights turn for home,
 * weapons go back to the store, missiles already in the air still arrive) with the clock paused;
 * "Yes, cancel it" gives the order.
 */
export function CancelButton({ order, mini }: { order: CancelOrder; mini?: boolean }) {
  const { world, cancelAsk, askCancel } = usePanel();
  if (cancelAsk?.where === "card" && sameOrder(cancelAsk.order, order)) return <CancelConfirm />;
  const plan = planCancel(world, order);
  if (!plan.ok) return null;
  return (
    <button className={`danger${mini ? " mini" : ""}`} onClick={() => askCancel(order)} title="Call this off: see what happens first">
      {mini ? "Cancel…" : "mission" in order ? "Cancel this mission…" : `Cancel the strike on ${plan.value.targetName}…`}
    </button>
  );
}

const sameOrder = (a: CancelOrder, b: CancelOrder) =>
  "mission" in a ? "mission" in b && a.mission === b.mission : !("mission" in b) && a.op === b.op && a.target === b.target;

/** The question before a strike or a mission is cancelled, with what would happen. */
export function CancelConfirm() {
  const { world, cancelAsk, confirmCancel, keepMission } = usePanel();
  if (!cancelAsk) return null;
  const plan = planCancel(world, cancelAsk.order);
  const single = "mission" in cancelAsk.order;
  return (
    <div className="cancel-ask" role="alertdialog" aria-label={single ? "Cancel the mission?" : "Cancel the strike?"}>
      {plan.ok ? (
        <>
          <b>Cancel {plan.value.what}?</b>
          <ul>{plan.value.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="hint">The clock is paused while you decide.</p>
          <div className="row">
            <button className="danger solid" onClick={confirmCancel}>Yes, cancel it</button>
            <button onClick={keepMission}>{single ? "Keep the mission" : "Keep the strike"}</button>
          </div>
        </>
      ) : (
        <>
          <p className="plan-refused">{plan.reason}</p>
          <div className="row"><button onClick={keepMission}>Close</button></div>
        </>
      )}
    </div>
  );
}

/** The order that cancels a mission: the strike it belongs to, or the mission itself. */
function cancelOrderFor(m: Mission): CancelOrder {
  const target = opTargetOf(m);
  return m.op && target ? { op: m.op, target } : { mission: m.id };
}

/** On a flight's or missile's card: cancel it or the strike it belongs to, or say it was cancelled. */
export function MissionCancel({ m, yours }: { m: Mission; yours: boolean }) {
  if (m.cancelled) return <p className="status-line warn">{m.op ? "Strike cancelled" : "Cancelled"} at {formatClock(m.cancelled.s)}.{m.cancelled.back ? " Bringing its weapons back." : ""}</p>;
  return yours ? <div className="row"><CancelButton order={cancelOrderFor(m)} /></div> : null;
}

/** On an enemy base's or a found target's card: your strikes on their way to it, each with a Cancel button. */
export function StrikesOnTheWay({ target }: { target: string }) {
  const s = usePanel();
  if (s.war && (s.war.phase === "ended" || s.war.phase === "replay")) return null;
  const list = strikesOnTheWay(s.world, intelSideOf(s), target);
  const ask = s.cancelAsk?.where === "card" && !("mission" in s.cancelAsk.order) && s.cancelAsk.order.target === target ? s.cancelAsk.order : null;
  if (list.length === 0 && !ask) return null;
  const t = s.world.timeS;
  return (
    <div className="strikes-coming">
      <h3 className="sub-h">Your strikes on the way</h3>
      <ul className="units">
        {list.map((x) => (
          <li key={x.op}>
            <span className="nm">{x.op}
              <span className="sub">{[x.aircraft ? `${x.aircraft} aircraft` : "", x.weapons ? `${x.weapons} weapons` : ""].filter(Boolean).join(", ")} · on target {formatClock(x.arriveS)}{x.arriveS > t ? ` (in ${formatDuration(x.arriveS - t)})` : ""}</span>
            </span>
            {ask?.op !== x.op && <span className="acts"><CancelButton order={{ op: x.op, target }} mini /></span>}
          </li>
        ))}
      </ul>
      {ask && <CancelConfirm />}
    </div>
  );
}

/** What a row of the Operations list offers: the order that cancels it, or in short why it cannot be cancelled now. */
export type RowCancel = { order: CancelOrder; what: string } | { note: string; why: string };

/**
 * For the Operations list: what each mission row can cancel. A strike's rows all cancel the strike
 * on their target (worked out once per strike), a tanker's row the flight it refuels, any other row
 * its own mission. Rows of flights already on their way home
 * are left out.
 */
export function cancelByMission(world: World, missions: readonly Mission[]): Map<string, RowCancel> {
  const out = new Map<string, RowCancel>();
  const seen = new Set<string>();
  // Tankers last: they are covered by the flight they refuel.
  for (const m of [...missions].sort((a, b) => Number(a.kind === "tanker") - Number(b.kind === "tanker"))) {
    if (m.cancelled || out.has(m.id)) continue;
    const order = cancelOrderFor(m);
    const single = "mission" in order;
    if (m.kind === "tanker" && single) {
      if (m.oneWay) out.set(m.id, { note: "Moving base", why: "These tankers fly with aircraft that are moving to another base. A move cannot be cancelled." });
      continue;
    }
    const key = single ? order.mission : `${order.op}|${order.target}`;
    if (!seen.has(key)) {
      seen.add(key);
      const p = planCancel(world, order);
      if (p.ok) for (const x of p.value.missions) out.set(x.id, { order, what: p.value.what });
      else if (single && m.kind === "flight" && missionAt(m, world.timeS).status !== "returning") out.set(m.id, { note: "Too late", why: p.reason });
    }
    if (!out.has(m.id) && m.kind === "missile") out.set(m.id, { note: "Already fired", why: isTorpedo(m) ? "A torpedo in the water cannot be called back." : "A missile in the air cannot be called back." });
  }
  return out;
}
