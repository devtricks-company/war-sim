import { COUNTRY_BY_ID, type Campaign, type Side } from "../data";
import { SIDE_COLORS } from "./colors";
import { TURN_HOURS, type WarChoice } from "./store";

/** Who the player commands: one side, some countries of a side, or two players taking turns. For the start screen and a made war. */
export type Who = "A" | "B" | "some" | "two";
export interface WhoChoice { who: Who; side: Side; picked: readonly string[]; hours: number }

export const whoIn = (c: Campaign, before?: WhoChoice): WhoChoice => ({
  who: before && (before.who === "some" || before.who === "two") ? before.who : c.player,
  side: c.player, picked: c.setup[c.player].countries.slice(0, 1), hours: before?.hours ?? 3,
});
export function choiceOf(c: Campaign, w: WhoChoice): WarChoice {
  if (w.who === "two") return { player: "A", control: { mode: "A" }, turnHours: w.hours };
  if (w.who !== "some") return { player: w.who, control: { mode: w.who } };
  return { player: w.side, control: w.picked.length === c.setup[w.side].countries.length ? { mode: w.side } : { mode: "countries", countries: [...w.picked] } };
}

export function WhoPick({ c, value, onChange }: { c: Campaign; value: WhoChoice; onChange: (w: WhoChoice) => void }) {
  const { who, side, picked, hours } = value;
  const names: Record<Who, string> = { A: c.setup.A.name, B: c.setup.B.name, some: "Only some countries", two: "Two players" };
  const attacks = c.attacker, holds = attacks === "A" ? "B" : "A";
  const goal = c.goals[0]?.kind;
  return (
    <>
      <h3>Who do you command?</h3>
      <div className="who-grid" role="radiogroup" aria-label="Who do you command?">
        {(["A", "B", "some", "two"] as const).map((x) => (
          <button key={x} role="radio" aria-checked={who === x} onClick={() => onChange({ ...value, who: x })}>
            {(x === "A" || x === "B") && <span className="dot" style={{ background: SIDE_COLORS[x].you }} />}{names[x]}
          </button>
        ))}
      </div>
      {who === attacks && <p className="muted">{goal === "launchers" ? "You attack: find the enemy's launchers and strike them." : "You attack: reach the goals before the time is up."} The computer plays the other side.{c.made ? "" : " The best choice for a first war."}</p>}
      {who === holds && <p className="muted">You hold out: hide your launchers and hit back with missiles and drones. The computer attacks you.{c.made ? "" : " Harder."}</p>}
      {who === "some" && (
        <>
          <div className="seg small" role="radiogroup" aria-label="Side">
            {(["A", "B"] as const).map((x) => <button key={x} role="radio" aria-checked={side === x} onClick={() => onChange({ ...value, side: x, picked: c.setup[x].countries.slice(0, 1) })}>{c.setup[x].name}</button>)}
          </div>
          <div className="pick-list">
            {c.setup[side].countries.map((id) => (
              <label key={id}><input type="checkbox" checked={picked.includes(id)} disabled={picked.length === 1 && picked[0] === id}
                onChange={(e) => onChange({ ...value, picked: e.target.checked ? [...picked, id] : picked.filter((x) => x !== id) })} /> {COUNTRY_BY_ID.get(id)?.name ?? id}</label>
            ))}
          </div>
          <p className="muted">The computer plays your allies and the other side. You can take over or hand over a country at any time.</p>
        </>
      )}
      {who === "two" && (
        <>
          <p className="muted">On this computer, taking turns. Each plans in secret; when both have ended their turn, the clock runs:</p>
          <div className="seg small" role="radiogroup" aria-label="Hours in a turn">
            {TURN_HOURS.map((h) => <button key={h} role="radio" aria-checked={hours === h} onClick={() => onChange({ ...value, hours: h })}>{h} hour{h === 1 ? "" : "s"}</button>)}
          </div>
        </>
      )}
    </>
  );
}
