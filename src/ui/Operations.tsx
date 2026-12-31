import { useEffect, useRef } from "react";
import { EQUIPMENT_BY_ID, isControlled } from "../data";
import { equipmentIcon } from "../render";
import { isCap, missionAt, missionEndS, type Mission } from "../sim";
import { formatDuration, visibleSides } from "./deployView";
import { usePanel, usePick } from "./panel";
import { useUi } from "./store";
import { opensSpec } from "./opensSpec";
import { HaulRow, useHauls } from "./AirDefenceStore";
import { MoveRow, useMoves } from "./Moves";
import { RaidRow, useRaids } from "./Boats";
import { CancelConfirm, cancelByMission, type RowCancel } from "./CancelStrike";

const STATUS: Record<string, string> = {
  preparing: "Preparing", outbound: "Outbound", holding: "Over the point", returning: "Returning",
  landed: "Landed", flying: "In flight", arrived: "Arrived", lost: "Shot down",
};

/** The operations list: every mission of your side in the air or about to be, with where it is going and its fuel. */
export function Operations() {
  const { world, setup, opsOpen, toggleOps, selectedMissionId, selectMission, flyToPoint, war, cancelAsk, deployment } = usePanel();
  const seen: ReadonlySet<string> = useUi.getState().war?.phase === "replay" ? new Set(["A", "B"]) : visibleSides(setup);
  const t = world.timeS;
  // The question opens at the top of the list: scroll there when a row further down was clicked.
  const body = useRef<HTMLDivElement>(null);
  const asked = cancelAsk?.where === "ops" ? cancelAsk : null;
  useEffect(() => { if (asked) body.current?.scrollTo({ top: 0 }); }, [asked]);
  const all = Object.values(world.missions).filter((m) => seen.has(m.side));
  const active = all.filter((m) => t < missionEndS(m)).sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]! || a.id.localeCompare(b.id));
  const recent = all.filter((m) => t >= missionEndS(m) && t - missionEndS(m) < 6 * 3600);
  const raids = useRaids();
  const hauls = useHauls();
  const moves = useMoves();
  if (all.length === 0 && raids.length === 0 && hauls.length === 0 && moves.length === 0) return null;
  const out = raids.filter((r) => r.endS === undefined).length;
  // Missions of yours that can still be cancelled: a Cancel button on each row it would stop or send home.
  const locked = !!war && (war.phase === "ended" || war.phase === "replay");
  const cancels = locked ? new Map<string, RowCancel>()
    : cancelByMission(world, active.filter((m) => { const u = deployment.units[m.unit]; return !!u && isControlled(setup, u.mapId); }));
  return (
    <div className={`ops ${opsOpen ? "open" : ""}`}>
      <button className="ops-head" onClick={toggleOps} aria-expanded={opsOpen} title={opsOpen ? "Hide the Operations list" : "Show the Operations list"}>
        <span>Operations · {active.length + out + hauls.length + moves.length} active{recent.length + raids.length - out ? ` · ${recent.length + raids.length - out} just finished` : ""}</span>
        <span className="ops-toggle">{opsOpen ? "Hide ▾" : "Show ▴"}</span>
      </button>
      {opsOpen && (
        <div ref={body} className={`ops-body${asked ? " asking" : ""}`}>
          {asked && <div className="ops-ask"><CancelConfirm /></div>}
          <table>
            <thead><tr><th>Mission</th><th>Status</th><th>Next</th><th>Target</th><th>Fuel</th><th className="ops-act"></th></tr></thead>
            <tbody>
              {raids.map((r) => <RaidRow key={r.id} r={r} />)}
              {moves.map((u) => <MoveRow key={u.id} u={u} />)}
              {hauls.map((h) => <HaulRow key={h.id} h={h} />)}
              {[...active, ...recent].map((m) => <Row key={m.id} m={m} t={t} selected={m.id === selectedMissionId} cancel={cancels.get(m.id) ?? null}
                ally={!isControlled(setup, deployment.countries[m.country]?.mapId ?? "") && war?.phase !== "replay"}
                onClick={() => { selectMission(m.id); const p = missionAt(m, t).position; flyToPoint(p.lat, p.lon, 0.35); }} />)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Row({ m, t, selected, onClick, cancel, ally }: { m: Mission; t: number; selected: boolean; onClick: () => void; cancel: RowCancel | null; ally: boolean }) {
  const s = missionAt(m, t);
  const done = s.status === "landed" || s.status === "arrived" || s.status === "lost";
  const toTarget = m.arriveS[m.targetIndex]! - t;
  const next = done ? "—" : s.status !== "holding" ? m.labels[s.next]
    : `Leaves ${m.cargo ? m.labels[s.next]?.replace(/^(Load|Unload) at /, "") : m.labels[s.next]?.toLowerCase()}`;
  const ref = useRef<HTMLTableRowElement>(null);
  const openSpec = usePick((st) => st.openSpec);
  const askCancel = usePick((st) => st.askCancel);
  // Picked on the map: bring its row into view.
  useEffect(() => { if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [selected]);
  return (
    <tr ref={ref} className={`${selected ? "sel" : ""} ${done ? "done" : ""} ${s.status === "lost" ? "lost" : ""} k-${m.kind}`} onClick={onClick} title={m.lost?.why ?? m.why}>
      <td><span className={`dot side-${m.side.toLowerCase()}`} /> <button className={`unit-icon ops-icon${selected ? " selected" : ""}`} title="Show photo and specification" aria-label={`Specification of ${EQUIPMENT_BY_ID.get(m.equipment)?.name ?? m.equipment}`}
        {...opensSpec(() => openSpec(m.equipment, m.unit, m.id))} dangerouslySetInnerHTML={{ __html: equipmentIcon(m.equipment) }} /> {m.name}{ally && <span className="ally-tag" title="An ally played by the computer ordered this">computer</span>}<span className="sub">{EQUIPMENT_BY_ID.get(m.equipment)?.summary.split(".")[0]}</span></td>
      <td>{m.cancelled && s.status !== "lost" ? (done ? "Cancelled" : "Cancelled, returning") : m.cap?.chase && !done ? "Going for attackers" : s.status === "holding" && isCap(m) ? "On patrol" : s.status === "holding" && m.kind === "tanker" ? "On station" : s.status === "holding" && m.cargo ? (s.next < m.targetIndex ? "Loading" : "Unloading") : STATUS[s.status]}</td>
      <td className="ops-next"><div><span className="place">{next}</span>{!done && <span>&nbsp;in {formatDuration(s.etaS)}</span>}</div></td>
      <td>{m.cancelled ? <span className="cancelled">cancelled</span> : m.result && toTarget <= 0 ? <span className="result" title={m.result}>{(m.result.startsWith(`${m.name}: `) ? m.result.slice(m.name.length + 2) : m.result.split(": ").slice(1).join(": ")).split(".")[0]}</span> : s.status === "lost" ? "—" : toTarget > 0 ? `in ${formatDuration(toTarget)}` : s.status === "holding" && s.next === m.targetIndex ? "there now" : m.oneWay ? "reached" : "done"}</td>
      <td>{s.fuel === null ? "" : <span className="fuel"><span style={{ width: `${Math.max(0, Math.min(1, s.fuel)) * 100}%` }} className={s.fuel < 0.25 ? "low" : ""} /></span>}</td>
      <td className="ops-act">{cancel && ("order" in cancel
        ? <button className="mini danger" title={`Cancel ${cancel.what}: see what happens first`}
            onClick={(e) => { e.stopPropagation(); askCancel(cancel.order, "ops"); }}>{"mission" in cancel.order ? "Cancel mission" : "unit" in cancel.order ? "Cancel move" : "Cancel strike"}</button>
        : <span className="no-cancel" title={cancel.why}>{cancel.note}</span>)}</td>
    </tr>
  );
}
