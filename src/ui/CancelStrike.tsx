import { useEffect, useRef } from "react";
import { isTorpedo, missionAt, opTargetOf, planCancel, planHaulBack, planMoveBack, strikesOnTheWay, type Mission, type Outcome, type SideOf, type World } from "../sim";
import { formatDuration } from "./deployView";
import { usePanel } from "./panel";
import { intelSideOf, sidesOf, type AskOrder, type AskWhere } from "./store";
import { formatClock } from "./clock";

/** What calling something off would do now: what it is and what happens, or why it is not possible. */
function planAsk(w: World, o: AskOrder, sideOf: SideOf): Outcome<{ what: string; lines: string[] }> {
  return "unit" in o ? planMoveBack(w, o.unit, sideOf) : "haul" in o ? planHaulBack(w, o.haul) : planCancel(w, o);
}

/**
 * Cancelling a strike on a target, one mission, the move of a unit or trucks with missiles. The button first shows what would happen (flights turn for home,
 * weapons go back to the store, missiles already in the air still arrive) with the clock paused;
 * "Yes, cancel it" gives the order.
 */
export function CancelButton({ order, mini, where = "card" }: { order: AskOrder; mini?: boolean; where?: AskWhere }) {
  const { world, setup, cancelAsk, askCancel } = usePanel();
  if (cancelAsk?.where === where && sameOrder(cancelAsk.order, order)) return <CancelConfirm />;
  const plan = planAsk(world, order, sidesOf(setup));
  if (!plan.ok) return null;
  return (
    <button className={`danger${mini ? " mini" : ""}`} onClick={() => askCancel(order, where)} title="Call this off: see what happens first">
      {mini ? "Cancel…" : "mission" in order ? "Cancel this mission…" : "op" in order ? `Cancel ${plan.value.what.replace(/^.*?'s strike/, "the strike")}…` : "Cancel this move…"}
    </button>
  );
}

/** At the end of a row in a list: the Cancel button, and under the row the question once it is pressed. */
export function RowCancelButton({ order }: { order: AskOrder }) {
  const { cancelAsk } = usePanel();
  const asked = cancelAsk?.where === "card" && sameOrder(cancelAsk.order, order);
  return asked ? <CancelConfirm /> : <span className="acts"><CancelButton order={order} mini /></span>;
}

function sameOrder(a: AskOrder, b: AskOrder): boolean {
  if ("op" in a) return "op" in b && a.op === b.op && a.target === b.target;
  if ("mission" in a) return "mission" in b && a.mission === b.mission;
  return "unit" in a ? "unit" in b && a.unit === b.unit : "haul" in b && a.haul === b.haul;
}

/** The question before something is cancelled, with what would happen. */
export function CancelConfirm() {
  const { world, setup, cancelAsk, confirmCancel, keepMission } = usePanel();
  // Low in a long panel the answer buttons would be below the edge of the screen.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, []);
  if (!cancelAsk) return null;
  const plan = planAsk(world, cancelAsk.order, sidesOf(setup));
  const thing = "mission" in cancelAsk.order ? "mission" : "op" in cancelAsk.order ? "strike" : "move";
  return (
    <div ref={box} className="cancel-ask" role="alertdialog" aria-label={`Cancel the ${thing}?`}>
      {plan.ok ? (
        <>
          <b>Cancel {plan.value.what}?</b>
          <ul>{plan.value.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="hint">The clock is paused while you decide.</p>
          <div className="row">
            <button className="danger solid" onClick={confirmCancel}>Yes, cancel it</button>
            <button onClick={keepMission}>{thing === "move" ? "Keep going" : `Keep the ${thing}`}</button>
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

/** The order that cancels a mission: the strike it belongs to, the move of the aircraft it flies with, or the mission itself. */
function cancelOrderFor(m: Mission): AskOrder {
  if (m.kind === "tanker" && m.oneWay) return { unit: m.unit };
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
  const ask = s.cancelAsk?.where === "card" && "op" in s.cancelAsk.order && s.cancelAsk.order.target === target ? s.cancelAsk.order : null;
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
export type RowCancel = { order: AskOrder; what: string } | { note: string; why: string };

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
    // Tankers that fly with aircraft to their new base: the move is cancelled for both.
    if ("unit" in order) { out.set(m.id, { order, what: "the move" }); continue; }
    if ("haul" in order) continue;
    const single = "mission" in order;
    if (m.kind === "tanker" && single) continue;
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
