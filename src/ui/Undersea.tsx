import { EQUIPMENT_BY_ID, airAsw, isControlled, shipAsw, shipToShip, type Equipment, type KitLine } from "../data";
import { equipmentIcon } from "../render";
import {
  ASW_RULES, BOAT_RULES, SOUND_RULES, SUB_RULES, SURFACE_RULES, basePosition, cellsLeft, distanceM, doubtKm, isSubGroup, raidTargets, seaState,
  seenShipsName, shipArms, shipCells, shipsAt, snorkels, subContacts, subFireKm, subName, subStatus, subState, torpedoLoad, torpedoOf, weaponsFor,
  type DBase, type DUnit, type SubContact, type World,
} from "../sim";
import { Num } from "./CapabilitySheet";
import { formatDuration } from "./deployView";
import { ago, pointText } from "./intelView";
import { usePanel, usePick } from "./panel";
import { intelSideOf } from "./store";
import { formatClock } from "./clock";

/**
 * The screen parts of the war under and on the sea (step 14): orders for your submarines, what your side has
 * heard of the enemy's, orders for groups of warships, and how all of it works in the equipment drawers.
 */

const n0 = (x: number) => Math.round(x).toLocaleString("en-GB");
const nameOf = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
type Ship = Extract<Equipment, { kind: "ship" }>;

/** Whether the war on the screen is over, so that nothing can be ordered any more. */
const useOver = () => usePick((s) => s.war?.phase === "ended" || s.war?.phase === "replay");

// ------------------------------------------------------------------ your submarines

/** One of your side's submarines, in its drawer: what it does, what it has left, its orders and its log. */
export function SubmarineOrders({ u }: { u: DUnit }) {
  const { world, setup, deployment: d, orderSubmarine, startSailShip, startMove, startDraft, sailingUnitId, movingUnitId } = usePanel();
  const over = useOver();
  const b = d.bases[u.base];
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!b || e?.kind !== "ship" || !e.submarine) return null;
  if (u.count < 1) return <p className="status-line warn">Sunk.</p>;
  const st = subState(world, u);
  const yours = isControlled(setup, u.mapId) && !over;
  const t = world.timeS;
  const cells = shipCells(u);
  const loud = (st.loudS ?? 0) > t;
  const notReady = b.readyAtS > t;
  return (
    <div className="sub-orders">
      <div className="big-ish">{subStatus(world, u)}</div>
      <table className="spec-table">
        <tbody>
          <tr><td>Torpedoes left</td><td>{st.torpedoes} of {torpedoLoad(u)}</td></tr>
          {cells > 0 && <tr><td>Missiles left</td><td>{cellsLeft(world, u)} of {cells}</td></tr>}
          {b.atSea && <tr><td>How easy it is to hear</td><td>{snorkels(world, u, t) ? "Its snorkel is up to charge the batteries: easier to find now" : loud ? `It has fired: easier to find until ${formatClock(st.loudS!)}` : NOISE[e.submarine.noise]}</td></tr>}
        </tbody>
      </table>
      {notReady && <p className="hint">In port or in repair: can sail in {formatDuration(b.readyAtS - t)}.</p>}
      {yours && !u.move && (
        <>
          <div className="row spec-orders">
            <button className="primary" onClick={() => startSailShip(u.id)} disabled={notReady} title="Then click a point at sea: it goes there slowly and waits">{sailingUnitId === u.id ? "Click the sea" : "Sail to…"}</button>
            {b.atSea && b.move && <button onClick={() => orderSubmarine({ unit: u.id, act: "stop" })} title="This place becomes its station">Stop here</button>}
            {b.atSea && st.phase !== "home" && <button onClick={() => orderSubmarine({ unit: u.id, act: "home" })} title="To the nearest port, for new torpedoes">Go home</button>}
            {!b.atSea && <button onClick={() => startMove(u.id)} title="Then click a port on the map">{movingUnitId === u.id ? "Click a port" : "Move to another port…"}</button>}
            {weaponsFor(world, u.id).length > 0 && <button onClick={() => startDraft(u.id, "launch")} title="Missiles against a target on land">Fire missiles…</button>}
          </div>
          {b.atSea && (
            <>
              <div className="seg small" role="radiogroup" aria-label="What it does with enemy ships">
                <button role="radio" aria-checked={st.mode === "attack"} onClick={() => { if (st.mode !== "attack") orderSubmarine({ unit: u.id, act: "attack" }); }}>Attack ships</button>
                <button role="radio" aria-checked={st.mode === "hold"} onClick={() => { if (st.mode !== "hold") orderSubmarine({ unit: u.id, act: "hold" }); }}>Only listen</button>
              </div>
              <p className="hint">{st.mode === "attack"
                ? `It goes after enemy warships within ${SUB_RULES.chaseKm} km of its station by itself, creeps to about ${n0(subFireKm(u))} km, fires ${SUB_RULES.salvo} torpedoes and gets away.`
                : "It stays quiet, tells you which ships it hears, and does not attack."}</p>
            </>
          )}
        </>
      )}
      {!isControlled(setup, u.mapId) && !over && <p className="hint">The computer commands it.</p>}
      {st.log.length > 0 && <ul className="raid-log">{[...st.log].reverse().slice(0, 8).map((x, i) => <li key={i}><span className="when">{formatClock(x.s)}</span> {x.text}</li>)}</ul>}
    </div>
  );
}

const NOISE: Record<NonNullable<Ship["submarine"]>["noise"], string> = { "very-quiet": "Very hard to hear", quiet: "Hard to hear", noisy: "Easier to hear than most" };

// ------------------------------------------------------------------ enemy submarines

/** Something under water that your side has heard: what is known of it, and the button to send an aircraft. */
export function SubMarkDrawer({ c }: { c: SubContact }) {
  const { world, closeSpec, flyToPoint, sendSubHunter } = usePanel();
  const over = useOver();
  const t = world.timeS;
  const gone = c.goneS !== null || c.sunkS !== null;
  const coming = Object.values(world.missions).filter((m) => m.aim?.targetId === c.id).sort((a, b) => b.orderedS - a.orderedS);
  return (
    <aside className="spec-drawer" role="dialog" aria-label={subName(c)}>
      <div className="spec-drawer-head">
        <div className="spec-head">
          <span className="spec-icon" dangerouslySetInnerHTML={{ __html: equipmentIcon("__submarine") }} />
          <div>
            <div className="big">{subName(c)}</div>
            <div className="muted"><span className="enemy-tag">Enemy</span> Under water, type not known</div>
          </div>
        </div>
        <button className="x" onClick={closeSpec} aria-label="Close">×</button>
      </div>
      <div className="spec-drawer-body" key={c.id}>
        <div className="spec-block enemy">
          <h3 className="sub-h">What your side knows</h3>
          {c.sunkS !== null ? <div className="big-ish">Sunk at {formatClock(c.sunkS)}</div>
            : c.goneS !== null ? <div className="big-ish">Lost: nobody has heard it for {ASW_RULES.dropH} hours</div>
            : <div className="big-ish">Within {n0(doubtKm(c, t))} km of the mark</div>}
          <table className="spec-table">
            <tbody>
              <tr><td>Last heard</td><td>{ago(world, c.seenS)}, {formatClock(c.seenS)}</td></tr>
              <tr><td>By</td><td>{c.by}</td></tr>
              <tr><td>Place</td><td>{pointText(c)}, to within {n0(c.errorKm)} km then</td></tr>
              <tr><td>First heard</td><td>{formatClock(c.firstS)}</td></tr>
            </tbody>
          </table>
          {!gone && <p className="hint">The circle on the map shows where it can be. It grows by {ASW_RULES.growKmh} km every hour that nobody hears it, and after {ASW_RULES.dropH} hours the mark goes.</p>}
          {coming.length > 0 && <ul className="raid-log">{coming.map((m) => <li key={m.id}><span className="when">{formatClock(m.orderedS)}</span> {m.name}{m.result ? `: ${m.result.replace(/^.*?: /, "")}` : ": on the way"}</li>)}</ul>}
          {!over && !gone && (
            <div className="row">
              <button className="primary" onClick={() => sendSubHunter(c.id)} title="The nearest aircraft of yours that drops sonobuoys and torpedoes">Send a patrol aircraft</button>
              <button onClick={() => flyToPoint(c.lat, c.lon, 0.12)}>Zoom in</button>
            </div>
          )}
        </div>
        <p className="hint">Armed patrols, helicopters of warships, warships and your own submarines that are near drop torpedoes on it by themselves, as soon as it is placed to within {ASW_RULES.dropErrorKm} km. An armed patrol within {ASW_RULES.goKm} km goes there on its own. Strikes with bombs or missiles cannot hit it.</p>
      </div>
    </aside>
  );
}

/** "Under water": the submarines your side hears now, for Find targets. */
export function SubMarksList() {
  const { world, setup, intelView, openContact, flyToPoint, specContact } = usePanel();
  const side = intelSideOf({ setup, intelView });
  const all = Object.values(seaState(world).contacts[side]);
  if (all.length === 0) return null;
  const now = subContacts(world, side);
  const sunk = all.filter((c) => c.sunkS !== null).length;
  return (
    <>
      <h3 className="sub-h">Under water: {now.length} mark{now.length === 1 ? "" : "s"}{sunk ? `, ${sunk} submarine${sunk === 1 ? "" : "s"} sunk` : ""}</h3>
      {now.length === 0 ? <p className="hint">Nobody hears an enemy submarine now.</p> : (
        <ul className="intel-list">
          {now.map((c) => (
            <li key={c.id} className={c.id === specContact ? "sel" : ""} onClick={() => { openContact(c.id); flyToPoint(c.lat, c.lon, 0.12); }}>
              <span className="unit-icon enemy plain" dangerouslySetInnerHTML={{ __html: equipmentIcon("__submarine") }} />
              <span className="nm">{subName(c)}<span className="sub">heard {ago(world, c.seenS)} by {c.by} · within {n0(doubtKm(c, world.timeS))} km</span></span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ------------------------------------------------------------------ groups of warships

/** What a group's missiles against ships are: "20 × Harpoon, 124 km". Null when no ship in it has any. */
export function groupArms(w: World, baseId: string): { text: string; left: number; reachKm: number } | null {
  const by = new Map<string, { name: string; left: number; km: number }>();
  for (const u of shipsAt(w.deployment, baseId)) {
    const a = shipArms(w, u);
    if (!a) continue;
    const x = by.get(a.weapon) ?? { name: a.name, left: 0, km: a.rangeKm };
    x.left += a.left;
    by.set(a.weapon, x);
  }
  if (!by.size) return null;
  const rows = [...by.values()].sort((a, b) => b.left - a.left);
  return { text: rows.map((x) => `${x.left} × ${x.name}, ${n0(x.km)} km`).join("; "), left: rows.reduce((n, x) => n + x.left, 0), reachKm: Math.max(0, ...rows.filter((x) => x.left > 0).map((x) => x.km)) };
}

/** Orders for one of your groups of warships at sea: stop, hold fire, and go after enemy ships. */
export function GroupOrders({ b, yours }: { b: DBase; yours: boolean }) {
  const { world, setup, intelView, orderGroup } = usePanel();
  const over = useOver();
  if (!b.atSea || isSubGroup(world.deployment, b.id)) return null;
  const st = seaState(world), chase = st.chases[b.id], held = !!st.holdFire[b.id];
  const arms = groupArms(world, b.id);
  const side = intelSideOf({ setup, intelView });
  const at = basePosition(b, world.timeS);
  const targets = arms && arms.left > 0 ? raidTargets(world, side).map((c) => ({ c, km: distanceM(at, c) / 1000 })).sort((x, y) => x.km - y.km) : [];
  return (
    <>
      <h3 className="sub-h">Against ships</h3>
      <p className="status-line">{arms ? <>Missiles left: {arms.text}.</> : "These ships carry no missiles against ships."}{chase ? <> <b>Going after {chase.name}.</b></> : null}</p>
      {yours && !over && (
        <>
          <div className="row">
            {b.move && <button onClick={() => orderGroup({ base: b.id, act: "stop" })}>Stop here</button>}
            {arms && <button aria-pressed={held} onClick={() => orderGroup({ base: b.id, act: held ? "fire" : "hold" })} title={held ? "They fire again at enemy warships within reach" : "They do not fire at ships by themselves"}>{held ? "Allow fire" : "Hold fire"}</button>}
          </div>
          {arms && <p className="hint">{held ? "Told to hold their fire: they attack no ships by themselves." : `They fire by themselves at enemy warships that your side is tracking within reach, about ${SURFACE_RULES.perShip} missiles at each ship.`}</p>}
          {targets.length > 0 && (
            <ul className="units">
              {targets.slice(0, 5).map(({ c, km }) => (
                <li key={c.id}>
                  <span className="nm">{seenShipsName(world.deployment.bases[c.id.slice(5)]?.name ?? c.name, c)}<span className="sub">{n0(km)} km away · seen {ago(world, c.seenS)}</span></span>
                  <span className="acts"><button className="mini go" disabled={chase?.target === c.id} onClick={() => orderGroup({ base: b.id, act: "chase", target: c.id })} title="Sails until its missiles reach them, and fires">{chase?.target === c.id ? "On the way" : "Go after"}</button></span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** On an enemy group at sea: your own groups that could go after it, nearest first. */
export function SendShips({ target }: { target: string }) {
  const { world, setup, intelView, orderGroup } = usePanel();
  const over = useOver();
  const c = world.intel[intelSideOf({ setup, intelView })].contacts[target];
  if (over || !c) return null;
  const st = seaState(world);
  const groups = Object.values(world.deployment.bases)
    .filter((b) => b.atSea && isControlled(setup, world.deployment.countries[b.country]?.mapId ?? "") && !isSubGroup(world.deployment, b.id))
    .flatMap((b) => { const a = groupArms(world, b.id); return a && a.left > 0 ? [{ b, a, km: distanceM(basePosition(b, world.timeS), c) / 1000 }] : []; })
    .sort((x, y) => x.km - y.km || x.b.id.localeCompare(y.b.id)).slice(0, 4);
  if (!groups.length) return null;
  return (
    <>
      <h3 className="sub-h">Send warships after them</h3>
      <ul className="units">
        {groups.map(({ b, a, km }) => (
          <li key={b.id}>
            <span className="nm">{b.name}<span className="sub">{n0(km)} km away · {a.text}</span></span>
            <span className="acts"><button className="mini go" disabled={st.chases[b.id]?.target === target} onClick={() => orderGroup({ base: b.id, act: "chase", target })}>{st.chases[b.id]?.target === target ? "On the way" : "Send"}</button></span>
          </li>
        ))}
      </ul>
    </>
  );
}

// ------------------------------------------------------------------ how it works, in the equipment drawers

function Kit({ rows }: { rows: readonly KitLine[] }) {
  return (
    <table className="spec-table weasel-kit">
      <tbody>{rows.map((k) => <tr key={k.name}><td>{k.source ? <a href={k.source} target="_blank" rel="noreferrer">{k.name}</a> : k.name}</td><td>{k.does}</td></tr>)}</tbody>
    </table>
  );
}

const POWER: Record<NonNullable<Ship["submarine"]>["power"], string> = {
  nuclear: "Nuclear reactor: never has to come up for air", aip: "Diesel, batteries and an engine that needs no air", diesel: "Diesel engines and batteries",
};

/** How a submarine moves, hides and fights. */
export function SubmarineSpecs({ e }: { e: Ship }) {
  const s = e.submarine;
  if (!s) return null;
  const t = torpedoOf(s.torpedo)!;
  const every = SUB_RULES.snorkel[s.power];
  const fireKm = Math.min(SUB_RULES.fireKm, t.rangeKm.value * SUB_RULES.fireShare);
  return (
    <>
      <h3 className="sub-h">Under water</h3>
      <table className="spec-table">
        <tbody>
          <tr><td>Driven by</td><td>{POWER[s.power]}</td></tr>
          <tr><td>Noise</td><td>{NOISE[s.noise]} (game value). {s.noiseWhy}</td></tr>
          <tr><td>Quiet speed, knots</td><td><Num s={s.quietKn} /></td></tr>
          <tr><td>Torpedoes</td><td><Num s={s.torpedoes} /> × {t.name}</td></tr>
          <tr><td>Torpedo tubes</td><td><Num s={s.tubes} /></td></tr>
          <tr><td>Torpedo range, km</td><td><Num s={t.rangeKm} /></td></tr>
          <tr><td>Depth, m</td><td><Num s={s.depthM} /></td></tr>
          <tr><td>Days at sea</td><td><Num s={s.enduranceDays} /></td></tr>
          <tr><td>Crew</td><td><Num s={s.crew} /></td></tr>
          <tr><td>Length, m</td><td><Num s={s.lengthM} /></td></tr>
          <tr><td>Weight under water, tonnes</td><td><Num s={s.weightT} /></td></tr>
        </tbody>
      </table>
      <Kit rows={s.kit} />
      <p className="hint">In the game: it sails alone at its quiet speed. No radar, satellite or camera sees it under water. Its sonar hears ships up to {SUB_RULES.hearKm} km away in deep water and {n0(SUB_RULES.hearKm * SOUND_RULES.shallow)} km in a shallow sea, and tells what they are within {SUB_RULES.nameKm} km. With orders to attack it creeps to about {n0(fireKm)} km of a ship and fires {SUB_RULES.salvo} torpedoes. No air defence stops a torpedo: it hits {n0(SUB_RULES.hit * 100)} times in 100, or {n0(SUB_RULES.hitEasy * 100)} times in 100 a ship without sonar, and one hit counts as {SUB_RULES.hitCounts} missiles. Then it gets away for {SUB_RULES.evadeH} hours.{every ? ` It raises its snorkel about ${every.everyH === 24 ? "once a day" : `every ${every.everyH / 24} days`} for ${every.forH} hours, and is easier to find then.` : ""} A load of torpedoes takes {SUB_RULES.reloadH} hours in port.</p>
    </>
  );
}

/** What a warship has against submarines, and its missiles against ships when they stand on deck. */
export function ShipSeaSpecs({ e }: { e: Ship }) {
  const a = shipAsw(e.id), m = e.antiShip ? undefined : shipToShip(e.id);
  const missile = m ? EQUIPMENT_BY_ID.get(m.weapon) : undefined;
  return (
    <>
      {m && missile?.kind === "missile" && (
        <>
          <h3 className="sub-h">Attacking ships</h3>
          <table className="spec-table">
            <tbody>
              <tr><td>Launchers on deck</td><td><Num s={m.perShip} /> × {missile.name}</td></tr>
              <tr><td>Range, km</td><td><Num s={missile.rangeKm} /></td></tr>
            </tbody>
          </table>
          <p className="hint">In the game: a group at sea fires them by itself at enemy warships that your side is tracking within reach, about {SURFACE_RULES.perShip} at each ship. They are not taken from its missile cells, and take {SURFACE_RULES.deckReloadH} hours in port to fill again.</p>
        </>
      )}
      {a && (
        <>
          <h3 className="sub-h">Against submarines</h3>
          <table className="spec-table">
            <tbody>
              <tr><td>Listens with</td><td><a href={a.source} target="_blank" rel="noreferrer">{a.sonar.name}</a></td></tr>
              {a.helicopters && a.helicopters.count.value > 0 && <tr><td>Helicopters</td><td><Num s={a.helicopters.count} /> × {a.helicopters.name}</td></tr>}
              {a.torpedo && <tr><td>Torpedo</td><td>{nameOf(a.torpedo)}{a.tubes ? ", also from tubes on the ship" : ", from its helicopters"}</td></tr>}
            </tbody>
          </table>
          <p className="hint">In the game: {a.sonar.kind === "none" ? "" : "at sea it listens all the time. "}{a.sonar.kind === "none" ? "It has no sonar of its own." : a.sonar.kind === "towed" ? `Its towed sonar can hear a submarine up to ${ASW_RULES.towedKm} km away, the one in the bow ${ASW_RULES.hullKm} km.` : `Its own sonar hears no farther than ${ASW_RULES.hullKm} km.`}{a.helicopters ? ` Its helicopters search with a sonar on a cable up to ${ASW_RULES.dipKm} km away, fly to a submarine that somebody has heard, and drop a torpedo.` : ""} In a shallow sea sonar reaches half as far, and helicopters find less. A torpedo hits {n0(ASW_RULES.hitLight * 100)} times in 100, and one hit sinks the submarine.</p>
        </>
      )}
    </>
  );
}

/** What a sea patrol aircraft carries against submarines, and how it hunts them. */
export function AirAswSpecs({ id }: { id: string }) {
  const a = airAsw(id);
  if (!a) return null;
  return (
    <>
      <table className="spec-table">
        <tbody>
          <tr><td>Sonobuoys on board</td><td><Num s={a.buoys} /></td></tr>
          <tr><td>Torpedoes on an armed patrol</td><td><Num s={a.torpedoes} /> × {nameOf(a.torpedo)}</td></tr>
        </tbody>
      </table>
      <p className="hint">Against submarines, in the game: over its point at sea it drops a sonobuoy every five minutes. They hear a submarine up to {ASW_RULES.buoyKm} km away in deep water, and half as far in a shallow sea. The chance depends on how quiet the submarine is, so it takes hours. What they hear goes on your map as a mark with a circle of doubt. On an armed patrol it then drops {ASW_RULES.perAircraft} torpedoes by itself, and each hits {n0(ASW_RULES.hitLight * 100)} times in 100. An armed patrol within {ASW_RULES.goKm} km of a mark flies there on its own. On a plain search it carries no torpedoes.</p>
    </>
  );
}

/** A torpedo in its drawer: what it does in the game. */
export function TorpedoSpecs({ e }: { e: Extract<Equipment, { kind: "torpedo" }> }) {
  return (
    <p className="hint">In the game: {e.size === "heavy"
      ? `submarines fire it at warships from up to ${SUB_RULES.fireKm} km, and at other submarines, which it hits ${n0(ASW_RULES.hitHeavy * 100)} times in 100. A ship that has moved more than ${SOUND_RULES.seekKm} km by the time it arrives is missed.`
      : `aircraft, helicopters and warships drop it near a submarine that was heard. It searches in circles and hits ${n0(ASW_RULES.hitLight * 100)} times in 100. After an attack the water is full of noise, and nobody hears the submarine for ${ASW_RULES.deafMin} minutes.`} Radar does not see it and air defence cannot stop it.</p>
  );
}

/** A helicopter of a warship that is away hunting: when it is back. */
export function subHelicopterLine(w: World, u: DUnit): string | null {
  const a = shipAsw(u.equipment);
  if (!a?.helicopters || a.helicopters.count.value < 1) return null;
  const back = w.boats?.helicoptersS[u.id] ?? 0;
  return back > w.timeS ? `Its ${a.helicopters.name} hunts now and is ready again at ${formatClock(back)}` : `${a.helicopters.name} ready, about ${BOAT_RULES.helicopterCycleH} hours between two attacks`;
}
