import { usePanel, usePick } from "./panel";
import { EQUIPMENT_BY_ID, type Equipment, type KitLine, type SwapSensorId } from "../data";
import { HIGH_RULES, NETWORK_RULES, filmReadyS, fittedOn, heightKm, highFlightOf, highPhase, pilotsOf, pilotRestH, type Mission } from "../sim";
import { Num } from "./CapabilitySheet";
import { formatClock } from "./deployView";


/**
 * The screen parts of an aircraft that flies close to space (the U-2 Dragon Lady): the choice of its
 * sensor when planning, what the flight is doing now, and how it works, in its drawer.
 */

const swapsOf = (equipment: string) => { const e = EQUIPMENT_BY_ID.get(equipment); return e?.kind === "aircraft" ? e.swapSensors : undefined; };

/** Which sensor goes along on a reconnaissance flight. The game picks one that fits the weather; the player can take another. */
export function SensorChoice({ equipment }: { equipment: string }) {
  const { draft, editDraft } = usePanel();
  const all = swapsOf(equipment);
  if (!all || !draft || draft.task !== "recon") return null;
  const planned = draft.plan?.ok ? draft.plan.value.missions[0]?.sensor : undefined;
  const now = draft.sensor ?? planned;
  const x = all.find((s) => s.id === now);
  return (
    <div className="sensor-choice">
      <div className="muted">Sensor</div>
      <div className="seg small" role="radiogroup" aria-label="Sensor">
        {all.map((s) => <button key={s.id} role="radio" aria-checked={now === s.id} onClick={() => editDraft({ sensor: s.id })}>{s.short}</button>)}
      </div>
      <p className="hint">{x ? <><b>{x.name}.</b> {x.does}</> : "Chosen for you by the weather over the point. You can take another."}</p>
      {x && draft.sensor === undefined && <p className="hint">{x.id === "camera" ? "Chosen for you: the sky over the point stays clear." : "Chosen for you: it sees through cloud."}</p>}
    </div>
  );
}

/** What the sensor on board of this flight will show, in one or two sentences; null for aircraft that cannot swap sensors. */
export function sensorText(m: Mission): string | null {
  const x = fittedOn(m);
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!x || e?.kind !== "aircraft") return null;
  const km = Math.round(x.rangeKm.value);
  const ready = filmReadyS(m);
  const sees = x.id === "film"
    ? `Photographs everything within ${km} km by day.${ready === null ? "" : ` You see the pictures at ${formatClock(ready)}, when the film is home and developed.`}`
    : `Sees launchers, air defence and what is in bases within ${km} km${x.id === "radar" ? ", also through cloud, and follows launchers that drive" : ", in finer detail than radar"}.`;
  return e.listening ? `${sees} Its receivers hear enemy radars within ${Math.round(e.listening.rangeKm.value)} km.` : sees;
}

/** How many pilots of this unit are rested. */
export function PilotsLine({ unitId }: { unitId: string }) {
  const world = usePick((s) => s.world);
  const p = pilotsOf(world, unitId);
  if (!p) return null;
  return <p className="hint">{p.ready} of {p.all} pilots rested{p.nextS === null ? "" : `, the next one at ${formatClock(p.nextS)}`}. Each flies alone and rests up to 3 days after a long flight.</p>;
}

/** Rows for a flight's drawer: height, what it is doing, the sensor on board, its film and its landing. */
export function HighFlightRows({ m }: { m: Mission }) {
  const world = usePick((s) => s.world);
  const t = world.timeS;
  const hi = highFlightOf(m.equipment);
  if (!hi) return null;
  const h = heightKm(m, t);
  const phase = highPhase(m, t);
  const x = fittedOn(m);
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  const ready = filmReadyS(m);
  const hours = (m.arriveS.at(-1)! - m.leaveS[0]!) / 3600;
  return (
    <>
      {phase && <tr className="now"><td>Now</td><td>{phase.text}</td></tr>}
      {h !== null && h > 0 && !(m.lost && t >= m.lost.s) && <tr><td>Height</td><td>{h.toFixed(1)} km ({(Math.round(h * 32.808) * 100).toLocaleString("en-GB")} ft)</td></tr>}
      {x && <tr><td>Sensor on board</td><td>{x.name}, {Math.round(x.rangeKm.value)} km</td></tr>}
      {x?.id === "film" && <tr><td>Film</td><td>{m.lost && t >= m.lost.s ? "Lost with the aircraft"
        : m.filmDone !== undefined ? `Developed at ${formatClock(m.filmDone)}: what it shows is on your map`
        : ready !== null ? `Can be seen at ${formatClock(ready)}, ${x.developH?.value ?? 0} hours after landing` : "None"}</td></tr>}
      {e?.kind === "aircraft" && e.listening && <tr><td>Listens</td><td>For enemy radars within {Math.round(e.listening.rangeKm.value)} km</td></tr>}
      {!m.lost && hours > 0 && <tr><td>Pilot</td><td>{hours.toFixed(1)} h alone in the pressure suit, then {pilotRestH(hi, hours)} h of rest</td></tr>}
      {m.landing && <tr><td>Landing</td><td>{m.landing.hard ? "Hard landing: it needs repairs" : "Good landing"}. {m.landing.why}</td></tr>}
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

/** How it flies, sees, passes on data and lands: the sections of its drawer. */
export function HighFlightSpecs({ e }: { e: Extract<Equipment, { kind: "aircraft" }> }) {
  const hi = e.highFlight;
  if (!hi) return null;
  const nameOf = (id: string) => EQUIPMENT_BY_ID.get(id)?.name.split(" ")[0] ?? id;
  const best: Record<SwapSensorId, string> = {
    radar: "Any weather, and launchers that drive",
    camera: `Clear sky: finds hidden groups ${HIGH_RULES.find.camera} times as often as radar`,
    film: `Clear days: finds ${HIGH_RULES.find.film} times as often, and dummies never fool it`,
  };
  return (
    <>
      <h3 className="sub-h">Flying at the edge of space</h3>
      <table className="spec-table">
        <tbody>
          <tr><td>Cruises at, km</td><td><Num s={hi.heightKm} /></td></tr>
          <tr><td>Climbs to 15 km in, minutes</td><td><Num s={hi.climbFastMin} /></td></tr>
          <tr><td>Between too slow and too fast, knots</td><td><Num s={hi.speedMarginKn} /></td></tr>
          <tr><td>Air in the cockpit as thin as at, km</td><td><Num s={hi.cabinKm} /></td></tr>
          <tr><td>Pure oxygen before take-off, minutes</td><td><Num s={hi.oxygenMin} /></td></tr>
          <tr><td>Longest flight for its one pilot, hours</td><td><Num s={hi.maxFlightH} /></td></tr>
          <tr><td>Pilots for each aircraft</td><td><Num s={hi.pilotsPerAircraft} /></td></tr>
        </tbody>
      </table>
      <Kit rows={hi.flying} />
      <p className="hint">In the game: air defence that cannot shoot that high, such as Tor and Hawk, cannot touch it. S-300, Bavar-373 and 3rd Khordad can, and it cannot dodge: their shots hit {HIGH_RULES.noDodge} times as often. Pilots rest {hi.recovery.at(-1)!.restH.value} to {hi.recovery[0]!.restH.value} hours after a flight, so a unit can run out of them.</p>

      {e.swapSensors && (
        <>
          <h3 className="sub-h">Sensors: one is fitted for each flight</h3>
          <table className="spec-table weasel-kit">
            <thead><tr><td>Sensor</td><td>What it does</td><td>Sees, km</td></tr></thead>
            <tbody>
              {e.swapSensors.map((s) => (
                <tr key={s.id}>
                  <td><a href={s.source} target="_blank" rel="noreferrer">{s.name}</a></td>
                  <td>{s.does} <span className="muted">{s.where}.</span> <b>{best[s.id]}.</b></td>
                  <td><Num s={s.rangeKm} /></td>
                </tr>
              ))}
              {e.listening && <tr><td><a href={e.listening.source} target="_blank" rel="noreferrer">{e.listening.name}</a></td><td>{e.listening.does} <span className="muted">{e.listening.where}.</span></td><td><Num s={e.listening.rangeKm} /></td></tr>}
            </tbody>
          </table>
          <p className="hint">It can lift <Num s={hi.sensorLoadKg} /> kg of sensors. You choose the sensor when you plan a flight. How often each one finds something is a game value.</p>
        </>
      )}

      {e.relay && (
        <>
          <h3 className="sub-h">Data link in the sky</h3>
          <p>{e.relay.does}</p>
          <table className="spec-table">
            <tbody>
              <tr><td>Reaches out to, km</td><td><Num s={e.relay.rangeKm} /></td></tr>
              {e.relay.links.map((l) => <tr key={l.name}><td>{l.name}</td><td>{l.to ? l.to.map(nameOf).filter((x, i, a) => a.indexOf(x) === i).join(", ") : "All other aircraft, ships and air defence of the network"}</td></tr>)}
            </tbody>
          </table>
          <p className="hint">In the game: with a U-2 near the target, aircraft and missiles on their way are sent the new place of a launcher group that moved up to {HIGH_RULES.relayRedirectKm} km ({NETWORK_RULES.redirectKm} km without it), and your countries keep sharing one picture when their command post is hit.</p>
        </>
      )}

      <h3 className="sub-h">Take-off and landing</h3>
      <Kit rows={hi.landing} />
      <table className="spec-table"><tbody><tr><td>Most side wind on landing, knots</td><td><Num s={hi.crosswindKn} /></td></tr></tbody></table>
      <p className="hint">In the game: about {Math.round(HIGH_RULES.hardLanding * 100)} in 100 landings are hard ones, more after {HIGH_RULES.tiredH} hours in the air, in bad weather, and most of all on a damaged runway. The aircraft then needs {HIGH_RULES.hardLandingH} hours of repair. At a new base it can fly {HIGH_RULES.teamH} hours after it arrives, when its crew, chase car and fuel have followed.</p>
    </>
  );
}
