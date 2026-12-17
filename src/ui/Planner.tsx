import { EQUIPMENT_BY_ID } from "../data";
import { busyCount, knownDanger, sensorOf, weaponsFor } from "../sim";
import { formatDuration } from "./deployView";
import { intelSideOf, useUi } from "./store";

/** The mission being planned: what flies or fires, how many, where. Launch starts it. */
export function Planner() {
  const { draft, world, editDraft, launchDraft, cancelDraft, setTool, setup, intelView } = useUi();
  if (!draft) return null;
  const u = world.deployment.units[draft.unit];
  if (!u) return null;
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const free = u.count - busyCount(world, u.id);
  const weapons = draft.mode === "launch" ? weaponsFor(world, u.id) : [];
  const weapon = draft.weapon ? EQUIPMENT_BY_ID.get(draft.weapon) : undefined;
  const left = draft.weapon ? world.stocks[u.country]?.[draft.weapon] ?? 0 : 0;
  const plan = draft.plan;
  const main = plan?.ok ? plan.value.missions[0] : undefined;
  const tanker = plan?.ok ? plan.value.missions[1] : undefined;
  const sensor = sensorOf(e);
  // Spy planes, signals planes and flying radars only do reconnaissance; armed drones can also strike.
  const tasks = sensor && e?.kind === "aircraft" ? (["recon"] as const) : (["strike", "patrol", "recon"] as const);
  const danger = main && draft.task === "recon" ? knownDanger(world, intelSideOf({ setup, intelView }), main) : null;

  return (
    <div className="card planner">
      <div className="row-between">
        <div className="big">{draft.mode === "flight" ? "New mission" : "Missile launch"}</div>
        <button className="x" onClick={cancelDraft} aria-label="Cancel">×</button>
      </div>
      <div className="muted">{u.name} · {e?.name} · {free} of {u.count} ready</div>

      {draft.mode === "flight" ? (
        <div className="seg small" role="radiogroup" aria-label="Task">
          {tasks.map((t) => (
            <button key={t} role="radio" aria-checked={draft.task === t} onClick={() => editDraft({ task: t })}>
              {t === "strike" ? "Strike" : t === "patrol" ? "Patrol" : "Reconnaissance"}
            </button>
          ))}
        </div>
      ) : (
        <label className="field">Weapon
          <select value={draft.weapon ?? ""} onChange={(ev) => editDraft({ weapon: ev.target.value })}>
            {weapons.map((w) => <option key={w.id} value={w.id}>{w.name} ({world.stocks[u.country]?.[w.id] ?? 0} left)</option>)}
          </select>
        </label>
      )}
      <label className="field">{draft.mode === "flight" ? (e?.kind === "drone" ? "Drones" : "Aircraft") : "Missiles"}
        <input type="number" min={1} max={draft.mode === "flight" ? free : left} value={draft.count}
          onChange={(ev) => editDraft({ count: Math.max(1, Math.round(Number(ev.target.value) || 1)) })} />
      </label>
      {draft.mode === "flight" && draft.task !== "strike" && (
        <label className="field">Hours over the point
          <input type="number" min={0.25} max={12} step={0.25} value={draft.loiterH}
            onChange={(ev) => editDraft({ loiterH: Math.max(0.25, Math.min(12, Number(ev.target.value) || 1)) })} />
        </label>
      )}
      {draft.mode === "launch" && weapon && weapon.kind === "missile" && (
        <p className="hint">Range {Math.round(weapon.rangeKm.value).toLocaleString("en-GB")} km · {weapon.threat} missile</p>
      )}

      <div className="row">
        <button onClick={() => setTool("target")}>{draft.target ? "Change target" : "Click the target on the map"}</button>
      </div>

      {!draft.target && <p className="hint">Click a point or an enemy base on the map. The clock stays paused while you plan.</p>}
      {plan && !plan.ok && <p className="plan-refused">Not possible: {plan.reason}</p>}
      {plan?.ok && main && (
        <div className="plan-ok">
          <div><b>Takes off</b> in {formatDuration(main.leaveS[0]! - world.timeS)}{draft.mode === "launch" ? " (now)" : ""}</div>
          <div><b>{draft.mode === "launch" ? "Hits" : "Reaches the target"}</b> in {formatDuration(main.arriveS[main.targetIndex]! - world.timeS)}</div>
          {!main.oneWay && <div><b>Back home</b> in {formatDuration(main.arriveS.at(-1)! - world.timeS)}</div>}
          {main.minFuel !== null && <div><b>Lowest fuel</b> {Math.round(main.minFuel * 100)}%</div>}
          {tanker && <div className="tanker-line">Needs a tanker: {tanker.count} × {EQUIPMENT_BY_ID.get(tanker.equipment)?.name} from {world.deployment.bases[world.deployment.units[tanker.unit]!.base]?.name}</div>}
          {draft.task === "recon" && sensor && (
            <div className="recon-line">
              {sensor.kind === "imaging" ? `Sees launchers, air defence and what is in bases within ${Math.round(sensor.rangeKm)} km.`
                : sensor.kind === "sigint" ? `Hears air defence radars within ${Math.round(sensor.rangeKm)} km and fixes them to about 5 km.`
                : `Sees enemy aircraft, drones and cruise missiles within ${Math.round(sensor.rangeKm)} km.`}
            </div>
          )}
          {danger && (danger.risk > 0.005
            ? <p className="plan-warn">Known air defence on the route ({danger.threats.join(", ")}): chance of losing it about {Math.round(danger.risk * 100)}%.</p>
            : <p className="hint">No known air defence on the route. Air defence you have not found yet can still shoot it down.</p>)}
          <p className="hint">{plan.why}</p>
          {plan.value.warnings.map((w) => <p key={w} className="plan-warn">{w}</p>)}
          <button className="primary launch" onClick={launchDraft}>Launch</button>
        </div>
      )}
    </div>
  );
}
