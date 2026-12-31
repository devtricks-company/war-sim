import { useMemo, useState } from "react";
import { EQUIPMENT, EQUIPMENT_BY_ID, isControlled, isPodMissile, sideOf } from "../data";
import { equipmentIcon } from "../render";
import {
  batteryLoad, deliveredS, haulProgress, isSiteStore, roadEndS, lowMagazines, magazinesAt, quickestWay, sharesOf, takesLaunchers,
  type DBase, type Haul, type MagazineRow, type Outcome, type Way, type World,
} from "../sim";
import { BringForces } from "./BringForces";
import { formatDuration, visibleSides } from "./deployView";
import { RowCancelButton } from "./CancelStrike";
import { shortName, useLocked } from "./Moves";
import { usePanel, usePick } from "./panel";
import { sidesOf, useUi, type AskOrder, type StoreKind } from "./store";
import { TypeIcon } from "./TypeIcon";
import { formatClock } from "./clock";

/**
 * Missiles that a base keeps for its air defence batteries, and for its rocket launchers (HIMARS and M270): how many
 * are left there, what is on its way, and the buttons to bring batteries, launchers or missiles from another base, or
 * to send some away.
 */

const n0 = (n: number) => n.toLocaleString("en-GB");
const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const plural = (n: number, one: string, many: string) => `${n0(n)} ${n === 1 ? one : many}`;
const kindOf = (weapon: string): StoreKind => (isPodMissile(weapon) ? "rockets" : "air-defence");
/** Missiles for rocket launchers in the order of the catalogue: the most common first. */
const POD_MISSILES: readonly string[] = [...new Set(EQUIPMENT.flatMap((e) => (e.kind === "launcher" ? e.loads.map((l) => l.weapon) : [])))];
/** "3 batteries", "9 launchers". */
const crewText = (weapon: string, n: number) => (isPodMissile(weapon) ? plural(n, "launcher", "launchers") : plural(n, "battery", "batteries"));

/** Missiles on their way to a base: on trucks, and on cargo aircraft. */
interface Load { key: string; weapon: string; amount: number; by: string; arriveS: number; why: string; country: string; other: string; cancel: AskOrder | null }
function comingTo(w: World, baseId: string): Load[] { return loads(w, (_from, to) => to === baseId, true); }
/** Missiles that left a base, or are about to, for another one. */
function leaving(w: World, baseId: string): Load[] { return loads(w, (from, to) => from === baseId && to !== baseId, false); }
function loads(w: World, which: (from: string, to: string) => boolean, coming: boolean): Load[] {
  const name = (id: string) => w.deployment.bases[id]?.name ?? id;
  const trucks = (w.hauls ?? []).filter((h) => which(h.from, h.to) && (coming || !h.back)).map((h): Load => ({ key: h.id, weapon: h.weapon, amount: h.amount, by: h.back ? "coming back by truck" : "by truck", arriveS: h.arriveS, why: h.why, country: h.country, other: name(coming ? h.from : h.to), cancel: h.back ? null : { haul: h.id } }));
  const flights = Object.values(w.missions).filter((m) => m.cargo && which(m.cargo.from, m.cargo.to) && isSiteStore(m.cargo.weapon) && m.result === null && (coming || !m.cancelled) && !(m.lost && m.lost.s <= w.timeS))
    .map((m): Load => ({ key: m.id, weapon: m.cargo!.weapon, amount: m.cargo!.amount, by: `by ${eqName(m.equipment)}`, arriveS: deliveredS(m), why: m.why, country: m.country, other: name(coming ? m.cargo!.from : m.cargo!.to), cancel: m.cancelled ? null : { mission: m.id } }));
  return [...trucks, ...flights].sort((a, b) => a.arriveS - b.arriveS);
}

/** Missiles on their way, each with a Cancel button while they can still turn back. */
function LoadList({ list, coming }: { list: readonly Load[]; coming: boolean }) {
  const { world, setup, deployment: d } = usePanel();
  const locked = useLocked();
  return (
    <ul className="units">
      {list.map((x) => (
        <li key={x.key} title={x.why}>
          <span className="cnt">{n0(x.amount)}</span>
          <span className="nm">{eqName(x.weapon)}<span className="sub">{coming ? "from" : "to"} {shortName(x.other)} {x.by} · there in {formatDuration(x.arriveS - world.timeS)} ({formatClock(x.arriveS)})</span></span>
          {x.cancel && !locked && isControlled(setup, d.countries[x.country]?.mapId ?? "") && <RowCancelButton order={x.cancel} />}
        </li>
      ))}
    </ul>
  );
}

/** "3 batteries", "no battery here now, 1 on the way", "12 launchers". */
function crewsText(r: MagazineRow): string {
  const here = r.crews > 0 ? crewText(r.weapon, r.crews) : `no ${isPodMissile(r.weapon) ? "launcher" : "battery"} here now`;
  return r.crewsInbound > 0 ? `${here}, ${r.crewsInbound} on the way` : here;
}

/** What the title of a row says: the full load, and what was here at the start. */
function rowTitle(r: MagazineRow): string {
  const pods = isPodMissile(r.weapon);
  if (r.batteries === 0) return pods ? "No launcher here can fire them now. Bring launchers here, or send the missiles to a base that has some." : "Left here by a battery that moved or was destroyed. Send them to a base with the same system.";
  const start = r.left === null ? "" : ` At the start of the war ${pods ? "so many launchers" : r.batteries === 1 ? "this battery" : "these batteries"} had about ${n0(r.start)}.`;
  return `${pods ? `One pod holds ${batteryLoad(r.weapon)}: with full launchers they fire` : "Full launchers hold"} ${n0(batteryLoad(r.weapon) * r.batteries)}${pods ? " at once" : ""}.${start}`;
}

/** Both kinds of missiles kept at a base for its ground units: for air defence batteries, and for rocket launchers. */
export function MissilesHere({ b, yours }: { b: DBase; yours: boolean }) {
  return <><StoreHere b={b} yours={yours} kind="air-defence" /><StoreHere b={b} yours={yours} kind="rockets" /></>;
}

function StoreHere({ b, yours, kind }: { b: DBase; yours: boolean; kind: StoreKind }) {
  const { world, setup, deployment: d, missilePlan, planMissiles } = usePanel();
  const rockets = kind === "rockets";
  const rows = useMemo(() => magazinesAt(world, b.id).filter((r) => kindOf(r.weapon) === kind), [world.depots, world.deployment.units, b.id, kind]);
  // Bases without rocket launchers offer to bring some only when you have any.
  const youHaveRockets = useMemo(() => rockets && Object.values(d.units).some((u) => u.count > 0 && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "launcher" && isControlled(setup, u.mapId)), [rockets, d.units, setup]);
  const ofKind = (x: Load) => kindOf(x.weapon) === kind;
  const coming = comingTo(world, b.id).filter(ofKind), away = yours ? leaving(world, b.id).filter(ofKind) : [];
  const canStand = rockets ? youHaveRockets && takesLaunchers(b) : b.capacity.airDefence > 0;
  if (rows.length === 0 && coming.length === 0 && (!canStand || !yours)) return null;
  const many = new Set(rows.map((r) => r.country)).size > 1 || rows.some((r) => r.country !== b.country);
  const mode = missilePlan?.base === b.id && missilePlan.kind === kind ? missilePlan.mode : null;
  const canBring = rockets ? canStand : rows.some((r) => r.batteries + r.inbound > 0);
  const canSend = rows.some((r) => (r.left ?? 0) > 0 && isControlled(setup, d.countries[r.country]?.mapId ?? ""));
  return (
    <div className="ad-store">
      <h3 className="sub-h">{rockets ? "Rocket launcher missiles here" : "Air defence missiles here"}</h3>
      {rows.length === 0 ? <p className="hint">{rockets ? "No HIMARS or M270 launchers here. Bring some from another base: they take missiles along. You can also send missiles ahead." : "No air defence here. Bring a battery from another base: it takes its missiles along."}</p> : (
        <ul className="type-summary one-col">
          {rows.map((r) => (
            <li key={`${r.country}:${r.weapon}`} className={r.low ? "low" : ""} title={rowTitle(r)}>
              <TypeIcon eq={r.weapon} />
              <span className="nm">{eqName(r.weapon)}<span className="sub">{many ? `${d.countries[r.country]?.name} · ` : ""}{crewsText(r)}{r.low ? <b className="warn-text"> · running low</b> : ""}</span></span>
              <span className="cnt">{r.left === null ? "enough" : n0(r.left)}</span>
            </li>
          ))}
        </ul>
      )}
      {coming.length > 0 && <><h4 className="list-h">Missiles on the way here</h4><LoadList list={coming} coming /></>}
      {away.length > 0 && <><h4 className="list-h">Missiles on the way from here</h4><LoadList list={away} coming={false} /></>}
      <div className="row cargo-row">
        {canStand && <BringForces key={b.id} baseId={b.id} only={kind} />}
        {canBring && mode !== "to" && <button onClick={() => planMissiles({ base: b.id, mode: "to", kind })}>Bring missiles here…</button>}
        {mode === "to" && <MissilePlanner b={b} mode="to" kind={kind} rows={rows} />}
        {canSend && mode !== "from" && <button onClick={() => planMissiles({ base: b.id, mode: "from", kind })}>Send missiles away…</button>}
        {mode === "from" && <MissilePlanner b={b} mode="from" kind={kind} rows={rows} />}
      </div>
    </div>
  );
}

interface Place { country: string; base: string; have: number; r: Outcome<Way>; }

/**
 * The list to pick from: bases that have missiles of this type ("to"), or bases with batteries or launchers that fire it
 * ("from"). Soonest first. Missiles for rocket launchers may also go to a base where no launcher stands yet.
 */
function MissilePlanner({ b, mode, kind, rows }: { b: DBase; mode: "to" | "from"; kind: StoreKind; rows: readonly MagazineRow[] }) {
  const { world, setup, deployment: d, planMissiles } = usePanel();
  const mine = (iso: string) => isControlled(setup, d.countries[iso]?.mapId ?? "");
  const rockets = kind === "rockets";
  const systems = useMemo(() => rockets
    ? POD_MISSILES.filter((id) => (mode === "to" ? Object.entries(world.depots).some(([base, by]) => base !== b.id && d.bases[base] && Object.entries(by).some(([iso, ws]) => (ws[id] ?? 0) > 0 && mine(iso))) : rows.some((r) => r.weapon === id && (r.left ?? 0) > 0 && mine(r.country))))
    : [...new Set(rows.filter((r) => (mode === "to" ? r.batteries + r.inbound > 0 && r.left !== null : (r.left ?? 0) > 0 && mine(r.country))).map((r) => r.weapon))], [rows, mode, setup, rockets, world.depots, b.id]);
  const [pick, setPick] = useState("");
  const [other, setOther] = useState("");
  const weapon = systems.includes(pick) ? pick : systems[0] ?? "";
  // The way there changes little from minute to minute: worked out again when something was moved or an hour has passed.
  const hour = Math.floor(world.timeS / 3600);
  const places = useMemo<Place[]>(() => {
    if (!weapon) return [];
    const sideOfId = sidesOf(setup), out: Place[] = [];
    const placeTo = (country: string, base: string): Place => ({ country, base, have: magazinesAt(world, base).filter((r) => r.weapon === weapon).reduce((n, r) => n + (r.left ?? 0), 0), r: quickestWay(world, { country, from: b.id, to: base, weapon, amount: 1 }, sideOfId) });
    if (mode === "to") {
      for (const [base, by] of Object.entries(world.depots)) {
        if (base === b.id || !d.bases[base]) continue;
        for (const [country, ws] of Object.entries(by)) {
          const have = ws[weapon] ?? 0;
          if (have > 0 && mine(country)) out.push({ country, base, have, r: quickestWay(world, { country, from: base, to: b.id, weapon, amount: 1 }, sideOfId) });
        }
      }
    } else {
      const country = rows.find((r) => r.weapon === weapon && mine(r.country))!.country;
      const seen = new Set([b.id]);
      for (const u of Object.values(d.units)) {
        const base = u.move?.to ?? u.base;
        if (sharesOf(u.equipment, weapon) === 0 || u.count < 1 || seen.has(base) || sideOfId(u.mapId) !== sideOfId(d.countries[country]!.mapId)) continue;
        seen.add(base);
        out.push(placeTo(country, base));
      }
      if (other && d.bases[other] && !seen.has(other)) out.push(placeTo(country, other));
    }
    return out.sort((x, y) => (x.r.ok ? x.r.value.arriveS : Infinity) - (y.r.ok ? y.r.value.arriveS : Infinity) || y.have - x.have);
  }, [weapon, mode, b.id, setup, d.units, world.depots, hour, other]);
  const others = useMemo(() => {
    if (!rockets || mode === "to") return [];
    const side = sidesOf(setup)(d.countries[b.country]?.mapId ?? "");
    return Object.values(d.bases).filter((x) => x.id !== b.id && !x.fallen && takesLaunchers(x) && sidesOf(setup)(d.countries[x.country]?.mapId ?? "") === side).sort((x, y) => x.name.localeCompare(y.name));
  }, [rockets, mode, b.id, setup, d.bases]);
  const open = places.filter((p) => p.r.ok), shut = places.filter((p) => !p.r.ok);
  return (
    <div className="bring cargo">
      <div className="row-between">
        <h3 className="sub-h">{mode === "to" ? "Bring missiles here" : "Send missiles away"}</h3>
        <button className="x" onClick={() => planMissiles(null)} aria-label="Close">×</button>
      </div>
      {systems.length > 1
        ? <select className="bring-filter" value={weapon} onChange={(e) => setPick(e.target.value)} aria-label="Which missiles">{systems.map((id) => <option key={id} value={id}>{eqName(id)}</option>)}</select>
        : weapon && <div className="muted">{eqName(weapon)}</div>}
      {open.length > 0 && <ul className="units bring-list">{open.map((p) => <PlaceRow key={`${weapon}|${p.country}|${p.base}`} p={p} here={b} mode={mode} weapon={weapon} />)}</ul>}
      {open.length === 0 && <p className="hint">{shut[0] && !shut[0].r.ok ? shut[0].r.reason : mode === "to" ? "No other base of yours has these missiles." : `No other base of your side has ${rockets ? "launchers" : "batteries"} that fire these missiles.`}</p>}
      {others.length > 0 && <select className="bring-filter" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Another base"><option value="">To another base, without launchers yet…</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      <p className="hint">Soonest first. Trucks go where a road leads; otherwise the missiles fly with C-17 or C-5 cargo aircraft, if the country has them free. They leave the other base when you press {mode === "to" ? "Bring" : "Send"}.</p>
    </div>
  );
}

function PlaceRow({ p, here, mode, weapon }: { p: Place; here: DBase; mode: "to" | "from"; weapon: string }) {
  const { world, setup, deployment: d, sendMissiles } = usePanel();
  const from = mode === "to" ? p.base : here.id, to = mode === "to" ? here.id : p.base;
  const have = world.depots[from]?.[p.country]?.[weapon] ?? 0;
  // First suggestion: what the launchers there still have room for, but at most half of what the other base holds.
  const at = magazinesAt(world, to).filter((r) => r.weapon === weapon);
  const coming = comingTo(world, to).reduce((n, x) => n + (x.weapon === weapon ? x.amount : 0), 0);
  const room = at.reduce((n, r) => n + batteryLoad(weapon) * (r.batteries + r.inbound) - (r.left ?? 0), 0) - coming;
  const [n, setN] = useState(0);
  // Rockets come in whole pods, and a first suggestion is no more than four loads: what a launcher's supply truck carries.
  const pod = isPodMissile(weapon) ? batteryLoad(weapon) : 1;
  const enough = room > 0 ? room : pod > 0 && isPodMissile(weapon) ? 4 * pod * Math.max(1, at.reduce((k, x) => k + x.batteries + x.inbound, 0)) : have;
  const want = Math.max(1, Math.min(have, Math.round(n) || Math.max(1, Math.ceil(Math.min(Math.floor(have / 2), enough) / pod) * pod)));
  // How long it takes stays the same while the clock runs: worked out again only when something else changes.
  const { r, takesS } = useMemo(() => {
    const way = quickestWay(world, { country: p.country, from, to, weapon, amount: want }, sidesOf(setup));
    return { r: way, takesS: way.ok ? way.value.arriveS - world.timeS : 0 };
  }, [want, have, setup, p]);
  const crews = at.reduce((k, x) => k + x.crews, 0);
  const place = d.bases[p.base]!;
  return (
    <li title={r.ok ? r.value.why : r.reason}>
      <span className="nm">{place.name}
        <span className="sub">{mode === "to" ? `holds ${n0(p.have)}${place.country !== p.country || p.country !== here.country ? ` (${d.countries[p.country]?.name})` : ""}` : `has ${n0(p.have)} for ${crewText(weapon, crews)}`}</span>
        <span className={r.ok ? "sub" : "sub over-room"}>{r.ok ? `${r.value.by === "truck" ? "by truck" : `by ${eqName(d.units[r.value.order.unit]!.equipment)}`} · there in ${formatDuration(takesS)} (${formatClock(world.timeS + takesS)})` : r.reason}</span>
      </span>
      <span className="acts">
        <input className="count-in" type="number" min={1} max={have} value={want} onChange={(e) => setN(Number(e.target.value))} aria-label="How many missiles" title={`Up to ${n0(have)}`} />
        <span className="of">of {n0(have)}</span>
        <button className="mini go" disabled={!r.ok} onClick={() => sendMissiles({ country: p.country, from, to, weapon, amount: want })}>{mode === "to" ? "Bring" : "Send"}</button>
      </span>
    </li>
  );
}

/** Bases of your side where batteries or rocket launchers run low, for the supplies list: each with the way to bring it more. */
export function LowMissiles({ side }: { side: "A" | "B" }) {
  const { world: w, setup, selectBase, flyToPoint, planMissiles } = usePanel();
  const low = lowMagazines(w, side, sidesOf(setup));
  return (
    <>
      <h3>Missiles for air defence and rocket launchers</h3>
      <p className="muted">Batteries and launchers fire only the missiles of their own base. Open a base to bring it more, or to move a battery or launchers.</p>
      {low.length === 0 ? <p className="empty">No base is running low.</p> : (
        <ul className="supply-list">
          {low.map((r) => {
            const b = w.deployment.bases[r.base]!;
            const coming = comingTo(w, r.base).filter((x) => x.weapon === r.weapon).reduce((n, x) => n + x.amount, 0);
            return (
              <li key={`${r.base}|${r.country}|${r.weapon}`}>
                <div className="row-between">
                  <button className="link" onClick={() => { selectBase(r.base); flyToPoint(b.lat, b.lon, 0.3); }}>{b.name.replace(/ \(.*\)$/, "")}</button>
                  <button className="mini" onClick={() => { selectBase(r.base); flyToPoint(b.lat, b.lon, 0.3); planMissiles({ base: r.base, mode: "to", kind: kindOf(r.weapon) }); }}>Bring missiles…</button>
                </div>
                <div className="warn-text">{n0(r.left ?? 0)} {eqName(r.weapon)} left for {crewText(r.weapon, r.crews)}{coming ? `; ${n0(coming)} on the way` : ""}</div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Trucks in the operations list. */
export function HaulRow({ h }: { h: Haul }) {
  const { world, setup, deployment: d, askCancel, selectBase } = usePanel();
  const flyToPoint = usePick((s) => s.flyToPoint);
  const t = world.timeS, to = d.bases[h.to], mine = isControlled(setup, d.countries[h.country]?.mapId ?? "");
  const locked = useLocked();
  const status = t < h.departS ? "Loading" : haulProgress(h, t) >= 1 ? "Unloading" : h.back ? "Turning back" : "On the road";
  const nextS = t < h.departS ? h.departS : haulProgress(h, t) >= 1 ? h.arriveS : roadEndS(h);
  return (
    <tr onClick={() => { if (to) { selectBase(to.id); flyToPoint(to.lat, to.lon, 0.35); } }} title={h.why}>
      <td><span className={`dot side-${h.side.toLowerCase()}`} /> <span className="unit-icon ops-icon plain" dangerouslySetInnerHTML={{ __html: equipmentIcon(h.weapon) }} /> Trucks: {n0(h.amount)} {eqName(h.weapon)}{!mine && !locked && <span className="ally-tag" title="An ally played by the computer ordered this">computer</span>}<span className="sub">{isPodMissile(h.weapon) ? "Rocket launcher missiles" : "Air defence missiles"} from {d.bases[h.back ? h.to : h.from]?.name}</span></td>
      <td>{status}</td>
      <td className="ops-next"><div><span className="place">{to?.name}</span><span>&nbsp;in {formatDuration(nextS - t)}</span></div></td>
      <td>in {formatDuration(h.arriveS - t)}</td>
      <td></td>
      <td className="ops-act">{mine && !locked && !h.back && <button className="mini danger" onClick={(e) => { e.stopPropagation(); askCancel({ haul: h.id }, "ops"); }} title={t < h.departS ? "They have not left yet: the missiles stay where they are" : "The trucks turn round and bring the missiles back"}>Cancel move</button>}</td>
    </tr>
  );
}

/** Trucks the player may see, soonest first. */
export function useHauls(): Haul[] {
  const { world, setup } = usePanel();
  const seen: ReadonlySet<string> = useUi.getState().war?.phase === "replay" ? new Set(["A", "B"]) : visibleSides(setup);
  return (world.hauls ?? []).filter((h) => seen.has(h.side) && sideOf(setup, world.deployment.countries[h.country]?.mapId ?? "") !== undefined).sort((a, b) => a.arriveS - b.arriveS);
}
