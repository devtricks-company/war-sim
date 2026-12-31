import { useMemo, useState } from "react";
import { EQUIPMENT_BY_ID } from "../data";
import { CAP_RULES, beforeWar, gearChoices, squadronChoices, type SquadronChoice } from "../sim";
import { equipmentIcon } from "../render";
import { formatClock } from "./clock";
import { formatDuration } from "./deployView";
import { usePanel } from "./panel";
import { intelSideOf, sidesOf } from "./store";
import { GearChoice } from "./PatrolGear";

/** Squadrons listed at first. */
const SHOWN = 6;
const eqName = (c: SquadronChoice) => EQUIPMENT_BY_ID.get(c.unit.equipment)?.name ?? c.unit.equipment;

/** Sends a whole squadron on patrol over a region: the region on the map, how large, all together or in turns, and which squadron. */
export function SquadronPlanner() {
  const s = usePanel();
  const { squadDraft: d, world, setup } = s;
  const side = intelSideOf(s);
  const [all, setAll] = useState(false);
  // The clock is paused while this is open, so this is worked out once for each choice.
  const rows = useMemo(() => (d?.at
    ? squadronChoices(world, side, { ...(d.base ? { base: d.base } : { at: d.at }), name: d.name, radiusKm: d.radiusKm, turns: d.turns }, sidesOf(setup)) : []),
  [world, setup, side, d?.at, d?.base, d?.name, d?.radiusKm, d?.turns]);
  if (!d) return null;
  const can = rows.filter((r) => !r.why), cannot = rows.filter((r) => r.why);
  const wanted = d.unit ? rows.find((r) => r.unit.id === d.unit) : undefined;
  const chosen = wanted ?? can[0];
  // The one that was picked stays in sight, also when it is far down the list or cannot go.
  const listed = [...(wanted && (wanted.why || can.indexOf(wanted) >= SHOWN) ? [wanted] : []), ...can.slice(0, all ? undefined : SHOWN)].filter((r, i, xs) => xs.indexOf(r) === i);
  const picking = s.tool === "squadron";
  return (
    <div className="card planner squadron-planner">
      <div className="row-between">
        <div className="big">Send a squadron</div>
        <button className="x" onClick={s.cancelSquad} aria-label="Cancel">×</button>
      </div>
      <div className="muted">All its fighters patrol a region of the map. They go by themselves for enemy aircraft that attack up to {CAP_RULES.chaseKm} km away.</div>

      <h3 className="sub-h">1. The region</h3>
      {d.at ? (
        <>
          <p className="squad-place"><button className="as-link" onClick={() => s.flyToPoint(d.at!.lat, d.at!.lon, 0.25)} title="Show on the map">{d.name.replace(/^a /, "A ")}</button></p>
          <p className="hint">{picking ? "Click the map to move it." : <button className="as-link" onClick={() => s.setTool("squadron")}>Choose another place</button>}{d.base && world.deployment.bases[d.base]?.atSea ? " It moves along with these ships." : ""}</p>
        </>
      ) : <p className="plan-warn">{picking ? "Click the middle of the region on the map." : <button className="as-link" onClick={() => s.setTool("squadron")}>Pick the region on the map</button>}</p>}
      <div className="row cap-size">
        <span className="muted">Width</span>
        <div className="seg small" role="radiogroup" aria-label="Width of the region">
          {CAP_RULES.regionKm.map((r) => <button key={r} role="radio" aria-checked={d.radiusKm === r} onClick={() => s.editSquad({ radiusKm: r })}>{2 * r} km</button>)}
        </div>
      </div>

      <h3 className="sub-h">2. How they fly</h3>
      <div className="seg" role="radiogroup" aria-label="How they fly">
        <button role="radio" aria-checked={!d.turns} onClick={() => s.editSquad({ turns: false })}>All together</button>
        <button role="radio" aria-checked={d.turns} onClick={() => s.editSquad({ turns: true })}>In turns</button>
      </div>
      <p className="hint">{d.turns
        ? `${CAP_RULES.flight} fighters are there at a time, in the middle. Others take over before they leave, as long as the crews can keep it up.`
        : `All are there at the same time, in flights of ${CAP_RULES.flight} spread over the region. Then all fly home to rest, and nobody is there until they come again.`}</p>

      {d.at && (
        <>
          <h3 className="sub-h">3. The squadron</h3>
          {!can.length && <p className="plan-warn">None of your squadrons can patrol there{cannot[0] ? `. ${cannot[0].why}` : "."}</p>}
          <ul className="units boat-rows">
            {listed.map((r) => (
              <li key={r.unit.id} className={r.why ? "off" : ""}>
                <label>
                  <input type="radio" name="squadron" checked={chosen === r} disabled={!!r.why} onChange={() => s.editSquad({ unit: r.unit.id })} />
                  <span className="unit-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(r.unit.equipment) }} />
                  <span className="nm">{r.size} × {eqName(r)}
                    <span className="sub">{r.unit.name}, {r.base}</span>
                    {r.why ? <span className="sub why-not">{r.why}</span>
                      : <span className="sub">there in {formatDuration(r.atS - world.timeS)}, stays {formatDuration(r.untilS - r.atS)}{r.tankers ? `, needs ${r.tankers} tanker${r.tankers === 1 ? "" : "s"}` : ""}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {can.length > SHOWN && <button className="small" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${can.length}`}</button>}
          {can.length > 0 && cannot.length > 0 && <p className="hint">{cannot.length} more {cannot.length === 1 ? "squadron is" : "squadrons are"} too far away or cannot go now.</p>}
          {chosen && !chosen.why && (
            <>
              <h3 className="sub-h">4. Missiles and targets</h3>
              <GearChoice choices={gearChoices(chosen.unit.equipment)} weapon={s.patrolGear.weapon} engage={s.patrolGear.engage}
                onWeapon={(weapon) => s.setPatrolGear({ weapon })} onEngage={(engage) => s.setPatrolGear({ engage })} />
            </>
          )}
          {chosen && !chosen.why && (
            <div className="plan-ok">
              <p>{d.turns ? `The first ${chosen.go} are there at` : `${chosen.go} fighters are there at`} {formatClock(chosen.atS)} and leave at {formatClock(chosen.untilS)}.{!d.turns && chosen.go < chosen.size ? ` The other ${chosen.size - chosen.go} cannot go now.` : ""}</p>
              {beforeWar(world) && <p className="hint">Before the war begins they fly, but do not fire.</p>}
            </div>
          )}
        </>
      )}
      <div className="row">
        <button className="primary" disabled={!chosen || !!chosen.why} onClick={() => chosen && s.sendSquad(chosen.unit.id)}>{chosen && !chosen.why ? `Send ${d.turns ? "the squadron" : `${chosen.go} fighters`}` : "Send"}</button>
        <button onClick={s.cancelSquad}>Cancel</button>
      </div>
    </div>
  );
}
