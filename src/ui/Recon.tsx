import type { ReactNode } from "react";
import { EQUIPMENT_BY_ID, cloudChance, isControlled, skyOver } from "../data";
import {
  COVER_RULES, busyCount, isCloudy, nextPasses, satellitesOf, sensorOf, stillThere, warningSatellite,
  type Contact, type DUnit, type SensorKind,
} from "../sim";
import { formatDuration } from "./deployView";
import { equipmentIcon } from "../render";
import { ago, knownType, levelText, pointText, warMiddle } from "./intelView";
import { opensSpec } from "./opensSpec";
import { TypeIcon } from "./TypeIcon";
import { usePanel, usePick } from "./panel";
import { intelSideOf, sidesOf, type ReconTab } from "./store";
import { StrikesOnTheWay } from "./CancelStrike";
import { SideSwitch } from "./SideSwitch";
import { SubMarksList } from "./Undersea";
import { HowWeKnow, IntelligenceTop, SeenToggle, SurveillanceTab } from "./Isr";
import { formatClock } from "./clock";

/** One line on what each way of finding targets is good and bad at. */
const TRADE: Record<SensorKind, string> = {
  satellite: "Safe and reaches anywhere, but only when it passes over. Optical satellites see nothing at night or under cloud. One photo, then the picture gets old.",
  imaging: "Watches a point for hours and sees launchers move. Slow to get there, and enemy air defence can shoot it down.",
  sigint: "Hears air defence radars from far away, safely outside their reach. Cannot see launchers or what is in a base.",
  air: "Sees enemy aircraft, drones and cruise missiles in the air around it. Sees nothing on the ground.",
};

const AIRCRAFT_TRADE = "Signals planes (RC-135) hear air defence radars from far away. Spy planes (U-2) photograph a wide area fast. Flying radars (AWACS) see what flies. All can be shot down if they fly within reach of enemy air defence.";

const TABS: { id: ReconTab; label: string; title: string }[] = [
  { id: "intelligence", label: "Intelligence", title: "What your side knows: everything found, tips to check, and what your strikes did" },
  { id: "surveillance", label: "Surveillance", title: "Keep an area in sight: drones and spy planes take turns" },
  { id: "reconnaissance", label: "Reconnaissance", title: "Look at one place once: a satellite photo, a spy plane or a drone" },
];

/** Find targets, in the three parts of ISR: what you know, the areas you keep in sight, and looking once. */
export function ReconPanel() {
  const s = usePanel();
  if (!s.reconOpen) return null;
  const side = intelSideOf(s);
  const intel = s.world.intel[side];
  const sides = sidesOf(s.setup);
  const units = Object.values(s.world.deployment.units).filter((u) => sides(u.mapId) === side && isControlled(s.setup, u.mapId));
  const sats = satellitesOf(s.world, side, sides).filter((u) => isControlled(s.setup, u.mapId));
  const warning = warningSatellite(s.world, side, sides);
  const planes = units.filter((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "aircraft" && !!sensorOf(e); });
  const drones = units.filter((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "drone" && !!sensorOf(e); });
  const contacts = Object.values(intel.contacts).sort((a, b) => b.seenS - a.seenS);
  const groups = contacts.filter((c) => c.kind === "group");
  const bases = contacts.filter((c) => c.kind === "base");
  const destroyed = contacts.filter((c) => c.destroyedS !== null && !c.decoy).length;
  const dummies = contacts.filter((c) => c.decoy).length;
  const waiting = intel.requests.filter((r) => r.state === "waiting" && !r.watch);
  const selected = s.selectedContactId ? intel.contacts[s.selectedContactId] : undefined;

  return (
    <div className="card recon">
      <div className="row-between">
        <div className="big">Find targets</div>
        <button className="x" onClick={s.toggleRecon} aria-label="Close reconnaissance">×</button>
      </div>
      <SideSwitch />
      <div className="seg recon-tabs" role="tablist" aria-label="Find targets">
        {TABS.map((x) => <button key={x.id} role="tab" aria-selected={s.reconTab === x.id} aria-checked={s.reconTab === x.id} title={x.title} onClick={() => s.openRecon(x.id)}>{x.label}</button>)}
      </div>

      {selected && <ContactCard c={selected} />}

      {s.reconTab === "surveillance" && <SurveillanceTab />}
      {s.reconTab === "intelligence" && <><IntelligenceTop />{foundList()}</>}
      {s.reconTab === "reconnaissance" && <>
        <p className="tab-lead">Look at one place, once: before a strike, or to be sure.</p>
        <AssetGroup title="Satellites" trade={TRADE.satellite} units={sats} action="Photo" onAct={(u) => s.startPhoto(u.id)}
          line={(u) => { const p = nextPasses(s.world, u.id, warMiddle(s), 1)[0]; const e = EQUIPMENT_BY_ID.get(u.equipment); return `${e?.kind === "satellite" && e.sensor === "radar" ? "radar" : "camera"} · next pass over the region ${p ? formatClock(p.s) : "?"}`; }}>
          {warning && (
            <li title={EQUIPMENT_BY_ID.get(warning.equipment)?.summary}>
              <span className="cnt">{warning.count}</span>
              <span className="nm">{warning.name}<span className="sub">always on: they see the heat of every ballistic missile launch</span></span>
            </li>
          )}
        </AssetGroup>
        <AssetGroup title="Aircraft" units={planes} action="Send" onAct={(u) => s.startDraft(u.id, "flight")}
          trade={AIRCRAFT_TRADE}
          line={(u) => `${u.count - busyCount(s.world, u.id)} of ${u.count} ready · ${sensorLine(u)}`} />
        <AssetGroup title="Drones" trade={TRADE.imaging} units={drones} action="Send" onAct={(u) => s.startDraft(u.id, "flight")}
          line={(u) => `${u.count - busyCount(s.world, u.id)} of ${u.count} ready · ${sensorLine(u)}`} />

        {waiting.length > 0 && (
          <>
            <h3 className="sub-h">Photos waiting ({waiting.length})</h3>
            <ul className="intel-list">
              {waiting.map((r) => (
                <li key={r.id} onClick={() => s.flyToPoint(r.point.lat, r.point.lon, 0.12)}>
                  <span className="nm">{EQUIPMENT_BY_ID.get(s.world.deployment.units[r.unit]?.equipment ?? "")?.name} · {r.check ? `damage at ${s.world.deployment.bases[r.check]?.name.replace(/ \(.*\)$/, "")}` : pointText(r.point)}<span className="sub">{r.note}</span></span>
                </li>
              ))}
            </ul>
          </>
        )}
        <SeenToggle />
      </>}
    </div>
  );

  function foundList() {
    return <>
      <h3 className="sub-h">Found: {groups.length} hidden group{groups.length === 1 ? "" : "s"}, {bases.length} base{bases.length === 1 ? "" : "s"} looked into{destroyed ? `, ${destroyed} destroyed` : ""}{dummies ? `, ${dummies} were dummies` : ""}</h3>
      {contacts.length === 0 ? <p className="hint">Nothing yet. Enemy bases whose places are public are on the map, but what is inside them, and where the launchers and air defence hide, is unknown.</p> : (
        <ul className="intel-list">
          {contacts.slice(0, 60).map((c) => (
            <li key={c.id} className={`${c.id === s.selectedContactId ? "sel" : ""} ${c.destroyedS !== null ? "gone destroyed" : c.goneS !== null ? "gone" : ""}`}
              onClick={() => { s.selectContact(c.id); s.flyToPoint(c.lat, c.lon, 0.08); }}>
              {c.kind === "base" ? <span className={`lvl lvl-${c.level}`}>B</span> : <ContactIcon c={c} />}
              <span className="nm">{c.name}
                <span className="sub">{c.decoy ? `Not real: seen through ${formatClock(c.destroyedS ?? c.seenS)} · off the map` : c.destroyedS !== null ? `Destroyed ${formatClock(c.destroyedS)} · off the map` : <>{levelText(c)} · seen {ago(s.world, c.seenS)} by {c.by}{c.kind === "group" ? ` · ${c.goneS !== null ? "has moved" : `${Math.round(stillThere(c, s.world.timeS) * 100)}% still there`}` : ""}</>}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <SubMarksList />

      <h3 className="sub-h">Log</h3>
      {intel.log.length === 0 ? <p className="hint">Reports from your sensors appear here.</p> : (
        <ul className="intel-log">
          {[...intel.log].reverse().slice(0, 25).map((l, i) => <li key={`${l.s}-${i}`}><b>{formatClock(l.s)}</b> {l.text}</li>)}
        </ul>
      )}
    </>;
  }
}

/** A found group in the list: its silhouette ("?" while only suspected). Opens its drawer on the left. */
function ContactIcon({ c }: { c: Contact }) {
  const openContact = usePick((s) => s.openContact);
  const selected = usePick((s) => s.specContact === c.id);
  const type = knownType(c);
  return (
    <button className={`unit-icon enemy${selected ? " selected" : ""}`} {...opensSpec(() => openContact(c.id))} title="Show photo and specification"
      aria-label={`Specification of ${c.name}`} aria-pressed={selected}>
      {type ? <span dangerouslySetInnerHTML={{ __html: equipmentIcon(type) }} /> : <span className={`lvl lvl-${c.level}`}>?</span>}
    </button>
  );
}

function sensorLine(u: DUnit): string {
  const s = sensorOf(EQUIPMENT_BY_ID.get(u.equipment));
  if (!s) return "";
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (e?.kind === "aircraft" && e.electronicWarfare) return `hears radars and radios ${Math.round(s.rangeKm)} km around it, jams ${Math.round(e.electronicWarfare.jamKm.value)} km`;
  if (e?.kind === "aircraft" && e.wildWeasel) return `Wild Weasel: hears radars ${Math.round(s.rangeKm)} km around it, fires HARMs first at those that switch on`;
  if (e?.kind === "aircraft" && e.swapSensors) return `${e.swapSensors.map((x) => `${x.short.toLowerCase()} ${Math.round(x.rangeKm.value)}`).join(", ")} km${e.listening ? `; hears radars ${Math.round(e.listening.rangeKm.value)} km around it` : ""}`;
  if ((e?.kind === "drone" || e?.kind === "aircraft") && e.seaPatrol) return `finds ships ${Math.round(e.seaPatrol.radar.shipKm.value)} km around it${e.listening ? `, hears radars ${Math.round(e.listening.rangeKm.value)} km` : ""}, sees the ground ${Math.round(s.rangeKm)} km, can go down for a close look`;
  const what = s.kind === "sigint" ? "hears radars" : s.kind === "air" ? "sees aircraft" : "sees the ground";
  return `${what} ${Math.round(s.rangeKm)} km around it`;
}

function AssetGroup({ title, trade, units, action, onAct, line, children }: {
  title: string; trade: string; units: DUnit[]; action: string; onAct: (u: DUnit) => void; line: (u: DUnit) => string; children?: ReactNode;
}) {
  return (
    <div className="asset-group">
      <div className="asset-title">{title}</div>
      <p className="hint">{trade}</p>
      {units.length === 0 && !children ? <p className="hint">None on your side.</p> : (
        <ul className="units">
          {units.map((u) => (
            <li key={u.id} title={EQUIPMENT_BY_ID.get(u.equipment)?.summary}>
              <span className="cnt">{u.count}</span>
              <span className="nm">{u.name}<span className="sub">{line(u)}</span></span>
              <span className="acts"><button className="mini go" onClick={() => onAct(u)} disabled={u.count < 1}>{action}</button></span>
            </li>
          ))}
          {children}
        </ul>
      )}
    </div>
  );
}

/** Details of one thing found, in the Find targets panel. */
function ContactCard({ c }: { c: Contact }) {
  const selectContact = usePick((s) => s.selectContact);
  return (
    <div className="contact-card">
      <div className="row-between">
        <b>{c.name}</b>
        <button className="x" onClick={() => selectContact(null)} aria-label="Close">×</button>
      </div>
      <ContactFacts c={c} />
    </div>
  );
}

/** What your side knows of something it found: where, when, by what, whether it is still there, and the button to strike it. */
export function ContactFacts({ c }: { c: Contact }) {
  const { world, war, addStrikeTargetById, lookAt } = usePanel();
  const still = stillThere(c, world.timeS);
  const over = war?.phase === "ended" || war?.phase === "replay";
  return (
    <>
      <div className="muted">{world.deployment.countries[c.country]?.name} · {levelText(c)} · {pointText(c)}{c.errorKm >= 1 ? ` (within ${Math.round(c.errorKm)} km)` : ""}</div>
      <p>First seen {formatClock(c.firstS)}. Last seen {formatClock(c.seenS)} ({ago(world, c.seenS)}) by {c.by}.</p>
      {c.decoy && <p className="plan-warn">Dummies: these launchers were not real. They are no longer drawn on the map.</p>}
      {c.destroyedS !== null && !c.decoy && <p className="plan-warn">Destroyed: your crews reported at {formatClock(c.destroyedS)} that nothing is left{c.kind === "base" ? " of this group of ships" : ""}. It is no longer drawn on the map.</p>}
      {c.kind === "group" && c.destroyedS === null && (
        <p className={c.goneS !== null || still < 0.5 ? "plan-warn" : ""}>
          {c.goneS !== null
            ? `Gone: a look at ${formatClock(c.goneS)} found the place empty. Find it again before you strike.`
            : `Chance it is still there: ${Math.round(still * 100)}%. ${c.cls === "air-defence" ? "Air defence batteries" : "Launcher groups"} move about every ${c.cls === "air-defence" ? 12 : 8} hours${c.cls === "air-defence" ? "" : ", and after they fire"}.`}
        </p>
      )}
      {c.struck && <p className="struck-line">Last strike: {c.struck}</p>}
      <StrikesOnTheWay target={c.id} />
      {!over && <div className="row"><button className="primary" onClick={() => addStrikeTargetById(c.id)} disabled={c.goneS !== null || c.destroyedS !== null}>Strike this</button>{c.destroyedS === null && <button onClick={() => lookAt(c.id)} title="Plan a flight of the drone or spy plane that can be there soonest">Look closer</button>}</div>}
      {c.level === "suspected" && <p className="hint">Suspected only: the place is rough and nobody has seen clearly what it is. Look again with a drone or a sharper satellite.</p>}
      {c.level === "located" && c.cls === "air-defence" && <p className="hint">Located from its radar signals only: the position is rough and nobody has seen it.</p>}
      {c.level === "located" && c.cls === "launcher" && c.firedS !== undefined && <p className="hint">Seen firing from space at {formatClock(c.firedS)}: the place is rough. Launchers often move on within {COVER_RULES.backMin} minutes of firing, so look quickly.</p>}
      <HowWeKnow c={c} />
      {c.contents && (
        c.contents.length === 0 ? <p className="hint">Nothing in the open at the last look.</p> : (
          <ul className="units">
            {c.contents.map((x) => <li key={x.name}><TypeIcon eq={x.equipment} /><span className="cnt">{x.count}</span><span className="nm">{x.name}<span className="sub">{EQUIPMENT_BY_ID.get(x.equipment)?.name}</span></span></li>)}
          </ul>
        )
      )}
    </>
  );
}

/** Asking a satellite for a photo: pick a point, see the next passes, cloud and daylight. */
export function PhotoPlanner() {
  const { photoDraft, world, sendPhoto, cancelPhoto, setTool } = usePanel();
  if (!photoDraft) return null;
  const u = world.deployment.units[photoDraft.unit];
  const e = u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined;
  if (!u || e?.kind !== "satellite") return null;
  const p = photoDraft.point;
  const passes = p ? nextPasses(world, u.id, p, 6) : [];
  const first = passes.find((x) => x.usable);
  const sensor = sensorOf(e)!;
  const cloudNow = p ? isCloudy(world, p.lat, p.lon, world.timeS) : false;
  return (
    <div className="card planner">
      <div className="row-between">
        <div className="big">Satellite photo</div>
        <button className="x" onClick={cancelPhoto} aria-label="Cancel">×</button>
      </div>
      <div className="muted">{u.name} · {e.name} · {e.sensor === "radar" ? "radar: sees through cloud and at night" : `camera: ${e.resolutionM.value < 1 ? `${Math.round(e.resolutionM.value * 100)} cm` : `${e.resolutionM.value} m`} detail, daylight and clear sky only`}</div>
      <p className="hint">One photo covers {sensor.rangeKm} km around the point. Passes about every {e.revisitH.value} h.</p>
      <div className="row"><button onClick={() => setTool("photo")}>{p ? "Change point" : "Click the point on the map"}</button></div>
      {p && (
        <div className="plan-ok">
          <div><b>Point</b> {pointText(p)}</div>
          <div><b>Next passes</b></div>
          <ul className="passes">
            {passes.map((x) => <li key={x.s} className={x.usable ? "" : "no"}>{formatClock(x.s)} · in {formatDuration(x.s - world.timeS)}{x.daylight ? "" : " · night"}{x.usable ? "" : ": cannot see"}</li>)}
          </ul>
          {e.blockedByCloud && (
            <div>
              <b>Weather</b> {cloudNow ? "cloudy there now" : "clear there now"} · cloud about {Math.round(cloudChance(p.lat, skyOver(world, p.lat, p.lon).clouds) * 100)}% of the time at this latitude. Cloud on the pass spoils the photo; it then tries again.
            </div>
          )}
          {first ? <button className="primary launch" onClick={sendPhoto}>Request photo ({formatClock(first.s)})</button> : <p className="plan-refused">No pass that can see it soon.</p>}
        </div>
      )}
    </div>
  );
}

