import type { ReactNode } from "react";
import { ATTACK_GOALS, SCENARIO_LIMITS, type GoalDef, type ScenarioGoal, type Side, type Stance } from "../data";
import { countSide, endOf, fairGoals, frontOf, isLimit, goalTarget, scenarioFiles, scenarioProblems, suggestGoals, type SideCount } from "../sim";
import { SIDE_COLORS } from "./colors";
import { baseName } from "./scenarioEdit";
import { usePanel } from "./panel";
import { TRIAL_WARS, trialKey, useUi } from "./store";

/** Step 3 of the builder: who must reach what, in how many days, how the computer plays, and a trial of it all. */
const other = (s: Side): Side => (s === "A" ? "B" : "A");
type GoalBase = Extract<ScenarioGoal, { kind: "bases" }>["baseKinds"][number];
const KINDS: { id: GoalBase; label: string }[] = [
  { id: "missile", label: "missile" }, { id: "air", label: "air" }, { id: "naval", label: "naval" }, { id: "air-defence", label: "air defence" }, { id: "army", label: "army" }, { id: "artillery", label: "artillery" }, { id: "command", label: "command" },
];
const STANCES: Record<Stance, string> = { usual: "In its usual way", attack: "Attack from the start", defend: "Only defend" };

export function GoalsTab() {
  const { build, changeScenario, setBuild } = usePanel();
  const s = build!.scenario;
  const files = scenarioFiles(s);
  if (!files.A.length || !files.B.length) return <p className="empty">Put countries on both sides first, under 1 Sides.</p>;
  const me = countSide(files[s.attacker]), them = countSide(files[other(s.attacker)]), front = frontOf(s);
  const attack = s.goals.map((g, i) => ({ g, i })).filter((x) => ATTACK_GOALS.has(x.g.kind)), limits = s.goals.map((g, i) => ({ g, i })).filter((x) => !ATTACK_GOALS.has(x.g.kind));
  const suggest = () => { setBuild({ picking: null }); changeScenario((x) => ({ ...x, goals: suggestGoals(x) })); };
  const add = (g: ScenarioGoal) => { if (changeScenario((x) => ({ ...x, goals: [...x.goals, g].slice(0, SCENARIO_LIMITS.goals) })) && (g.kind === "named" || g.kind === "protect")) setBuild({ picking: s.goals.length }); };
  const full = s.goals.length >= SCENARIO_LIMITS.goals;
  return (
    <>
      <h2>Who must reach the goals?</h2>
      <div className="seg" role="radiogroup" aria-label="Who must reach the goals?">
        {(["A", "B"] as const).map((x) => (
          <button key={x} role="radio" aria-checked={s.attacker === x} onClick={() => { if (x === s.attacker) return; setBuild({ picking: null }); changeScenario((y) => { const next = { ...y, attacker: x, player: y.player === y.attacker ? x : y.player }; return { ...next, goals: suggestGoals(next) }; }); }}>
            <span className="dot inline" style={{ background: SIDE_COLORS[x].you }} /> {s[x].name}
          </button>
        ))}
      </div>
      <p className="hint">{s[other(s.attacker)].name} wins by holding out until the time is up.</p>
      <label className="field">How long is the war?
        <select value={s.days} onChange={(e) => changeScenario((x) => ({ ...x, days: Number(e.target.value) }))}>{Array.from({ length: SCENARIO_LIMITS.days }, (_, i) => <option key={i} value={i + 1}>{i + 1} day{i ? "s" : ""}</option>)}</select>
      </label>

      <h2>Goals to reach, all of them</h2>
      {attack.map((x) => <GoalCard key={x.i} {...x} me={me} them={them} />)}
      {!attack.length && <p className="empty">No goal yet.</p>}
      {!full && <AddGoal list={attackKinds(them, front)} label="Add a goal…" add={add} />}

      <h2>Limits that must not be broken</h2>
      {limits.map((x) => <GoalCard key={x.i} {...x} me={me} them={them} />)}
      {!limits.length && <p className="empty">No limits: {s[s.attacker].name} may lose as much as it likes.</p>}
      {!full && <AddGoal list={limitKinds(me, front).filter((k) => k.id === "protect" || !s.goals.some((g) => g.kind === k.id))} label="Add a limit…" add={add} />}
      <div className="row"><button onClick={suggest} title="Goals that fit the size of both sides and the length of the war">{s.goals.length ? "Suggest other goals" : "Suggest goals"}</button></div>

      <h2>How the computer plays</h2>
      {(["A", "B"] as const).map((x) => (
        <label key={x} className="field">{s[x].name}
          <select value={s.stance[x]} onChange={(e) => { const v = e.target.value as Stance; changeScenario((y) => ({ ...y, stance: { ...y.stance, [x]: v } })); }}>
            {(Object.keys(STANCES) as Stance[]).map((k) => <option key={k} value={k}>{STANCES[k]}</option>)}
          </select>
        </label>
      ))}
      <p className="hint">The computer strikes military bases, launchers and ships only. It never aims at cities, oil or nuclear sites.</p>
      <TrialBox />
    </>
  );
}

interface Kind { id: string; label: string; make: () => ScenarioGoal | null }
const bestBase = (side: Side): string | null => {
  const s = useUi.getState().build!.scenario;
  const all = scenarioFiles(s)[side].flatMap((f) => f.bases.filter((b) => !b.atSea && b.kind !== "oil" && b.kind !== "nuclear").map((b) => ({ ref: `${f.id}:${b.id}`, n: f.units.reduce((k, u) => k + (u.base === b.id ? u.count.value : 0), 0) })));
  return all.sort((a, b) => b.n - a.n)[0]?.ref ?? null;
};
const sides = () => { const s = useUi.getState().build!.scenario; return { me: s.attacker, them: other(s.attacker) }; };
const part = (n: number, share: number) => Math.max(1, Math.round(n * share));
const attackKinds = (them: SideCount, front: string[]): Kind[] => [
  ...(them.launchers ? [{ id: "launchers", label: "Destroy launchers", make: () => ({ kind: "launchers" as const, count: part(them.launchers, 0.1) }) }] : []),
  { id: "bases", label: "Hit a number of bases of a kind", make: () => { const k = KINDS.find((x) => them.byKind[x.id])?.id; return k ? { kind: "bases", baseKinds: [k], count: part(them.byKind[k]!, 0.3), share: 0.5 } : null; } },
  { id: "named", label: "Hit bases that you choose on the map", make: () => { const b = bestBase(sides().them); return b ? { kind: "named", bases: [b], share: 0.5 } : null; } },
  ...(them.aircraft ? [{ id: "aircraft-kill", label: "Destroy aircraft", make: () => ({ kind: "destroy" as const, what: "aircraft" as const, count: part(them.aircraft, 0.1) }) }] : []),
  ...(them.batteries ? [{ id: "air-defence", label: "Put air defence out of action", make: () => ({ kind: "destroy" as const, what: "air-defence" as const, count: part(them.batteries, 0.3) }) }] : []),
  ...(them.ships ? [{ id: "ship", label: "Sink or disable warships", make: () => ({ kind: "destroy" as const, what: "ship" as const, count: part(them.ships, 0.2) }) }] : []),
  ...(front.length ? [{ id: "push", label: "Push the front forward", make: () => ({ kind: "push" as const, km: 10, count: 1 }) }] : []),
];
const limitKinds = (me: SideCount, front: string[]): Kind[] => [
  { id: "defend", label: "Bases badly hit", make: () => ({ kind: "defend", count: part(me.bases, 0.25), share: 0.5 }) },
  { id: "protect", label: "Protect bases that you choose on the map", make: () => { const b = bestBase(sides().me); return b ? { kind: "protect", bases: [b], share: 0.5 } : null; } },
  ...(me.aircraft ? [{ id: "aircraft", label: "Aircraft lost", make: () => ({ kind: "aircraft" as const, max: part(me.aircraft, 0.1) }) }] : []),
  ...(front.length ? [{ id: "line", label: "Ground lost at the front", make: () => ({ kind: "line" as const, km: 10 }) }] : []),
  ...(me.partners ? [{ id: "coalition", label: "Partners that leave the war", make: () => ({ kind: "coalition" as const, max: Math.max(1, Math.round(me.partners / 3)) }) }] : []),
];

function AddGoal({ list, label, add }: { list: Kind[]; label: string; add: (g: ScenarioGoal) => void }) {
  if (!list.length) return null;
  return (
    <select className="add-country" value="" onChange={(e) => { const g = list.find((k) => k.id === e.target.value)?.make(); if (g) add(g); }} aria-label={label}>
      <option value="" disabled>{label}</option>
      {list.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
    </select>
  );
}

function GoalCard({ g, i, me, them }: { g: ScenarioGoal; i: number; me: SideCount; them: SideCount }) {
  const { build, changeScenario, setBuild } = usePanel();
  const s = build!.scenario;
  const picking = build!.picking === i;
  const front = frontOf(s);
  const put = (next: ScenarioGoal) => changeScenario((x) => ({ ...x, goals: x.goals.map((y, k) => (k === i ? next : y)) }));
  const drop = () => { setBuild({ picking: null }); changeScenario((x) => ({ ...x, goals: x.goals.filter((_, k) => k !== i) })); };
  const num = (value: number, max: number, set: (n: number) => void, label: string, min = 1): ReactNode =>
    <input className="goal-num" type="number" min={min} max={max} value={value} aria-label={label} onChange={(e) => set(Math.min(2000, Math.max(min, Math.round(Number(e.target.value) || 0))))} />;
  const share = (value: number, set: (n: number) => void) => (
    <select value={value} onChange={(e) => set(Number(e.target.value))} aria-label="How much of a base">
      {[...new Set([0.25, 0.5, 0.75, 1, value])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{Math.round(x * 100)}%</option>)}
    </select>
  );
  const bases = (g2: Extract<ScenarioGoal, { bases: string[] }>) => (
    <>
      <div className="goal-bases">
        {g2.bases.map((b) => <span key={b} className="pill">{baseName(s, b)} <button className="x" aria-label={`Take out ${baseName(s, b)}`} onClick={() => put({ ...g2, bases: g2.bases.filter((x) => x !== b) })}>×</button></span>)}
        {!g2.bases.length && <span className="muted">No base yet.</span>}
      </div>
      <button className={picking ? "primary mini" : "mini"} onClick={() => setBuild({ picking: picking ? null : i })}>{picking ? "Done choosing" : "Choose on the map"}</button>
      {picking && <p className="hint">Click bases of {s[g2.kind === "named" ? other(s.attacker) : s.attacker].name} on the map to add them. Click again to take one out.</p>}
    </>
  );
  let body: ReactNode;
  switch (g.kind) {
    case "launchers": body = <>Destroy {num(g.count, them.launchers, (count) => put({ ...g, count }), "Launchers to destroy")} of {them.launchers} missile and drone launchers</>; break;
    case "bases": {
      const n = g.baseKinds.reduce((k, x) => k + (them.byKind[x] ?? 0), 0);
      body = (
        <>
          Hit {share(g.share, (x) => put({ ...g, share: x }))} of the aim points at {num(g.count, n, (count) => put({ ...g, count }), "Bases to hit")} of {n} bases of these kinds:
          <div className="goal-bases">
            {KINDS.filter((k) => them.byKind[k.id] || g.baseKinds.includes(k.id)).map((k) => {
              const on = g.baseKinds.includes(k.id);
              return <button key={k.id} className={`chip ${on ? "you" : "ai"}`} aria-pressed={on} disabled={on && g.baseKinds.length === 1} onClick={() => put({ ...g, baseKinds: on ? g.baseKinds.filter((x) => x !== k.id) : [...g.baseKinds, k.id] })}>{k.label} ({them.byKind[k.id] ?? 0})</button>;
            })}
          </div>
        </>
      );
      break;
    }
    case "named": body = <>Hit {share(g.share, (x) => put({ ...g, share: x }))} of the aim points at each of these bases:{bases(g)}</>; break;
    case "destroy": {
      const n = Math.round(g.what === "aircraft" ? them.aircraft : g.what === "ship" ? them.ships : them.batteries);
      body = <>{g.what === "aircraft" ? "Destroy" : g.what === "ship" ? "Sink or disable" : "Have"} {num(g.count, n, (count) => put({ ...g, count }), "How many")} of {n} {g.what === "aircraft" ? "aircraft and drones, in the air or on the ground" : g.what === "ship" ? "warships" : "air defence batteries out of action at the same time"}</>;
      break;
    }
    case "defend": body = <>No more than {num(g.count, me.bases, (count) => put({ ...g, count }), "Bases that may be hit", 0)} of {me.bases} own bases badly hit ({share(g.share, (x) => put({ ...g, share: x }))} or more)</>; break;
    case "protect": body = <>Keep each of these own bases below {share(g.share, (x) => put({ ...g, share: x }))} hit:{bases(g)}</>; break;
    case "aircraft": body = <>Lose no more than {num(g.max, me.aircraft, (max) => put({ ...g, max }), "Aircraft that may be lost", 0)} of {Math.round(me.aircraft)} aircraft and drones</>; break;
    case "push": body = <>Push the front at least {num(g.km, 40, (km) => put({ ...g, km }), "Kilometres")} km forward in {num(g.count, Math.max(1, front.length), (count) => put({ ...g, count }), "Sectors")} of {front.length} sectors ({front.join(", ") || "no front between the two sides"})</>; break;
    case "line": body = <>Be pushed back no more than {num(g.km, 40, (km) => put({ ...g, km }), "Kilometres", 0)} km in any sector of the front ({front.join(", ") || "no front between the two sides"})</>; break;
    case "coalition": body = <>No more than {num(g.max, me.partners, (max) => put({ ...g, max: Math.min(30, max) }), "Partners that may leave", 0)} of {me.partners} partners leave the war</>; break;
  }
  return <div className={`goal-card ${isLimit(g as GoalDef) ? "limit" : ""}`}><div className="goal-body">{body}</div><button className="x" onClick={drop} aria-label="Remove this goal" title="Remove">×</button></div>;
}

const short = (g: ScenarioGoal): string => ({
  launchers: "launchers", bases: "bases", named: "chosen bases", destroy: "things to destroy", defend: "own bases hit", protect: "a base to protect", aircraft: "aircraft lost", coalition: "partners that left", push: "ground gained", line: "ground lost",
})[g.kind];

/** The computer plays the war against itself, to see whether the goals are fair. */
function TrialBox() {
  const { build, runTrial, stopTrial, changeScenario } = usePanel();
  const s = build!.scenario, t = build!.trial;
  const stop = scenarioProblems(s).stop;
  const goals = s.goals as GoalDef[];
  const good = t && t.key === trialKey(s) ? t : null;
  const ends = good ? good.runs.map((r) => endOf(r, goals)) : [];
  const won = ends.filter((e) => e.won).length;
  const me = s[s.attacker].name, them = s[other(s.attacker)].name;
  const done = good && !good.running && ends.length > 0;
  const fair = done && ends.length >= 3 ? fairGoals(good.runs, goals) : null;
  const differs = fair?.some((g, i) => goalTarget(g) !== goalTarget(goals[i]!));
  const uneven = won / Math.max(1, ends.length) < 0.3 || won / Math.max(1, ends.length) > 0.7;
  return (
    <>
      <h2>Is it fair? Try it out</h2>
      <p className="hint">The computer plays your war against itself {TRIAL_WARS} times and counts who wins. It takes from a few seconds to a minute or two, for a big war.</p>
      {good?.running ? (
        <div className="trial-run">
          <div className="goal-bar"><span style={{ width: `${((good.runs.length + good.hours / (s.days * 24)) / good.of) * 100}%` }} /></div>
          <div className="row-between"><span>{good.runs.length} of {good.of} wars played</span><button className="mini" onClick={stopTrial}>Stop</button></div>
        </div>
      ) : (
        <button onClick={runTrial} disabled={stop.length > 0} title={stop[0]}>{done ? "Play it again" : "Let the computer play it"}</button>
      )}
      {ends.length > 0 && (
        <div className="trial-out">
          <div className="trial-score" aria-label={`${me} won ${won}, ${them} won ${ends.length - won}`}>
            {ends.map((e, i) => { const x = e.won ? s.attacker : other(s.attacker); return <span key={i} style={{ background: SIDE_COLORS[x].you }} title={`War ${i + 1}: ${s[x].name} won`} />; })}
          </div>
          <b>{me} won {won}, {them} won {ends.length - won}.</b>
          <ul className="notes">
            {ends.map((e, i) => <li key={i}>War {i + 1}: {e.won ? `${me} reached every goal after ${e.hour} hours.` : e.broke !== null ? `${them} won after ${e.hour} hours: limit broken (${short(s.goals[e.broke]!)}).` : `${them} held out to the end.`}</li>)}
          </ul>
          {done && (fair && differs && uneven ? (
            <>
              <p>With these numbers both sides win about as often: {fair.map((g, i) => (goalTarget(g) !== goalTarget(goals[i]!) ? `${short(s.goals[i]!)} ${goalTarget(g)} instead of ${goalTarget(goals[i]!)}` : "")).filter(Boolean).join(", ")}.</p>
              <button className="primary" onClick={() => changeScenario((x) => ({ ...x, goals: fair.map((g) => { if (g.kind !== "defend") return g as ScenarioGoal; const { countVsPerson: _, ...rest } = g; return rest; }) }))}>Use these numbers</button>
            </>
          ) : uneven ? <p>One side is much stronger, and other numbers for these goals do not change that. Try other goals, more days, or change the forces.</p>
            : <p>That is a fair war. A good player does better than the computer.</p>)}
        </div>
      )}
    </>
  );
}
