import { COUNTRY_BY_ID, isControlled, sideOf } from "../data";
import { formatKm, formatNm } from "../render";
import { inverse } from "../shared";
import { useUi } from "./store";

export function DetailsPanel() {
  const { setup, selectedId, assignCountry, toggleCountryControl, flyToCountry, measure, rings, removeRing, tool } = useUi();
  const country = selectedId ? COUNTRY_BY_ID.get(selectedId) : undefined;
  const side = selectedId ? sideOf(setup, selectedId) : undefined;

  return (
    <>
      <h2>Country</h2>
      {!country ? (
        <p className="empty">Click a country on the map to see it here.</p>
      ) : (
        <div className="card">
          <div className="big">{country.name}</div>
          <div className="muted">
            {side ? `${setup[side].name}, ${isControlled(setup, country.id) ? "controlled by you" : "controlled by the computer"}` : "Neutral. Its airspace is closed to both sides."}
          </div>
          <div className="seg small">
            <button aria-checked={side === "A"} role="radio" className="brush-A" onClick={() => assignCountry(country.id, "A")}>A</button>
            <button aria-checked={side === "B"} role="radio" className="brush-B" onClick={() => assignCountry(country.id, "B")}>B</button>
            <button aria-checked={!side} role="radio" onClick={() => assignCountry(country.id, "neutral")}>Neutral</button>
          </div>
          <div className="row">
            {side && (
              <button onClick={() => toggleCountryControl(country.id)}>
                {isControlled(setup, country.id) ? "Give to computer" : "Take control"}
              </button>
            )}
            <button onClick={() => flyToCountry(country.id)}>Fly here</button>
          </div>
          <p className="hint">Forces and bases appear here in steps 3 and 4.</p>
        </div>
      )}

      <h2>Distance</h2>
      {measure?.b ? (
        <MeasureCard a={measure.a} b={measure.b} />
      ) : (
        <p className="empty">
          {tool === "measure" ? (measure ? "Now click the second point." : "Click the first point on the map.") : "Choose Distance in the top bar, then click two points."}
        </p>
      )}

      <h2>Range rings</h2>
      {rings.length === 0 ? (
        <p className="empty">Choose Range ring in the top bar, set the radius, then click the centre.</p>
      ) : (
        <ul className="rings">
          {rings.map((r, i) => (
            <li key={i}>
              <span>{formatKm(r.radiusM)} around {fmtLL(r.center)}</span>
              <button className="x" onClick={() => removeRing(i)} aria-label="Remove ring">×</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function MeasureCard({ a, b }: { a: { lat: number; lon: number }; b: { lat: number; lon: number } }) {
  const r = inverse(a, b);
  return (
    <div className="card">
      <div className="big">{formatKm(r.distanceM)}</div>
      <div className="muted">{formatNm(r.distanceM)} · bearing {r.initialBearingDeg.toFixed(1)}°</div>
      <div className="muted small-text">From {fmtLL(a)}<br />to {fmtLL(b)}</div>
      <p className="hint">Measured on the real shape of the Earth (WGS84).</p>
    </div>
  );
}

export function fmtLL(p: { lat: number; lon: number }): string {
  return `${Math.abs(p.lat).toFixed(2)}°${p.lat >= 0 ? "N" : "S"} ${Math.abs(p.lon).toFixed(2)}°${p.lon >= 0 ? "E" : "W"}`;
}
