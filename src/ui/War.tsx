import { useEffect, useState } from "react";
import { REGIONS, isControlled, regionOf, type Region, type Side } from "../data";
import { baseState, beforeWar, closedFor, enemyTargets, groundLost, groundOf, isTorpedo, type SideOf, type World, launcherCount, leftOf, sectorsOf, aircraftLost, unitsAt, warStatus } from "../sim";
import { formatDuration } from "./deployView";
import { canHide } from "./StandingOrders";
import { ScenarioCard, ScenariosPage } from "./Scenarios";
import { codeIn } from "./share";
import { usePanel } from "./panel";
import { intelSideOf, sidesOf, useUi } from "./store";
import { StartScreen, YourGames } from "./AccountScreens";
import { Goals } from "./Turns";
import { WhoPick, choiceOf, whoIn } from "./WhoPick";
import { formatClock } from "./clock";

/**
 * The playable war (step 9): the start screen, the briefing, the goals while you play, the end of the
 * war, and the truth replay.
 */
export function WarScreens() {
  const s = usePanel();
  useEffect(() => {
    // A link to a war or a scenario, opened now or pasted into the address bar of a game that is already open.
    const read = () => { if (codeIn(location.hash)) void useUi.getState().openShared(location.hash); };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (s.card) return <ScenarioCard s={s.card.scenario} id={s.card.id} />;
  if (s.scenariosOpen) return <ScenariosPage />;
  if (s.welcome && !s.war) return <StartScreen fresh={<Welcome />} />;
  if (!s.war) return null;
  if (s.war.phase === "briefing") return <Briefing />;
  if (s.war.phase === "ended") return <WarEnd />;
  if (s.war.phase === "replay") return <ReplayBar />;
  return null; // while playing, the goals and the next step are in the panel on the left (WarGoals)
}

/** The start screen: one click starts the war; where it is, who you command and how long it is can be changed first. */
function Welcome() {
  const { startWar, freePlay, showRegion, openBuilder, openScenarios } = usePanel();
  const [c, setWar] = useState(REGIONS[0]!.campaigns[0]!);
  const region = regionOf(c);
  const [who, setWho] = useState(() => whoIn(c));
  const pickRegion = (r: Region) => {
    const next = r.campaigns.find((x) => x.length === c.length) ?? r.campaigns[0]!;
    setWar(next);
    setWho(whoIn(next, who));
    showRegion(r.id);
  };
  return (
    <div className="war-modal" role="dialog" aria-label="Start">
      <div className="war-card">
        <YourGames />
        <div className="war-title">War Sim</div>
        <p>A coalition war game with real countries and their published forces, played on a globe. You see only what your side has found.</p>
        {REGIONS.length > 1 && (
          <>
            <h3>Where is the war?</h3>
            <div className="who-grid" role="radiogroup" aria-label="Where is the war?">
              {REGIONS.map((r) => <button key={r.id} role="radio" aria-checked={r.id === region.id} onClick={() => pickRegion(r)}>{r.name}</button>)}
            </div>
            <p className="muted">{region.about}</p>
          </>
        )}
        <WhoPick c={c} value={who} onChange={setWho} />
        <h3>How long is the war?</h3>
        <div className="who-grid" role="radiogroup" aria-label="How long is the war?">
          {region.campaigns.map((x) => <button key={x.id} role="radio" aria-checked={x.id === c.id} onClick={() => setWar(x)}>{x.length}</button>)}
        </div>
        <p className="muted">{c.about}</p>
        <button className="primary big-btn" onClick={() => startWar(c.id, choiceOf(c, who))}>Play the war: {c.name}{who.who === "two" ? "" : ` · about ${c.playMin} minutes`}</button>
        <h3>Or something else</h3>
        <div className="else-grid">
          <button onClick={() => openBuilder()}><b>Build your own war</b><span>Any countries, forces and goals, as a link</span></button>
          <button onClick={() => openScenarios(true)}><b>Scenarios</b><span>Picked wars, and the ones you made</span></button>
          <button onClick={() => freePlay(region.id)}><b>Free play</b><span>Every country, your own sides, no goals</span></button>
        </div>
      </div>
    </div>
  );
}

const HOW_TO: Record<"attack" | "hold" | "two", [string, string][]> = {
  attack: [
    ["Find targets", "Press 1 Find targets at the top, then Watch next to a missile base. Drones, spy planes and satellites keep that area in sight by themselves."],
    ["Strike", "Press 2 Strike, click what you found (red icons) or an enemy base. The game suggests aircraft and weapons. Press Launch operation."],
    ["Run the clock", "Press ▶ Play at the top right, or Skip ahead. Planning pauses the clock."],
    ["Watch out", "The enemy hides its launchers, sets out dummies and answers your strikes with missiles and drones at your bases. 3 Results shows what happened and why."],
    ["Keep going", "Supplies and repairs, on the left, shows which bases are damaged, which stocks run low and how firm your partners are. Choose there what is repaired first. Each base fires only its own air defence missiles: click a base that runs low to bring it more from another base."],
  ],
  hold: [
    ["Hide", "Under Standing orders on the left, press Hide next to Launchers. They hide between launches: much harder to find, and they move after they fire. They need an hour to come out."],
    ["Fire back", "Press 2 Strike and click an enemy base. The game suggests launchers and missiles. Many at once on one base get through; a few are shot down."],
    ["Look around", "Press 1 Find targets to send your drones out, and to see what your radars have found: ships at sea, and bases the enemy flies from."],
    ["Run the clock", "Press ▶ Play at the top right, or Skip ahead. 3 Results shows what happened and why."],
    ["Keep going", "Supplies and repairs, on the left, shows which missile bases are blocked and how many missiles are left. Choose there which base is dug open first."],
  ],
  two: [
    ["Plan in secret", "The screen is covered when it is time to change places. Only the player whose turn it is looks at it."],
    ["Give orders", "1 Find targets keeps areas in sight with drones and spy planes. 2 Strike sends aircraft and missiles. Nothing moves yet."],
    ["End your turn", "Press End turn at the top right. When both players have done so, the clock runs, and each reads a report of what happened to their side."],
    ["Your goals differ", "The attacker must reach its goals in time. The other side holds out, or hits so hard that the attacker must stop."],
    ["Keep going", "Supplies and repairs, on the left, shows damaged bases, stocks and how firm your partners are."],
  ],
};

function Briefing() {
  const { war, beginWar, startWar, world, setup } = usePanel();
  const [step, setStep] = useState(0);
  if (!war) return null;
  const c = war.campaign;
  const two = war.choice.turnHours !== undefined;
  const basic = HOW_TO[two ? "two" : c.player === c.attacker ? "attack" : "hold"];
  const how = sectorsOf(world, sidesOf(setup)).length ? [...basic, HOW_TO_LAND] : basic;
  return (
    <div className="war-modal" role="dialog" aria-label="Briefing">
      <div className="war-card">
        <div className="war-title">{c.name}</div>
        {step === 0 && !two ? (
          <>
            <h3>Briefing: {c.setup[c.player].name}</h3>
            {c.briefing[c.player].map((p, i) => <p key={i}>{p}</p>)}
            <Goals goals={war.status.goals} lengthH={c.lengthH} defends={c.player !== c.attacker} />
            <button className="primary big-btn" onClick={() => setStep(1)}>Next: how to play</button>
          </>
        ) : (
          <>
            <h3>{two ? `Two players, ${war.choice.turnHours} hour${war.choice.turnHours === 1 ? "" : "s"} a turn` : "How to play"}</h3>
            <ol className="how-to">{how.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ol>
            <p className="prep-note"><b>First, get ready.</b> Before the war you can move your forces and look around for as long as you like. None of that time counts as days of the war, and nobody attacks. The {c.lengthH / 24} days start when you press Start the war{two ? ", after both have ended that turn" : ""}.</p>
            <p className="muted">{two ? `${c.setup.A.name} plans first. Each side's goals come before its first turn.` : "Your goals and what to do next stay in the panel on the left."}</p>
            <div className="row">
              {!two && <button onClick={() => setStep(0)}>Back</button>}
              <button className="primary" onClick={() => beginWar(true)}>Get ready first</button>
              <button onClick={() => beginWar()}>Start the war at once</button>
              {war.shared && <button onClick={() => startWar(c.id)}>Start again</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** A closed base where the player has aircraft or launchers waiting, when its country has not chosen what to repair first. */
function closedHere(s: ReturnType<typeof useUi.getState>): string | null {
  const w = s.world;
  for (const id of Object.keys(w.repairs ?? {})) {
    const b = w.deployment.bases[id]!;
    const st = baseState(w, id);
    const first = w.repairFirst?.[b.country];
    if (st.closedUntilS === null || !isControlled(s.setup, w.deployment.countries[b.country]?.mapId ?? "") || (first && baseState(w, first).parts.length)) continue;
    if (!unitsAt(w.deployment, id).here.some((u) => u.count > 0 && closedFor(w, id, u.cls) !== null)) continue;
    return `${b.name.replace(/ \(.*\)$/, "")} is closed until about ${formatClock(st.closedUntilS)}. Open Supplies and repairs below and press Repair first: it goes twice as fast.`;
  }
  return null;
}

/** Free play before the war: what to do first, and that nobody attacks yet. */
export function BeforeWar() {
  const s = usePanel();
  if (!beforeWar(s.world)) return null;
  const both = s.setup.A.countries.length > 0 && s.setup.B.countries.length > 0;
  return (
    <div className="next-step" role="status">
      <div className="next-step-head">Before the war</div>
      {both ? prepHint(s, intelSideOf(s)) : "Put at least one country on each side. Then move forces and look around for as long as you like: nobody attacks until you press Start the war."}
    </div>
  );
}

/** What to do before the war. */
function prepHint(s: ReturnType<typeof useUi.getState>, side: Side): string {
  const d = s.deployment, own = (iso: string) => isControlled(s.setup, d.countries[iso]?.mapId ?? "");
  const coming = Object.values(d.units).filter((u) => u.move && own(u.country)).length + Object.values(d.bases).filter((b) => b.move && own(b.country)).length;
  const looked = Object.values(s.world.missions).some((m) => m.side === side && m.task === "recon" && own(m.country));
  const start = s.turns ? "Press Start the war at the top right when you are ready: it starts after both have ended that turn." : "Press Start the war at the top right when you are ready.";
  if (coming) return `${coming} ${coming === 1 ? "move is" : "moves are"} under way. ${s.turns ? "End your turns until they have arrived" : "Run the clock, or press Skip ahead and Until all your moves have arrived"}. ${start}`;
  if (!looked) return `Move your forces first: click one of your bases near the enemy and press Bring equipment here. Then look around with 1 Find targets. Flights that stay outside the enemy's borders are safe; over its land they can be shot at. ${start}`;
  return `Move more forces, or look around with 1 Find targets. ${start}`;
}

/** What to do next, for a new player. */
function hint(s: ReturnType<typeof useUi.getState>): string {
  const side = intelSideOf(s);
  const w = s.world;
  if (beforeWar(w)) return prepHint(s, side);
  const go = s.turns ? "Press End turn at the top right when you are done." : "Press ▶ Play at the top right (or Skip ahead) to run the clock.";
  if (s.strike) return "Click targets on the map, check the package on the right, then Launch operation.";
  if (s.draft?.mode === "attack") return "Click the target on the map, then Attack on the right.";
  if (s.draft || s.photoDraft) return "Click the point on the map, then Launch on the right.";
  const yours = Object.values(w.missions).filter((m) => m.side === side && isControlled(s.setup, w.deployment.countries[m.country]?.mapId ?? ""));
  const flying = yours.some((m) => w.timeS < m.arriveS.at(-1)!);
  const launchers = Object.values(w.deployment.units).filter((u) => isControlled(s.setup, u.mapId) && canHide(w, u));
  const shut = closedHere(s);
  if (shut) return shut;
  if (s.war && side !== s.war.campaign.attacker) {
    if (launchers.length && !launchers.some((u) => w.cover?.[u.id]?.on)) return "Hide your launchers first: under Standing orders below, press Hide next to Launchers. The enemy is already looking for them.";
    if (flying && !s.playing) return `Your missiles are on their way. ${go}`;
    if (launchers.length && !yours.some((m) => m.kind === "missile")) return "Now fire back: press 2 Strike and click an enemy base. The game suggests which launchers fire. Aim many missiles at one base, so that some get through.";
    if (!launchers.length) return `The countries you command have no missile launchers left to fire. ${go}`;
    return "Hit the same bases again until half of their aim points are hit, keep some missiles back, and check 3 Results to see what got through.";
  }
  const found = Object.values(w.intel[side].contacts).filter((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && c.destroyedS === null && !c.struck);
  // A made war can have other goals than launchers.
  if (s.war && !s.war.campaign.goals.some((g) => g.kind === "launchers")) {
    const named = s.war.campaign.goals.find((g) => g.kind === "named");
    if (flying && !s.playing) return `Your missions are ready. ${go}`;
    if (named && !yours.some((m) => m.aim)) return `Your goal is ${named.bases.map((id) => (w.deployment.bases[id]?.name ?? "").replace(/ \(.*\)$/, "")).filter(Boolean).join(" and ")}. Press 1 Find targets to look at it first, then 2 Strike and click it on the map.`;
    if (!yours.some((m) => m.task === "recon")) return "Look around first: press 1 Find targets at the top, then Watch next to an enemy base. Drones and spy planes take turns there by themselves.";
    return "Press 2 Strike and click an enemy base or a red icon. Hit the same base again until enough of its aim points are hit. 3 Results shows what got through.";
  }
  if (!yours.some((m) => m.task === "recon") && !found.length) return "Find the launchers first: press 1 Find targets at the top, then Watch next to an enemy missile base. Drones and spy planes take turns there by themselves.";
  if (found.length) return `You know of ${found.length} launcher group${found.length === 1 ? "" : "s"} not yet struck. Press 2 Strike and click them (red icons) before they move.`;
  if (flying && !s.playing) return `Your missions are ready. ${go}`;
  return "Keep looking: send more drones and spy planes, and strike the missile bases themselves (2 Strike, then click the base).";
}

/** The war's goals, the time left and what to do next, for the panel on the left. */
export function WarGoals() {
  const s = usePanel();
  const war = s.war!;
  const st = war.status;
  const side = s.turns ? intelSideOf(s) : war.campaign.player;
  const yours = st.goals.filter((g) => !g.limit).length, theirs = st.goals.length - yours;
  return (
    <>
      {war.phase === "playing" && (
        <div className="next-step" role="status">
          <div className="next-step-head">{beforeWar(s.world) ? "Before the war" : "What to do next"}</div>
          {hint(s)}
        </div>
      )}
      <h2>Your goals</h2>
      <div className="card goals">
        <div className="row-between">
          <b>{beforeWar(s.world) ? `${war.campaign.lengthH / 24} days, not started yet` : `${formatDuration(st.leftS)} left`}</b>
          <span className="muted">score {st.score}</span>
        </div>
        {side !== war.campaign.attacker && <p className="goal-note">Hold out until the time ends{yours ? `, or reach ${yours === 1 ? "the first goal" : `one of the first ${["", "", "two", "three", "four", "five"][yours] ?? yours} goals`}` : ""}. You lose when the enemy has met {theirs === 1 ? "its goal" : theirs === 2 ? "both of its goals" : "all of its goals"}.</p>}
        {[...st.goals].sort((x, y) => (side === war.campaign.attacker ? 0 : Number(x.limit) - Number(y.limit))).map((g, i) => (
          <div key={i} className={`goal ${g.limit ? "limit" : ""} ${g.met && !g.limit ? "met" : ""}`}>
            <div className="goal-text">{g.enemy ? "" : g.limit ? "Limit: " : g.met ? "✓ " : ""}{g.text}</div>
            <div className="goal-line">
              <div className="goal-bar"><span style={{ width: `${g.progress * 100}%` }} /></div>
              <div className="goal-now">{g.now}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function WarEnd() {
  const s = usePanel();
  const [copied, setCopied] = useState("");
  const war = s.war!;
  const c = war.campaign;
  const st = war.status;
  const side = c.player;
  const enemy = side === "A" ? "B" : "A";
  const two = war.choice.turnHours !== undefined;
  const sides = sidesOf(c.setup); // as at the start of the war
  const final = war.final ?? s.world;
  const l = launcherCount(final, enemy, sides);
  const own = launcherCount(final, side, sides);
  const salvos = (by: Side) => new Set(Object.values(final.missions).filter((m) => m.side === by && m.aim && m.kind === "missile" && !isTorpedo(m)).map((m) => m.op)).size;
  const waves = salvos(enemy), fired = salvos(side);
  const found = Object.values(final.intel[side].contacts).filter((x) => x.kind === "group" && !x.decoy).length;
  const dummies = Object.values(final.intel[side].contacts).filter((x) => x.decoy).length;
  const groups = enemyTargets(final, side, sides, final.timeS).filter((g) => g.kind === "group" && !g.decoy).length;
  const winner = st.outcome === "victory" ? side : enemy;
  // Two players: the same end, told for both.
  const theirs = two ? warStatus(final, c, sides, war.startS, enemy) : null;
  const share = async () => {
    const link = s.shareLink();
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied("Link copied. Anyone who opens it sees this war and can play it too."); }
    catch { setCopied(link); }
  };
  return (
    <div className="war-modal" role="dialog" aria-label="The war is over">
      <div className="war-card">
        <div className={`war-title ${two ? "victory" : st.outcome}`}>{two ? `${c.setup[winner].name} wins` : st.outcome === "victory" ? "Victory" : "Defeat"}</div>
        <p>{two && theirs && winner === enemy ? theirs.reason.replace(/^You held/, "It held") : st.reason} The war lasted {formatDuration(final.timeS - war.startS)}, until {formatClock(final.timeS)}. {theirs ? <>Score: {c.setup[side].name} <b>{st.score}</b>, {c.setup[enemy].name} <b>{theirs.score}</b>.</> : <>Score: <b>{st.score}</b> of 100.</>}</p>
        {(["A", "B"] as const).map((x) => { const gone = leftOf(final, x).map((iso) => final.deployment.countries[iso]!.name); return gone.length ? <p key={x} className="muted">Left the {c.setup[x].name}: {gone.join(", ")}.</p> : null; })}
        {theirs && <h3>{c.setup[side].name}</h3>}
        <ul className="goal-list">
          {st.goals.map((g, i) => <li key={i} className={g.enemy ? (g.met ? "good" : "bad") : g.limit ? (g.broken ? "bad" : "") : g.met ? "good" : side === c.attacker ? "bad" : ""}>{g.text}: {g.now}</li>)}
        </ul>
        {theirs ? (
          <p className="muted">
            {c.setup[side].name}: {l.lost} enemy launchers destroyed, {aircraftLost(final, side)} aircraft lost. {c.setup[enemy].name}: {waves} missile and drone attack{waves === 1 ? "" : "s"} fired.
          </p>
        ) : side !== c.attacker ? (
          <p className="muted">
            The enemy destroyed {own.lost} of your {own.total} launchers. You fired {fired} time{fired === 1 ? "" : "s"} with missiles or drones, and the enemy lost {aircraftLost(final, enemy)} aircraft.
          </p>
        ) : (
          <p className="muted">
            You found {found} hidden enemy groups (of about {groups} at the end){dummies ? `, saw through ${dummies} dummies` : ""} and destroyed {l.lost} launchers. The enemy fired {waves} time{waves === 1 ? "" : "s"} at you with missiles or drones.
            You lost {aircraftLost(final, side)} aircraft.
          </p>
        )}
        <GroundEnd world={final} side={side} sides={sides} names={[c.setup[side].name, c.setup[enemy].name]} two={two} />
        <div className="row wrap">
          <button className="primary" onClick={s.openReplay}>Truth replay: see what was really there</button>
          <button onClick={share}>Share this war as a link</button>
          <button onClick={() => s.startWar(war.campaign.id)}>{war.shared ? "Play this war yourself" : "Play again"}</button>
          <button onClick={() => useUi.setState({ war: { ...war, phase: "ended" }, resultsOpen: true })}>Results</button>
          {c.made && <button onClick={() => s.openBuilder({ scenario: c.made!, ...(war.draftId ? { id: war.draftId } : {}) })}>{war.draftId ? "Back to the builder" : "Change this war in the builder"}</button>}
        </div>
        {copied && <p className="copied">{copied}</p>}
      </div>
    </div>
  );
}

/** One more line on how to play, for wars in which armies face each other. */
const HOW_TO_LAND: [string, string] = ["The front on land", "The list on the left shows every sector of the front. Attack sends a group forward, Hold keeps it where it is. Strikes on an enemy group make its next attack weaker."];

/** The war on land at the end: how far the front moved, and what both sides lost on the ground. Nothing when nobody fought there. */
function GroundEnd({ world, side, sides, names, two }: { world: World; side: Side; sides: SideOf; names: readonly [string, string]; two: boolean }) {
  const moved = groundOf(world, side, sides).filter((x) => Math.abs(x.km) >= 0.5).sort((a, b) => Math.abs(b.km) - Math.abs(a.km));
  const sum = (x: Side) => groundLost(world, x, sides).reduce((n, y) => n + y.count, 0);
  const own = sum(side), theirs = sum(side === "A" ? "B" : "A");
  if (!moved.length && !own && !theirs) return null;
  return (
    <p className="muted">
      On land: {moved.length ? moved.map((x) => `${x.km > 0 ? (two ? names[0] : "you") : two ? names[1] : "the enemy"} gained ${Math.round(Math.abs(x.km))} km at ${x.sector.s.name}`).join(", ") : "the front did not move"}.
      {" "}In the fighting on the ground {two ? names[0] : "you"} lost {own} and {two ? names[1] : "the enemy"} {theirs} tanks, vehicles, guns and teams.
    </p>
  );
}

function ReplayBar() {
  const s = usePanel();
  const war = s.war!;
  const [playing, setPlaying] = useState(false);
  const end = war.final!.timeS;
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const st = useUi.getState();
      const w = st.war;
      if (!w || w.phase !== "replay") return;
      if (w.replayT >= end) { setPlaying(false); return; }
      st.setReplayT(w.replayT + 1800);
    }, 250);
    return () => clearInterval(id);
  }, [playing, end]);
  return (
    <div className="replay-bar">
      <b>Truth replay</b>
      <span className="muted">Both sides in full. Dark markers: where enemy groups really were, green-edged if you knew, red-edged if you did not.</span>
      <button onClick={() => setPlaying(!playing)}>{playing ? "❚❚" : "▶"}</button>
      <input type="range" min={war.startS} max={end} step={300} value={war.replayT} onChange={(e) => s.setReplayT(Number(e.target.value))} aria-label="Replay time" />
      <span className="clock">{formatClock(war.replayT)}</span>
      <button onClick={s.closeReplay}>Back to the result</button>
    </div>
  );
}
