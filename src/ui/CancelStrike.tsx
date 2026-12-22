import { opTargetOf, planCancel, strikesOnTheWay, type Mission, type World } from "../sim";
import { formatClock, formatDuration } from "./deployView";
import { intelSideOf, useUi } from "./store";

/**
 * Cancelling a strike on a target. The button first shows what would happen (flights turn for home,
 * weapons go back to the store, missiles already in the air still arrive) with the clock paused;
 * "Yes, cancel it" gives the order.
 */
export function CancelStrikeButton({ op, target, mini }: { op: string; target: string; mini?: boolean }) {
  const { world, cancelAsk, askCancelStrike } = useUi();
  const asking = cancelAsk?.op === op && cancelAsk.target === target && cancelAsk.where === "card";
  if (asking) return <CancelConfirm />;
  const plan = planCancel(world, { op, target });
  if (!plan.ok) return null;
  return (
    <button className={`danger${mini ? " mini" : ""}`} onClick={() => askCancelStrike(op, target)} title="Call off this strike: see what happens first">
      {mini ? "Cancel…" : `Cancel the strike on ${plan.value.targetName}…`}
    </button>
  );
}

/** The question before a strike is cancelled, with what would happen. */
export function CancelConfirm() {
  const { world, cancelAsk, confirmCancelStrike, keepStrike } = useUi();
  if (!cancelAsk) return null;
  const plan = planCancel(world, cancelAsk);
  return (
    <div className="cancel-ask" role="alertdialog" aria-label="Cancel the strike?">
      {plan.ok ? (
        <>
          <b>Cancel {cancelAsk.op}'s strike on {plan.value.targetName}?</b>
          <ul>{plan.value.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="hint">The clock is paused while you decide.</p>
          <div className="row">
            <button className="danger solid" onClick={confirmCancelStrike}>Yes, cancel it</button>
            <button onClick={keepStrike}>Keep the strike</button>
          </div>
        </>
      ) : (
        <>
          <p className="plan-refused">{plan.reason}</p>
          <div className="row"><button onClick={keepStrike}>Close</button></div>
        </>
      )}
    </div>
  );
}

/** On a flight's or missile's card: cancel the strike it belongs to, or say it was cancelled. */
export function MissionCancel({ m, yours }: { m: Mission; yours: boolean }) {
  const target = opTargetOf(m);
  if (!m.op || !target) return null;
  if (m.cancelled) return <p className="status-line warn">Strike cancelled at {formatClock(m.cancelled.s)}.{m.cancelled.back ? " Bringing its weapons back." : ""}</p>;
  return yours ? <div className="row"><CancelStrikeButton op={m.op} target={target} /></div> : null;
}

/** On an enemy base's or a found target's card: your strikes on their way to it, each with a Cancel button. */
export function StrikesOnTheWay({ target }: { target: string }) {
  const s = useUi();
  if (s.war && (s.war.phase === "ended" || s.war.phase === "replay")) return null;
  const list = strikesOnTheWay(s.world, intelSideOf(s), target);
  const asking = s.cancelAsk?.target === target && s.cancelAsk.where === "card" ? s.cancelAsk : null;
  if (list.length === 0 && !asking) return null;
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
            {asking?.op !== x.op && <span className="acts"><CancelStrikeButton op={x.op} target={target} mini /></span>}
          </li>
        ))}
      </ul>
      {asking && <CancelConfirm />}
    </div>
  );
}

/**
 * For the Operations list: the strike (package and target) each mission row can cancel, for missions
 * the cancel would still stop or send home. Worked out once per strike, not once per row.
 */
export function cancelByMission(world: World, missions: readonly Mission[]): Map<string, { op: string; target: string; name: string }> {
  const out = new Map<string, { op: string; target: string; name: string }>();
  const seen = new Set<string>();
  for (const m of missions) {
    const target = opTargetOf(m);
    if (!m.op || !target || m.cancelled) continue;
    const key = `${m.op}|${target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const p = planCancel(world, { op: m.op, target });
    if (!p.ok) continue;
    for (const x of p.value.missions) out.set(x.id, { op: m.op, target, name: p.value.targetName });
  }
  return out;
}
