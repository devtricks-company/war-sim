import { useState } from "react";
import { COUNTRY_BY_ID, REGIONS, isControlled, regionOf, sideOf, type Side } from "../data";
import { SIDE_COLORS } from "./colors";
import { ENGINE_VERSION, leftOf } from "../sim";
import { FrontCard } from "./Front";
import { AirPatrols } from "./AirPatrols";
import { StandingOrders } from "./StandingOrders";
import { SupplyCard } from "./Supplies";
import { BeforeWar, WarGoals } from "./War";
import { usePanel } from "./panel";
import { TURN_HOURS, type Brush } from "./store";

const BRUSHES: { id: Brush; label: string }[] = [
  { id: "inspect", label: "Inspect" },
  { id: "A", label: "Side A" },
  { id: "B", label: "Side B" },
  { id: "neutral", label: "Neutral" },
];

export function SetupPanel() {
  const { setup, brush, setBrush, loadExample, clearSetup, setControl, war, turns, startTurns, setTurnHours, freePlay, startWar, resetDeployment, openBuilder, world } = usePanel();
  const countries = regionOf(world).forces;
  const mode = setup.control.mode;
  const empty = setup.A.countries.length + setup.B.countries.length === 0;
  if (war) {
    // In a war the sides are fixed; changing them would make a different war.
    return (
      <>
        <div className="war-name">{war.campaign.name}</div>
        <WarGoals />
        <FrontCard />
        <SupplyCard />
        {war.phase === "playing" && (
          <>
            <h2>Standing orders</h2>
            <AirPatrols />
            <StandingOrders mapIds={[...setup.A.countries, ...setup.B.countries]} />
          </>
        )}
        <h2>Sides</h2>
        {(["A", "B"] as const).map((side) => <WarSide key={side} side={side} />)}
        <div className="row wrap panel-foot">
          <button onClick={() => startWar(war.campaign.id)}>Start again</button>
          {war.campaign.made && war.draftId && <button onClick={() => openBuilder({ scenario: war.campaign.made!, id: war.draftId! })}>Back to the builder</button>}
          <button onClick={() => freePlay()}>Leave for free play</button>
        </div>
        <div className="version">engine {ENGINE_VERSION}</div>
      </>
    );
  }

  return (
    <>
      <BeforeWar />
      <AirPatrols />
      <h2>War setup</h2>
      <p className="hint">{countries.length} countries have forces in the game. A country's bases appear on the map when you put it on a side.</p>
      <div className="row setup-pick">
        <select value="" onChange={(e) => loadExample(e.target.value)} aria-label="Load an example war">
          <option value="" disabled>Load an example war…</option>
          {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}: {r.campaigns[0]!.setup.A.name} against {r.campaigns[0]!.setup.B.name}</option>)}
        </select>
        <button onClick={clearSetup} disabled={empty}>Clear</button>
      </div>

      {!turns && (
        <>
          <h2>Click a country to</h2>
          <div className="seg grid4" role="radiogroup" aria-label="Click a country to">
            {BRUSHES.map((b) => (
              <button key={b.id} role="radio" aria-checked={brush === b.id} className={`brush-${b.id}`} onClick={() => setBrush(b.id)}>
                {b.label}
              </button>
            ))}
          </div>

          <h2>You control</h2>
          <div className="seg" role="radiogroup" aria-label="You control">
            {(["A", "B", "both"] as const).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setControl({ mode: m })}>
                {m === "both" ? "Both" : `Side ${m}`}
              </button>
            ))}
          </div>
          <p className="hint">
            {mode === "countries"
              ? "You picked single countries. Click You or Computer next to a country to change it."
              : `You command ${mode === "both" ? "both sides" : setup[mode].name}. Or click You or Computer next to a country.`}
          </p>
        </>
      )}

      {!empty && (turns ? (
        <label className="turn-len">Two players take turns. Hours that pass after both have planned:
          <select value={turns.hours} onChange={(e) => setTurnHours(Number(e.target.value))} aria-label="Hours in a turn">{TURN_HOURS.map((h) => <option key={h} value={h}>{h}</option>)}</select>
        </label>
      ) : (
        <div className="row"><button onClick={() => startTurns(3)} title="Each player commands one side, on this computer. After both have planned, the clock runs 3 hours.">Two players, taking turns</button></div>
      ))}

      <Coalition side="A" />
      <Coalition side="B" />
      {!empty && <FrontCard />}
      {!empty && <SupplyCard />}
      {!empty && (
        <div className="row panel-foot">
          <button onClick={resetDeployment} title="Put every unit back where it was at the start">Reset deployment</button>
        </div>
      )}
      <div className="version">engine {ENGINE_VERSION}</div>
    </>
  );
}

/** One side in a war: who plays it, and for your own side which countries you command yourself. */
function WarSide({ side }: { side: Side }) {
  const { setup, war, turns, world, toggleCountryControl, select, flyToCountry } = usePanel();
  const left = leftOf(world, side).map((iso) => world.deployment.countries[iso]!.name);
  const [open, setOpen] = useState(false);
  const all = setup[side].countries;
  const yours = all.filter((id) => isControlled(setup, id));
  const over = war!.phase === "ended" || war!.phase === "replay";
  const mine = !over && yours.length > 0;
  const people = war!.choice.turnHours !== undefined;
  const who = people ? (turns ? (side === turns.who ? "You, this turn" : "The other player") : "A player")
    : side !== war!.campaign.player ? "The computer" : yours.length === all.length ? "You" : `You: ${yours.length}, the computer: ${all.length - yours.length}`;
  return (
    <div className="side-line" title={all.map((id) => COUNTRY_BY_ID.get(id)?.name ?? id).join(", ")}>
      <span className="dot" style={{ background: SIDE_COLORS[side].you }} />
      <b>{setup[side].name}</b>
      <span className="who">{who} · {all.length} {all.length === 1 ? "country" : "countries"}{left.length > 0 && `, ${left.join(" and ")} left`}{mine && <> · <button className="text-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Close" : "Choose"}</button></>}</span>
      {mine && open && (
        <ul className="who-list">
          {all.map((id) => {
            const you = isControlled(setup, id);
            return (
              <li key={id}>
                <button className="link" onClick={() => { select(id); flyToCountry(id); }}>{COUNTRY_BY_ID.get(id)?.name ?? id}</button>
                <button className={`chip ${you ? "you" : "ai"}`} onClick={() => toggleCountryControl(id)} title={you ? "You command it. Click to give it to the computer." : "The computer plays it. Click to command it yourself."}>{you ? "You" : "Computer"}</button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Coalition({ side }: { side: Side }) {
  const { setup, turns, world, renameCoalition, assignCountry, toggleCountryControl, select, selectedId, flyToCountry } = usePanel();
  const c = setup[side];
  return (
    <section className="coalition" style={{ borderColor: SIDE_COLORS[side].you }}>
      <div className="side-tag" style={{ color: SIDE_COLORS[side].you }}>Side {side}</div>
      <input
        className="coalition-name"
        value={c.name}
        maxLength={40}
        aria-label={`Name of coalition ${side}`}
        onChange={(e) => renameCoalition(side, e.target.value)}
      />
      {c.countries.length === 0 ? (
        <p className="empty">Choose "Side {side}" above, then click countries on the map. Or add them here.</p>
      ) : (
        <ul>
          {c.countries.map((id) => {
            const you = isControlled(setup, id);
            return (
              <li key={id} className={id === selectedId ? "selected" : ""}>
                <button className="link" onClick={() => { select(id); flyToCountry(id); }}>
                  <span className="dot" style={{ background: you ? SIDE_COLORS[side].you : SIDE_COLORS[side].ai }} />
                  {COUNTRY_BY_ID.get(id)?.name ?? id}
                </button>
                <button className={`chip ${you ? "you" : "ai"}`} onClick={() => toggleCountryControl(id)} title="Who controls this country" disabled={!!turns && turns.who !== side}>
                  {you ? "You" : turns?.people.includes(id) ? "Player" : "Computer"}
                </button>
                {!turns && <button className="x" onClick={() => assignCountry(id, "neutral")} title="Make neutral" aria-label="Make neutral">×</button>}
              </li>
            );
          })}
        </ul>
      )}
      {!turns && (
        <select className="add-country" value="" onChange={(e) => { assignCountry(e.target.value, side); select(e.target.value); flyToCountry(e.target.value); }} aria-label={`Add a country to side ${side}`}>
          <option value="" disabled>Add a country…</option>
          {(regionOf(world).parts ?? [regionOf(world)]).map((r, i, all) => (
            // A country of several regions (the United States, Russia) stands under the first one.
            <optgroup key={r.id} label={r.name}>
              {r.forces.filter((f) => !sideOf(setup, f.mapId) && !all.slice(0, i).some((q) => q.forces.some((x) => x.id === f.id))).map((f) => <option key={f.id} value={f.mapId}>{f.name}</option>)}
            </optgroup>
          ))}
        </select>
      )}
    </section>
  );
}
