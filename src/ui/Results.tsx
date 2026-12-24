import { useState } from "react";
import { damageSummary, groundLosses, missionAt, type Deployment, type Mission } from "../sim";
import { DamageDetails, DamageTotals } from "./Damage";
import { formatDuration } from "./deployView";
import { intelSideOf, ownTarget, sidesOf, useUi } from "./store";

/**
 * Results (step 8): enemy waves on their way, then every strike and enemy salvo that has landed,
 * newest first, each with "Why?" showing the air defence shot by shot, and aircraft lost.
 */
export function ResultsPanel() {
  const s = useUi();
  if (!s.resultsOpen) return null;
  const side = intelSideOf(s);
  const sides = sidesOf(s.setup);
  const t = s.world.timeS;
  const all = Object.values(s.world.missions);
  const mine = (m: Mission) => m.side === side;
  const atUs = (m: Mission) => ownTarget(s.world, m, side, sides);
  const incoming = all.filter((m) => !m.cargo && atUs(m) && !m.result && m.arriveS[m.targetIndex]! > t)
    .sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]!);
  const done = all.filter((m) => m.result && !m.cargo && !m.parent && (mine(m) || atUs(m)))
    .sort((a, b) => b.arriveS[b.targetIndex]! - a.arriveS[a.targetIndex]! || a.id.localeCompare(b.id));
  const losses = all.filter((m) => mine(m) && (m.lost || m.downed?.length));
  const enemy = side === "A" ? "B" : "A";
  const done_by_me = damageSummary(s.world, side);
  const done_to_me = damageSummary(s.world, enemy);
  const ground = groundLosses(s.world, side);
  const dep = s.world.deployment;

  return (
    <div className="card results">
      <div className="row-between">
        <div className="big">Results</div>
        <button className="x" onClick={s.toggleResults} aria-label="Close results">×</button>
      </div>
      <div className="muted">Your strikes, the enemy's waves and your losses: what every hit destroyed, base by base. Press "Why?" to see every shot. The chances are simple game values.</div>

      {incoming.length > 0 && (
        <>
          <h3>Incoming</h3>
          {incoming.map((m) => (
            <div key={m.id} className="result-row incoming">
              <div>{m.name}</div>
              <div className="muted">Arrives in {formatDuration(m.arriveS[m.targetIndex]! - t)} · {missionAt(m, t).status === "preparing" ? "launching" : "in the air"}</div>
            </div>
          ))}
        </>
      )}

      <h3>Damage report</h3>
      <DamageTotals sum={done_by_me} dep={dep} title="Damage you have done" empty="None of your strikes has landed yet." />
      <DamageTotals sum={done_to_me} dep={dep} title="Damage done to you" empty="Nothing of the enemy's has hit you yet." />

      <h3>Landed, newest first</h3>
      {done.length === 0 ? <p className="empty">Nothing has landed yet. Results appear when the clock passes the time on target.</p>
        : done.map((m) => <ResultRow key={m.id} m={m} child={all.find((c) => c.parent === m.id)} enemy={!mine(m)} dep={dep} />)}

      {(losses.length > 0 || ground > 0) && (
        <>
          <h3>Your aircraft lost</h3>
          {ground > 0 && <div className="result-row lost"><div>{ground} destroyed on the ground</div><div className="muted">By enemy hits on aircraft shelters and parking; see the damage report above.</div></div>}
          {losses.map((m) => (
            <div key={m.id} className="result-row lost">
              <div>{m.name}</div>
              {[...(m.downed ?? []).map((d) => d.why), ...(m.lost ? [m.lost.why] : [])].map((w, i) => <div key={i} className="muted">{w}</div>)}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function ResultRow({ m, child, enemy, dep }: { m: Mission; child: Mission | undefined; enemy: boolean; dep: Deployment }) {
  const [open, setOpen] = useState(false);
  const why = child?.defence ?? m.defence;
  return (
    <div className={`result-row ${enemy ? "enemy" : ""}`}>
      <div className="row-between">
        <div>{enemy ? "Enemy: " : ""}{m.name}</div>
        <button className="small" onClick={() => setOpen(!open)} aria-expanded={open}>Why?</button>
      </div>
      <div className="result">{m.result}</div>
      {m.report && <DamageDetails r={m.report} dep={dep} />}
      {open && (
        <ul className="why">
          {why?.length ? why.map((l, i) => <li key={i}>{l}</li>) : <li>No air defence fired at it: {m.kind === "flight" ? "bombs dropped by aircraft over the target meet no interceptors (the aircraft faced air defence on the way)." : "nothing covered the target."}</li>}
          {(m.downed ?? []).map((d, i) => <li key={`d${i}`}>{d.why}</li>)}
          <li className="muted">Plan: {m.why}</li>
        </ul>
      )}
    </div>
  );
}
