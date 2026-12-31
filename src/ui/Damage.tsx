import { useState } from "react";
import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, ISO3_TO_NUMERIC } from "../data";
import { STRIKE_RULES, clockText, type BaseDamage, type DamageReport, type DamageSummary, type DamageWhat, type Deployment } from "../sim";
import { formatClock } from "./deployView";

const eq = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const pct = (x: number | null) => `${Math.round((x ?? 0) * 100)}%`;
const country = (iso3: string) => COUNTRY_BY_ID.get(ISO3_TO_NUMERIC[iso3] ?? "")?.name ?? iso3;

const WHAT: Record<DamageWhat, string> = {
  aircraft: "destroyed on the ground",
  launcher: "launchers destroyed",
  "air-defence": "air defence batteries destroyed",
  radar: "destroyed",
  ship: "put out of action",
  vehicle: "destroyed",
};

/** Radars, and batteries hit by an anti-radar missile, are repaired after a day or two. */
const KNOCKED: Partial<Record<DamageWhat, string>> = { radar: "knocked out", "air-defence": "air defence batteries lost their radar" };
const isBoat = (id: string) => { const e = EQUIPMENT_BY_ID.get(id); return e?.kind === "ship" && !!e.boat; };
const fate = (d: { what: DamageWhat; equipment: string }, back: boolean) => (back ? KNOCKED[d.what] : undefined) ?? (isBoat(d.equipment) ? "sunk" : WHAT[d.what]);

/** One destroyed item in words: "2 × F-4E Phantom II destroyed on the ground (F-4 squadron, Iran)". */
function destroyedLine(d: DamageReport["destroyed"][number], dep: Deployment): string {
  const unit = dep.units[d.unit]?.name;
  if (d.what === "ship" && !isBoat(d.equipment)) return `${unit ?? eq(d.equipment)} (${eq(d.equipment)}, ${country(d.country)}) ${WHAT.ship}`;
  return `${d.count} × ${eq(d.equipment)} ${fate(d, d.backS !== undefined)}${d.backS !== undefined ? ` until about ${clockText(d.backS)}` : ""}${unit ? ` (${unit}, ${country(d.country)})` : ""}`;
}

/** What one strike or salvo did, item by item: hits, parts of the base, equipment lost, ships damaged, weapons lost in stores. */
export function DamageDetails({ r, dep }: { r: DamageReport; dep: Deployment }) {
  const lost = r.destroyed.length + r.damaged.length + r.stores.length;
  return (
    <div className="damage">
      <div className="dmg-head">
        <b>{r.hits}</b> of {r.arrived} weapon{r.arrived === 1 ? "" : "s"} that arrived hit
        {r.shareAfter !== null && <> · base aim points hit <b>{pct(r.shareBefore)} → {pct(r.shareAfter)}</b></>}
      </div>
      {r.parts.length > 0 && (
        <div className="dmg-parts">{r.parts.map((p) => <span key={p.name} className="chip">{p.name} <b>×{p.hits}</b></span>)}</div>
      )}
      {lost > 0 && (
        <ul className="dmg-list">
          {r.destroyed.map((d) => <li key={`${d.unit}:${d.what}:${d.backS ?? ""}`} className={d.backS !== undefined ? "hurt" : "gone"}>{destroyedLine(d, dep)}</li>)}
          {r.damaged.map((d) => <li key={d.unit} className="hurt">{dep.units[d.unit]?.name ?? eq(d.equipment)} ({eq(d.equipment)}) damaged: {d.hits} hit{d.hits === 1 ? "" : "s"}; {d.outAt} put it out of action</li>)}
          {r.stores.map((st) => <li key={`${st.country}:${st.weapon}`} className="gone">{st.count} × {eq(st.weapon)} destroyed in the weapons store ({country(st.country)})</li>)}
        </ul>
      )}
      {r.hits > 0 && lost === 0 && r.parts.length > 0 && (
        <div className="muted">No aircraft, ships, radars or stored weapons were destroyed: the hits fell on {r.parts.map((p) => p.name.toLowerCase()).join(", ")}.</div>
      )}
      {r.missed && r.hits < r.arrived && <div className="muted">Missed because {r.missed}.</div>}
    </div>
  );
}

/** Everything one side's strikes have done so far, added up, then base by base. */
export function DamageTotals({ sum, dep, title, empty }: { sum: DamageSummary; dep: Deployment; title: string; empty: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? sum.bases : sum.bases.slice(0, 5);
  return (
    <div className="dmg-total">
      <div className="dmg-title">{title}</div>
      {sum.strikes === 0 ? <p className="empty">{empty}</p> : (
        <>
          <div className="muted">{sum.strikes} strike{sum.strikes === 1 ? "" : "s"} or salvo{sum.strikes === 1 ? "" : "s"} landed, {sum.hits} hit{sum.hits === 1 ? "" : "s"}.</div>
          {sum.destroyed.length + sum.damaged.length + sum.stores.length > 0 ? (
            <ul className="dmg-list">
              {sum.destroyed.map((d) => <li key={`${d.what}:${d.equipment}:${d.back}`} className={d.back ? "hurt" : "gone"}>{`${d.count} × ${eq(d.equipment)} ${fate(d, d.back)}${d.back ? " for a day or two" : ""}`}</li>)}
              {sum.damaged.map((d) => <li key={d.unit} className="hurt">{dep.units[d.unit]?.name ?? eq(d.equipment)} damaged ({d.hits} of {d.outAt} hits)</li>)}
              {sum.stores.map((st) => <li key={st.weapon} className="gone">{st.count} × {eq(st.weapon)} destroyed in weapons stores</li>)}
            </ul>
          ) : <div className="muted">No equipment destroyed yet.</div>}
          {shown.map((b) => <BaseLine key={b.baseId} b={b} dep={dep} />)}
          {sum.bases.length > 5 && <button className="mini" onClick={() => setAll(!all)}>{all ? "Show fewer bases" : `Show all ${sum.bases.length} bases`}</button>}
        </>
      )}
    </div>
  );
}

/** One base in the totals: how much of it is hit, where, and what was lost there. */
function BaseLine({ b, dep }: { b: BaseDamage; dep: Deployment }) {
  return (
    <div className="dmg-base">
      <div className="row-between"><span className="nm">{b.name}</span><span className={b.share >= 0.5 ? "bad" : ""}>{pct(b.share)} hit</span></div>
      <div className="bar"><span style={{ width: pct(b.share) }} className={b.share >= 0.5 ? "bad" : ""} /></div>
      <div className="muted">{b.strikes} strike{b.strikes === 1 ? "" : "s"}, {b.hits} hit{b.hits === 1 ? "" : "s"}, last {formatClock(b.lastS)}</div>
      {b.parts.length > 0 && <div className="dmg-parts">{b.parts.map((p) => <span key={p.name} className="chip">{p.name} <b>×{p.hits}</b></span>)}</div>}
      {(b.destroyed.length > 0 || b.stores.length > 0) && (
        <ul className="dmg-list">
          {b.destroyed.map((d) => <li key={`${d.unit}:${d.what}:${d.backS !== undefined}`} className={d.backS !== undefined ? "hurt" : "gone"}>{destroyedLine(d, dep)}</li>)}
          {b.stores.map((st) => <li key={`${st.country}:${st.weapon}`} className="gone">{st.count} × {eq(st.weapon)} destroyed in the weapons store</li>)}
        </ul>
      )}
    </div>
  );
}

/** For one base's panel: its damage so far, or nothing if it has not been hit. */
export function BaseDamageBlock({ b, dep, mine }: { b: BaseDamage | undefined; dep: Deployment; mine: boolean }) {
  if (!b) return null;
  return (
    <div className="dmg-total base-dmg">
      <div className="dmg-title">{mine ? "Damage to this base" : "Damage done here (crew reports)"}</div>
      <BaseLine b={b} dep={dep} />
      <p className="hint">Each part of a base counts as aim points; hits on aircraft shelters destroy an aircraft on the ground about {Math.round(STRIKE_RULES.groundKill * 100)}% of the time ({Math.round(STRIKE_RULES.groundKillPrecise * 100)}% for weapons that land within {STRIKE_RULES.preciseCepM} m), a hit on a weapons store loses {Math.round(STRIKE_RULES.storeShare * 100)}% of the weapons kept there, and {STRIKE_RULES.shipHitsOut} hits put a ship out of action ({STRIKE_RULES.carrierHitsOut} for a carrier). Missile launchers and air-defence batteries spread out from their bases, so they are attacked as their own targets. The base is repaired in the meantime (see above), but the share of aim points hit is a record of the war: it stays, and the goals count it.</p>
    </div>
  );
}
