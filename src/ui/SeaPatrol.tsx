import { EQUIPMENT_BY_ID, airAsw, type Equipment, type KitLine } from "../data";
import { ASW_RULES, HUNT_RULES, SEA_RULES, antiShipLeft, antiShipLoad, buoysLeft, distanceM, heightKm, isLow, missionAt, seaPatrolOf, seaPhase, shipHorizonKm, shipReachKm, suggestSeaWatch, torpedoesLeft, watchLimitH, type Contact, type Mission, type World } from "../sim";
import { Num } from "./CapabilitySheet";
import { usePanel, usePick } from "./panel";
import { intelSideOf, sidesOf } from "./store";
import { AirAswSpecs } from "./Undersea";
import { formatClock } from "./clock";

/**
 * The screen parts of a drone or aircraft that patrols the sea (the MQ-4C Triton, the P-8A Poseidon):
 * staying high or going down for a close look, when planning; what the flight is doing now; and how it
 * works, in its drawer.
 */

type SeaCraft = Extract<Equipment, { kind: "drone" }> | Extract<Equipment, { kind: "aircraft" }>;
const weaponName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;

const km = (x: number) => Math.round(x).toLocaleString("en-GB");
const feet = (x: number) => (Math.round(x * 32.808) * 100).toLocaleString("en-GB");

/** Stay high and search wide, or go down over the point and look closely. */
export function LookChoice({ equipment, task }: { equipment: string; task: string }) {
  const { draft, editDraft } = usePanel();
  const sp = seaPatrolOf(equipment);
  if (!sp || !draft || task !== "recon") return null;
  const low = !!draft.low;
  return (
    <div className="sensor-choice">
      <div className="muted">Over the point</div>
      <div className="seg small" role="radiogroup" aria-label="Over the point">
        <button role="radio" aria-checked={!low} onClick={() => editDraft({ low: false })}>Stay high</button>
        <button role="radio" aria-checked={low} onClick={() => editDraft({ low: true })}>Go down to look</button>
      </div>
      <p className="hint">{low
        ? <><b>Down at {sp.camera.lowKm.value} km, under the clouds.</b> Its camera sees more within {km(sp.camera.rangeKm.value)} km. But every kind of air defence reaches it there, its radar finds ships only out to {km(shipHorizonKm(sp.camera.lowKm.value))} km, and it burns {SEA_RULES.lowBurn} times the fuel.</>
        : <><b>Up at {Number(sp.heightKm.value.toFixed(1))} km.</b> It finds every ship within {km(sp.radar.shipKm.value)} km, above the reach of short-ranged air defence.</>}</p>
    </div>
  );
}

/** What this flight will find, in a few sentences; null for other types. */
export function seaText(m: Mission): string | null {
  const sp = seaPatrolOf(m.equipment);
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!sp || (e?.kind !== "drone" && e?.kind !== "aircraft")) return null;
  const load = m.task === "patrol" ? antiShipLoad(m.equipment) : null;
  const subs = airAsw(m.equipment);
  // Over the point it also listens for submarines; only an armed patrol has torpedoes on board.
  const under = !subs ? "" : ` It drops sonobuoys that hear submarines up to ${ASW_RULES.buoyKm} km away, less in a shallow sea${m.task === "patrol" ? `, and drops its ${Math.round(subs.torpedoes.value) * m.count} torpedoes by itself on what they find` : ". It carries no torpedoes: for that, choose Armed patrol"}.`;
  if (m.task === "patrol" && subs && !load) return `Searches ${km(sp.radar.shipKm.value)} km around it by radar.${under} It carries no missiles against ships.`;
  if (load) {
    return `Searches ${km(sp.radar.shipKm.value)} km around it by radar. When it finds enemy ships it flies closer, tells what they are, and fires its ${weaponName(load.weapon)} missiles by itself from up to ${km(load.rangeKm)} km: `
      + `${HUNT_RULES.perShip} at each warship, then it waits to see what they hit. It keeps off the enemy's coast, and leaves small boats to helicopters and fighters.${under}`;
  }
  const low = !!m.low?.some((x) => x.toS > x.fromS && x.fromS >= m.arriveS[m.targetIndex]!);
  const hears = e.listening ? ` Its receivers hear air defence radars within ${km(e.listening.rangeKm.value)} km.` : "";
  return `${low
    ? `Looks closely at everything within ${km(sp.camera.rangeKm.value)} km with its camera: hidden groups, dummies, launchers that drive.${sp.camera.laserKm ? ` Bombers get its laser fixes within ${km(sp.camera.laserKm.value)} km.` : ""} On the way there and back it searches from high up.`
    : `Finds ships at sea within ${km(sp.radar.shipKm.value)} km and tells what they are within ${km(sp.radar.classKm.value)} km, by day and night and through cloud. Sees what is on land within ${km(e.sensorRangeKm?.value ?? 0)} km.`}${hears}${low ? "" : under}`;
}

/** Enemy ships at sea that this flight has in sight now. */
function shipsInSight(w: World, m: Mission): Contact[] {
  const t = w.timeS, reach = shipReachKm(m, t) * 1000;
  if (reach <= 0) return [];
  const pos = missionAt(m, t).position;
  return Object.values(w.intel[m.side].contacts).filter((c) => c.kind === "base" && c.goneS === null && c.destroyedS === null && t - c.seenS <= SEA_RULES.trackMin * 60
    && !!w.deployment.bases[c.id.replace(/^base:/, "")]?.atSea && distanceM(c, pos) <= reach);
}

/** Rows for a flight's drawer: what it is doing, its height, what each sensor reaches now, the ships in sight and its crew. */
export function SeaPatrolRows({ m }: { m: Mission }) {
  const world = usePick((s) => s.world);
  const t = world.timeS;
  const sp = seaPatrolOf(m.equipment);
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!sp || (e?.kind !== "drone" && e?.kind !== "aircraft")) return null;
  const load = m.task === "patrol" ? antiShipLoad(m.equipment) : null;
  const shots = Object.values(world.missions).filter((x) => x.firedBy === m.id);
  const subs = airAsw(m.equipment);
  const h = heightKm(m, t);
  const flying = h !== null && h > 0 && !(m.lost && t >= m.lost.s);
  const phase = seaPhase(m, t, world);
  const seen = flying ? shipsInSight(world, m) : [];
  const next = (m.low ?? []).find((x) => x.fromS > t);
  return (
    <>
      {phase && <tr className="now"><td>Now</td><td>{phase}</td></tr>}
      {flying && <tr><td>Height</td><td>{h.toFixed(1)} km ({feet(h)} ft)</td></tr>}
      {flying && <tr><td>Radar</td><td>Finds ships within {km(shipReachKm(m, t))} km, tells what they are within {km(Math.min(shipReachKm(m, t), sp.radar.classKm.value))} km</td></tr>}
      {flying && <tr><td>Camera</td><td>{isLow(m, t) ? `Looking at everything within ${km(sp.camera.rangeKm.value)} km${sp.camera.laserKm ? `, laser out to ${km(sp.camera.laserKm.value)} km` : ""}` : next ? `Goes down to use it at ${formatClock(next.fromS)}` : "Used when it goes down for a close look"}</td></tr>}
      {flying && e.listening && <tr><td>Listens</td><td>For enemy radars within {km(e.listening.rangeKm.value)} km</td></tr>}
      {flying && <tr><td>Enemy ships in sight</td><td>{seen.length ? seen.map((c) => c.name).join(", ") : "None at sea"}</td></tr>}
      {load && <tr><td>{weaponName(load.weapon)} left</td><td>{antiShipLeft(world, m)}{!shots.some((x) => x.equipment === load.weapon) ? ". It fires by itself at warships it is tracking" : ""}</td></tr>}
      {subs && <tr><td>Sonobuoys left</td><td>{buoysLeft(m, t)} of {Math.round(subs.buoys.value * m.count)}. It drops one every five minutes over its point at sea</td></tr>}
      {subs && <tr><td>Torpedoes left</td><td>{m.task === "patrol" ? `${torpedoesLeft(world, m)}. It drops them by itself on submarines that were heard` : "None on a search. Choose Armed patrol for that"}</td></tr>}
      {shots.map((x) => <tr key={x.id}><td>Fired {formatClock(x.leaveS[0]!)}</td><td>{x.count} × {weaponName(x.equipment)} at {x.aim?.name}: {x.result ? x.result.replace(/^.*?: /, "") : "on the way"}</td></tr>)}
      <tr><td>Crew</td><td>{sp.crew ? `${sp.crew.value * m.count} people on board` : `${sp.groundCrew?.value ?? "Some"} people in a ground station, who take turns. Nobody on board`}</td></tr>
    </>
  );
}

function Kit({ rows }: { rows: readonly KitLine[] }) {
  return (
    <table className="spec-table weasel-kit">
      <tbody>{rows.map((k) => <tr key={k.name}><td><a href={k.source} target="_blank" rel="noreferrer">{k.name}</a></td><td>{k.does}</td></tr>)}</tbody>
    </table>
  );
}

/** What it searches with, how it goes down for a look, how it is built, and its size: the sections of its drawer. */
export function SeaPatrolSpecs({ e }: { e: SeaCraft }) {
  const sp = e.seaPatrol;
  if (!sp) return null;
  // A band as wide as the radar reaches to both sides, as long as it flies in that time.
  const hours = sp.maxWatchH.value;
  const areaKm2 = 2 * sp.radar.shipKm.value * e.cruiseSpeedKmh.value * hours;
  const load = antiShipLoad(e.id);
  // What it carries besides its sensors: against ships and submarines, about the crew and the airframe, and the rest.
  const arms = sp.kit.filter((k) => /buoy|torpedo|station|magnetic|harpoon/i.test(k.name));
  const about = sp.kit.filter((k) => /crew/i.test(k.name) || (sp.crew && /protection|refuel/i.test(k.name)));
  const rest = sp.kit.filter((k) => !arms.includes(k) && !about.includes(k));
  return (
    <>
      <h3 className="sub-h">Searching the sea from high up</h3>
      <table className="spec-table">
        <tbody>
          <tr><td>Works at, km</td><td><Num s={sp.heightKm} /></td></tr>
          <tr><td>Finds ships within, km</td><td><Num s={sp.radar.shipKm} /></td></tr>
          <tr><td>Tells what a ship is within, km</td><td><Num s={sp.radar.classKm} /></td></tr>
          {e.listening && <tr><td>Hears radars within, km</td><td><Num s={e.listening.rangeKm} /></td></tr>}
          <tr><td>Stays over one place up to, hours</td><td><Num s={sp.maxWatchH} /></td></tr>
          <tr><td>Sea it can search in {hours === 24 ? "a day" : `${hours} hours`}</td><td>{(areaKm2 / 1e6).toFixed(0)} million km² ({(areaKm2 / 1e6 / 3.43).toFixed(1)} million square nautical miles)</td></tr>
        </tbody>
      </table>
      <Kit rows={[sp.radar, ...(e.listening ? [e.listening] : []), ...rest.filter((k) => /AIS/.test(k.name))]} />
      <p className="hint">In the game: every five minutes its radar looks for ships at sea all around it, by day and night and through cloud. Ships it finds stay on your map and move with the real ones. Farther than {km(sp.radar.classKm.value)} km they are only "ships without an AIS signal"; nearer, it tells which ships they are. Missiles and aircraft on their way to them are sent the new place. At this height short-ranged air defence, such as Tor, cannot reach it. Hawk, S-300, Bavar-373 and 3rd Khordad can. On its way it flies round enemy countries when it can.</p>

      <h3 className="sub-h">Going down for a close look</h3>
      <table className="spec-table">
        <tbody>
          <tr><td>Goes down to, km</td><td><Num s={sp.camera.lowKm} /></td></tr>
          <tr><td>Down in, minutes</td><td><Num s={sp.descendMin} /></td></tr>
          <tr><td>Up in, minutes</td><td><Num s={sp.climbMin} /></td></tr>
          <tr><td>Camera sees, km</td><td><Num s={sp.camera.rangeKm} /></td></tr>
          {sp.camera.laserKm && <tr><td>Laser reaches, km</td><td><Num s={sp.camera.laserKm} /></td></tr>}
        </tbody>
      </table>
      <Kit rows={[sp.camera, ...rest.filter((k) => !/AIS/.test(k.name))]} />
      <p className="hint">In the game: choose "Go down to look" when you plan a flight or give it a new target. Low down it finds hidden groups {SEA_RULES.lowFind} times as often as other drones, also under cloud, and tells dummies from real launchers {Math.round(SEA_RULES.lowDummy * 100)} times in 100.{sp.camera.laserKm ? " Its laser measures where a launcher group is while it drives, so bombs still find it." : ""} But every air defence reaches it there, it sees ships only {km(shipHorizonKm(sp.camera.lowKm.value))} km away, and it burns {SEA_RULES.lowBurn} times the fuel.</p>

      {(load || airAsw(e.id)) && <>
        <h3 className="sub-h">Weapons, and hunting submarines</h3>
        <Kit rows={arms} />
        <AirAswSpecs id={e.id} />
      </>}
      {load && <>
        <p className="hint">Against ships, in the game: each one carries {load.per} {weaponName(load.weapon)} missiles, which reach {km(load.rangeKm)} km. Choose "Armed patrol" and it searches, flies after enemy ships it finds and fires by itself, {HUNT_RULES.perShip} missiles at each warship. Or choose "Attack ships" and click a group of ships you have found. The missiles come from the store of its base; cargo aircraft bring more.</p>
      </>}

      <h3 className="sub-h">Crew, size and engine{sp.crew ? "s" : ""}</h3>
      <Kit rows={about} />
      <table className="spec-table">
        <tbody>
          {sp.groundCrew && <tr><td>Crew on the ground</td><td><Num s={sp.groundCrew} /></td></tr>}
          {sp.crew && <tr><td>Crew on board</td><td><Num s={sp.crew} /></td></tr>}
          <tr><td>Wingspan, m</td><td><Num s={sp.size.wingspanM} /></td></tr>
          <tr><td>Length, m</td><td><Num s={sp.size.lengthM} /></td></tr>
          <tr><td>Height, m</td><td><Num s={sp.size.tallM} /></td></tr>
          <tr><td>Empty, kg</td><td><Num s={sp.size.emptyKg} /></td></tr>
          <tr><td>Heaviest take-off, kg</td><td><Num s={sp.size.takeoffKg} /></td></tr>
          <tr><td>{sp.crew ? "Engines" : "Engine"}</td><td>{sp.size.engine}</td></tr>
          <tr><td>{sp.crew ? "Thrust of each, kN" : "Thrust, kN"}</td><td><Num s={sp.size.thrustKn} /></td></tr>
        </tbody>
      </table>
      <p className="hint">{sp.crew
        ? `In the game it can stay over one place for up to ${watchLimitH(e.id)} hours, if the fuel allows. Its crew is on board and needs rest like other crews. It is large and slow to turn, so keep it away from air defence.`
        : `It carries no weapons. In the game its crew never needs a rest, so it can watch one place for up to ${watchLimitH(e.id)} hours.`}</p>
    </>
  );
}

/** Surveillance tab: keep drones over the sea, one after another. */
export function SeaWatchIdea() {
  const s = usePanel();
  const x = suggestSeaWatch(s.world, intelSideOf(s), sidesOf(s.setup));
  if (!x) return null;
  const name = x.name.replace(/^t/, "T");
  return (
    <>
      <h3 className="sub-h">The sea</h3>
      <ul className="units watch-ideas">
        <li>
          <button className="nm as-link" onClick={() => s.flyToPoint(x.at.lat, x.at.lon, 0.35)} title="Show on the map">{name}<span className="sub">{x.why}</span></button>
          <span className="acts"><button className="mini go" onClick={() => s.addWatch(x.at, x.name)}>Watch</button></span>
        </li>
      </ul>
      <p className="hint">"Watch another place…" works on water too: only drones and aircraft that patrol the sea go there. The nearer their base, the longer they stay, so move them close first.</p>
    </>
  );
}
