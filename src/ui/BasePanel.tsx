import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, isControlled } from "../data";
import { busyCount, roomUsed, unitsAt, weaponsFor, type DUnit } from "../sim";
import { baseSide, formatClock, formatDuration, visibleSides } from "./deployView";
import { ago } from "./intelView";
import { intelSideOf, useUi } from "./store";

const KIND: Record<string, string> = {
  air: "Air base", naval: "Naval base", missile: "Missile base", "air-defence": "Air defence site", army: "Army base",
  command: "Command centre", nuclear: "Nuclear site", oil: "Oil and gas site",
};
const ROOM: [keyof ReturnType<typeof roomUsed>, string][] = [
  ["aircraft", "Aircraft"], ["launchers", "Launchers"], ["airDefence", "Air defence batteries"], ["ships", "Ships"],
];

export function BasePanel() {
  const { deployment: d, world, setup, selectedBaseId, selectBase, startMove, startSail, movingUnitId, flyToPoint, startDraft, startPhoto, intelView, toggleRecon, reconOpen, addStrikeTargetById } = useUi();
  const b = selectedBaseId ? d.bases[selectedBaseId] : undefined;
  if (!b) return null;
  const owner = d.countries[b.country]!;
  const side = baseSide(d, setup, b);
  const known = !!side && visibleSides(setup).has(side);
  const yours = isControlled(setup, owner.mapId);
  const used = roomUsed(d, b.id);
  const { here, inbound } = unitsAt(d, b.id);
  const host = COUNTRY_BY_ID.get(b.hostMapId)?.name;
  const building = b.built && b.readyAtS > d.timeS;

  return (
    <div className="card base-card">
      <div className="row-between">
        <div className="big">{b.name}</div>
        <button className="x" onClick={() => selectBase(null)} aria-label="Close base">×</button>
      </div>
      <div className="muted">
        {b.atSea ? "Group at sea" : KIND[b.kind]} · {owner.name}{!b.atSea && host && host !== owner.name ? `, in ${host}` : ""}
      </div>
      {building && <p className="status-line warn">Being built: ready in {formatDuration(b.readyAtS - d.timeS)} ({formatClock(b.readyAtS)}).</p>}
      {b.move && <p className="status-line" title={b.move.why}>Sailing: arrives in {formatDuration(b.move.arriveS - d.timeS)} ({formatClock(b.move.arriveS)}).</p>}

      {!known ? (() => {
        const c = world.intel[intelSideOf({ setup, intelView })].contacts[`base:${b.id}`];
        return (
          <>
            {c?.contents ? (
              <>
                <h3 className="sub-h">Seen {ago(world, c.seenS)} by {c.by}</h3>
                {c.contents.length === 0 ? <p className="hint">Nothing in the open.{b.kind === "missile" ? " Its launchers have left to hide in the country around it." : ""}</p> : (
                  <ul className="units">
                    {c.contents.map((x) => <li key={x.name}><span className="cnt">{x.count}</span><span className="nm">{x.name}<span className="sub">{EQUIPMENT_BY_ID.get(x.equipment)?.name}</span></span></li>)}
                  </ul>
                )}
                <p className="hint">This is what was there then. Units may have come or gone since.</p>
              </>
            ) : (
              <p className="hint">Enemy base. Its position is public, but what is stationed here is unknown until your reconnaissance looks: a satellite photo, a spy plane or a drone.</p>
            )}
            {(world.damage[b.id] ?? 0) > 0 && <p className="struck-line">Struck: about {Math.round((world.damage[b.id] ?? 0) * 100)}% of its aim points hit (crew reports).</p>}
            <div className="row">
              <button className="primary" onClick={() => addStrikeTargetById(`base:${b.id}`)}>Strike this base</button>
              {!reconOpen && <button onClick={toggleRecon}>Reconnaissance…</button>}
              <button onClick={() => flyToPoint(b.lat, b.lon, 0.08)}>Zoom in</button>
            </div>
          </>
        );
      })() : (
        <>
          <table className="room">
            <tbody>
              {ROOM.filter(([k]) => b.capacity[k] > 0 || used[k] > 0).map(([k, label]) => (
                <tr key={k}>
                  <td>{label}</td>
                  <td className="n">{used[k]} / {b.capacity[k]}</td>
                  <td className="bar"><span style={{ width: `${Math.min(100, (100 * used[k]) / Math.max(1, b.capacity[k]))}%` }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="sub-h">Stationed here</h3>
          {here.length === 0 ? <p className="hint">Nothing.</p> : (
            <ul className="units">
              {here.map((u) => (
                <UnitRow key={u.id} u={u} yours={yours} moving={movingUnitId === u.id} onMove={() => startMove(u.id)}
                  busy={busyCount(world, u.id)}
                  onMission={u.cls === "aircraft" ? () => startDraft(u.id, "flight") : u.cls === "space" ? () => startPhoto(u.id) : undefined}
                  missionLabel={u.cls === "space" ? "Photo" : "Mission"}
                  onFire={(u.cls === "launcher" || u.cls === "ship") && weaponsFor(world, u.id).length > 0 ? () => startDraft(u.id, "launch") : undefined} />
              ))}
            </ul>
          )}
          {inbound.length > 0 && (
            <>
              <h3 className="sub-h">On the way here</h3>
              <ul className="units">
                {inbound.map((u) => (
                  <li key={u.id} title={u.move!.why}>
                    <span className="cnt">{u.count}</span>
                    <span className="nm">{u.name}<span className="sub">arrives in {formatDuration(u.move!.arriveS - d.timeS)} · from {d.bases[u.move!.from]?.name}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {yours && (
            <div className="row">
              {b.atSea && !b.move && <button className="primary" onClick={() => startSail(b.id)}>Sail group…</button>}
              <button onClick={() => flyToPoint(b.lat, b.lon, 0.004)}>Zoom in</button>
            </div>
          )}
          {yours && here.length > 0 && <p className="hint">Drag a unit onto a base on the map, or press Move and click the base.</p>}
          {!yours && <p className="hint">The computer controls {owner.name}.</p>}
        </>
      )}
    </div>
  );
}

function UnitRow({ u, yours, moving, onMove, busy, onMission, onFire, missionLabel }: {
  u: DUnit; yours: boolean; moving: boolean; onMove: () => void; busy: number; onMission?: (() => void) | undefined; onFire?: (() => void) | undefined; missionLabel: string;
}) {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const canMove = yours && u.cls !== "space" && !(e?.kind === "ship" && e.role === "carrier");
  return (
    <li
      draggable={canMove}
      onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", `unit:${u.id}`); ev.dataTransfer.effectAllowed = "move"; }}
      className={(canMove ? "draggable" : "") + (moving ? " moving" : "")}
      title={e?.summary}
    >
      <span className="cnt">{u.count}</span>
      <span className="nm">{u.name}<span className="sub">{e?.name}{busy ? ` · ${busy} busy` : ""}</span></span>
      <span className="acts">
        {yours && onMission && <button className="mini go" onClick={onMission} disabled={u.count < 1}>{missionLabel}</button>}
        {yours && onFire && <button className="mini go" onClick={onFire}>Fire</button>}
        {canMove && <button className="mini" onClick={onMove}>{moving ? "Pick a base" : "Move"}</button>}
      </span>
    </li>
  );
}
