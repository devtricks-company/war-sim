import { useEffect, useState } from "react";
import { GULF_CAMPAIGN } from "../data";
import { enemyTargets, launcherCount, aircraftLost } from "../sim";
import { formatClock, formatDuration } from "./deployView";
import { intelSideOf, sidesOf, useUi } from "./store";

/**
 * The playable war (step 9): the start screen, the briefing, the goals while you play, the end of the
 * war, and the truth replay.
 */
export function WarScreens() {
  const s = useUi();
  useEffect(() => {
    const h = location.hash;
    if (h.startsWith("#war=")) useUi.getState().loadShared(h.slice(5));
  }, []);
  if (s.welcome && !s.war) return <Welcome />;
  if (!s.war) return null;
  if (s.war.phase === "briefing") return <Briefing />;
  if (s.war.phase === "ended") return <WarEnd />;
  if (s.war.phase === "replay") return <ReplayBar />;
  return null; // while playing, the goals and the next step are in the panel on the left (WarGoals)
}

function Welcome() {
  const { startWar, freePlay } = useUi();
  const c = GULF_CAMPAIGN;
  return (
    <div className="war-modal" role="dialog" aria-label="Start">
      <div className="war-card">
        <div className="war-title">War Sim</div>
        <p>A coalition war game with real countries and their published forces, played on a globe. You see only what your side has found.</p>
        <button className="primary big-btn" onClick={() => startWar(c.id)}>Play the war: {c.name} · about {c.playMin} minutes</button>
        <button className="big-btn" onClick={freePlay}>Free play: set up your own war, no goals</button>
      </div>
    </div>
  );
}

const HOW_TO = [
  ["Find targets", "Press 1 Find targets at the top, pick a drone or spy plane, click a missile base on the map, then Launch. Satellites take photos too."],
  ["Strike", "Press 2 Strike, click what you found (red triangles) or an enemy base. The game suggests aircraft and weapons. Press Launch operation."],
  ["Run the clock", "Press ▶ Play at the top right, or Skip ahead. Planning pauses the clock."],
  ["Watch out", "The enemy answers each strike with missiles and drones. 3 Results shows what happened and why."],
];

function Briefing() {
  const { war, beginWar, startWar } = useUi();
  const [step, setStep] = useState(0);
  if (!war) return null;
  const c = war.campaign;
  return (
    <div className="war-modal" role="dialog" aria-label="Briefing">
      <div className="war-card">
        <div className="war-title">{c.name}</div>
        {step === 0 ? (
          <>
            <h3>Briefing</h3>
            {c.briefing.map((p, i) => <p key={i}>{p}</p>)}
            <h3>To win</h3>
            <ul className="goal-list">{war.status.goals.filter((g) => !g.limit).map((g, i) => <li key={i}>{g.text}</li>)}</ul>
            <h3>You lose if</h3>
            <ul className="goal-list">{war.status.goals.filter((g) => g.limit).map((g, i) => <li key={i}>you break this limit: {g.text.toLowerCase()}</li>)}</ul>
            <p className="muted">Or if {c.lengthH / 24} days pass without the goals met.</p>
            <button className="primary big-btn" onClick={() => setStep(1)}>Next: how to play</button>
          </>
        ) : (
          <>
            <h3>How to play</h3>
            <ol className="how-to">{HOW_TO.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ol>
            <p className="muted">Your goals and what to do next stay in the panel on the left.</p>
            <div className="row">
              <button onClick={() => setStep(0)}>Back</button>
              <button className="primary" onClick={beginWar}>Start the war</button>
              {war.shared && <button onClick={() => startWar(c.id)}>Start again</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** What to do next, for a new player. */
function hint(s: ReturnType<typeof useUi.getState>): string {
  const side = intelSideOf(s);
  const w = s.world;
  if (s.strike) return "Click targets on the map, check the package on the right, then Launch operation.";
  if (s.draft || s.photoDraft) return "Click the point on the map, then Launch on the right.";
  const flying = Object.values(w.missions).some((m) => m.side === side && w.timeS < m.arriveS.at(-1)!);
  const found = Object.values(w.intel[side].contacts).filter((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && !c.struck);
  const anyRecon = Object.values(w.missions).some((m) => m.side === side && m.task === "recon");
  if (!anyRecon) return "Find the launchers first: press 1 Find targets at the top, pick a drone (Global Hawk), click near a missile base in Iran, then Launch.";
  if (found.length) return `You know of ${found.length} launcher group${found.length === 1 ? "" : "s"} not yet struck. Press 2 Strike and click them (red triangles) before they move.`;
  if (flying && !s.playing) return "Your missions are ready. Press ▶ Play at the top right (or Skip ahead) to run the clock.";
  return "Keep looking: send more drones and spy planes, and strike the missile bases themselves (2 Strike, then click the base).";
}

/** The war's goals, the time left and what to do next, for the panel on the left. */
export function WarGoals() {
  const s = useUi();
  const war = s.war!;
  const st = war.status;
  return (
    <>
      {war.phase === "playing" && (
        <div className="next-step" role="status">
          <div className="next-step-head">What to do next</div>
          {hint(s)}
        </div>
      )}
      <h2>Your goals</h2>
      <div className="card goals">
        <div className="row-between">
          <b>{formatDuration(st.leftS)} left</b>
          <span className="muted">score {st.score}</span>
        </div>
        {st.goals.map((g, i) => (
          <div key={i} className={`goal ${g.limit ? "limit" : ""} ${g.met && !g.limit ? "met" : ""}`}>
            <div className="goal-text">{g.limit ? "Limit: " : g.met ? "✓ " : ""}{g.text}</div>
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
  const s = useUi();
  const [copied, setCopied] = useState("");
  const war = s.war!;
  const st = war.status;
  const side = war.campaign.player;
  const enemy = side === "A" ? "B" : "A";
  const sides = sidesOf(s.setup);
  const final = war.final ?? s.world;
  const l = launcherCount(final, enemy, sides);
  const waves = final.waves[enemy].n;
  const found = Object.values(final.intel[side].contacts).filter((c) => c.kind === "group").length;
  const groups = enemyTargets(final, side, sides, final.timeS).filter((g) => g.kind === "group").length;
  const share = async () => {
    const link = s.shareLink();
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied("Link copied. Anyone who opens it sees this war and can play it too."); }
    catch { setCopied(link); }
  };
  return (
    <div className="war-modal" role="dialog" aria-label="The war is over">
      <div className="war-card">
        <div className={`war-title ${st.outcome}`}>{st.outcome === "victory" ? "Victory" : "Defeat"}</div>
        <p>{st.reason} The war lasted {formatDuration(final.timeS - war.startS)}, until {formatClock(final.timeS)}. Score: <b>{st.score}</b> of 100.</p>
        <ul className="goal-list">
          {st.goals.map((g, i) => <li key={i} className={g.limit ? (g.broken ? "bad" : "") : g.met ? "good" : "bad"}>{g.text}: {g.now}</li>)}
        </ul>
        <p className="muted">
          You found {found} hidden enemy groups (of about {groups} at the end) and destroyed {l.lost} launchers. The enemy fired {waves} wave{waves === 1 ? "" : "s"} at you.
          You lost {aircraftLost(final, side)} aircraft.
        </p>
        <div className="row wrap">
          <button className="primary" onClick={s.openReplay}>Truth replay: see what was really there</button>
          <button onClick={share}>Share this war as a link</button>
          <button onClick={() => s.startWar(war.campaign.id)}>{war.shared ? "Play this war yourself" : "Play again"}</button>
          <button onClick={() => useUi.setState({ war: { ...war, phase: "ended" }, resultsOpen: true, rightOpen: true })}>Results</button>
        </div>
        {copied && <p className="copied">{copied}</p>}
      </div>
    </div>
  );
}

function ReplayBar() {
  const s = useUi();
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
