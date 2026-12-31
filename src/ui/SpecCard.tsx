import { useEffect } from "react";
import { COUNTRY_BY_ID, EQUIPMENT, EQUIPMENT_BY_ID, forcesOf, regionOf, ISO3_TO_NUMERIC, PHOTOS, isControlled, loadsFor, type CheckedForces, type Equipment, type Sourced, type WarSetup } from "../data";
import { strikeLeft, strikeLoad, DECOY_RULES, EW_RULES, MISSION_RULES, WEASEL_RULES, airPicture, carriesAircraft, gameChanceNote, harmsLeft, isCap, isFlotilla, isSubmarine, isTorpedo, missionAt, raidOf, retargetable, seaState, storeOf, unitsAt, type Contact, type DUnit, type Mission } from "../sim";
import { shipSail } from "./BasePanel";
import { formatDuration } from "./deployView";
import { equipmentIcon } from "../render";
import { Num } from "./CapabilitySheet";
import { ContactFacts } from "./Recon";
import { knownType } from "./intelView";
import { shownSides } from "./missionView";
import { usePanel } from "./panel";
import { intelSideOf, ownTarget, sidesOf } from "./store";
import { MissionCancel } from "./CancelStrike";
import { MoveLine } from "./Moves";
import { photoFromBase } from "./baseView";
import { PhotoCredit } from "./PhotoCredit";
import { HighFlightRows, HighFlightSpecs } from "./HighFlight";
import { AttackShips, HelicopterLine, RaidBlock, ShipSpecs } from "./Boats";
import { PatrolRows } from "./AirPatrols";
import { SeaPatrolRows, SeaPatrolSpecs } from "./SeaPatrol";
import { ShipSeaSpecs, SubMarkDrawer, SubmarineOrders, SubmarineSpecs, TorpedoSpecs, subHelicopterLine } from "./Undersea";
import { formatClock } from "./clock";

/**
 * Orders for one of your ships, right in its drawer: sail it on its own, sail its whole group, or
 * send it to join another group or a port.
 */
function ShipOrders({ u }: { u: DUnit }) {
  const { deployment: d, world, setup, startSailShip, startSail, startMove, sailingUnitId, sailingBaseId, movingUnitId } = usePanel();
  if (isSubmarine(u)) return <SubmarineOrders u={u} />;
  if (u.cls !== "ship" || u.move || !isControlled(setup, u.mapId)) return null;
  const b = d.bases[u.base];
  if (!b) return null;
  const raid = raidOf(world, u.id);
  if (raid) return <RaidBlock r={raid} />;
  if (isFlotilla(u)) {
    return (
      <div className="row spec-orders">
        <AttackShips u={u} />
        <button onClick={() => startMove(u.id)} title="Then click a port on the map">{movingUnitId === u.id ? "Click a port" : "Move to another port…"}</button>
      </div>
    );
  }
  if (b.move) return <p className="hint">Sailing with {b.name}: arrives {formatClock(b.move.arriveS)}.</p>;
  const here = unitsAt(d, b.id).here;
  const others = here.length > 1;
  const notReady = b.atSea && b.readyAtS > d.timeS;
  const sail = shipSail(u, others, b.atSea, notReady, sailingUnitId === u.id, () => startSailShip(u.id));
  const ships = here.filter((x) => x.cls === "ship").length;
  return (
    <>
      {b.atSea && <p className="hint">{ships > 1 ? `In a group of ${ships} ships.` : "Sailing on its own."}{notReady ? ` In port or in repair: can sail in ${formatDuration(b.readyAtS - d.timeS)}.` : ""}</p>}
      <div className="row spec-orders">
        <button className="primary" onClick={sail.onClick} disabled={sail.disabled} title={sail.title}>{sail.label}</button>
        {b.atSea && others && <button onClick={() => startSail(b.id)} disabled={notReady}>{sailingBaseId === b.id ? "Click the sea" : "Sail whole group…"}</button>}
        {!carriesAircraft(u) && <button onClick={() => startMove(u.id)} title="Then click a group at sea or a port on the map">{movingUnitId === u.id ? "Click a group or port" : "Join a group or port…"}</button>}
        {!b.atSea && <AttackShips u={u} />}
      </div>
    </>
  );
}

/** Labels for the catalogue's fields, in the order they are shown. Fields not listed are not shown. */
const FIELDS: [string, string][] = [
  ["role", "Role"], ["layer", "Defence layer"], ["platform", "Based on"], ["threat", "Threat class"], ["launch", "Launched from"],
  ["target", "Hits"], ["signature", "Radar signature"], ["carrier", "Flies from ships"],
  ["maxSpeedKmh", "Top speed, km/h"], ["cruiseSpeedKmh", "Cruise speed, km/h"], ["speedKmh", "Speed near target, km/h"],
  ["maxSpeedKn", "Top speed, knots"], ["speedKn", "Speed, knots"], ["size", "Size"], ["combatRadiusKm", "Combat radius, km"], ["ferryRangeKm", "Longest flight on its own fuel, km"], ["rangeKm", "Range, km"],
  ["enduranceH", "Endurance, hours"], ["airRefuel", "Refuels in the air"], ["fuelOffloadKg", "Fuel it can give, kg"], ["payloadKg", "Cargo it carries, kg"],
  ["sensorRangeKm", "Sees out to, km"], ["movingTargetRadar", "Follows moving vehicles"], ["radarRangeKm", "Radar range, km"], ["maxAltitudeKm", "Highest intercept, km"],
  ["gunMm", "Main gun, mm"], ["weightT", "Weight, t"], ["roadKmh", "Speed on roads, km/h"], ["roadRangeKm", "Drives on one tank, km"], ["lengthM", "Length, m"], ["pods", "Missile pods"], ["crew", "Crew"], ["class", "Class in the game"], ["classWhy", "Why that class"],
  ["warheadKg", "Warhead, kg"], ["weightKg", "Weight, kg"], ["cepM", "Accuracy (half land within), m"], ["guidance", "Guidance"],
  ["jammable", "Can be jammed"], ["manoeuvring", "Manoeuvres to dodge"], ["inFlightUpdate", "New target in flight"],
  ["launchersPerBattery", "Launchers per battery"], ["interceptorsPerLauncher", "Interceptors per launcher"],
  ["reloadMin", "Reload, minutes"], ["interceptorCostUsd", "Cost per interceptor, US$"],
  ["missileCells", "Missile cells or launchers"], ["aircraft", "Aircraft on board"],
  ["sensor", "Sensor"], ["resolutionM", "Sees detail down to, m"], ["revisitH", "Passes over the same place every, hours"],
  ["blockedByCloud", "Blind in cloud and at night"], ["launchFixKm", "Places a missile launch within, km"],
];

const KIND: Record<Equipment["kind"], string> = {
  aircraft: "Aircraft", drone: "Drone", missile: "Missile or bomb", launcher: "Rocket launcher", torpedo: "Torpedo", "air-defence": "Air defence system", ship: "Ship", satellite: "Satellite", "warning-satellite": "Missile-warning satellite", radar: "Radar", ground: "Ground forces",
};

const isSourced = (v: unknown): v is Sourced => typeof v === "object" && v !== null && "value" in v && "source" in v;
const words = (s: string) => s.replace(/-/g, " ");

function Value({ v }: { v: unknown }) {
  if (isSourced(v)) return <Num s={v} />;
  if (typeof v === "boolean") return <>{v ? "Yes" : "No"}</>;
  if (typeof v === "string") return <>{words(v)}</>;
  if (typeof v === "object" && v !== null && "how" in v && "source" in v) {
    const x = v as { how: string; source: string };
    return <a href={x.source} target="_blank" rel="noreferrer">{x.how}</a>;
  }
  return null;
}

/**
 * The specification drawer: opens on the left when an equipment silhouette is clicked (a unit at a
 * base, a unit on the move, or a flight or missile on the map or in Operations). A photo of the
 * real equipment with its credit, what this unit or mission is doing, the published figures, and
 * the sources. Enemy equipment opens it too, with only what your side knows about it.
 */
export function SpecCard() {
  const { specId, specUnit, specMission, specContact, specBase, closeSpec, backToBase, deployment, world, setup, intelView, war, model3d, open3dModel, close3dModel } = usePanel();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeSpec(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeSpec]);
  // An enemy group: its type comes from what is known now, so the drawer fills in by itself once a sensor identifies it.
  const mark = specContact?.startsWith("sub:") ? seaState(world).contacts[intelSideOf({ setup, intelView })][specContact] : undefined;
  if (mark) return <SubMarkDrawer c={mark} />;
  const contact = specContact ? world.intel[intelSideOf({ setup, intelView })].contacts[specContact] : undefined;
  const type = contact ? knownType(contact) : specId;
  const e = type ? EQUIPMENT_BY_ID.get(type) : undefined;
  if (contact && !e) return <UnknownContact c={contact} />;
  if (!e) return null;
  const rec = e as unknown as Record<string, unknown>;
  const unit = specUnit ? deployment.units[specUnit] : undefined;
  const mission = specMission ? world.missions[specMission] : undefined;
  const origin = COUNTRY_BY_ID.get(ISO3_TO_NUMERIC[e.origin] ?? "")?.name ?? e.origin;
  const loads = loadsFor(e.id);
  const defences = "airDefence" in e ? e.airDefence : [];
  const photo = PHOTOS[e.id];
  const users = operators(e.id, forcesOf(world));
  const enemyTrack = !!mission && !shownSides({ setup, war }).has(mission.side);
  // Opened from a base: the way back to it, and this type photographed there (or in that country's service).
  const antiSub = unit && !mission && deployment.bases[unit.base]?.atSea ? subHelicopterLine(world, unit) : null;
  const fromBase = specBase && !mission && !contact ? deployment.bases[specBase] : undefined;
  const there = fromBase ? photoFromBase(world, fromBase.id, e.id, specUnit) : null;
  return (
    <aside className="spec-drawer" role="dialog" aria-label={`${e.name} specification`}>
      {fromBase && <button className="back-to-base" onClick={backToBase}>‹ {fromBase.atSea ? "Whole group" : "Everything at"} {fromBase.atSea ? "" : fromBase.name}</button>}
      <div className="spec-drawer-head">
        <div className="spec-head">
          <span className="spec-icon" dangerouslySetInnerHTML={{ __html: equipmentIcon(e.id) }} />
          <div>
            <div className="big">{e.name}</div>
            <div className="muted">{contact || enemyTrack ? <span className="enemy-tag">Enemy</span> : null}{" "}{KIND[e.kind]} · made in {origin}</div>
          </div>
        </div>
        <button className="x" onClick={closeSpec} aria-label="Close">×</button>
      </div>
      <div className="spec-drawer-body" key={specContact ?? specMission ?? specUnit ?? e.id}>
        <button className={model3d ? "model-btn on" : "model-btn"} aria-pressed={model3d} onClick={model3d ? close3dModel : open3dModel} title={model3d ? "Back to the map" : "Turn it around, come closer and see its weapons"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 20 7.2v9.6l-8 4.4-8-4.4V7.2zM4.3 7.4 12 11.7l7.7-4.3M12 11.7v9.2" /></svg>
          {model3d ? "Close the 3D view" : "View in 3D"}
        </button>
        {photo ? (
          <figure className="spec-photo">
            <img src={photo.file} alt={e.name} loading="lazy" />
            <figcaption><PhotoCredit p={photo} /></figcaption>
          </figure>
        ) : (
          <div className="spec-photo none"><span dangerouslySetInnerHTML={{ __html: equipmentIcon(e.id) }} /><span className="hint">No photo yet</span></div>
        )}
        {there && (
          <figure className="spec-photo">
            <img src={there.photo.file} alt={there.caption ?? e.name} loading="lazy" />
            <figcaption><span className="cap">{there.caption}</span><PhotoCredit p={there.photo} /></figcaption>
          </figure>
        )}
        {contact && <ContactBlock c={contact} />}
        {mission && (enemyTrack ? <TrackBlock m={mission} /> : <MissionBlock m={mission} />)}
        {unit && !mission && (
          <div className="spec-block">
            <h3 className="sub-h">This unit</h3>
            <p>{unit.name}: {unit.count} at {deployment.bases[unit.move?.to ?? unit.base]?.name === unit.name ? "sea" : deployment.bases[unit.move?.to ?? unit.base]?.name}{unit.move ? ` (on the way${unit.move.back ? " back" : ""}, ready there ${formatClock(unit.move.arriveS)})` : ""}.</p>
            <MoveLine u={unit} />
            <HelicopterLine u={unit} />
            {antiSub && <p>Against submarines: {antiSub}.</p>}
            <ShipOrders u={unit} />
          </div>
        )}
        <p>{e.summary}</p>
        <h3 className="sub-h">Specifications</h3>
        <table className="spec-table">
          <tbody>
            {FIELDS.filter(([k]) => rec[k] !== undefined && !(k === "target" && e.kind === "missile" && e.decoy)).map(([k, label]) => (
              <tr key={k}><td>{label}</td><td><Value v={rec[k]} /></td></tr>
            ))}
          </tbody>
        </table>
        {e.kind === "missile" && e.decoy && (
          <>
            <h3 className="sub-h">Decoy</h3>
            <table className="spec-table decoy-table">
              <tbody>
                <tr><td>Enemy radar sees it as</td><td>A fighter aircraft</td></tr>
                <tr><td>Flies after release, minutes</td><td><Num s={e.decoy.enduranceMin} /></td></tr>
                <tr><td>Released in the game</td><td>{DECOY_RULES.releaseKm} km short of the target (game value)</td></tr>
                <tr><td>What it does in the game</td><td>Reaches the target just before the attack and circles over it. Air defence fires at it, using shots and engagements meant for your weapons. A battery that tracks it has {Math.round(DECOY_RULES.vsAircraft * 100)}% of its chance against your aircraft, and switches its radar on, so Wild Weasels and Growlers can fire HARMs at it.</td></tr>
              </tbody>
            </table>
          </>
        )}
        {e.kind === "drone" && e.externalTanks && (
          <>
            <h3 className="sub-h">External fuel tanks</h3>
            <table className="spec-table">
              <tbody>
                <tr><td>Tanks under the wings</td><td><Num s={e.externalTanks.count} /></td></tr>
                {e.externalTanks.fuelKg && <tr><td>Extra fuel, kg</td><td><Num s={e.externalTanks.fuelKg} /></td></tr>}
                <tr><td>Range with the tanks, km</td><td><Num s={e.rangeKm} /></td></tr>
                <tr><td>Range without them, km</td><td><Num s={e.externalTanks.rangeWithoutKm} /></td></tr>
              </tbody>
            </table>
            <p className="hint">Always fitted. Range is the whole flight, there and back. With the {Math.round(MISSION_RULES.fuelReserve * 100)}% fuel reserve it reaches a point about {Math.round((e.rangeKm.value * (1 - MISSION_RULES.fuelReserve)) / 2).toLocaleString("en-GB")} km away and gets home; hours over the point use some of that.</p>
          </>
        )}
        {"envelopes" in e && (
          <>
            <h3 className="sub-h">Against each threat</h3>
            <table className="spec-table">
              <thead><tr><td>Threat</td><td>Range, km</td><td>Chance per interceptor</td></tr></thead>
              <tbody>
                {e.envelopes.map((v) => <tr key={v.threat}><td>{v.threat}</td><td><Num s={v.rangeKm} /></td><td><Num s={v.pk} /></td></tr>)}
              </tbody>
            </table>
            <p className="hint">These are the published or estimated figures. {gameChanceNote(e.id)}</p>
          </>
        )}
        {e.kind === "aircraft" && e.electronicWarfare && (
          <>
            <h3 className="sub-h">Electronic warfare</h3>
            <table className="spec-table">
              <tbody>
                <tr><td>Jams radars and radios out to, km</td><td><Num s={e.electronicWarfare.jamKm} /></td></tr>
                <tr><td>Fixes a radar to within, km</td><td><Num s={e.electronicWarfare.fixKm} /></td></tr>
              </tbody>
            </table>
            <ul className="ew-kit">{e.electronicWarfare.kit.map((k) => <li key={k}>{k}</li>)}</ul>
            <p className="hint">In the game, while it is in the air: it hears and locates enemy radars (and sometimes launcher crews' radios); enemy air defence within its jamming range has {Math.round(EW_RULES.vsAircraft * 100)}% of its chance against your aircraft and {Math.round(EW_RULES.vsMissiles * 100)}% against your missiles and drones, wastes interceptors on false targets, handles {Math.round(EW_RULES.cutOffChannels * 100)}% as many threats at once with its data links jammed, and can't guide its fighters; and it fires {EW_RULES.harmPair} anti-radar missiles at a battery that switches its radar on to track your aircraft, which then keeps its radar off for {EW_RULES.quietH} hour. Air-to-air combat is not in the game yet.</p>
          </>
        )}
        {e.kind === "aircraft" && e.wildWeasel && (
          <>
            <h3 className="sub-h">Wild Weasel: hunting air defence</h3>
            <table className="spec-table">
              <tbody>
                <tr><td>Hears radars that are on out to, km</td><td>{e.sensorRangeKm ? <Num s={e.sensorRangeKm} /> : "—"}</td></tr>
                <tr><td>One aircraft alone: first fix within, km</td><td><Num s={e.wildWeasel.soloFixKm} /></td></tr>
                <tr><td>Two or more sharing bearings over Link 16: fix within, km</td><td><Num s={e.wildWeasel.teamFixKm} /></td></tr>
                <tr><td>Targeting pod finds a site near the fix within, km</td><td><Num s={e.wildWeasel.podKm} /></td></tr>
              </tbody>
            </table>
            <h3 className="sub-h">What it carries</h3>
            <table className="spec-table weasel-kit">
              <thead><tr><td>Equipment</td><td>What it does</td><td>Where it hangs</td></tr></thead>
              <tbody>{e.wildWeasel.kit.map((k) => <tr key={k.name}><td>{k.name}</td><td>{k.does}</td><td>{k.where}</td></tr>)}</tbody>
            </table>
            <p className="hint">In the game: 1. Its HTS pod hears enemy air defence radars that are on and fixes them, roughly at first when it is alone, closer with every new bearing ({Math.round(WEASEL_RULES.soloShrink * 100)}% of the error each time), and at once with a second aircraft. 2. Fly it at the edge of a battery's reach as bait: when the radar switches on to fire at your aircraft, it fires {EW_RULES.harmPair} HARMs first, and the crew switches the radar off for {EW_RULES.quietH} hour before it can shoot. The HARMs fly on to the fix: a fix within {WEASEL_RULES.weaponGradeKm} km still hits the radar; a rough one misses. 3. Strike the fix with bombs to destroy the launchers for good: its targeting pod finds the site and guides bombs dropped over it. 4. Its own jamming pod leaves enemy air defence {Math.round(WEASEL_RULES.selfJam * 100)}% of its chance against it. Air-to-air combat is not in the game yet.</p>
          </>
        )}
        {e.kind === "aircraft" && <HighFlightSpecs e={e} />}
        {(e.kind === "drone" || e.kind === "aircraft") && <SeaPatrolSpecs e={e} />}
        {e.kind === "ship" && <><ShipSpecs e={e} /><SubmarineSpecs e={e} /><ShipSeaSpecs e={e} /></>}
        {e.kind === "torpedo" && <TorpedoSpecs e={e} />}
        {e.kind === "launcher" && <LauncherSpecs e={e} unit={unit} />}
        {e.kind === "missile" && <FiredFrom id={e.id} />}
        {defences.length > 0 && <p className="hint">Air defence on board: {defences.map((d) => EQUIPMENT_BY_ID.get(d)?.name ?? d).join(", ")}.</p>}
        {loads.length > 0 && (
          <>
            <h3 className="sub-h">Strike loads per aircraft</h3>
            <table className="spec-table">
              <tbody>{loads.map((l) => <tr key={l.weapon}><td>{EQUIPMENT_BY_ID.get(l.weapon)?.name ?? l.weapon}</td><td><Num s={l.perAircraft} /></td></tr>)}</tbody>
            </table>
          </>
        )}
        {users.length > 0 && (
          <>
            <h3 className="sub-h">Who has it in this war</h3>
            <table className="spec-table">
              <tbody>{users.map((x) => <tr key={x.country}><td>{x.name}</td><td>{x.count.toLocaleString("en-GB")}{x.estimate ? " (est.)" : ""}</td></tr>)}</tbody>
            </table>
            <p className="hint">Numbers at the start of the game ({regionOf(world).dated}){visibleNote(setup)}.</p>
          </>
        )}
        {e.note && <p className="hint">{e.note}</p>}
        <p className="hint">Hover a number to see its source and date; "est." marks our own estimates. Sources: {e.sources.map((s, i) => <a key={s} href={s} target="_blank" rel="noreferrer">{i ? ", " : ""}{new URL(s).hostname.replace(/^www\./, "")}</a>)}.</p>
      </div>
    </aside>
  );
}

/** The enemy group that was clicked: what your side knows about it, and the button to strike it. */
function ContactBlock({ c }: { c: Contact }) {
  return (
    <div className="spec-block enemy">
      <h3 className="sub-h">What your side knows</h3>
      <div className="big-ish">{c.name}</div>
      <ContactFacts c={c} />
    </div>
  );
}

/** Something found but not identified yet: no photo or figures, because your side does not know what it is. */
function UnknownContact({ c }: { c: Contact }) {
  const { closeSpec } = usePanel();
  return (
    <aside className="spec-drawer" role="dialog" aria-label={`${c.name}, not identified yet`}>
      <div className="spec-drawer-head">
        <div className="spec-head">
          <span className="spec-icon unknown">?</span>
          <div>
            <div className="big">{c.name}</div>
            <div className="muted"><span className="enemy-tag">Enemy</span> Not identified yet</div>
          </div>
        </div>
        <button className="x" onClick={closeSpec} aria-label="Close">×</button>
      </div>
      <div className="spec-drawer-body" key={c.id}>
        <p>Your side does not know which type this is, so there is no photo or specification yet. They appear here as soon as a drone, a spy plane or a sharp satellite photo identifies it.</p>
        <ContactBlock c={c} />
      </div>
    </aside>
  );
}

/** An enemy flight or missile on your radar: only what the radar sees, and the warning of where it is going. */
function TrackBlock({ m }: { m: Mission }) {
  const { world, setup, intelView } = usePanel();
  const side = intelSideOf({ setup, intelView });
  const t = world.timeS;
  const track = airPicture(world, side, sidesOf(setup), t).find((a) => a.id === m.id);
  const s = missionAt(m, t).status;
  const over = s === "arrived" || s === "landed" || s === "lost";
  const toTarget = m.arriveS[m.targetIndex]! - t;
  // Where a missile is heading shows on radar; where a strike aircraft is heading does not.
  const wave = !!m.op?.startsWith("Wave ");
  const atUs = ownTarget(world, m, side, sidesOf(setup)) && (wave || !!m.result || (m.kind === "missile" && !!track));
  return (
    <div className="spec-block enemy">
      <h3 className="sub-h">On your radar</h3>
      <div className="big-ish">{m.count} × {EQUIPMENT_BY_ID.get(m.equipment)?.name ?? m.equipment}</div>
      <table className="spec-table">
        <tbody>
          <tr><td>Status</td><td>{track ? "In the air" : over ? "No longer in the air" : "Not on your radars now"}</td></tr>
          {track && <tr><td>Seen by</td><td>{track.by}</td></tr>}
          {atUs && m.aim && <tr><td>Heading for</td><td>{m.aim.name}</td></tr>}
          {atUs && toTarget > 0 && <tr><td>Arrives</td><td>in {formatDuration(toTarget)} ({formatClock(m.arriveS[m.targetIndex]!)})</td></tr>}
        </tbody>
      </table>
      {atUs && m.result && <p className="status-line">{m.result}</p>}
    </div>
  );
}

/** What the flight or missile that was clicked is doing now. */
function MissionBlock({ m }: { m: Mission }) {
  const { world, deployment, setup, war, draft, startRetarget, startAttack } = usePanel();
  const s = missionAt(m, world.timeS);
  const unit = deployment.units[m.unit];
  // New orders: for your own flights still out, unless the war is over.
  const yours = !!unit && isControlled(setup, unit.mapId) && !(war && (war.phase === "ended" || war.phase === "replay"));
  const canRetarget = yours && m.kind === "flight" ? retargetable(world, m.id) : null;
  const out = s.status !== "landed" && s.status !== "lost" && s.status !== "arrived";
  const toTarget = m.arriveS[m.targetIndex]! - world.timeS;
  const eq = EQUIPMENT_BY_ID.get(m.equipment);
  const ew = eq?.kind === "aircraft" ? eq.electronicWarfare : undefined;
  const weasel = eq?.kind === "aircraft" ? eq.wildWeasel : undefined;
  const listens = !!ew || !!weasel;
  const watch = m.watch ? world.isr?.watches[m.watch] : undefined;
  const airborne = s.status === "outbound" || s.status === "holding" || s.status === "returning";
  const harms = listens ? Object.values(world.missions).filter((x) => x.firedBy === m.id) : [];
  const heard = listens ? world.intel[m.side].log.filter((l) => l.text.includes(`(${m.id}) heard a`)).length : 0;
  const firedBy = m.firedBy ? world.missions[m.firedBy] : undefined;
  const status = m.cancelled && s.status !== "lost" ? `${m.op ? "Strike cancelled" : "Cancelled"}${out ? ", flying home" : ""}`
    : m.cap?.chase && airborne ? "Going for attackers" : s.status === "holding" && isCap(m) ? "On patrol" : s.status === "holding" && m.kind === "tanker" ? "On station" : s.status === "holding" && m.cargo ? (s.next < m.targetIndex ? "Loading" : "Unloading") : STATUS[s.status];
  return (
    <div className="spec-block mission">
      <h3 className="sub-h">In this mission</h3>
      <div className="big-ish">{m.name}</div>
      <table className="spec-table">
        <tbody>
          <tr><td>Status</td><td>{status}</td></tr>
          <HighFlightRows m={m} />
          <SeaPatrolRows m={m} />
          <PatrolRows m={m} />
          {unit && <tr><td>From</td><td>{unit.name}</td></tr>}
          <tr><td>How many</td><td>{m.count}</td></tr>
          {s.status !== "lost" && s.status !== "landed" && s.status !== "arrived" && !isTorpedo(m) && <tr><td>Next</td><td>{s.status === "preparing" && m.kind === "flight" ? "Takes off" : s.status === "holding" ? `Leaves ${m.labels[s.next]?.toLowerCase()}` : m.labels[s.next]} in {formatDuration(s.etaS)}</td></tr>}
          {m.aim && <tr><td>Target</td><td>{m.aim.name}</td></tr>}
          {m.aim?.weapon && <tr><td>Weapons</td><td>{m.aim.weapons} × {EQUIPMENT_BY_ID.get(m.aim.weapon)?.name ?? m.aim.weapon}</td></tr>}
          {m.cargo && <tr><td>Cargo</td><td>{m.cargo.amount} × {EQUIPMENT_BY_ID.get(m.cargo.weapon)?.name}</td></tr>}
          {toTarget > 0 && <tr><td>{m.labels[m.targetIndex]}</td><td>in {formatDuration(toTarget)} ({formatClock(m.arriveS[m.targetIndex]!)})</td></tr>}
          {s.fuel !== null && <tr><td>Fuel</td><td>{Math.round(s.fuel * 100)}%</td></tr>}
          {watch && <tr><td>{m.checking ? "Left its watch" : "On watch"}</td><td>{m.checking ? `over ${watch.name}, to look at ${world.intel[m.side].contacts[m.checking]?.name ?? "launchers"} nearby` : `over ${watch.name}; another aircraft takes over before it leaves`}</td></tr>}
          {firedBy && <tr><td>Fired by</td><td>{firedBy.name}</td></tr>}
          {ew && <tr><td>Jamming</td><td>{airborne ? `Enemy radars and radios within ${Math.round(ew.jamKm.value)} km (green ring)` : "Only while in the air"}</td></tr>}
          {weasel && <tr><td>Fixing radars</td><td>{m.count >= 2 ? `${m.count} aircraft share bearings over Link 16: about ${Math.round(weasel.teamFixKm.value * 1000)} m at once` : `One aircraft alone: about ${weasel.soloFixKm.value} km at first, closer with every bearing`}</td></tr>}
          {listens && <tr><td>Radars heard</td><td>{heard}</td></tr>}
          {listens && <tr><td>Anti-radar missiles left</td><td>{harmsLeft(world, m)}</td></tr>}
        </tbody>
      </table>
      {harms.length > 0 && (
        <ul className="ew-shots">
          {harms.map((h) => <li key={h.id}>{h.count} × HARM at the {h.aim?.name}: {h.result ? h.result.replace(/^.*?: /, "") : "on the way"}</li>)}
        </ul>
      )}
      {m.result && <p className="status-line">{m.result}</p>}
      {m.lost && <p className="status-line warn">{m.lost.why}</p>}
      <MissionCancel m={m} yours={yours} />
      {canRetarget && out && !m.cancelled && (canRetarget.ok
        ? <div className="row"><button className="primary" onClick={() => startRetarget(m.id)} disabled={draft?.mode === "retarget" && draft.mission === m.id}>
            {draft?.mode === "retarget" && draft.mission === m.id ? "Choosing a new target…" : "New target…"}</button></div>
        : <p className="hint">{canRetarget.reason}</p>)}
      {yours && !m.cancelled && (s.status === "outbound" || s.status === "holding") && strikeLoad(m) && strikeLeft(world, m) > 0 && (
        <div className="row"><button onClick={() => startAttack(m.id)} disabled={draft?.mode === "attack" && draft.mission === m.id} title="It flies near enough, lets its bombs or missiles go, and comes back to its place">
          {draft?.mode === "attack" && draft.mission === m.id ? "Choosing a target…" : `Attack a target with its ${strikeLoad(m)!.name}…`}</button></div>
      )}
      <p className="hint">{m.why}</p>
    </div>
  );
}

const STATUS: Record<string, string> = {
  preparing: "Preparing", outbound: "Outbound", holding: "Over the point", returning: "Returning",
  landed: "Landed", flying: "In flight", arrived: "Arrived", lost: "Shot down",
};

/** Countries in the game that have this equipment, from the published figures (not where it is now). */
/** What a rocket launcher fires, how far each type reaches and, for a unit, how many its base has; then its other equipment. */
function LauncherSpecs({ e, unit }: { e: Extract<Equipment, { kind: "launcher" }>; unit: DUnit | undefined }) {
  const { world, setup } = usePanel();
  const here = unit && isControlled(setup, unit.mapId) ? world.depots[unit.move ? storeOf(unit.id) : unit.base]?.[unit.country] ?? {} : null;
  return (
    <>
      <h3 className="sub-h">What it fires</h3>
      <table className="spec-table">
        <thead><tr><td>Missile</td><td>Range, km</td><td>One launcher holds</td>{here && <td>{unit!.move ? "On board" : "At its base"}</td>}</tr></thead>
        <tbody>
          {e.loads.map((l) => {
            const m = EQUIPMENT_BY_ID.get(l.weapon);
            return m?.kind === "missile" ? <tr key={l.weapon}><td>{m.name}</td><td><Num s={m.rangeKm} /></td><td>{l.perPod.value * e.pods.value}</td>{here && <td>{(here[l.weapon] ?? 0).toLocaleString("en-GB")}</td>}</tr> : null;
          })}
        </tbody>
      </table>
      <p className="hint">All missiles in one pod are of the same type. A launcher fires only what its own base has in store: bring launchers or missiles from another base in the panel of the base. After a salvo it needs {MISSION_RULES.launcherReloadH} hour in the game to load the next pod and reach another firing place.</p>
      {e.kit.length > 0 && (
        <>
          <h3 className="sub-h">What it comes with</h3>
          <table className="spec-table weasel-kit"><tbody>{e.kit.map((k) => <tr key={k.name}><td><a href={k.source} target="_blank" rel="noreferrer">{k.name}</a></td><td>{k.does}</td></tr>)}</tbody></table>
        </>
      )}
    </>
  );
}

/** For a missile in pods: the launchers that fire it. */
function FiredFrom({ id }: { id: string }) {
  const by = EQUIPMENT.flatMap((e) => (e.kind === "launcher" ? e.loads.filter((l) => l.weapon === id).map((l) => `${e.name} (${l.perPod.value * e.pods.value} at a time)`) : []));
  return by.length ? <p className="hint">Fired from {by.join(" and ")}. It is kept at the bases where those launchers are.</p> : null;
}

function operators(id: string, forces: readonly CheckedForces[]): { country: string; name: string; count: number; estimate: boolean }[] {
  const out: { country: string; name: string; count: number; estimate: boolean }[] = [];
  for (const c of forces) {
    let n = 0, est = false;
    for (const u of c.units) if (u.equipment === id) { n += Math.round(u.count.value); est ||= !!u.count.estimate; }
    for (const st of c.stocks) if (st.equipment === id) { n += Math.round(st.count.value); est ||= !!st.count.estimate; }
    if (n > 0) out.push({ country: c.id, name: COUNTRY_BY_ID.get(ISO3_TO_NUMERIC[c.id] ?? "")?.name ?? c.id, count: n, estimate: est });
  }
  return out.sort((a, b) => b.count - a.count);
}

function visibleNote(setup: WarSetup): string {
  return setup.A.countries.length + setup.B.countries.length > 0 ? "; where the enemy's units are now is only known from reconnaissance" : "";
}
