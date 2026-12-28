import { useMemo, useState, type ReactNode } from "react";
import { EQUIPMENT_BY_ID, forceOf, isControlled, sideOf, type Side } from "../data";
import {
  REPAIR_RULES, SUPPLY_RULES, alliesWith, baseState, busyCount, canLeave, cargoBaseProblem, cellsLeft, isInterceptor, isTransport, moodOf, perAircraft, planCargo,
  BOAT_RULES, shipCells, startStock, supplyRows, supportOf, type Mood, type SupplyRow, type World,
} from "../sim";
import { formatClock, formatDuration } from "./deployView";
import { stateLine } from "./Repairs";
import { SideSwitch } from "./SideSwitch";
import { usePanel, usePick } from "./panel";
import { intelSideOf, sidesOf, useUi } from "./store";

const n0 = (n: number) => Math.round(n).toLocaleString("en-GB");
const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const short = (name: string) => name.replace(/ \(.*\)$/, "");
const MOOD: Record<Mood, string> = { firm: "Firm", worried: "Worried", wavering: "May leave", left: "Left the war" };

/** Countries of a side at the start of the war, also those that left since, by ISO code. */
function countriesOf(w: World, setup: ReturnType<typeof useUi.getState>["setup"], side: Side): string[] {
  return Object.entries(w.deployment.countries)
    .filter(([iso, c]) => (w.left?.[iso]?.side ?? sideOf(setup, c.mapId)) === side)
    .map(([iso]) => iso).sort((a, b) => w.deployment.countries[a]!.name.localeCompare(w.deployment.countries[b]!.name));
}

/** Damaged bases of a side, closed ones first. */
function damagedBases(w: World, isos: readonly string[]) {
  return Object.keys(w.repairs ?? {}).flatMap((id) => {
    const b = w.deployment.bases[id];
    const s = b && isos.includes(b.country) && !w.left?.[b.country] ? baseState(w, id) : null;
    return b && s?.parts.length ? [{ b, s }] : [];
  }).sort((x, y) => Number(y.s.closedUntilS !== null) - Number(x.s.closedUntilS !== null) || y.s.doneS! - x.s.doneS! || x.b.name.localeCompare(y.b.name));
}

/** Interceptors of a country that are running low, the emptiest first. */
const lowRows = (w: World, iso: string): SupplyRow[] => supplyRows(w, iso).filter((r) => r.low && isInterceptor(r.equipment)).sort((a, b) => a.left / Math.max(1, a.start) - b.left / Math.max(1, b.start));

/** Three lines in the panel on the left, and the way into the full list. */
export function SupplyCard() {
  const s = usePanel();
  const w = s.world;
  const side = intelSideOf(s);
  const isos = countriesOf(w, s.setup, side);
  if (!isos.length) return null;
  const bases = damagedBases(w, isos);
  const closed = bases.filter((x) => x.s.closedUntilS !== null).length;
  const low = isos.filter((iso) => !w.left?.[iso]).flatMap((iso) => lowRows(w, iso).map((r) => ({ iso, r })));
  const moods = isos.map((iso) => ({ iso, mood: moodOf(w, iso) }));
  const shaky = moods.filter((m) => canLeave(w, m.iso) && (m.mood === "wavering" || (m.mood === "worried" && supportOf(w, m.iso) < (forceOf(w, m.iso)?.politics.support ?? 100))));
  const left = moods.filter((m) => m.mood === "left");
  const name = (iso: string) => w.deployment.countries[iso]!.name;
  const partners = isos.some((x) => canLeave(w, x));
  return (
    <>
      <h2>Supplies and repairs</h2>
      <button className="card supply-card" onClick={s.toggleSupplies} aria-pressed={s.suppliesOpen} title="Damaged bases, stocks and deliveries, and how firm your partners are">
        <span className={closed ? "bad" : ""}><b>Bases</b>{!bases.length ? "all in working order" : !closed ? `${bases.length} being repaired` : `${closed} closed${bases.length > closed ? `, ${bases.length - closed} more being repaired` : ""}`}</span>
        <span className={low.length ? "warn-text" : ""}><b>Interceptors</b>{low.length ? `low: ${low.slice(0, 2).map((x) => `${eqName(x.r.equipment)} in ${name(x.iso)}`).join(", ")}${low.length > 2 ? ` and ${low.length - 2} more` : ""}` : "no stock is running low"}</span>
        {partners && <span className={shaky.length || left.length ? "warn-text" : ""}><b>Partners</b>{[
          left.length ? `${left.map((m) => name(m.iso)).join(", ")} left` : "",
          shaky.length ? `${shaky.map((m) => name(m.iso)).join(", ")} ${shaky.length === 1 ? "is" : "are"} worried` : "",
        ].filter(Boolean).join("; ") || "steady"}</span>}
      </button>
    </>
  );
}

/** The full list, in the panel on the right. */
export function SuppliesPanel() {
  const s = usePanel();
  if (!s.suppliesOpen) return null;
  const w = s.world;
  const side = intelSideOf(s);
  const isos = countriesOf(w, s.setup, side);
  const enemies = countriesOf(w, s.setup, side === "A" ? "B" : "A").filter((x) => canLeave(w, x));
  const bases = damagedBases(w, isos);
  const ships = Object.values(w.deployment.units).filter((u) => u.cls === "ship" && u.count > 0 && (w.cellsUsed?.[u.id] ?? 0) > 0 && isos.includes(u.country));
  return (
    <div className="card results supplies">
      <div className="row-between">
        <div className="big">Supplies and repairs</div>
        <button className="x" onClick={s.toggleSupplies} aria-label="Close supplies">×</button>
      </div>
      <SideSwitch />

      <h3>Damaged bases</h3>
      {bases.length === 0 ? <p className="empty">None. Hits on runways, tunnels, piers, fuel, workshops and command posts show here.</p> : (
        <ul className="supply-list">
          {bases.map(({ b, s: st }) => (
            <li key={b.id}>
              <div className="row-between">
                <button className="link" onClick={() => { s.selectBase(b.id); s.flyToPoint(b.lat, b.lon, 0.3); }}>{short(b.name)}</button>
                {isControlled(s.setup, w.deployment.countries[b.country]!.mapId) && (st.first
                  ? <span className="tag">repaired first</span>
                  : <button className="mini" onClick={() => s.repairFirst(b.country, b.id)} title={`${REPAIR_RULES.firstFactor} times as fast. One base for each country.`}>Repair first</button>)}
              </div>
              <div className={st.closedUntilS !== null ? "bad" : "muted"}>{stateLine(st, true)}</div>
              <div className="muted">{w.deployment.countries[b.country]!.name} · all repaired in {formatDuration(st.doneS! - w.timeS)}</div>
            </li>
          ))}
        </ul>
      )}

      <h3>Stocks</h3>
      <p className="muted">Deliveries come every morning at {String(SUPPLY_RULES.deliverAtH).padStart(2, "0")}:00, and they are small: what is fired in a night takes weeks to make. "Lasts" is at the rate of the last day.</p>
      {isos.filter((iso) => !w.left?.[iso] && supplyRows(w, iso).length > 0).map((iso) => <CountryStock key={iso} iso={iso} />)}

      {ships.length > 0 && (
        <>
          <h3>Missiles on ships</h3>
          <ul className="supply-list">
            {ships.map((u) => <li key={u.id}><div className="row-between"><button className="link" onClick={() => s.selectBase(u.base)}>{u.name}</button><span>{cellsLeft(w, u)} of {shipCells(u)} left</span></div></li>)}
          </ul>
          <p className="muted">Ships cannot reload at sea. In a friendly port with working piers a ship is full again after {SUPPLY_RULES.portReloadH} hours, and fast boats after {BOAT_RULES.restH}.</p>
        </>
      )}

      {isos.some((x) => canLeave(w, x)) && <><h3>Your partners</h3><Moods isos={isos.filter((x) => canLeave(w, x))} own />
        <p className="muted">Hits on their soil make them doubt, also hits on allied bases there. So do your own strikes on oil or nuclear sites. Left alone for half a day, they calm down. A country that leaves takes its bases with it.</p></>}
      {enemies.length > 0 && <><h3>The enemy's partners</h3><Moods isos={enemies} own={false} /></>}
    </div>
  );
}

function Moods({ isos, own }: { isos: readonly string[]; own: boolean }) {
  const w = usePick((s) => s.world);
  return (
    <ul className={`mood-list${own ? "" : " theirs"}`}>
      {isos.map((iso) => {
        const mood = moodOf(w, iso);
        const v = supportOf(w, iso);
        return (
          <li key={iso} title={forceOf(w, iso)?.politics.why}>
            <span className="nm">{w.deployment.countries[iso]!.name}</span>
            {own && mood !== "left" && <span className="bar"><span className={mood} style={{ width: `${v}%` }} /></span>}
            <span className={`mood ${mood}`}>{mood === "left" ? `Left ${formatClock(w.left![iso]!.s)}` : `${MOOD[mood]}${own ? ` ${n0(v)}` : ""}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** One country's stocks: what is low in the summary, everything when opened. */
function CountryStock({ iso }: { iso: string }) {
  const { world: w, setup } = usePanel();
  const [open, setOpen] = useState(false);
  const rows = supplyRows(w, iso);
  const low = rows.filter((r) => r.low);
  const mine = isControlled(setup, w.deployment.countries[iso]!.mapId);
  const gives = mine && open && Object.values(w.deployment.units).some((u) => u.country === iso && isTransport(u));
  return (
    <div className="stock-country">
      <button className="stock-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>{open ? "▾" : "▸"} {w.deployment.countries[iso]!.name}</span>
        <span className={low.length ? "warn-text" : "muted"}>{low.length ? `${low.length} low` : "enough"}</span>
      </button>
      {open && (
        <table className="stock-table">
          <thead><tr><th>Weapon</th><th className="n">Left</th><th className="n">Lasts</th><th>Next delivery</th></tr></thead>
          <tbody>
            {[...rows].sort((a, b) => Number(b.low) - Number(a.low) || eqName(a.equipment).localeCompare(eqName(b.equipment))).map((r) => (
              <tr key={r.equipment} className={r.low ? "low" : ""}>
                <td>{eqName(r.equipment)}</td>
                <td className="n" title={`${n0(r.start)} at the start`}>{n0(r.left)}</td>
                <td className="n">{r.left <= 0 ? "none left" : r.daysLeft === null ? "" : r.daysLeft > 30 ? "30+ days" : r.daysLeft < 1 ? "under a day" : `${n0(r.daysLeft)} day${Math.round(r.daysLeft) === 1 ? "" : "s"}`}</td>
                <td>{r.next ? `${n0(r.next.count)} on ${formatClock(r.next.s)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {gives && <GiftPlanner iso={iso} />}
    </div>
  );
}

/** Sends interceptors to an ally with the same system, on the cargo aircraft that gets there first. */
function GiftPlanner({ iso }: { iso: string }) {
  const { world: w, setup, sendCargo } = usePanel();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState("");
  const [amount, setAmount] = useState(0);
  const sides = sidesOf(setup);
  const name = (x: string) => w.deployment.countries[x]!.name;
  // Every system it can share, with the allies that use it, the emptiest first.
  const options = useMemo(() => (!open ? [] : Object.entries(w.stocks[iso] ?? {}).filter(([id, n]) => n > 0 && isInterceptor(id))
    .flatMap(([weapon]) => alliesWith(w, iso, weapon, sides).map((to) => ({ key: `${weapon}|${to}`, weapon, to, left: w.stocks[to]?.[weapon] ?? 0, start: startStock(w, to, weapon) })))
    .sort((a, b) => a.left / Math.max(1, a.start) - b.left / Math.max(1, b.start) || a.key.localeCompare(b.key))), [open, w, iso, setup]);
  if (!open) return <button onClick={() => setOpen(true)}>Send interceptors to an ally…</button>;
  const o = options.find((x) => x.key === pick) ?? options[0];
  if (!o) return <p className="hint">No ally of {name(iso)} uses the same air defence systems.</p>;
  const have = w.stocks[iso]?.[o.weapon] ?? 0;
  const planes = Object.values(w.deployment.units).filter((u) => u.country === iso && isTransport(u) && !u.move && u.count - busyCount(w, u.id) > 0);
  const want = Math.max(1, Math.min(have, Math.round(amount) || Math.min(planes[0] ? perAircraft(planes[0], o.weapon) : 1, Math.ceil(have * 0.1))));
  let best: { order: Parameters<typeof sendCargo>[0]; at: number } | null = null;
  let reason = planes.length ? "" : `${name(iso)} has no cargo aircraft free.`;
  for (const u of planes) {
    for (const b of Object.values(w.deployment.bases)) {
      if (b.country !== o.to || cargoBaseProblem(w, u, b, sides) !== null) continue;
      const order = { unit: u.id, count: Math.max(1, Math.ceil(want / Math.max(1, perAircraft(u, o.weapon)))), from: u.base, to: b.id, weapon: o.weapon, amount: want };
      const p = planCargo(w, order, sides);
      if (!p.ok) { reason = p.reason; continue; }
      const m = p.value.missions[0]!;
      const at = m.arriveS[m.targetIndex]!;
      if (!best || at < best.at) best = { order, at };
    }
  }
  return (
    <div className="bring cargo">
      <div className="row-between"><h3 className="sub-h">Send interceptors to an ally</h3><button className="x" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <div className="cargo-form">
        <label>What and to whom
          <select value={o.key} onChange={(e) => { setPick(e.target.value); setAmount(0); }}>
            {options.map((x) => <option key={x.key} value={x.key}>{eqName(x.weapon)} to {name(x.to)} (has {n0(x.left)} of {n0(x.start)})</option>)}
          </select>
        </label>
        <label>How many
          <span className="cargo-amt"><input className="count-in" type="number" min={1} max={have} value={want} onChange={(e) => setAmount(Number(e.target.value))} /><span className="of">of {n0(have)}</span></span>
        </label>
        {best ? <p className="status-line">{best.order.count} × {eqName(w.deployment.units[best.order.unit]!.equipment)} from {w.deployment.bases[best.order.from]!.name}: arrives at {w.deployment.bases[best.order.to]!.name} in {formatDuration(best.at - w.timeS)} ({formatClock(best.at)}).</p>
          : <p className="status-line warn">{reason || "No air base there can take the flight now."}</p>}
        <button className="primary" disabled={!best} onClick={() => { if (best && sendCargo(best.order)) { setOpen(false); setAmount(0); } }}>Send cargo flight</button>
      </div>
    </div>
  );
}

/** For the country card: how firm this country is in the war, or when it left. */
export function moodLine(w: World, mapId: string, inWar: boolean): ReactNode {
  const iso = Object.keys(w.deployment.countries).find((k) => w.deployment.countries[k]!.mapId === mapId);
  if (!iso || !canLeave(w, iso)) return null;
  const mood = moodOf(w, iso);
  if (mood === "left") return <div className="mood left">Left the war on {formatClock(w.left![iso]!.s)}. Its forces no longer fight, and nobody may attack it.</div>;
  if (!inWar) return null;
  return <div className="muted" title={forceOf(w, iso)?.politics.why}>In the war: <span className={`mood ${mood}`}>{MOOD[mood].toLowerCase()}</span></div>;
}
