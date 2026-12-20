import { useEffect, useRef } from "react";
import { EQUIPMENT_BY_ID } from "../data";
import { equipmentIcon } from "../render";
import { missionAt, missionEndS, type Mission } from "../sim";
import { formatDuration, visibleSides } from "./deployView";
import { useUi } from "./store";
import { opensSpec } from "./opensSpec";

const STATUS: Record<string, string> = {
  preparing: "Preparing", outbound: "Outbound", holding: "Over the point", returning: "Returning",
  landed: "Landed", flying: "In flight", arrived: "Arrived", lost: "Shot down",
};

/** The operations list: every mission of your side in the air or about to be, with where it is going and its fuel. */
export function Operations() {
  const { world, setup, opsOpen, toggleOps, selectedMissionId, selectMission, flyToPoint } = useUi();
  const seen: ReadonlySet<string> = useUi.getState().war?.phase === "replay" ? new Set(["A", "B"]) : visibleSides(setup);
  const t = world.timeS;
  const all = Object.values(world.missions).filter((m) => seen.has(m.side));
  const active = all.filter((m) => t < missionEndS(m)).sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]! || a.id.localeCompare(b.id));
  const recent = all.filter((m) => t >= missionEndS(m) && t - missionEndS(m) < 6 * 3600);
  if (all.length === 0) return null;
  return (
    <div className={`ops ${opsOpen ? "open" : ""}`}>
      <button className="ops-head" onClick={toggleOps}>
        Operations · {active.length} active{recent.length ? ` · ${recent.length} just finished` : ""} {opsOpen ? "▾" : "▴"}
      </button>
      {opsOpen && (
        <div className="ops-body">
          <table>
            <thead><tr><th>Mission</th><th>Status</th><th>Next</th><th>Target</th><th>Fuel</th></tr></thead>
            <tbody>
              {[...active, ...recent].map((m) => <Row key={m.id} m={m} t={t} selected={m.id === selectedMissionId}
                onClick={() => { selectMission(m.id); const p = missionAt(m, t).position; flyToPoint(p.lat, p.lon, 0.35); }} />)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Row({ m, t, selected, onClick }: { m: Mission; t: number; selected: boolean; onClick: () => void }) {
  const s = missionAt(m, t);
  const done = s.status === "landed" || s.status === "arrived" || s.status === "lost";
  const toTarget = m.arriveS[m.targetIndex]! - t;
  const ref = useRef<HTMLTableRowElement>(null);
  const openSpec = useUi((st) => st.openSpec);
  // Picked on the map: bring its row into view.
  useEffect(() => { if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [selected]);
  return (
    <tr ref={ref} className={`${selected ? "sel" : ""} ${done ? "done" : ""} ${s.status === "lost" ? "lost" : ""} k-${m.kind}`} onClick={onClick} title={m.lost?.why ?? m.why}>
      <td><span className={`dot side-${m.side.toLowerCase()}`} /> <button className={`unit-icon ops-icon${selected ? " selected" : ""}`} title="Show photo and specification" aria-label={`Specification of ${EQUIPMENT_BY_ID.get(m.equipment)?.name ?? m.equipment}`}
        {...opensSpec(() => openSpec(m.equipment, m.unit, m.id))} dangerouslySetInnerHTML={{ __html: equipmentIcon(m.equipment) }} /> {m.name}<span className="sub">{EQUIPMENT_BY_ID.get(m.equipment)?.summary.split(".")[0]}</span></td>
      <td>{s.status === "holding" && m.kind === "tanker" ? "On station" : s.status === "holding" && m.cargo ? (s.next < m.targetIndex ? "Loading" : "Unloading") : STATUS[s.status]}</td>
      <td>{done ? "—" : s.status === "holding" ? `Leaves ${m.cargo ? m.labels[s.next]?.replace(/^(Load|Unload) at /, "") : m.labels[s.next]?.toLowerCase()} in ${formatDuration(s.etaS)}` : `${m.labels[s.next]} in ${formatDuration(s.etaS)}`}</td>
      <td>{m.result && toTarget <= 0 ? <span className="result" title={m.result}>{(m.result.startsWith(`${m.name}: `) ? m.result.slice(m.name.length + 2) : m.result.split(": ").slice(1).join(": ")).split(".")[0]}</span> : s.status === "lost" ? "—" : toTarget > 0 ? `in ${formatDuration(toTarget)}` : s.status === "holding" && s.next === m.targetIndex ? "there now" : m.oneWay ? "reached" : "done"}</td>
      <td>{s.fuel === null ? "" : <span className="fuel"><span style={{ width: `${Math.max(0, Math.min(1, s.fuel)) * 100}%` }} className={s.fuel < 0.25 ? "low" : ""} /></span>}</td>
    </tr>
  );
}
