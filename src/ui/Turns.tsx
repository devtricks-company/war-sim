import { SIDE_COLORS } from "./colors";
import { formatDuration } from "./deployView";
import { baseState, beforeWar, isSiteStore, launcherCount, supplyRows, type Mission } from "../sim";
import { EQUIPMENT_BY_ID } from "../data";
import { usePanel } from "./panel";
import { enemyMissionName, incomingAt, ownTarget, sidesOf } from "./store";
import { formatClock } from "./clock";

/**
 * Two players on one computer (step 10). While the computer changes hands the whole screen is covered;
 * then the next player reads what happened since their last turn, plans, and ends the turn.
 */
export function TurnScreens() {
  const s = usePanel();
  const tn = s.turns;
  if (!tn || tn.phase === "plan" || (s.war && s.war.phase !== "playing")) return null;
  const name = s.setup[tn.who].name;
  const color = SIDE_COLORS[tn.who].you;
  return (
    <div className="war-modal turn-cover" role="dialog" aria-label={tn.phase === "cover" ? "Change players" : "Since your last turn"}>
      <div className="war-card" style={{ borderTop: `4px solid ${color}` }}>
        {tn.phase === "cover" ? (
          <>
            <div className="war-title">{name}</div>
            <p>It is your turn. Game time: {formatClock(s.world.timeS)}, turn {tn.round}.</p>
            <p className="muted">The other player should not look at the screen now. Press the button when only you can see it.</p>
            <button className="primary big-btn" onClick={s.turnReady}>I play {name}. Show me</button>
          </>
        ) : tn.round === 1 ? <FirstTurn /> : <Since />}
      </div>
    </div>
  );
}

/** Before the first turn of a war: this side's briefing and what it must do to win. */
function FirstTurn() {
  const s = usePanel();
  const side = s.turns!.who;
  const war = s.war!;
  const goals = war.status.goals;
  return (
    <>
      <div className="war-title">{s.setup[side].name}</div>
      {war.campaign.briefing[side].map((p, i) => <p key={i}>{p}</p>)}
      <Goals goals={goals} lengthH={war.campaign.lengthH} defends={side !== war.campaign.attacker} />
      <button className="primary big-btn" onClick={s.turnReady}>Plan my first turn</button>
    </>
  );
}

/** What it takes to win and to lose, as lists. For the briefing of one side. */
export function Goals({ goals, lengthH, defends }: { goals: { text: string; limit: boolean; enemy?: true }[]; lengthH: number; defends: boolean }) {
  const win = goals.filter((g) => !g.limit);
  const lose = goals.filter((g) => g.limit);
  const days = `${lengthH / 24} day${lengthH === 24 ? "" : "s"}`;
  return defends ? (
    <>
      <h3>You win if you do one of these</h3>
      <ul className="goal-list">
        <li>Hold out for {days}</li>
        {win.map((g, i) => <li key={i}>{g.text}</li>)}
      </ul>
      <h3>You lose if the enemy does all of this in time</h3>
      <ul className="goal-list">{lose.map((g, i) => <li key={i}>{g.text.replace(/^The enemy wants to (.)/, (_, c: string) => c.toUpperCase())}</li>)}</ul>
    </>
  ) : (
    <>
      <h3>To win</h3>
      <ul className="goal-list">{win.map((g, i) => <li key={i}>{g.text}</li>)}</ul>
      <h3>You lose if</h3>
      <ul className="goal-list">
        {lose.map((g, i) => <li key={i}>you break this limit: {g.text.charAt(0).toLowerCase() + g.text.slice(1)}</li>)}
        {lose.length === 0 && <li>{days} pass without the goals met</li>}
      </ul>
      {lose.length > 0 && <p className="muted">Or if {days} pass without the goals met.</p>}
    </>
  );
}

/** What this side knows of the hours since it last planned: its strikes, enemy hits, losses, what it found. */
function Since() {
  const s = usePanel();
  const tn = s.turns!;
  const side = tn.who;
  const sides = sidesOf(s.war?.campaign.setup ?? s.setup); // from the start: hits on a country that has left since count too
  const w = s.world;
  const now = w.timeS;
  const landed = Object.values(w.missions).filter((m) => m.result && !m.cargo && !m.parent && m.arriveS[m.targetIndex]! > tn.sinceS)
    .sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]!);
  const mine = landed.filter((m) => m.side === side);
  const atUs = landed.filter((m) => m.side !== side && ownTarget(w, m, side, sides));
  const downed = Object.values(w.missions).filter((m) => m.side === side).flatMap((m) => [
    ...(m.downed ?? []).filter((d) => d.s > tn.sinceS).map((d) => ({ s: d.s, why: d.why })),
    ...(m.lost && m.lost.s > tn.sinceS ? [{ s: m.lost.s, why: m.lost.why }] : []),
  ]).sort((a, b) => a.s - b.s);
  const found = Object.values(w.intel[side].contacts).filter((c) => c.kind === "group" && !c.decoy && c.destroyedS === null && c.goneS === null && c.seenS > tn.sinceS);
  const coming = incomingAt(w, side, sides);
  const own = launcherCount(w, side, sides);
  const isos = Object.entries(w.deployment.countries).filter(([, c]) => sides(c.mapId) === side).map(([iso]) => iso);
  const gone = Object.entries(w.left ?? {}).filter(([, l]) => l.s > tn.sinceS).map(([iso, l]) => ({ iso, l, name: w.deployment.countries[iso]!.name }));
  const closed = Object.keys(w.repairs ?? {}).flatMap((id) => {
    const b = w.deployment.bases[id]!, st = baseState(w, id);
    return isos.includes(b.country) && !w.left?.[b.country] && st.closedUntilS !== null ? [`${b.name.replace(/ \(.*\)$/, "")} (until about ${formatClock(st.closedUntilS)})`] : [];
  });
  const low = isos.filter((iso) => !w.left?.[iso]).flatMap((iso) => supplyRows(w, iso).filter((r) => r.low && isSiteStore(r.equipment)).map((r) => `${EQUIPMENT_BY_ID.get(r.equipment)?.name} in ${w.deployment.countries[iso]!.name}`));
  const line = (m: Mission, name: string) => (
    <li key={m.id}><b>{formatClock(m.arriveS[m.targetIndex]!)}</b> {name}. {(m.result ?? "").split(": ").slice(1).join(": ").split(" (")[0]}</li>
  );
  const nothing = !gone.length && !mine.length && !atUs.length && !downed.length && !found.length;
  return (
    <>
      <div className="war-title">Since your last turn</div>
      {s.world.beganS === now && <p className="prep-note"><b>The war begins now.</b> Its days count from here, and both sides may attack.</p>}
      <p className="muted">{s.setup[side].name} · {formatDuration(now - tn.sinceS)} passed. It is {formatClock(now)} now.{beforeWar(s.world) ? " The war has not begun." : s.war ? ` ${formatDuration(s.war.status.leftS)} of the war left.` : ""}</p>
      {coming.length > 0 && <p className="plan-warn">Coming at you now: {coming.map((m) => enemyMissionName(m)).join("; ")}.</p>}
      {gone.length > 0 && <><h3>Left the war</h3><ul className="since-list">{gone.map((g) => <li key={g.iso}><b>{formatClock(g.l.s)}</b> {g.name} left {g.l.side === side ? "your coalition: its bases can no longer be used" : "the other coalition: do not attack it any more"}.</li>)}</ul></>}
      {closed.length > 0 && <p className="plan-warn">Closed for repairs: {closed.join("; ")}. Open Supplies and repairs on the left to choose what is repaired first.</p>}
      {low.length > 0 && <p className="muted">Interceptors running low: {low.slice(0, 5).join(", ")}{low.length > 5 ? ` and ${low.length - 5} more` : ""}.</p>}
      {mine.length > 0 && <><h3>Your strikes</h3><ul className="since-list">{mine.map((m) => line(m, `${m.name}${m.aim ? ` at ${m.aim.name}` : ""}`))}</ul></>}
      {atUs.length > 0 && <><h3>Enemy attacks on you</h3><ul className="since-list">{atUs.map((m) => line(m, enemyMissionName(m)))}</ul></>}
      {downed.length > 0 && <><h3>Your aircraft lost</h3><ul className="since-list">{downed.map((d, i) => <li key={i}><b>{formatClock(d.s)}</b> {d.why}</li>)}</ul></>}
      {found.length > 0 && <><h3>Seen in these hours</h3><p>{found.length} hidden enemy group{found.length === 1 ? "" : "s"}, still there at the last look. They are the red icons on the map.</p></>}
      {own.total > 0 && own.lost > 0 && <p className="muted">You have lost {own.lost} of {own.total} launchers so far.</p>}
      {nothing && <p>Nothing to report: no strikes landed, nothing hit you and nothing new was found.</p>}
      <button className="primary big-btn" onClick={s.turnReady}>Plan this turn</button>
    </>
  );
}
