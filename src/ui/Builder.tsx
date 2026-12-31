import { useEffect, useState } from "react";
import { COUNTRY_BY_ID, REGIONS, SCENARIO_LIMITS, WORLD, sideOf, type Side } from "../data";
import { countSide, scenarioFiles, scenarioProblems } from "../sim";
import { ForcesTab } from "./BuilderForces";
import { GoalsTab } from "./BuilderGoals";
import { SIDE_COLORS } from "./colors";
import { keeps } from "./saved";
import { countriesIn, withCountry } from "./scenarioEdit";
import { linkTo, linksStayHere, scenarioCode } from "./share";
import { usePanel } from "./panel";
import { type Brush, type BuildTab } from "./store";

/**
 * The scenario builder (step 13): the panel on the left in which a war is made, while the map shows its start.
 * Four steps, in any order: who is on which side, their forces, the goals, and the link. Everything is kept at once.
 */
const TABS: { id: BuildTab; label: string }[] = [
  { id: "sides", label: "1 Sides" }, { id: "forces", label: "2 Forces" }, { id: "goals", label: "3 Goals" }, { id: "share", label: "4 Share" },
];

export function Builder() {
  const { build, setBuild, changeScenario } = usePanel();
  if (!build) return null;
  const s = build.scenario;
  const { stop } = scenarioProblems(s);
  return (
    <div className="builder">
      <input className="coalition-name builder-name" value={s.name} maxLength={SCENARIO_LIMITS.name} aria-label="Name of your war" onChange={(e) => changeScenario((x) => ({ ...x, name: e.target.value }))} />
      <div className="seg" role="tablist" aria-label="Steps">
        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={build.tab === t.id} onClick={() => setBuild({ tab: t.id })}>{t.label}</button>)}
      </div>
      {build.tab === "sides" && <SidesTab />}
      {build.tab === "forces" && <ForcesTab />}
      {build.tab === "goals" && <GoalsTab />}
      {build.tab === "share" && <ShareTab stop={stop} />}
      {build.tab !== "share" && (
        <div className="builder-foot">
          {stop.length > 0 ? <p className="hint">Still to do: {stop[0]}</p> : <p className="hint ready">Ready to play.</p>}
          <button className="primary" onClick={() => setBuild({ tab: TABS[TABS.findIndex((t) => t.id === build.tab) + 1]!.id })}>Next: {TABS[TABS.findIndex((t) => t.id === build.tab) + 1]!.label.slice(2)}</button>
        </div>
      )}
    </div>
  );
}

/** The bar at the top while a war is being made. */
export function BuilderBar() {
  const { build, openCard, closeBuilder, openSheet, sheetId } = usePanel();
  if (!build) return null;
  const { stop } = scenarioProblems(build.scenario);
  const first = countriesIn(build.scenario)[0];
  return (
    <>
      <span className="muted builder-tag">Scenario builder</span>
      <nav className="main-actions"><button disabled={!first} onClick={() => openSheet(sheetId ? null : COUNTRY_BY_ID.has(build.scenario.A.countries[0] ?? "") ? build.scenario.A.countries[0]! : first!.f.mapId)} aria-pressed={!!sheetId} title="Each country's forces as they are in this war">Country forces</button></nav>
      <span className="spacer" />
      <span className="hint saved-note" title={keeps() ? "Every change is saved in this browser at once" : "This page cannot save anything in your browser"}>{keeps() ? "Saved in this browser" : "Not saved: copy the link to keep it"}</span>
      <button className="primary" disabled={stop.length > 0} title={stop[0] ?? "Choose who you command and start"} onClick={() => openCard(build.scenario, build.id)}>▶ Play this war</button>
      <button onClick={closeBuilder}>Close the builder</button>
    </>
  );
}

const BRUSHES: { id: Brush; label: string }[] = [{ id: "A", label: "Side A" }, { id: "B", label: "Side B" }, { id: "neutral", label: "Neither" }, { id: "inspect", label: "Look" }];

function SidesTab() {
  const { build, brush, setBrush, openBuilder } = usePanel();
  const s = build!.scenario;
  const empty = !s.A.countries.length && !s.B.countries.length;
  return (
    <>
      <p className="hint">Choose a side, then click countries on the map. Or start from one of the wars in the game and change it.</p>
      <select className="add-country start-from" value="" onChange={(e) => openBuilder({ campaign: e.target.value })} aria-label="Start from a war in the game">
        <option value="" disabled>{empty ? "Start from a war in the game…" : "Begin again from a war in the game…"}</option>
        {REGIONS.map((r) => <optgroup key={r.id} label={r.name}>{r.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.length})</option>)}</optgroup>)}
      </select>
      <h2>Click a country to put it on</h2>
      <div className="seg grid4" role="radiogroup" aria-label="Click a country to put it on">
        {BRUSHES.map((b) => <button key={b.id} role="radio" aria-checked={brush === b.id} className={`brush-${b.id}`} onClick={() => setBrush(b.id)}>{b.label}</button>)}
      </div>
      <SideBox side="A" />
      <SideBox side="B" />
      <p className="hint">{WORLD.forces.length} countries have forces in the game. A country's bases appear on the map when you put it on a side.</p>
    </>
  );
}

function SideBox({ side }: { side: Side }) {
  const { build, setup, changeScenario, setBuild, select, selectedId, flyToCountry, assignCountry } = usePanel();
  const s = build!.scenario, c = s[side];
  const files = scenarioFiles(s)[side];
  const n = countSide(files);
  return (
    <section className="coalition" style={{ borderColor: SIDE_COLORS[side].you }}>
      <div className="side-tag" style={{ color: SIDE_COLORS[side].you }}>Side {side}</div>
      <input className="coalition-name" value={c.name} maxLength={40} aria-label={`Name of side ${side}`} onChange={(e) => changeScenario((x) => ({ ...x, [side]: { ...x[side], name: e.target.value } }))} />
      {c.countries.length === 0 ? <p className="empty">No countries yet.</p> : (
        <ul>
          {c.countries.map((id) => {
            const iso = files.find((f) => f.mapId === id)?.id;
            return (
              <li key={id} className={id === selectedId ? "selected" : ""}>
                <button className="link" onClick={() => { select(id); flyToCountry(id); }}><span className="dot" style={{ background: SIDE_COLORS[side].you }} />{COUNTRY_BY_ID.get(id)?.name ?? id}</button>
                {iso && <button className="chip ai" onClick={() => setBuild({ tab: "forces", country: iso })} title="Change its forces">Forces</button>}
                <button className="x" onClick={() => assignCountry(id, "neutral")} title="Take it out of this war" aria-label={`Take ${COUNTRY_BY_ID.get(id)?.name ?? id} out of this war`}>×</button>
              </li>
            );
          })}
        </ul>
      )}
      <select className="add-country" value="" onChange={(e) => { const id = e.target.value; if (changeScenario((x) => withCountry(x, id, side))) flyToCountry(id); }} aria-label={`Add a country to side ${side}`}>
        <option value="" disabled>Add a country…</option>
        {(WORLD.parts ?? []).map((r, i, all) => (
          <optgroup key={r.id} label={r.name}>
            {r.forces.filter((f) => !sideOf(setup, f.mapId) && !all.slice(0, i).some((q) => q.forces.some((x) => x.id === f.id))).map((f) => <option key={f.id} value={f.mapId}>{f.name}</option>)}
          </optgroup>
        ))}
      </select>
      {files.length > 0 && <p className="hint">{[[n.aircraft, "aircraft and drones"], [n.launchers, "launchers"], [n.batteries, "air defence batteries"], [n.ships, "warships"], [n.bases, "bases"]].filter(([k]) => k).map(([k, t]) => `${Math.round(k as number).toLocaleString("en")} ${t}`).join(" · ")}</p>}
    </section>
  );
}

/** Links longer than this are cut off by some chat and mail programs. */
const LONG_LINK = 2000;

function ShareTab({ stop }: { stop: string[] }) {
  const { build, changeScenario, openCard } = usePanel();
  const s = build!.scenario;
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const { notes } = scenarioProblems(s);
  useEffect(() => {
    let now = true;
    setCopied(false);
    void scenarioCode(s).then((code) => { if (now) setLink(linkTo("scenario", code)); });
    return () => { now = false; };
  }, [s]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { (document.getElementById("scenario-link") as HTMLInputElement | null)?.select(); document.execCommand("copy"); }
    setCopied(true);
  };
  return (
    <>
      <label className="field stack">Made by (as you want to be called, or leave it empty)
        <input value={s.by} maxLength={SCENARIO_LIMITS.by} onChange={(e) => changeScenario((x) => ({ ...x, by: e.target.value }))} />
      </label>
      {(["A", "B"] as const).map((side) => (
        <label key={side} className="field stack">What {s[side].name} is told at the start (you may leave it empty)
          <textarea rows={3} value={s.story[side]} maxLength={SCENARIO_LIMITS.story} placeholder="Why is this war fought? What must this side do?" onChange={(e) => changeScenario((x) => ({ ...x, story: { ...x.story, [side]: e.target.value } }))} />
        </label>
      ))}
      <h2>The side you suggest to play</h2>
      <div className="seg" role="radiogroup" aria-label="The side you suggest to play">
        {(["A", "B"] as const).map((x) => <button key={x} role="radio" aria-checked={s.player === x} onClick={() => changeScenario((y) => ({ ...y, player: x }))}>{s[x].name}</button>)}
      </div>
      <h2>Your war as a link</h2>
      {stop.length > 0 ? (
        <div className="plan-refused">Put this right first:<ul>{stop.map((x) => <li key={x}>{x}</li>)}</ul></div>
      ) : (
        <>
          <p className="hint">The whole war is in the link. Whoever opens it can play your war, or change it and make their own. Your copy stays as it is.</p>
          <div className="row copy-row">
            <input id="scenario-link" readOnly value={link} aria-label="Link to your war" onFocus={(e) => e.target.select()} />
            <button className="primary" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
          </div>
          {linksStayHere() && <p className="hint">This copy of the game is not on a public address, so the link does not open by itself for others. They can paste it under Scenarios in their own copy.</p>}
          {link.length > LONG_LINK && <p className="hint">This link is long ({link.length.toLocaleString("en")} characters), because much was changed. Some chat programs cut long links off. If it does not open, send it as an e-mail or in a file.</p>}
          <button className="big-btn" onClick={() => openCard(s, build!.id)}>▶ Play this war</button>
        </>
      )}
      {notes.length > 0 && <><h2>Good to know</h2><ul className="notes">{notes.map((x) => <li key={x}>{x}</li>)}</ul></>}
    </>
  );
}

