import { useEffect, useRef, useState } from "react";
import { EQUIPMENT_BY_ID, isControlled } from "../data";
import {
  CAP_RULES, CAP_TARGETS, areaAt, areaFlights, beforeWar, canScramble, capAreas, capLeft, capOf, engageText, gearChoices, gearOf, isCap, missionAt, restingFlights, strikeLeft, strikeLoad, suggestCaps,
  type AirFight, type AirGear, type CapArea, type CapOrder, type DBase, type Mission, type Side,
} from "../sim";
import { equipmentIcon } from "../render";
import { formatDuration } from "./deployView";
import { formatClock } from "./clock";
import { usePanel, usePick } from "./panel";
import { gearOrder, intelSideOf, sidesOf, warLocked, type useUi } from "./store";
import { GearChoice } from "./PatrolGear";

/** The air-to-air missiles that the fighters you command carry, each once: the choices for a patrol whose fighters are not known yet. */
export function sideMissiles(s: Pick<ReturnType<typeof useUi.getState>, "world" | "setup">, side: Side): AirGear[] {
  const sides = sidesOf(s.setup), types = new Set<string>(), out = new Map<string, AirGear>();
  for (const u of Object.values(s.world.deployment.units)) {
    if (u.count < 1 || types.has(u.equipment) || !isControlled(s.setup, u.mapId) || sides(u.mapId) !== side || !canScramble(EQUIPMENT_BY_ID.get(u.equipment))) continue;
    types.add(u.equipment);
    for (const g of gearChoices(u.equipment)) if (g.id && !out.has(g.id)) out.set(g.id, g);
  }
  return [...out.values()].sort((a, b) => b.reachKm - a.reachKm || a.name.localeCompare(b.name));
}

/** The place and the size of a standing patrol as an order, to change something else about it. */
const sameOrder = (a: CapArea): CapOrder => ({ ...(a.base ? { base: a.base } : { at: a.at }), name: a.name, fighters: a.fighters });

const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const Icon = ({ eq }: { eq: string }) => <span className="mini-icon" dangerouslySetInnerHTML={{ __html: equipmentIcon(eq) }} />;

/** Air patrols, among the standing orders: the places your fighters stay over, ideas for more, and where allies patrol. */
export function AirPatrols() {
  const s = usePanel();
  const [adding, setAdding] = useState(false);
  const w = s.world, side = intelSideOf(s), sides = sidesOf(s.setup);
  const have = Object.values(w.deployment.units).some((u) => u.count > 0 && isControlled(s.setup, u.mapId) && sides(u.mapId) === side && canScramble(EQUIPMENT_BY_ID.get(u.equipment)));
  const areas = capAreas(w, side);
  const mine = areas.filter((a) => !a.by), theirs = areas.filter((a) => a.by);
  if (warLocked(s) || (!have && !theirs.length)) return null;
  const ideas = adding ? suggestCaps(w, side, sides, 5) : [];
  const gear = s.patrolGear;
  return (
    <div className="standing air-patrols">
      <div className="standing-name">Air patrols{mine.length ? ` (${mine.length})` : ""}</div>
      {!mine.length && have && <p className="hint">Fighters already in the air go by themselves for enemy aircraft that attack up to {CAP_RULES.chaseKm} km away. The nearest goes first.</p>}
      {mine.map((a) => <PatrolCard key={a.id} a={a} />)}
      {have && !adding && (
        <div className="row cap-new">
          <button onClick={() => setAdding(true)} title="Two or four fighters stay over a base or a point, day and night">Add an air patrol…</button>
          <button onClick={() => { setAdding(false); s.startSquad(); }} aria-pressed={!!s.squadDraft} title="A whole squadron patrols a region of the map">Send a squadron…</button>
        </div>
      )}
      {adding && (
        <div className="cap-add">
          <GearChoice choices={sideMissiles(s, side)} weapon={gear.weapon} engage={gear.engage} usual="The usual one of each fighter"
            onWeapon={(weapon) => s.setPatrolGear({ weapon })} onEngage={(engage) => s.setPatrolGear({ engage })} />
          {gear.weapon && <p className="hint">Fighters that carry it go first. Others take their usual missile.</p>}
          <ul className="units watch-ideas">
            {ideas.map((x) => (
              <li key={x.base}>
                <button className="nm as-link" onClick={() => { const b = w.deployment.bases[x.base]; if (b) s.flyToPoint(b.lat, b.lon, 0.2); }} title="Show on the map">{x.name}<span className="sub">{x.why}</span></button>
                <span className="acts"><button className="mini go" onClick={() => { s.addCap({ base: x.base, name: x.name, fighters: 2, ...gearOrder(gear) }); setAdding(false); }}>Patrol</button></span>
              </li>
            ))}
          </ul>
          {!ideas.length && <p className="hint">No other base of yours is near an enemy air base.</p>}
          <div className="row">
            <button aria-pressed={s.tool === "cap"} onClick={() => { s.startCap(); setAdding(false); }}>Another place…</button>
            <button onClick={() => setAdding(false)}>Close</button>
          </div>
        </div>
      )}
      {theirs.length > 0 && <p className="hint">Allies also patrol over {[...new Set(theirs.map((a) => a.name))].join(", ")}.</p>}
    </div>
  );
}

/** What a flight of a patrol is doing, in a few words. */
export function patrolState(m: Mission, t: number, relief: boolean): string {
  if (m.cap?.chase) return `going for attackers, meet at ${formatClock(m.cap.chase.atS)}`;
  const st = missionAt(m, t).status;
  if (st === "holding") return `there now, ${formatDuration((m.cap?.untilS ?? m.leaveS[m.targetIndex]!) - t)} left`;
  return `${relief ? "take over" : "there"} in ${formatDuration(m.arriveS[m.targetIndex]! - t)}`;
}

/** One standing patrol: who is there, who comes next, how many fighters, and the button to end it. */
function PatrolCard({ a }: { a: CapArea }) {
  const s = usePanel();
  const w = s.world, t = w.timeS;
  const focus = usePick((x) => x.capFocus) === a.id;
  const [gearOpen, setGearOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [focus]);
  const flights = areaFlights(w, a.id, t);
  const there = flights.filter((m) => missionAt(m, t).status === "holding" && !m.cap?.chase), away = flights.filter((m) => m.cap?.chase);
  const fights = capOf(w).fights.filter((f) => w.missions[f.cap]?.cap?.area === a.id);
  const kills = fights.reduce((n, f) => n + f.downed.reduce((k, d) => k + d.count, 0), 0), lost = fights.reduce((n, f) => n + f.lost, 0);
  const q = a.squadron, unit = q && w.deployment.units[q.unit];
  // A squadron flies in several flights: those that do the same share a line.
  const relief = there.length + away.length > 0 && (!q || !!q.turns);
  const lines = new Map<string, Mission[]>();
  for (const m of flights) { const k = q ? patrolState(m, t, relief) : m.id; lines.set(k, [...(lines.get(k) ?? []), m]); }
  const back = q && !flights.length ? Math.max(0, ...restingFlights(w, a.id).map((m) => m.freeS)) : 0;
  const show = (m: Mission) => { s.selectMission(m.id); s.openSpec(m.equipment, m.unit, m.id); const p = missionAt(m, t).position; s.flyToPoint(p.lat, p.lon, 0.35); };
  const at = areaAt(w, a);
  // A squadron chooses among the missiles of its own type; any other patrol among those of all your fighters.
  const side = intelSideOf(s);
  const choices = gearOpen ? (unit ? gearChoices(unit.equipment) : sideMissiles(s, side)) : [];
  const flying = flights[0] ? gearOf(flights[0]) : undefined;
  const missile = a.weapon ? choices.find((g) => g.id === a.weapon)?.name ?? flying?.name : flying?.id ? flying.name : null;
  const change = (p: { weapon?: string | null; engage?: CapOrder["engage"] }) => {
    const weapon = p.weapon === undefined ? a.weapon ?? null : p.weapon, engage = [...(p.engage ?? a.engage ?? CAP_TARGETS)];
    s.addCap({ ...sameOrder(a), ...gearOrder({ weapon, engage }) });
  };
  return (
    <div ref={ref} className={`watch-card cap-card${away.length ? " fighting" : a.problem ? " trouble" : there.length ? " on" : ""}${focus ? " focus" : ""}`}>
      <div className="row-between">
        <button className="as-link watch-name" onClick={() => s.flyToPoint(at.lat, at.lon, 0.2)} title="Show on the map">{a.name.replace(/^a /, "A ")}</button>
        <button className="mini" onClick={() => s.stopCap(a.id)} title="End this patrol: its fighters fly home">Stop</button>
      </div>
      {q && <div className="watch-found">{unit?.name ?? "Squadron"} · region {2 * q.radiusKm} km wide · {q.turns ? "in turns" : "all together"}</div>}
      {[...lines.values()].map((ms) => {
        const m = ms[0]!, sum = (f: (x: Mission) => number) => ms.reduce((n, x) => n + f(x), 0);
        return (
          <div key={m.id} className={`watch-line${there.includes(m) ? " now" : m.cap?.chase ? " tip" : ""}`}>
            <Icon eq={m.equipment} />{sum((x) => x.count)} × <button className="as-link" onClick={() => show(m)}>{eqName(m.equipment)}</button> {patrolState(m, t, relief)}{there.includes(m) ? `, ${sum((x) => capLeft(w, x))} missiles` : ""}
          </div>
        );
      })}
      {a.problem && <div className="plan-warn">{a.problem}</div>}
      {!flights.length && !a.problem && <div className="watch-line">{back > t ? `They are flying home or resting. They go again at about ${formatClock(back)}.` : `The next fighters go within ${CAP_RULES.everyMin} minutes.`}</div>}
      {fights.length > 0 && <div className="watch-found">{fights.length} air fight{fights.length === 1 ? "" : "s"}: {kills} attacker{kills === 1 ? "" : "s"} shot down, {lost || "none"} of yours lost</div>}
      {!q && <div className="row cap-size">
        <span className="muted">Fighters in the air</span>
        <div className="seg small" role="radiogroup" aria-label={`Fighters over ${a.name}`}>
          {CAP_RULES.sizes.map((n) => <button key={n} role="radio" aria-checked={a.fighters === n} onClick={() => s.addCap({ ...sameOrder(a), fighters: n, ...gearOrder({ weapon: a.weapon ?? null, engage: [...(a.engage ?? CAP_TARGETS)] }) })} disabled={a.fighters === n}>{n}</button>)}
        </div>
      </div>}
      <div className="gear-line">
        {missile ? `${missile} missiles` : "Usual missiles"} · goes for {engageText(a.engage)}
        {!q && <> · <button className="as-link" onClick={() => setGearOpen(!gearOpen)} aria-expanded={gearOpen}>{gearOpen ? "Close" : "Change"}</button></>}
      </div>
      {gearOpen && !q && (
        <>
          <GearChoice choices={choices} weapon={a.weapon ?? null} engage={a.engage ?? CAP_TARGETS} usual="The usual one of each fighter"
            onWeapon={(weapon) => change({ weapon })} onEngage={(engage) => change({ engage })} />
          <p className="hint">A change counts from the next fighters that take off.</p>
        </>
      )}
    </div>
  );
}

/** In the panel of a base of your side: keeps fighters over it, or ends that. */
export function BasePatrol({ b }: { b: DBase }) {
  const s = usePanel();
  const w = s.world, side = intelSideOf(s), sides = sidesOf(s.setup);
  if (sides(w.deployment.countries[b.country]?.mapId ?? "") !== side) return null;
  const a = capAreas(w, side).find((x) => x.base === b.id && !x.by && !x.squadron);
  const near = Object.values(w.deployment.units).some((u) => u.count > 0 && isControlled(s.setup, u.mapId) && canScramble(EQUIPMENT_BY_ID.get(u.equipment)));
  if (a) return <button onClick={() => s.stopCap(a.id)} title="Its fighters fly home">Stop the air patrol</button>;
  return near ? <button onClick={() => s.addCap({ base: b.id, name: b.name.replace(/ \(.*\)$/, ""), fighters: 2, ...gearOrder(s.patrolGear) })} title={`Two fighters stay in the air over it, day and night, and go for enemy aircraft that attack within ${CAP_RULES.chaseKm} km`}>Air patrol here</button> : null;
}

/** Rows in the drawer of a patrol: its missiles, what it is doing, and the bombs or missiles it carries for a target on the ground. */
export function PatrolRows({ m }: { m: Mission }) {
  const { world: w } = usePanel();
  if (m.lost || w.timeS >= m.arriveS.at(-1)!) return null;
  const load = strikeLoad(m);
  const strike = load && (
    <>
      <tr><td>Also carries</td><td>{strikeLeft(w, m)} × {load.name}, for a target you give it</td></tr>
      {m.attack && <tr><td>Attack</td><td>On its way to attack {m.attack.name} with {m.attack.weapons} × {load.name}; then back to its place</td></tr>}
    </>
  );
  if (!isCap(m)) return strike || null;
  const a = m.cap?.area ? capOf(w).areas[m.cap.area] : undefined;
  const x = m.cap?.chase;
  const g = gearOf(m);
  return (
    <>
      {a && <tr><td>On patrol</td><td>{a.squadron ? `${a.squadron.turns ? "in turns with its squadron" : "with its whole squadron"}, region round ${a.name}` : `over ${a.name}; other fighters take over before it leaves`}</td></tr>}
      <tr><td>Air-to-air missiles</td><td>{capLeft(w, m)} left{g.id ? ` · ${g.name}, fired within ${g.reachKm} km` : ""}</td></tr>
      <tr><td>Orders</td><td>{x ? `Going for attackers: meets them at ${formatClock(x.atS)}` : m.attack ? "On its way to attack a target on the ground. It does not go for enemy aircraft until that is done" : beforeWar(w) ? "Stays there. It does not fire before the war begins" : `Goes by itself for enemy ${engageText(m.engage)} that attack near its place (aircraft up to ${CAP_RULES.chaseKm} km away)`}</td></tr>
      {strike}
    </>
  );
}

/** Fights between patrols and attackers, for Results: yours, and those of the enemy's patrols against your strikes. */
export function AirFights({ side }: { side: Side }) {
  const { world: w } = usePanel();
  const fights = [...capOf(w).fights].filter((f) => f.s <= w.timeS).sort((a, b) => b.s - a.s || a.id.localeCompare(b.id));
  if (!fights.length) return null;
  const mine = fights.filter((f) => f.side === side), theirs = fights.filter((f) => f.side !== side);
  const kills = (xs: AirFight[]) => xs.reduce((n, f) => n + f.downed.reduce((k, d) => k + d.count, 0), 0), lost = (xs: AirFight[]) => xs.reduce((n, f) => n + f.lost, 0);
  return (
    <>
      <h3>Air fights</h3>
      <p className="muted">{[
        mine.length ? `Your patrols shot down ${kills(mine)} attacking aircraft and lost ${lost(mine) === 1 ? "1 fighter" : `${lost(mine)} fighters`}.` : "",
        theirs.length ? `Enemy patrols shot down ${kills(theirs)} of your aircraft and lost ${lost(theirs)}.` : "",
      ].filter(Boolean).join(" ")}</p>
      {fights.map((f) => <FightRow key={f.id} f={f} mine={f.side === side} />)}
    </>
  );
}

function FightRow({ f, mine }: { f: AirFight; mine: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`result-row${mine ? "" : " enemy"}`}>
      <div className="row-between">
        <div>{formatClock(f.s)} · {mine ? "Your" : "Enemy"} {eqName(f.equipment)} on patrol</div>
        <button className="small" onClick={() => setOpen(!open)} aria-expanded={open}>Why?</button>
      </div>
      <div className="result">{f.summary}</div>
      {open && <ul className="why">{f.lines.map((l, i) => <li key={i}>{mine ? l : l.replace(/ \(M\d+\)/, "")}</li>)}</ul>}
    </div>
  );
}
