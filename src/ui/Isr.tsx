import { useMemo } from "react";
import { EQUIPMENT_BY_ID, isControlled } from "../data";
import {
  ISR_RULES, airPicture, checksOn, damageText, distanceM, flightSensor, looksLive, missionAt, missionEndS, overSea, sensorOf, stillThere, suggestWatches, tipsOf, warningSatellite, watchFlights, watchRadiusKm, watchesOf,
  type Contact, type Mission, type Watch, type World,
} from "../sim";
import { equipmentIcon } from "../render";
import { formatDuration } from "./deployView";
import { ago, howText } from "./intelView";
import { SeaWatchIdea } from "./SeaPatrol";
import { usePanel } from "./panel";
import { intelSideOf, sidesOf, useUi } from "./store";
import { formatClock } from "./clock";

const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const Icon = ({ eq }: { eq: string }) => <span className="mini-icon" dangerouslySetInnerHTML={{ __html: equipmentIcon(eq) }} />;

// ------------------------------------------------------------------ surveillance

/** Surveillance: the areas you keep in sight, ideas for more, and the map of what was seen. */
export function SurveillanceTab() {
  const s = usePanel();
  const side = intelSideOf(s);
  const sides = sidesOf(s.setup);
  const w = s.world;
  const watches = watchesOf(w, side);
  const mine = Object.values(w.deployment.units).some((u) => sides(u.mapId) === side && isControlled(s.setup, u.mapId) && sensorOf(EQUIPMENT_BY_ID.get(u.equipment))?.kind === "imaging");
  const ideas = suggestWatches(w, side, sides, 6);
  return (
    <>
      <p className="tab-lead">Keep an area in sight. Drones and spy planes take turns over it, satellites photograph it on every pass, and they check launches seen nearby.</p>
      {watches.length > 0 && <h3 className="sub-h">Watching now ({watches.length})</h3>}
      {watches.map((x) => <WatchCard key={x.id} x={x} />)}
      {mine ? (
        <>
          <h3 className="sub-h">{watches.length ? "More areas worth watching" : "Areas worth watching"}</h3>
          <ul className="units watch-ideas">
            {ideas.map((x) => (
              <li key={x.baseId}>
                <button className="nm as-link" onClick={() => s.flyToPoint(x.at.lat, x.at.lon, 0.2)} title="Show on the map">{x.name}<span className="sub">{x.why}</span></button>
                <span className="acts"><button className="mini go" onClick={() => s.addWatch(x.at, x.name)}>Watch</button></span>
              </li>
            ))}
          </ul>
          <SeaWatchIdea />
          <div className="row"><button onClick={s.startWatch} aria-pressed={s.tool === "watch"}>{s.tool === "watch" ? "Click the map…" : "Watch another place…"}</button></div>
          <p className="hint">A watch over land covers {ISR_RULES.watchKm} km around its middle: launchers hide up to 40 km from their base.</p>
        </>
      ) : <p className="hint">The countries you command have no drones or spy planes with cameras.</p>}
      <SeenToggle />
    </>
  );
}

/** One standing watch: who is there, who comes next, what was found, and the button to end it. */
function WatchCard({ x }: { x: Watch }) {
  const s = usePanel();
  const w = s.world, t = w.timeS;
  const flights = watchFlights(w, x.id);
  const there = flights.filter((m) => missionAt(m, t).status === "holding");
  const coming = flights.filter((m) => missionAt(m, t).status !== "holding");
  const checking = Object.values(w.missions).find((m) => m.watch === x.id && m.checking && t < missionEndS(m) && missionAt(m, t).status !== "returning");
  const near = Object.values(w.intel[x.side].contacts).filter((c) => c.kind === "group" && c.goneS === null && c.destroyedS === null && distanceM(c, x.at) <= ISR_RULES.watchKm * 1000);
  // At sea: the ships it has in sight.
  const ships = overSea(x.at) ? Object.values(w.intel[x.side].contacts).filter((c) => c.kind === "base" && c.destroyedS === null && c.goneS === null && t - c.seenS < 3600
    && !!w.deployment.bases[c.id.replace(/^base:/, "")]?.atSea && distanceM(c, x.at) <= watchRadiusKm(x) * 1000).length : 0;
  const launchers = near.filter((c) => c.cls === "launcher").length, sites = near.filter((c) => c.cls === "air-defence").length;
  const photos = w.intel[x.side].requests.filter((r) => r.watch === x.id && r.state === "done");
  const shot = photos.reduce<number | null>((a, r) => Math.max(a ?? 0, r.doneS ?? 0), null);
  const show = (m: Mission) => { s.selectMission(m.id); const p = missionAt(m, t).position; s.flyToPoint(p.lat, p.lon, 0.35); };
  return (
    <div className={`watch-card${x.problem ? " trouble" : there.length ? " on" : ""}`}>
      <div className="row-between">
        <button className="as-link watch-name" onClick={() => s.flyToPoint(x.at.lat, x.at.lon, 0.2)} title="Show on the map">{x.name}</button>
        <button className="mini" onClick={() => s.stopWatch(x.id)} title="End this watch: its aircraft fly home">Stop</button>
      </div>
      {there.map((m) => <div key={m.id} className="watch-line now"><Icon eq={m.equipment} /><button className="as-link" onClick={() => show(m)}>{eqName(m.equipment)}</button> there now, {formatDuration(m.leaveS[m.targetIndex]! - t)} left</div>)}
      {coming.map((m) => (
        <div key={m.id} className="watch-line"><Icon eq={m.equipment} /><button className="as-link" onClick={() => show(m)}>{eqName(m.equipment)}</button> {there.length ? "takes over" : "there"} in {formatDuration(m.arriveS[m.targetIndex]! - t)}</div>
      ))}
      {checking && <div className="watch-line tip"><Icon eq={checking.equipment} />{eqName(checking.equipment)} left to check launchers nearby</div>}
      {x.problem && <div className="plan-warn">{x.problem}</div>}
      {!flights.length && !x.problem && <div className="watch-line">The next aircraft goes within {ISR_RULES.everyMin} minutes.</div>}
      <div className="watch-found">{near.length || ships ? `In sight here: ${[ships ? `${ships} group${ships === 1 ? "" : "s"} of enemy ships` : "", launchers ? `${launchers} launcher group${launchers === 1 ? "" : "s"}` : "", sites ? `${sites} air defence site${sites === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ")}` : "Nothing found here yet"}{shot ? ` · last satellite photo ${ago(w, shot)}` : ""}</div>
    </div>
  );
}

/** The coverage map: which areas your sensors saw, and how long ago. */
export function SeenToggle() {
  const { showSeen, toggleSeen } = usePanel();
  return (
    <div className="seen-toggle">
      <label><input type="checkbox" checked={showSeen} onChange={toggleSeen} /> Colour the map by what we have seen</label>
      {showSeen && <SeenLegend />}
    </div>
  );
}

export function SeenLegend() {
  return <div className="seen-legend"><span className="k now" />now <span className="k h2" />last 2 hours <span className="k h8" />last 8 hours <span className="k none" />not seen</div>;
}

// ------------------------------------------------------------------ intelligence

/** Intelligence: tips that need a look, how strikes went, and enemy scouts. The list of everything found follows it (Recon.tsx). */
export function IntelligenceTop() {
  const s = usePanel();
  const side = intelSideOf(s);
  const sides = sidesOf(s.setup);
  const w = s.world;
  const contacts = Object.values(w.intel[side].contacts);
  const live = contacts.filter((c) => c.kind === "group" && c.goneS === null && c.destroyedS === null);
  const launchers = live.filter((c) => c.cls === "launcher");
  const sure = launchers.filter((c) => c.errorKm <= 1 && stillThere(c, w.timeS) >= 0.5).length;
  const tiles: [string, number, string][] = [
    ["launcher groups", launchers.length, `${sure} sure enough to strike`],
    ["air defence sites", live.length - launchers.length, "found so far"],
    ["bases looked into", contacts.filter((c) => c.kind === "base" && c.contents).length, "contents known"],
  ];
  const tips = tipsOf(w, side);
  const sat = warningSatellite(w, side, sides);
  const damaged = contacts.filter((c) => c.kind === "base" && c.destroyedS === null && (c.damage?.share || struckByUs(w, side, c.id.slice(5)))).sort((a, b) => (b.damage?.s ?? 0) - (a.damage?.s ?? 0));
  const scouts = useScouts();
  return (
    <>
      <p className="tab-lead">What your side knows, from every sensor together.</p>
      <div className="intel-tiles">{tiles.map(([label, n, sub]) => <div key={label}><b>{n}</b><span>{label}</span><span className="sub">{sub}</span></div>)}</div>

      <h3 className="sub-h">Launchers to check now{tips.length ? ` (${tips.length})` : ""}</h3>
      {tips.length === 0 ? <p className="hint">{sat ? `${eqName(sat.equipment)} see every enemy ballistic missile launch. The launchers that fired appear here at once, roughly placed.` : "Rough finds of the last half hour appear here: radio traffic heard, or vehicles seen driving."}</p> : (
        <ul className="intel-list tips">{tips.slice(0, 12).map((c) => <Tip key={c.id} c={c} />)}</ul>
      )}

      <h3 className="sub-h">What your strikes did</h3>
      {damaged.length === 0 ? <p className="hint">After a strike on a base, photos show what was hit and what is being repaired.</p> : (
        <ul className="intel-list checks">
          {damaged.slice(0, 8).map((c) => {
            const waiting = w.intel[side].requests.find((r) => r.check === c.id.slice(5) && r.state === "waiting");
            return (
              <li key={c.id} onClick={() => { s.selectBase(c.id.slice(5)); s.flyToPoint(c.lat, c.lon, 0.08); }}>
                <span className="nm">{c.name.replace(/ \(.*\)$/, "")}
                  <span className="sub">{c.damage?.share ? `${cap(damageText(c.damage, w))} Seen ${ago(w, c.damage.s)} by ${c.damage.by}.` : "Not looked at since your strike."}{waiting ? ` ${waiting.note.replace(/^.*?: next/, "Next").replace(/ Optical:.*| Radar:.*/, "")}` : ""}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <label className="check-line"><input type="checkbox" checked={checksOn(w, side)} onChange={(e) => s.setChecks(e.target.checked)} /> Satellites photograph the damage after each strike</label>

      {scouts.length > 0 && (
        <>
          <h3 className="sub-h">Enemy scouts in the air ({scouts.length})</h3>
          <ul className="intel-list">
            {scouts.map((x) => (
              <li key={x.id} onClick={() => { useUi.setState({ selectedMissionId: x.id }); s.openSpec(x.equipment, undefined, x.id); s.flyToPoint(x.pos.lat, x.pos.lon, 0.25); }}>
                <Icon eq={x.equipment} /><span className="nm">{x.count > 1 ? `${x.count} × ` : ""}{eqName(x.equipment)}<span className="sub">{x.near ? `watching near ${x.near}` : "in the air"} · seen by {x.by}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

const struckByUs = (w: World, side: "A" | "B", baseId: string) => Object.values(w.missions).some((m) => m.side === side && m.report?.baseId === baseId && m.report.parts.length > 0);

/** A rough, fresh find: what it is, how old, and who is looking, or the button to send someone. */
function Tip({ c }: { c: Contact }) {
  const s = usePanel();
  const w = s.world, t = w.timeS;
  const side = intelSideOf(s);
  const eyes = Object.values(w.missions).filter((m) => m.side === side && m.kind === "flight" && t >= m.leaveS[0]! && t < missionEndS(m) && looksLive(m));
  const looking = eyes.find((m) => distanceM(missionAt(m, t).position, c) <= flightSensor(m)!.rangeKm * 1000);
  const going = eyes.find((m) => m.checking === c.id);
  const last = c.history?.at(-1);
  return (
    <li onClick={() => { s.selectContact(c.id); s.flyToPoint(c.lat, c.lon, 0.12); }}>
      <span className={`lvl lvl-${c.level}`}>!</span>
      <span className="nm">{c.name}
        <span className="sub">{last ? cap(howText(last)) : `Seen by ${c.by}`} {ago(w, c.seenS)}, within {Math.round(c.errorKm)} km · {looking ? `${eqName(looking.equipment)} is looking there` : going ? `${eqName(going.equipment)} is on its way` : "nobody is looking"}</span>
      </span>
      {!looking && !going && <span className="acts"><button className="mini go" onClick={(e) => { e.stopPropagation(); s.lookAt(c.id); }}>Look</button></span>}
    </li>
  );
}

/** Enemy drones and spy planes your radars see now, and your base they are closest to. */
function useScouts() {
  const s = usePanel();
  const side = intelSideOf(s);
  const { world, setup } = s;
  return useMemo(() => {
    const sides = sidesOf(setup);
    const own = Object.values(world.deployment.bases).filter((b) => sides(world.deployment.countries[b.country]?.mapId ?? "") === side);
    return airPicture(world, side, sides, world.timeS).filter((a) => a.kind === "flight" && sensorOf(EQUIPMENT_BY_ID.get(a.equipment))?.kind === "imaging").map((a) => {
      const near = own.map((b) => ({ b, d: distanceM(b, a.pos) })).sort((x, y) => x.d - y.d)[0];
      return { ...a, near: near && near.d < 150_000 ? near.b.name.replace(/ \(.*\)$/, "") : null };
    });
  }, [world, setup, side]);
}

/** How a contact became known, step by step. */
export function HowWeKnow({ c }: { c: Contact }) {
  const steps = c.history ?? [];
  if (!steps.length) return null;
  return (
    <details className="how-know" open={steps.length > 1}>
      <summary>How we know</summary>
      <ol>
        {steps.map((x, i) => <li key={`${x.s}-${i}`}><b>{formatClock(x.s)}</b> {cap(howText(x))}{x.errorKm >= 1 ? `, within ${Math.round(x.errorKm)} km` : ""}</li>)}
        {c.goneS !== null && <li><b>{formatClock(c.goneS)}</b> Looked again: the place was empty</li>}
      </ol>
    </details>
  );
}
