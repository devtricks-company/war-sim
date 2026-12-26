import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, isControlled } from "../data";
import { BOATS_SEEN, BOATS_UNKNOWN, ISR_RULES, SORTIE_RULES, busyCount, distanceM, isFlotilla, raidArms, raidOf, raidOfGroup, raidProblem, raidTargets, watchesOf, cellsLeft, damageSummary, isTired, roomUsed, seenShipsName, shipCells, unitsAt, weaponsFor, type DBase, type DUnit, type World } from "../sim";
import { BaseDamageBlock } from "./Damage";
import { baseSide, formatClock, formatDuration, visibleSides } from "./deployView";
import { useState } from "react";
import { equipmentIcon } from "../render";
import { RaidBlock } from "./Boats";
import { BringForces } from "./BringForces";
import { CargoPlanner, WeaponsHere } from "./CargoPanel";
import { ago, theatreBox } from "./intelView";
import { intelSideOf, useUi } from "./store";
import { opensSpec, useSpecSelected } from "./opensSpec";
import { TypeIcon } from "./TypeIcon";
import { StrikesOnTheWay } from "./CancelStrike";
import { BASE_KIND } from "./BaseDrawer";
import { WorkingOrder } from "./Repairs";
import { canHide, coverText } from "./StandingOrders";

const ROOM: [keyof ReturnType<typeof roomUsed>, string][] = [
  ["aircraft", "Aircraft"], ["launchers", "Launchers"], ["airDefence", "Air defence batteries"], ["ships", "Ships"],
];

export function BasePanel() {
  const { deployment: d, world, setup, selectedBaseId, selectBase, startMove, startSail, startSailShip, movingUnitId, sailingUnitId, flyToPoint, startDraft, startPhoto, intelView, openRecon, addWatch, startRaid, addStrikeTargetById, openBase, specBase, specId, specContact, hideLaunchers } = useUi();
  const b = selectedBaseId ? d.bases[selectedBaseId] : undefined;
  const war = useUi((s) => s.war);
  if (!b) return null;
  const owner = d.countries[b.country]!;
  // The drawer on the left already shows everything here by type, with photos.
  const everything = specBase === b.id && !specId && !specContact;
  const side = baseSide(d, setup, b);
  const known = !!side && visibleSides(setup).has(side);
  const shown = known || !b.atSea ? b.name : seenShipsName(b.name, world.intel[intelSideOf({ setup, intelView })].contacts[`base:${b.id}`]);
  const yours = isControlled(setup, owner.mapId);
  const used = roomUsed(d, b.id);
  const { here, inbound } = unitsAt(d, b.id);
  // An enemy base inside an area you already keep in sight.
  const watched = !known && watchesOf(world, intelSideOf({ setup, intelView })).some((x) => distanceM(x.at, b) < (ISR_RULES.watchKm / 2) * 1000);
  // An attack on ships: a flotilla out at sea is a group of its own until it is back in port.
  const raid = known ? raidOfGroup(world, b.id) : undefined;
  const boats = shown === BOATS_SEEN || shown === BOATS_UNKNOWN;
  // Ships of the enemy that your own boats or ships could be sent after.
  const canRaid = !known && b.atSea && raidTargets(world, intelSideOf({ setup, intelView })).some((x) => x.id === `base:${b.id}`)
    && Object.values(d.units).some((u) => u.count > 0 && isControlled(setup, u.mapId) && raidArms(u));
  const host = COUNTRY_BY_ID.get(b.hostMapId)?.name;
  const building = b.built && b.readyAtS > d.timeS;
  // Damage so far, from the strikes of the side that fights this base's owner.
  const hitBy = side === "A" ? "B" : side === "B" ? "A" : null;
  const dmg = hitBy && (world.damage[b.id] ?? 0) > 0 ? damageSummary(world, hitBy).bases.find((x) => x.baseId === b.id) : undefined;
  // A unit far from the war (at home, in Europe or the Pacific): fly the map back to the war so the player can pick a base there.
  const backToWar = () => {
    const box = theatreBox(useUi.getState());
    if (box && (b.lat < box.s || b.lat > box.n || b.lon < box.w || b.lon > box.e)) flyToPoint((box.s + box.n) / 2, (box.w + box.e) / 2, 1.15);
  };

  if (!side && !war) return <NeutralBase b={b} units={here} />;
  return (
    <div className="card base-card">
      <div className="row-between">
        <div className="big">{shown}</div>
        <button className="x" onClick={() => selectBase(null)} aria-label="Close base">×</button>
      </div>
      <div className="muted">
        {b.atSea ? "Group at sea" : BASE_KIND[b.kind]} · {owner.name}{!b.atSea && host && host !== owner.name ? `, in ${b.occupied ? "occupied " : ""}${host}` : ""}
      </div>
      {known && b.atSea && !b.built && b.readyAtS > d.timeS && <p className="status-line warn">In port or in repair: can sail in {formatDuration(b.readyAtS - d.timeS)} ({formatClock(b.readyAtS)}).</p>}
      {building && <p className="status-line warn">Being built: ready in {formatDuration(b.readyAtS - d.timeS)} ({formatClock(b.readyAtS)}).</p>}
      {known && !raid && b.move && <p className="status-line" title={b.move.why}>Sailing: arrives in {formatDuration(b.move.arriveS - d.timeS)} ({formatClock(b.move.arriveS)}).</p>}

      {!known ? (() => {
        const c = world.intel[intelSideOf({ setup, intelView })].contacts[`base:${b.id}`];
        // Where your side believes it is, never where it really is.
        const spot = c && (b.atSea || b.built) ? c : b;
        return (
          <>
            {c?.contents ? (
              <>
                <h3 className="sub-h">Seen {ago(world, c.seenS)} by {c.by}</h3>
                {c.contents.length === 0 ? <p className="hint">Nothing in the open.{b.kind === "missile" ? " Its launchers have left to hide in the country around it." : ""}</p> : (
                  <ul className="units">
                    {c.contents.map((x) => <li key={x.name}><TypeIcon eq={x.equipment} /><span className="cnt">{x.count}</span><span className="nm">{x.name}<span className="sub">{EQUIPMENT_BY_ID.get(x.equipment)?.name}</span></span></li>)}
                  </ul>
                )}
                <p className="hint">This is what was there then. Units may have come or gone since.</p>
              </>
            ) : (
              boats ? null : b.atSea ? <p className="hint">Enemy ships at sea, tracked by radar or seen from the coast. What they are is unknown until a sea patrol drone or aircraft comes near enough, or a drone, a spy plane or a satellite looks.</p>
                : <p className="hint">Enemy base. Its position is public, but what is stationed here is unknown until your reconnaissance looks: a satellite photo, a spy plane or a drone.</p>
            )}
            {boats && <p className="hint">Small and fast, on their way to attack ships. Your ships' helicopters and guns fire at them by themselves when they see them. Fighters on patrol nearby do so too.</p>}
            <WorkingOrder b={b} known={false} side={intelSideOf({ setup, intelView })} />
            <BaseDamageBlock b={dmg} dep={world.deployment} mine={false} />
            <StrikesOnTheWay target={`base:${b.id}`} />
            <div className="row">
              <button className="primary" onClick={() => addStrikeTargetById(`base:${b.id}`)}>{boats ? "Strike these boats" : b.atSea ? "Strike these ships" : "Strike this base"}</button>
              {canRaid && <button onClick={() => startRaid({ target: `base:${b.id}` })}>Send fast boats…</button>}
              {watched ? <button onClick={() => openRecon("surveillance")}>Watched: show</button> : <button onClick={() => addWatch({ lat: spot.lat, lon: spot.lon }, shown.replace(/ \(.*\)$/, ""))} title="Drones, spy planes and satellites keep the area around this base in sight">Watch this area</button>}
              <button onClick={() => flyToPoint(spot.lat, spot.lon, 0.08)}>Zoom in</button>
            </div>
          </>
        );
      })() : (
        <>
          {!everything && <button className="see-all" onClick={() => openBase(b.id)}>Photos, equipment and what it can do</button>}
          {raid && <RaidBlock r={raid} />}
          <WorkingOrder b={b} known side={side!} />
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
          {!everything && <TypeSummary units={here} />}
          <BaseDamageBlock b={dmg} dep={world.deployment} mine={yours || !!(side && side === intelSideOf({ setup, intelView }))} />
          <h3 className="sub-h">Stationed here</h3>
          {here.length === 0 ? <p className="hint">Nothing.</p> : (
            <ul className="units">
              {here.map((u) => (
                <UnitRow key={u.id} u={u} yours={yours} moving={movingUnitId === u.id} onMove={(n) => { startMove(u.id, n); backToWar(); }}
                  busy={busyCount(world, u.id)} state={unitState(world, u)}
                  onAttack={yours && raidArms(u) && !b.atSea ? { why: raidProblem(world, u), go: () => startRaid({ unit: u.id }) } : undefined}
                  sail={u.cls === "ship" && !b.move && !raid && !isFlotilla(u) ? shipSail(u, here.length > 1, b.atSea, b.readyAtS > d.timeS, sailingUnitId === u.id, () => startSailShip(u.id)) : undefined}
                  onMission={u.cls === "aircraft" ? () => startDraft(u.id, "flight") : u.cls === "space" ? () => startPhoto(u.id) : undefined}
                  missionLabel={u.cls === "space" ? "Photo" : "Mission"}
                  onFire={(u.cls === "launcher" || u.cls === "ship") && weaponsFor(world, u.id).length > 0 ? () => startDraft(u.id, "launch") : undefined}
                  cover={yours && canHide(world, u) ? { text: coverText(world, u.id), on: !!world.cover?.[u.id]?.on, toggle: () => hideLaunchers([u.id], !world.cover?.[u.id]?.on) } : undefined} />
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
              {b.atSea && !b.move && !raid && <button className="primary" disabled={b.readyAtS > d.timeS} title={b.readyAtS > d.timeS ? "Not ready to sail yet" : undefined} onClick={() => startSail(b.id)}>Sail group…</button>}
              <button onClick={() => flyToPoint(b.lat, b.lon, 0.004)}>Zoom in</button>
            </div>
          )}
          {!raid && (!b.atSea || !b.move) ? <BringForces baseId={b.id} /> : null}
          {!raid && (b.kind === "air" || b.atSea) && <WeaponsHere baseId={b.id} />}
          {!b.atSea && b.kind === "air" && (
            <div className="row cargo-row">
              <CargoPlanner baseId={b.id} mode="to" />
              {yours && <CargoPlanner baseId={b.id} mode="from" />}
            </div>
          )}
          {yours && !raid && here.length > 0 && <p className="hint">Drag a unit onto a base on the map, or set how many and press Move, then click the base.{here.some(isFlotilla) ? " Fast boats go out as a flotilla: press Attack." : ""}{here.some((u) => u.cls === "ship" && !isFlotilla(u)) ? " Every ship can also sail on its own: press its Sail button, then click the sea." : ""}</p>}
          {!yours && <p className="hint">The computer controls {owner.name}.</p>}
        </>
      )}
    </div>
  );
}

/** The Sail button of one ship: what it says and what it does, or why it cannot sail yet. */
export interface ShipSail { label: string; title: string; disabled: boolean; onClick: () => void }
export function shipSail(u: DUnit, others: boolean, atSea: boolean, notReady: boolean, active: boolean, onClick: () => void): ShipSail {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const carrier = e?.kind === "ship" && !!e.aircraft;
  return {
    label: active ? "Click the sea" : atSea && others && !carrier ? "Sail alone…" : "Sail…",
    title: notReady ? "Not ready to sail yet"
      : carrier && others ? "Sails with its aircraft. The other ships stay here; to take them along, press Sail group."
      : atSea && others ? "Leaves the group and sails on its own to a point you click at sea."
      : atSea ? "Sails to a point you click at sea." : "Leaves port and sails on its own to a point you click at sea.",
    disabled: notReady,
    onClick,
  };
}

/** What holds a unit back now: tired crews, or a ship with few missiles left. Null when nothing does. */
function unitState(w: World, u: DUnit): { text: string; why: string } | null {
  if (u.cls === "aircraft" && isTired(w, u.id)) return { text: "crews are tired", why: `They flew about once per aircraft in 24 hours, so every flight that lands now rests ${SORTIE_RULES.restH} hours.` };
  const raid = u.cls === "ship" ? raidOf(w, u.id) : undefined;
  if (raid) return { text: raid.phase === "port" ? `${raid.op}: leaves at ${formatClock(raid.departS)}` : raid.op, why: `Going for ${raid.targetName}.` };
  const resting = w.boats?.restS[u.id] ?? 0;
  if (resting > w.timeS) return { text: `ready again at ${formatClock(resting)}`, why: "Back from an attack: the crews rest, and the boats take on fuel and new missiles." };
  if (u.cls === "ship" && (w.cellsUsed?.[u.id] ?? 0) > 0) return { text: `${cellsLeft(w, u)} of ${shipCells(u)} missiles left`, why: "A ship cannot reload at sea: it takes on new missiles in a friendly port." };
  return null;
}

function UnitRow({ u, yours, moving, onMove, busy, state, onMission, onFire, onAttack, missionLabel, sail, cover }: {
  u: DUnit; yours: boolean; moving: boolean; onMove: (count?: number) => void; busy: number; state: { text: string; why: string } | null; onMission?: (() => void) | undefined; onFire?: (() => void) | undefined; missionLabel: string;
  /** Fast boats and ships with anti-ship missiles in port: send them out, or why they cannot go. */
  onAttack?: { why: string | null; go: () => void } | undefined;
  sail?: ShipSail | undefined;
  /** Launchers: hidden or not, and the button to change it. */
  cover?: { text: string; on: boolean; toggle: () => void } | undefined;
}) {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  // Out on an attack, or about to leave for one: no other orders until it is back.
  const raiding = useUi((st) => !!raidOf(st.world, u.id));
  const openSpec = useUi((st) => st.openSpec);
  const specSelected = useSpecSelected(u.equipment, u.id);
  const canMove = yours && u.cls !== "space" && !(e?.kind === "ship" && !!e.aircraft) && !raiding;
  const [n, setN] = useState(u.count);
  const count = Math.max(1, Math.min(u.count, Math.round(n) || 1));
  return (
    <li
      draggable={canMove}
      onDragStart={(ev) => { ev.dataTransfer.setData("text/plain", `unit:${u.id}`); ev.dataTransfer.effectAllowed = "move"; }}
      className={(canMove ? "draggable" : "") + (moving ? " moving" : "")}
      title={e?.summary}
    >
      <button className={`unit-icon${specSelected ? " selected" : ""}`} {...opensSpec(() => openSpec(u.equipment, u.id))} title="Show its specification" aria-label={`Specification of ${e?.name ?? u.equipment}`} dangerouslySetInnerHTML={{ __html: equipmentIcon(u.equipment) }} />
      <span className="cnt">{u.count}</span>
      <span className="nm">{u.name}<span className="sub">{e?.name}{busy ? ` · ${busy} away or resting` : ""}</span>{state && <span className="sub cover-state" title={state.why}>{state.text}</span>}{cover && <span className="sub cover-state">Now {cover.text}</span>}{e?.kind === "ship" && !!e.aircraft && <span className="sub with-group">Leads this group: its aircraft fly from it.</span>}</span>
      <span className="acts">
        {yours && onMission && <button className="mini go" onClick={onMission} disabled={u.count < 1}>{missionLabel}</button>}
        {yours && onFire && <button className="mini go" onClick={onFire}>Fire</button>}
        {onAttack && <button className="mini go" onClick={onAttack.go} disabled={!!onAttack.why} title={onAttack.why ?? "Send it out to attack enemy ships at sea"}>Attack</button>}
        {cover && <button className="mini" onClick={cover.toggle} title={cover.on ? "Bring them out: ready to fire at once after one hour, and easier to find" : "Hide them in tunnels and under nets between launches: about half as easy to find, but one hour to come out before firing"}>{cover.on ? "Bring out" : "Hide"}</button>}
        {yours && sail && <button className="mini" onClick={sail.onClick} disabled={sail.disabled} title={sail.title}>{sail.label}</button>}
        {canMove && u.count > 1 && !isFlotilla(u) && <input className="count-in" type="number" min={1} max={u.count} value={Math.min(n, u.count)} onChange={(ev) => setN(Number(ev.target.value))} title="How many to move" aria-label="How many to move" />}
        {canMove && <button className="mini" onClick={() => onMove(count < u.count ? count : undefined)}>{moving ? "Pick a base" : "Move"}</button>}
      </span>
    </li>
  );
}

/** Free play: a base of a country on no side. Nobody hides anything yet, so it shows what is stationed there at the start, and the country can be put on a side. */
function NeutralBase({ b, units }: { b: DBase; units: DUnit[] }) {
  const { deployment: d, turns, selectBase, assignCountry, flyToPoint } = useUi();
  const owner = d.countries[b.country]!;
  const host = COUNTRY_BY_ID.get(b.hostMapId)?.name;
  return (
    <div className="card base-card">
      <div className="row-between">
        <div className="big">{b.name}</div>
        <button className="x" onClick={() => selectBase(null)} aria-label="Close base">×</button>
      </div>
      <div className="muted">{b.atSea ? "Group at sea" : BASE_KIND[b.kind]} · {owner.name}{!b.atSea && host && host !== owner.name ? `, in ${b.occupied ? "occupied " : ""}${host}` : ""}</div>
      <p className="hint">{owner.name} is neutral. Put it on a side to command these forces or to fight them.</p>
      {!turns && (
        <div className="row">
          <button className="brush-A" onClick={() => assignCountry(owner.mapId, "A")}>Put on side A</button>
          <button className="brush-B" onClick={() => assignCountry(owner.mapId, "B")}>Put on side B</button>
          <button onClick={() => flyToPoint(b.lat, b.lon, 0.08)}>Zoom in</button>
        </div>
      )}
      <h3 className="sub-h">Stationed here</h3>
      {units.length === 0 ? <p className="hint">Nothing.</p> : (
        <ul className="units">
          {units.map((u) => <li key={u.id}><TypeIcon eq={u.equipment} /><span className="cnt">{u.count}</span><span className="nm">{u.name}<span className="sub">{EQUIPMENT_BY_ID.get(u.equipment)?.name}</span></span></li>)}
        </ul>
      )}
    </div>
  );
}

/** What is at a base by type: "F-15E 24 · KC-135R 70", each with its silhouette (click for the specification). */
function TypeSummary({ units }: { units: DUnit[] }) {
  const byType = new Map<string, number>();
  for (const u of units) if (u.cls !== "space") byType.set(u.equipment, (byType.get(u.equipment) ?? 0) + u.count);
  if (byType.size === 0) return null;
  const rows = [...byType].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <h3 className="sub-h">By type</h3>
      <ul className="type-summary one-col">
        {rows.map(([eq, n]) => (
          <li key={eq}>
            <TypeIcon eq={eq} />
            <span className="nm">{EQUIPMENT_BY_ID.get(eq)?.name ?? eq}</span>
            <span className="cnt">{n}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

