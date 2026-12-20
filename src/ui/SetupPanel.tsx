import { COUNTRY_BY_ID, isControlled, type Side } from "../data";
import { SIDE_COLORS } from "./colors";
import { ENGINE_VERSION } from "../sim";
import { WarGoals } from "./War";
import { useUi, type Brush } from "./store";

const BRUSHES: { id: Brush; label: string }[] = [
  { id: "inspect", label: "Inspect" },
  { id: "A", label: "Side A" },
  { id: "B", label: "Side B" },
  { id: "neutral", label: "Neutral" },
];

export function SetupPanel() {
  const { setup, brush, setBrush, loadExample, clearSetup, setControl, war, freePlay, startWar, resetDeployment } = useUi();
  const mode = setup.control.mode;
  const empty = setup.A.countries.length + setup.B.countries.length === 0;
  if (war) {
    // In a war the sides are fixed; changing them would make a different war.
    return (
      <>
        <div className="war-name">{war.campaign.name}</div>
        <WarGoals />
        <h2>Sides</h2>
        {(["A", "B"] as const).map((side) => (
          <div key={side} className="side-line" title={setup[side].countries.map((id) => COUNTRY_BY_ID.get(id)?.name ?? id).join(", ")}>
            <span className="dot" style={{ background: SIDE_COLORS[side].you }} />
            <b>{setup[side].name}</b>
            <span className="who">{side === war.campaign.player ? "You" : "The computer"} · {setup[side].countries.length} countries</span>
          </div>
        ))}
        <div className="row wrap panel-foot">
          <button onClick={() => startWar(war.campaign.id)}>Start again</button>
          <button onClick={freePlay}>Leave for free play</button>
        </div>
        <div className="version">engine {ENGINE_VERSION}</div>
      </>
    );
  }

  return (
    <>
      <h2>War setup</h2>
      <div className="row">
        <button className="primary" onClick={loadExample}>Load example war</button>
        <button onClick={clearSetup} disabled={empty}>Clear</button>
      </div>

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
          ? "You picked single countries. Click You or AI next to a country to change it."
          : `You command ${mode === "both" ? "both sides" : setup[mode].name}. Or click You or AI next to a country.`}
      </p>

      <Coalition side="A" />
      <Coalition side="B" />
      {!empty && (
        <div className="row panel-foot">
          <button onClick={resetDeployment} title="Put every unit back where it was at the start">Reset deployment</button>
        </div>
      )}
      <div className="version">engine {ENGINE_VERSION}</div>
    </>
  );
}

function Coalition({ side }: { side: Side }) {
  const { setup, renameCoalition, assignCountry, toggleCountryControl, select, selectedId, flyToCountry } = useUi();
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
        <p className="empty">Choose "Side {side}" above, then click countries on the map.</p>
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
                <button className={`chip ${you ? "you" : "ai"}`} onClick={() => toggleCountryControl(id)} title="Who controls this country">
                  {you ? "You" : "AI"}
                </button>
                <button className="x" onClick={() => assignCountry(id, "neutral")} title="Make neutral" aria-label="Make neutral">×</button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
