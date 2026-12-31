import { useEffect, useRef, useState } from "react";
import { damageSummary, groundLosses, missionAt, type Deployment, type Mission } from "../sim";
import { DamageDetails, DamageTotals } from "./Damage";
import { AirFights } from "./AirPatrols";
import { SideSwitch } from "./SideSwitch";
import { formatDuration } from "./deployView";
import { canWatch } from "./placeView";
import { usePanel, usePick } from "./panel";
import { enemyMissionName, incomingAt, intelSideOf, ownTarget, sidesOf, useUi } from "./store";

/**
 * Results in their own window over the map, opened by "3 Results". The top bar stays free, so the clock can
 * be paused while reading. Closes with ×, Esc, a click beside it, or "3 Results" again.
 */
export function ResultsDialog() {
  const open = usePick((s) => s.resultsOpen);
  return open ? <ResultsWindow /> : null;
}

/**
 * Results (step 8): enemy waves on their way, then every strike and enemy salvo that has landed,
 * newest first, each with "Why?" showing the air defence shot by shot; the damage report and aircraft lost beside them.
 */
function ResultsWindow() {
  const s = usePanel();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keys go to the window while it is open, and back to where they were when it closes.
    const before = document.activeElement;
    box.current?.focus();
    // First in line for Esc, so it closes only this window and not also a drawer under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || useUi.getState().roomConfirm) return;
      e.stopImmediatePropagation();
      useUi.getState().toggleResults();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (document.activeElement === document.body && before instanceof HTMLElement) before.focus(); // not when another button was pressed
    };
  }, []);
  const side = intelSideOf(s);
  const sides = sidesOf(s.war?.campaign.setup ?? s.setup); // from the start: hits on a country that has left since count too
  const t = s.world.timeS;
  const all = Object.values(s.world.missions);
  const mine = (m: Mission) => m.side === side;
  const atUs = (m: Mission) => ownTarget(s.world, m, side, sides);
  const incoming = incomingAt(s.world, side, sides)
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
    <div className="results-back" onPointerDown={(e) => { if (e.target === e.currentTarget) s.toggleResults(); }}>
      <div className="results-window results" role="dialog" aria-labelledby="results-h" tabIndex={-1} ref={box}>
        <header>
          <div className="row-between">
            <h2 id="results-h">Results</h2>
            <button className="x" onClick={s.toggleResults} aria-label="Close results" title="Close (Esc)">×</button>
          </div>
          <div className="muted">Your strikes, the enemy's attacks and your losses: what every hit destroyed, base by base. Press "Why?" to see every shot. The chances are simple game values.</div>
          <SideSwitch />
        </header>

        <div className="results-cols">
          <section aria-label="Strikes and attacks">
            {incoming.length > 0 && (
              <>
                <h3>Incoming</h3>
                {incoming.map((m) => (
                  <div key={m.id} className="result-row incoming">
                    <div className="row-between">
                      <div>{enemyMissionName(m)}</div>
                      {m.aim?.targetId.startsWith("base:") && <button className="small" onClick={() => s.open3d({ base: m.aim!.targetId.slice(5) })} title="Go to the base. The attack is shown when it arrives.">Watch in 3D</button>}
                    </div>
                    <div className="muted">Arrives in {formatDuration(m.arriveS[m.targetIndex]! - t)} · {missionAt(m, t).status === "preparing" ? "launching" : "in the air"}</div>
                  </div>
                ))}
              </>
            )}

            <h3>Landed, newest first</h3>
            {done.length === 0 ? <p className="empty">Nothing has landed yet. Results appear when the clock passes the time on target.</p>
              : done.map((m) => <ResultRow key={m.id} m={m} child={all.find((c) => c.parent === m.id)} enemy={!mine(m)} dep={dep} />)}
          </section>

          <section aria-label="Damage and losses">
            <h3>Damage report</h3>
            <DamageTotals sum={done_by_me} dep={dep} title="Damage you have done" empty="None of your strikes has landed yet." />
            <DamageTotals sum={done_to_me} dep={dep} title="Damage done to you" empty="Nothing of the enemy's has hit you yet." />

            <AirFights side={side} />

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
          </section>
        </div>
      </div>
    </div>
  );
}

function ResultRow({ m, child, enemy, dep }: { m: Mission; child: Mission | undefined; enemy: boolean; dep: Deployment }) {
  const [open, setOpen] = useState(false);
  const why = child?.defence ?? m.defence;
  return (
    <div className={`result-row ${enemy ? "enemy" : ""}`}>
      <div className="row-between">
        <div>{enemy ? `Enemy: ${enemyMissionName(m)}` : m.name}</div>
        <span className="row-buttons">
          {canWatch(m) && <button className="small" onClick={() => useUi.getState().open3d({ mission: m.id })} title="See it land, and what was fired at it">Watch in 3D</button>}
          <button className="small" onClick={() => setOpen(!open)} aria-expanded={open}>Why?</button>
        </span>
      </div>
      <div className="result">{m.result}</div>
      {m.report && <DamageDetails r={m.report} dep={dep} />}
      {open && (
        <ul className="why">
          {why?.length ? why.map((l, i) => <li key={i}>{l}</li>) : <li>No air defence fired at it: {m.kind === "flight" ? "bombs dropped by aircraft over the target meet no interceptors (the aircraft faced air defence on the way)." : "nothing covered the target."}</li>}
          {(m.downed ?? []).map((d, i) => <li key={`d${i}`}>{d.why}</li>)}
          {(!enemy || m.op?.startsWith("Wave ")) && <li className="muted">Plan: {m.why}</li>}
        </ul>
      )}
    </div>
  );
}
