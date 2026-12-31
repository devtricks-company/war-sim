import { COUNTRY_BY_ID, forceOnMap, isControlled, sideOf, sheetTotals } from "../data";
import { formatKm, formatNm } from "../render";
import { inverse } from "../shared";
import { BasePanel } from "./BasePanel";
import { CountryBases } from "./CountryBases";
import { SuppliesPanel, moodLine } from "./Supplies";
import { StandingOrders } from "./StandingOrders";
import { usePanel, usePick } from "./panel";
import { intelSideOf } from "./store";

export function DetailsPanel() {
  const { openSheet, setup, selectedId, assignCountry, toggleCountryControl, flyToCountry, measure, rings, removeRing, tool,
    selectedBaseId, strike, draft, photoDraft, reconOpen, suppliesOpen, war, turns, intelView, world } = usePanel();
  const country = selectedId ? COUNTRY_BY_ID.get(selectedId) : undefined;
  const side = selectedId ? sideOf(setup, selectedId) : undefined;
  const busy = !!(selectedBaseId || strike || draft || photoDraft || reconOpen || suppliesOpen);
  const locked = war?.phase === "ended" || war?.phase === "replay";
  // In a war you may take over or hand over countries of your own side only.
  const mySide = !locked && side === intelSideOf({ setup, intelView });
  const measuring = tool === "measure" || !!measure;
  const ringing = tool === "ring" || rings.length > 0;

  return (
    <>
      <SuppliesPanel />
      <BasePanel />
      {!country && !busy && !measuring && !ringing && (
        <p className="empty">Click a base, ship, aircraft or country on the map to see it here.</p>
      )}
      {country && <h2>Country</h2>}
      {country && (
        <div className="card">
          <div className="big">{country.name}</div>
          <div className="muted">
            {side ? `${setup[side].name}, ${isControlled(setup, country.id) ? "controlled by you" : "controlled by the computer"}` : "Neutral. Its airspace is closed to both sides."}
          </div>
          {moodLine(world, country.id, !!side)}
          {!war && !turns && (
            <div className="seg small">
              <button aria-checked={side === "A"} role="radio" className="brush-A" onClick={() => assignCountry(country.id, "A")}>A</button>
              <button aria-checked={side === "B"} role="radio" className="brush-B" onClick={() => assignCountry(country.id, "B")}>B</button>
              <button aria-checked={!side} role="radio" onClick={() => assignCountry(country.id, "neutral")}>Neutral</button>
            </div>
          )}
          <div className="row">
            {side && (!war && !turns || mySide) && (
              <button onClick={() => toggleCountryControl(country.id)}>
                {isControlled(setup, country.id) ? "Give to computer" : "Take control"}
              </button>
            )}
            <button onClick={() => flyToCountry(country.id)}>Fly here</button>
          </div>
          {!locked && isControlled(setup, country.id) && <StandingOrders mapIds={[country.id]} />}
          <ForcesCard id={country.id} onOpen={() => openSheet(country.id)} />
          <CountryBases mapId={country.id} />
        </div>
      )}

      {measuring && <h2>Distance</h2>}
      {measuring && (measure?.b ? (
        <MeasureCard a={measure.a} b={measure.b} />
      ) : (
        <p className="empty">{measure ? "Now click the second point." : "Click the first point on the map."}</p>
      ))}

      {ringing && <h2>Range rings</h2>}
      {ringing && (rings.length === 0 ? (
        <p className="empty">Set the radius in the map tools, then click the centre on the map.</p>
      ) : (
        <ul className="rings">
          {rings.map((r, i) => (
            <li key={i}>
              <span>{formatKm(r.radiusM)} around {fmtLL(r.center)}</span>
              <button className="x" onClick={() => removeRing(i)} aria-label="Remove ring">×</button>
            </li>
          ))}
        </ul>
      ))}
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

function ForcesCard({ id, onOpen }: { id: string; onOpen: () => void }) {
  const f = forceOnMap(usePick((s) => s.world), id);
  if (!f) return <p className="hint">No forces file for this country yet. Countries are added as data (see the add-country skill).</p>;
  const t = sheetTotals(f);
  const k = (v: number) => Math.round(v).toLocaleString("en-GB");
  const span = (x: { lo: number; hi: number }) => (x.lo === x.hi ? k(x.lo) : `${k(x.lo)}–${k(x.hi)}`);
  return (
    <div className="forces-mini">
      <div className="muted">{f.forces}</div>
      <ul>
        {t.combatAircraft.hi > 0 && <li><b>{span(t.combatAircraft)}</b> combat aircraft</li>}
        {t.missiles.hi > 0 && <li><b>{span(t.missiles)}</b> missiles, rockets and guided bombs</li>}
        {t.attackDrones.hi > 0 && <li><b>{span(t.attackDrones)}</b> attack drones</li>}
        {t.interceptors.hi > 0 && <li><b>{span(t.interceptors)}</b> interceptors</li>}
        <li><b>{t.bases}</b> bases and sites</li>
      </ul>
      <button className="primary" onClick={onOpen}>Open capability sheet</button>
      <p className="hint">{f.approved ? `Approved ${f.approved}.` : "Waiting for your approval."} Numbers as of {f.asOf}.</p>
    </div>
  );
}
