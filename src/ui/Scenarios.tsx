import { useMemo, useState } from "react";
import { COUNTRY_BY_ID, PICKED_SCENARIOS, sideOf, type Scenario, type Side } from "../data";
import { campaignOf, scenarioProblems, scenarioStart, warStatus } from "../sim";
import { SIDE_COLORS } from "./colors";
import { deleteScenario, keeps, savedScenarios } from "./saved";
import { changeCount, countriesIn } from "./scenarioEdit";
import { usePanel } from "./panel";
import { WhoPick, choiceOf, whoIn } from "./WhoPick";

/** The page with scenarios, and the card of one scenario before it is played (step 13). */
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const names = (s: Scenario, side: Side) => s[side].countries.map((id) => COUNTRY_BY_ID.get(id)?.name ?? id).join(", ");
const daysOf = (s: Scenario) => `${s.days} day${s.days === 1 ? "" : "s"}`;

/** One made war: who fights whom, the goals, what was changed, and who you command. */
export function ScenarioCard({ s, id }: { s: Scenario; id?: string | undefined }) {
  const { openCard, startWar, openBuilder, build } = usePanel();
  const c = useMemo(() => campaignOf(s), [s]);
  const { stop, notes } = useMemo(() => scenarioProblems(s), [s]);
  const goals = useMemo(() => (stop.length ? [] : warStatus(scenarioStart(s), c, (m) => sideOf(c.setup, m), 0, s.attacker).goals), [s, c, stop]);
  const [who, setWho] = useState(() => whoIn(c));
  const changed = useMemo(() => (stop.length ? [] : countriesIn(s).flatMap(({ f }) => { const n = changeCount(s, f.id); return n ? [`${f.name} (${n})`] : []; })), [s, stop]);
  const story = s.story[who.who === "B" || (who.who === "some" && who.side === "B") ? "B" : "A"].trim();
  return (
    <div className="war-modal" role="dialog" aria-label={s.name}>
      <div className="war-card">
        <div className="war-title">{s.name}</div>
        <p className="muted">{s.by ? `Made by ${s.by} in the scenario builder` : "Made in the scenario builder"} · {daysOf(s)} · made up, no prediction</p>
        <div className="versus">
          {(["A", "B"] as const).map((x) => (
            <div key={x} style={{ borderColor: SIDE_COLORS[x].you }}><b>{s[x].name}</b><span>{names(s, x) || "nobody yet"}</span></div>
          ))}
        </div>
        {story && <p>{story}</p>}
        {stop.length > 0 ? (
          <div className="plan-refused">This war cannot be played yet:<ul>{stop.map((x) => <li key={x}>{x}</li>)}</ul></div>
        ) : (
          <>
            <h3>What {s[s.attacker].name} must do in {daysOf(s)}</h3>
            <ul className="goal-list">{goals.filter((g) => !g.limit).map((g, i) => <li key={i}>{g.text}</li>)}</ul>
            {goals.some((g) => g.limit) && <><p className="muted">But:</p><ul className="goal-list">{goals.filter((g) => g.limit).map((g, i) => <li key={i}>{g.text}</li>)}</ul></>}
            <p className="muted">{s[other(s.attacker)].name} wins by holding out. {changed.length > 0 ? `Forces changed by the maker: ${changed.join(", ")}.` : "All forces are as they really are."}</p>
            <WhoPick c={c} value={who} onChange={setWho} />
          </>
        )}
        {notes.length > 0 && <ul className="notes">{notes.map((x) => <li key={x}>{x}</li>)}</ul>}
        <button className="primary big-btn" disabled={stop.length > 0} onClick={() => startWar(c, choiceOf(c, who), id)}>Play this war{who.who === "two" ? "" : ` · about ${c.playMin} minutes`}</button>
        <div className="row">
          {!build && <button onClick={() => openBuilder({ scenario: s, ...(id ? { id } : {}) })}>{id ? "Change it in the builder" : "Make your own version in the builder"}</button>}
          <button onClick={() => openCard(null)}>Back</button>
        </div>
      </div>
    </div>
  );
}

/** Picked scenarios, your own, and a box for a link somebody sent you. */
export function ScenariosPage() {
  const { openScenarios, openBuilder, openShared, openCard } = usePanel();
  const [mine, setMine] = useState(savedScenarios);
  const [sure, setSure] = useState<string | null>(null);
  const [text, setText] = useState("");
  return (
    <div className="war-modal" role="dialog" aria-label="Scenarios">
      <div className="war-card wide">
        <div className="row-between"><div className="war-title">Scenarios</div><button onClick={() => openScenarios(false)}>Back</button></div>
        <form className="row copy-row" onSubmit={(e) => { e.preventDefault(); void openShared(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a link somebody sent you" aria-label="Paste a link somebody sent you" />
          <button type="submit" className="primary" disabled={!text.trim()}>Open</button>
        </form>
        <h3>Your scenarios</h3>
        {mine.length === 0 ? <p className="muted">You have not made one yet.</p> : (
          <ul className="scenario-list">
            {mine.map((x) => (
              <li key={x.id}>
                <ScenarioLine s={x.scenario} about={null} />
                <div className="scenario-acts">
                  <button className="primary" onClick={() => openCard(x.scenario, x.id)}>Play</button>
                  <button onClick={() => openBuilder({ scenario: x.scenario, id: x.id })}>Change</button>
                  <button onClick={() => { if (sure !== x.id) { setSure(x.id); return; } deleteScenario(x.id); setSure(null); setMine(savedScenarios()); }} onBlur={() => setSure(null)}>{sure === x.id ? "Really delete?" : "Delete"}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!keeps() && <p className="muted">This page cannot save anything in your browser. Copy the link of your war (4 Share) before you close it.</p>}
        <button onClick={() => openBuilder()}>+ Build a new war</button>
        <h3>Picked scenarios</h3>
        <p className="muted">Made by us with the same builder. Play them, or make your own version. When players share theirs, the best ones come here with their maker's name.</p>
        <ul className="scenario-list">
          {PICKED_SCENARIOS.map((x) => (
            <li key={x.id}>
              <ScenarioLine s={x.scenario} about={x.about} />
              <div className="scenario-acts">
                <button className="primary" onClick={() => openCard(x.scenario)}>Play</button>
                <button onClick={() => openBuilder({ scenario: x.scenario })}>Make your own version</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ScenarioLine({ s, about }: { s: Scenario; about: string | null }) {
  return (
    <div className="scenario-line">
      <b>{s.name}</b>{s.by && <span className="muted"> by {s.by}</span>}
      <div className="scenario-sides">
        {(["A", "B"] as const).map((x) => <span key={x}><span className="dot inline" style={{ background: SIDE_COLORS[x].you }} /> {names(s, x) || "nobody yet"}</span>)}
        <span className="muted">{daysOf(s)}</span>
      </div>
      {about && <p>{about}</p>}
    </div>
  );
}
