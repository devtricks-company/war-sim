import { EQUIPMENT_BY_ID, isControlled, sideOf } from "../data";
import { equipmentIcon } from "../render";
import { RULES, alongRoute, loadText, progress, storeOf, unitsAt, type DUnit, type UnitMove, type World } from "../sim";
import { CancelButton, RowCancelButton } from "./CancelStrike";
import { along, formatDuration, movingAs, visibleSides } from "./deployView";
import { usePanel, usePick } from "./panel";
import { useUi } from "./store";
import { formatClock } from "./clock";

/** Units on their way to another base (batteries, launchers, aircraft, ships, tanks): where they are, and a Cancel button to call them back. */

export const shortName = (name: string) => name.replace(/ \(.*\)$/, "");

/** Orders can no longer be given: the war is over, or its replay is shown. */
export function useLocked(): boolean {
  const { war } = usePanel();
  return !!war && (war.phase === "ended" || war.phase === "replay");
}

const aircraftName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
/** " by C-17A Globemaster III", for a battery that is flown. */
const flownBy = (m: UnitMove) => (m.byAir ? ` by ${aircraftName(m.byAir)}` : "");

/** What a unit on the move is doing: "Getting ready", "Waiting for aircraft", "On the way", "In the air", "Setting up", "Going back". */
export function moveStage(m: UnitMove, t: number, cls: DUnit["cls"]): string {
  const ground = cls !== "aircraft" && cls !== "ship";
  if (m.back) return t < m.reachS ? (m.byAir ? "Flying back" : "Going back") : "Getting ready again";
  // A battery packs only just before its aircraft come.
  if (m.byAir && t < m.leaveS - RULES.roadSetupH / 2 * 3600) return "Waiting for aircraft";
  return t < m.leaveS ? (ground ? "Packing up" : "Getting ready") : t < m.reachS ? (m.byAir ? "In the air" : "On the way") : "Setting up";
}

/** What a moving battery or rocket launchers carry, in words: " with 48 missiles", " with 60 GMLRS M31 and 10 ATACMS (unitary)". */
function carried(w: World, u: DUnit): string {
  const list = Object.entries(w.depots[storeOf(u.id)]?.[u.country] ?? {}).flatMap(([weapon, n]) => (n > 0 ? [{ weapon, n }] : []));
  return list.length ? ` with ${loadText(list, "missiles")}` : "";
}

/** In the panel of a base: units on their way to it, and units that left it for another base. */
export function MovesHere({ baseId }: { baseId: string }) {
  const { deployment: d } = usePanel();
  const { inbound } = unitsAt(d, baseId);
  const outbound = Object.values(d.units).filter((u) => u.move && !u.move.back && u.base === baseId && u.count > 0);
  return (
    <>
      {inbound.length > 0 && <><h3 className="sub-h">On the way here</h3><MoveList units={inbound} here={baseId} /></>}
      {outbound.length > 0 && <><h3 className="sub-h">On the way from here</h3><MoveList units={outbound} here={baseId} /></>}
    </>
  );
}

export function MoveList({ units, here }: { units: readonly DUnit[]; here: string }) {
  const { world, setup, deployment: d } = usePanel();
  const locked = useLocked();
  return (
    <ul className="units">
      {units.map((u) => {
        const m = u.move!, t = d.timeS;
        const place = m.back ? "back here" : m.to === here ? `from ${shortName(d.bases[m.from]?.name ?? "")}` : `to ${shortName(d.bases[m.to]?.name ?? "")}`;
        return (
          <li key={u.id} title={m.why}>
            <span className="cnt">{u.count}</span>
            <span className="nm">{u.name}<span className="sub">{moveStage(m, t, u.cls)} · {place}{flownBy(m)}{carried(world, u)} · ready there in {formatDuration(m.arriveS - t)} ({formatClock(m.arriveS)})</span></span>
            {!m.back && !locked && isControlled(setup, u.mapId) && <RowCancelButton order={{ unit: u.id }} />}
          </li>
        );
      })}
    </ul>
  );
}

/** In the drawer of a unit that was clicked: calling its move off. */
export function MoveLine({ u }: { u: DUnit }) {
  const { setup, deployment: d } = usePanel();
  const locked = useLocked();
  const m = u.move;
  if (!m) return null;
  return (
    <>
      {m.byAir && <CarriedBy id={m.byAir} landed={d.timeS >= m.reachS} />}
      <p className="hint">{moveStage(m, d.timeS, u.cls)}. {m.why}</p>
      {!m.back && !locked && isControlled(setup, u.mapId) && <div className="row"><CancelButton order={{ unit: u.id }} where="drawer" /></div>}
    </>
  );
}

/** The cargo aircraft that flies a battery: click it for its photo and figures. */
function CarriedBy({ id, landed }: { id: string; landed: boolean }) {
  const openSpec = usePick((s) => s.openSpec);
  return (
    <p className="carried"><span className="unit-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(id) }} /> {landed ? "Brought" : "Carried"} by <button className="link" onClick={() => openSpec(id)}>{aircraftName(id)}</button></p>
  );
}

/** A unit on the move in the Operations list. */
export function MoveRow({ u }: { u: DUnit }) {
  const { world, setup, deployment: d, specUnit, askCancel, openSpec } = usePanel();
  const flyToPoint = usePick((s) => s.flyToPoint);
  const locked = useLocked();
  const m = u.move!, t = world.timeS, mine = isControlled(setup, u.mapId);
  const to = shortName(d.bases[m.to]?.name ?? "");
  const next = t < m.leaveS ? { what: "Leaves", s: m.leaveS } : t < m.reachS ? { what: to, s: m.reachS } : { what: "Ready", s: m.arriveS };
  const show = () => {
    openSpec(u.equipment, u.id);
    const p = progress(m, t), at = m.route ? alongRoute(m.route, p).at : along(m.fromPos, m.toPos, p);
    flyToPoint(at.lat, at.lon, 0.35);
  };
  return (
    <tr className={u.id === specUnit ? "sel" : ""} onClick={show} title={m.why}>
      <td><span className={`dot side-${sideOf(setup, u.mapId)?.toLowerCase()}`} /> <span className="unit-icon ops-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(movingAs(u, t)) }} /> Move: {u.name}{!mine && !locked && <span className="ally-tag" title="An ally played by the computer ordered this">computer</span>}<span className="sub">{u.count} × {EQUIPMENT_BY_ID.get(u.equipment)?.name}{flownBy(m)}{carried(world, u)}, {m.back ? "back" : `from ${shortName(d.bases[m.from]?.name ?? "")}`} to {to}</span></td>
      <td>{moveStage(m, t, u.cls)}</td>
      <td className="ops-next"><div><span className="place">{next.what}</span><span>&nbsp;in {formatDuration(next.s - t)}</span></div></td>
      <td>in {formatDuration(m.arriveS - t)}</td>
      <td></td>
      <td className="ops-act">{mine && !locked && !m.back && <button className="mini danger" onClick={(e) => { e.stopPropagation(); askCancel({ unit: u.id }, "ops"); }} title={`Cancel the move of ${u.name}: see what happens first`}>Cancel move</button>}</td>
    </tr>
  );
}

/** Units on the move that the player may see, soonest first. Tankers that fly with aircraft are in the list as their flight. */
export function useMoves(): DUnit[] {
  const { deployment: d, setup } = usePanel();
  const seen: ReadonlySet<string> = useUi.getState().war?.phase === "replay" ? new Set(["A", "B"]) : visibleSides(setup);
  return Object.values(d.units).filter((u) => u.move && !u.move.withMission && u.count > 0 && seen.has(sideOf(setup, u.mapId) ?? "")).sort((a, b) => a.move!.arriveS - b.move!.arriveS || a.id.localeCompare(b.id));
}
