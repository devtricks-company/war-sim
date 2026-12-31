import { EQUIPMENT, EQUIPMENT_BY_ID, countryAt, type Equipment } from "../data";
import { aOf, nameOf, propOf, type Act, type Target, type Who } from "../render/model3d/film/act";
import { capOf, landState, missionAt, seaState, sectorOf, unitsAt, type DUnit, type Mission } from "../sim";
import { knownType } from "./intelView";
import { shownSides } from "./missionView";
import { intelSideOf, ownTarget, sidesOf, type useUi } from "./store";
import { formatClock } from "./clock";

/**
 * What the open item did in this war and what it does now, for its 3D view. Everything here is already told to the
 * player elsewhere (Results, Operations, the drawers): own strikes and what came of them, attacks on own bases, and what
 * the own air defence fired. Of an enemy group only the own strikes on it are shown, and an enemy flight only flies.
 */
export type EngagementState = Pick<ReturnType<typeof useUi.getState>, "specId" | "specUnit" | "specMission" | "specContact" | "world" | "deployment" | "setup" | "intelView" | "war">;
export interface Engagement {
  /** Stays the same while the war goes on, and changes when more has been decided. */
  id: string;
  /** War time it happened, seconds. */
  s: number;
  title: string;
  /** What the war says about it, in its own words. */
  result: string;
  act: Act;
}
export interface Doing { id: string; text: string; act: Act }
const MOST = 40;
export const kindOf = (id: string) => EQUIPMENT_BY_ID.get(id);
export const at = (m: Mission): number => m.arriveS[m.targetIndex]!;
/** The names of systems in "Shot down by S-400 near …", longest first. */
const NAMES = [...EQUIPMENT].filter((e) => e.kind === "air-defence" || e.kind === "aircraft" || e.kind === "ship").sort((a, b) => b.name.length - a.name.length);

export function targetOf(s: EngagementState, m: Mission, side: "A" | "B"): Target {
  const w = s.world, id = m.aim!.targetId, r = m.report, contact = w.intel[side].contacts[id], base = id.startsWith("base:") ? w.deployment.bases[id.slice(5)] : r?.baseId ? w.deployment.bases[r.baseId] : undefined, country = contact?.country ?? base?.country ?? "", name = m.aim!.name;
  const hit = [...(r?.destroyed ?? []).flatMap((d) => Array.from({ length: Math.min(6, d.count) }, () => ({ id: d.equipment, country: d.country }))), ...(r?.damaged ?? []).map((d) => ({ id: d.equipment, country: d.country }))].filter((x) => kindOf(x.id)).slice(0, 6);
  // Things of one kind fit in one picture: the first kind that was hit.
  const ship = (x: Who) => kindOf(x.id)?.kind === "ship", first = hit[0], same = first ? hit.filter((x) => ship(x) === ship(first) && (ship(first) ? x === first : x.id === first.id)) : [];
  if (same.length) return { name, things: same, sea: ship(same[0]!) };
  const seen = contact?.equipment ?? contact?.contents?.find((c) => kindOf(c.equipment)?.kind === "ship")?.equipment ?? null;
  if (id.startsWith("sub:") || base?.atSea) { const known = seen && kindOf(seen)?.kind === "ship" ? seen : id.startsWith("sub:") ? "kilo" : null; if (known) return { name, things: [{ id: known, country }], sea: true }; }
  if (r?.parts[0]) return { name: `${name}: ${r.parts[0].name.charAt(0).toLowerCase()}${r.parts[0].name.slice(1)}`, things: [{ id: propOf(r.parts[0].name), country }], sea: false };
  if (id.startsWith("grp:") || r?.missed) return { name, things: [{ id: (r?.hits ?? 0) > 0 && seen && kindOf(seen) ? seen : "@empty", country }], sea: false };
  return { name, things: [{ id: "@hq", country }], sea: false };
}

/** A strike or salvo that has been decided, or is still on its way. `m`: the mission that carried the weapons. */
export function strikeAct(s: EngagementState, m: Mission, who: Who, side: "A" | "B"): Act {
  const child = Object.values(s.world.missions).find((c) => c.parent === m.id && c.aim), last = child ?? m, aim = last.aim!, r = last.report ?? m.report, ic = last.intercepts ?? m.intercepts, underway = last.result === null, decoy = kindOf(aim.weapon)?.kind === "missile" && !!(kindOf(aim.weapon) as { decoy?: unknown }).decoy;
  const kills = (ic?.groups ?? []).flatMap((g) => g.shots.filter((x) => x.hit).map(() => g)), fired = Math.max(1, aim.weapons), stopped = Math.min(fired, kills.length), hits = Math.min(r?.hits ?? 0, fired - stopped), arrived = r?.arrived ?? fired - stopped, top = kills[0];
  const e = kindOf(who.id), sub = e?.kind === "ship" && e.role === "submarine", from = m.kind === "flight" ? "air" : sub ? "under" : e?.kind === "ship" ? "sea" : e?.kind === "aircraft" || (e?.kind === "drone" && m.kind !== "missile") ? "air" : "ground";
  const target = targetOf(s, last, side), sunk = (r?.destroyed ?? []).some((d) => d.what === "ship" && !d.backS);
  if (kindOf(aim.weapon)?.kind === "torpedo") return { kind: "torpedo", who, weapon: aim.weapon, fired, hits, target, sunk, from: from === "ground" ? "sea" : from };
  return { kind: "strike", who, n: m.kind === "missile" ? 1 : Math.max(1, m.count - (m.downed?.length ?? 0)), weapon: aim.weapon, fired, from, target, stopped, by: top ? { id: top.layer === "fighter" ? "__interceptor" : top.equipment, country: top.country } : null, ...(top?.layer === "fighter" ? { byName: nameOf(top.equipment) } : {}), hits, missed: Math.max(0, Math.min(arrived, fired - stopped) - hits), sunk, lost: Math.max(0, fired - stopped - arrived), ...(underway || decoy ? { underway: true } : {}) };
}

/** The unit an interceptor group belongs to: a battery in the open, a ship, or fighters on patrol. */
/** Aircraft of a flight that were shot down, those of one moment together: when, how many, and what the war says about it. */
export interface Fall { /** The moment, and which of those at that moment: its own name in lists. */ key: string; s: number; n: number; why: string; /** Who did it, as the war names it. */ by: string | null; /** The air defence system, when it is one of the catalogue. */ sam: Equipment | null }
export function fallsOf(m: Mission): Fall[] {
  const out = new Map<string, Fall>();
  for (const d of [...(m.downed ?? []), ...(m.lost ? [m.lost] : [])]) {
    if (!/shot down/i.test(d.why)) continue;
    // In an air fight every aircraft has a roll of its own in its text, so the moment and the enemy tell which belong together.
    const name = /shot down by (.+?)(?: near | from | at \w{3} | at \d|\.|,)/i.exec(d.why)?.[1] ?? null, id = `${d.s}|${name ?? d.why}`;
    const had = out.get(id), by = NAMES.find((e) => d.why.includes(e.name)) ?? null, same = [...out.values()].filter((f) => f.s === d.s).length;
    if (had) had.n++; else out.set(id, { key: same ? `${d.s}.${same}` : `${d.s}`, s: d.s, n: 1, why: d.why, by: name, sam: by?.kind === "air-defence" ? by : null });
  }
  return [...out.values()];
}
/** The own battery that shot an enemy aircraft down: the war says "… by (system) near (base) at …". */
export function gunner(s: Pick<EngagementState, "world">, f: Fall, country: (c: string) => boolean): DUnit | undefined {
  const d = s.world.deployment, there = (u: DUnit): boolean => { const b = d.bases[u.base]; return !!b && f.why.includes(` near ${b.name.replace(/ \(.*\)$/, "")} at `); };
  const all = f.sam ? Object.values(d.units).filter((u) => u.equipment === f.sam!.id && country(u.country)) : [];
  return all.find(there);
}

export const unitOf = (key: string): string => (key.startsWith("fighter:") ? key.slice(8).split("@")[0]! : key.startsWith("grp:") ? key.slice(4).split("#")[0]! : key.split(":").slice(0, 2).join(":"));
export const plural = (n: number, id: string) => `${n} × ${nameOf(id)}`;

/** Everything the open item took part in so far, newest first. Pure. */
export function engagementsOf(s: EngagementState): Engagement[] {
  const w = s.world, t = w.timeS, side = intelSideOf(s), shown = shownSides(s), out: Engagement[] = [], all = Object.values(w.missions), sides = sidesOf(s.war?.campaign.setup ?? s.setup), units = w.deployment.units;
  const add = (id: string, at_: number, title: string, result: string, act: Act) => { if (at_ <= t) out.push({ id, s: at_, title, result, act }); };
  const contact = s.specContact ? w.intel[side].contacts[s.specContact] : undefined;
  if (s.specContact) {
    if (!contact || !knownType(contact)) return [];
    for (const m of all) if (shown.has(m.side) && m.aim?.targetId === contact.id && m.result && !m.parent && !m.cancelled) { const u = units[m.unit]; add(`${m.id}:on`, at(m), `Your strike on it: ${plural(m.aim.weapons, m.aim.weapon)}`, m.result, strikeAct(s, m, { id: m.kind === "missile" && u ? u.equipment : m.equipment, country: m.country }, side)); }
    return newest(out);
  }
  const flight = s.specMission ? w.missions[s.specMission] : undefined, id = s.specId;
  if (!id || (flight && !shown.has(flight.side))) return [];
  const one = s.specUnit ?? flight?.unit ?? null, ownCountry = (c: string): boolean => { const of = sides(w.deployment.countries[c]?.mapId ?? ""); return !!of && shown.has(of); }, own = (u: DUnit | undefined): boolean => !!u && ownCountry(u.country);
  if (one && !own(units[one])) return [];
  const mine = (unit: string): boolean => (one ? unit === one : units[unit]?.equipment === id && own(units[unit])), weapon = !one && ["missile", "torpedo"].includes(kindOf(id)?.kind ?? "");

  // Fights of fighters on patrol against enemy aircraft that attack.
  for (const f of capOf(w).fights) {
    const cap = w.missions[f.cap], foe = [...f.downed, ...f.met][0], enemy = foe && w.missions[foe.mission];
    if (!cap || !enemy || !shown.has(f.side) || !mine(cap.unit)) continue;
    const n = f.met.reduce((k, x) => k + x.count, 0), down = f.downed.reduce((k, x) => k + x.count, 0);
    add(`${f.id}:fight`, f.s, down ? `On patrol: shot down ${down} of ${n} attacking aircraft` : `On patrol: fired at ${n} attacking aircraft and missed`, f.summary, { kind: "defend", who: { id: f.equipment, country: cap.country }, weapon: "__interceptor", from: "air", threat: { id: foe.equipment, country: enemy.country }, threats: n, fired: f.fired, down });
  }

  for (const m of all) {
    const ours = shown.has(m.side), u = units[m.unit], who: Who = { id: m.kind === "missile" && u ? u.equipment : m.equipment, country: m.country };
    if (ours && (mine(m.unit) || (weapon && m.aim?.weapon === id))) {
      // What it fired or dropped, once decided; missiles still on their way show their launch.
      const child = m.aim?.released ? all.find((c) => c.parent === m.id) : undefined, gone = !!m.lost && m.lost.s < at(m);
      if (m.aim && !m.parent && !m.cancelled && !gone && m.kind !== "tanker" && !m.cargo) {
        const what = plural(child?.aim?.weapons ?? m.aim.weapons, m.aim.weapon);
        if (m.result && m.aim.weapons > 0) add(`${m.id}:strike`, at(child ?? m), `${what} on ${m.aim.name}`, m.result, strikeAct(s, m, who, side));
        else if (!m.result && ((m.kind === "missile" && m.leaveS[0]! <= t) || child)) add(`${m.id}:fired`, child ? child.leaveS[0]! : m.leaveS[0]!, `${what} on their way to ${m.aim.name}`, `They arrive at ${formatClock(at(child ?? m))}.`, { ...strikeAct(s, m, who, side), underway: true } as Act);
      }
      // Losses on the way.
      if (m.kind !== "missile") for (const f of fallsOf(m)) add(`${m.id}:lost:${f.key}`, f.s, `Shot down${f.by ? ` by ${f.by}` : ""}`, f.why, { kind: "shotat", who, n: m.count, weapon: m.aim?.weapon ?? null, by: f.sam ? { id: f.sam.id, country: f.sam.origin } : null, byName: f.by ?? "the enemy", shots: f.n, lost: f.n });
      // Fuel in the air, given or taken.
      if (m.tanker && m.refuelAt.length) { const tk = w.missions[m.tanker], x = m.arriveS[m.refuelAt[0]!]!; if (tk && !(m.lost && m.lost.s < x) && !m.cancelled) add(`${m.id}:fuel`, x, `Took fuel from ${nameOf(tk.equipment)}`, m.name, { kind: "refuel", tanker: { id: tk.equipment, country: tk.country }, taker: who, n: m.count }); }
      if (m.kind === "tanker") { const r = all.find((x) => x.tanker === m.id && x.refuelAt.length && !x.cancelled), x = r?.arriveS[r.refuelAt[0]!]; if (r && x !== undefined && !(m.lost && m.lost.s < x)) add(`${m.id}:gave`, x, `Gave fuel to ${plural(r.count, r.equipment)}`, m.name, { kind: "refuel", tanker: who, taker: { id: r.equipment, country: r.country }, n: r.count }); }
      if (m.task === "recon" && m.kind === "flight" && !gone && !m.cancelled) add(`${m.id}:look`, at(m), "On watch", m.name, watching(m, who));
      if (m.role === "jam" && !gone && !m.cancelled) add(`${m.id}:jam`, at(m), `Jamming near ${m.aim?.name ?? "the target"}`, m.name, jamming(s, m, who, side));
      if (m.cargo && !m.lost && !m.cancelled && w.deployment.bases[m.cargo.to]) add(`${m.id}:cargo`, m.arriveS[m.arriveS.length - 1]!, `Brought weapons to ${w.deployment.bases[m.cargo.to]!.name}`, m.name, { kind: "unload", who });
    }
    if (ours) continue;
    // Enemy aircraft its own missiles shot down.
    if (m.kind === "flight") for (const f of fallsOf(m)) {
      const by = gunner(s, f, ownCountry);
      if (by && (mine(by.id) || (!one && by.equipment === id))) add(`${m.id}:down:${f.key}`, f.s, `Shot down ${f.n > 1 ? plural(f.n, m.equipment) : aOf(m.equipment)}`, f.why, { kind: "defend", who: { id: by.equipment, country: by.country }, weapon: by.equipment, from: "ground", threat: { id: m.equipment, country: m.country }, threats: f.n, fired: f.n, down: f.n });
    }
    if (!m.aim || m.parent) continue;
    // What the enemy fired at this side: who shot at it, and whom it hit.
    const theirs: Who = { id: m.aim.weapon, country: m.country }, last = all.find((c) => c.parent === m.id && c.aim) ?? m;
    if (last.result === null) continue;
    for (const g of last.intercepts?.groups ?? []) {
      const unit = unitOf(g.key); if (!(mine(unit) || (!one && g.equipment === id)) || !g.shots.length) continue;
      const from = units[unit], n = g.shots.length, fired = g.shots.reduce((a, x) => a + x.fired, 0), down = g.shots.filter((x) => x.hit).length, fighter = g.layer === "fighter", sea = !!from && kindOf(from.equipment)?.kind === "ship";
      add(`${m.id}:def:${g.key}`, at(last), n > 1 ? `Shot down ${down} of ${plural(n, theirs.id)}` : down ? `Shot down ${aOf(theirs.id)}` : `Fired at ${aOf(theirs.id)} and missed`, `${fired} ${fired === 1 ? "missile" : "missiles"} fired at ${plural(n, theirs.id)} on the way to ${m.aim.name}: ${down} shot down.`, { kind: "defend", who: { id: from?.equipment ?? g.equipment, country: g.country }, weapon: fighter ? "__interceptor" : g.equipment, from: fighter ? "air" : sea ? "sea" : "ground", threat: theirs, threats: n, fired, down });
    }
    const r = last.report, bad = r?.destroyed.find((d) => mine(d.unit)), hurt = r?.damaged.find((d) => mine(d.unit)), u2 = bad ?? hurt;
    if (r && u2 && ownTarget(w, m, side, sides)) {
      const e = kindOf(u2.equipment), sea = e?.kind === "ship", dead = !!bad && !bad.backS, hits = Math.max(1, Math.min(r.hits, sea ? 4 : 3)), n = bad?.count ?? 1, me: Who = { id: u2.equipment, country: u2.country };
      add(`${m.id}:hit`, at(last), `${n > 1 ? `${n} ` : ""}${dead ? (sea ? "sunk" : "destroyed") : sea ? "hit" : "put out of action"} by ${nameOf(theirs.id)}`.replace(/^./, (c) => c.toUpperCase()), last.result, theirs.id && kindOf(theirs.id)?.kind === "torpedo" ? { kind: "torpedo", who: theirs, weapon: theirs.id, fired: m.aim.weapons, hits, target: { name: units[u2.unit]?.name ?? nameOf(u2.equipment), things: [me], sea: true }, sunk: dead, from: "under" } : { kind: "struck", who: me, weapon: theirs, from: null, hits, missed: 0, gone: dead, sea, place: m.aim.name });
    }
    if (weapon && theirs.id === id && ownTarget(w, m, side, sides)) add(`${m.id}:enemy`, at(last), `Enemy: ${plural(m.aim.weapons, id)} at ${m.aim.name}`, last.result, { ...strikeAct(s, last, theirs, side), ...(kindOf(id)?.kind === "missile" ? { from: "air" as const } : {}) } as Act);
  }
  const front = one && units[one] && kindOf(units[one].equipment)?.kind === "ground" ? fighting(s, units[one]) : null;
  if (front) add(front.id, front.s, front.title, front.result, front.act);
  return newest(out);
}
const newest = (l: Engagement[]): Engagement[] => l.sort((a, b) => b.s - a.s || a.id.localeCompare(b.id)).slice(0, MOST);

const EARS: ReadonlySet<string> = new Set(["sigint", "electronic-attack"]);
function watching(m: Mission, who: Who): Act { const e = kindOf(who.id); const x = m.waypoints[m.targetIndex], sea = !!x && !countryAt(x.lat, x.lon); return { kind: "look", who, target: null, sea, place: sea ? "the sea below" : "the ground below", how: e?.kind === "aircraft" && EARS.has(e.role) ? "listen" : m.sensor === "radar" || (e?.kind === "aircraft" && e.role === "maritime") ? "radar" : "camera" }; }
/** The radar it jams, when the target of the attack is a battery this side has identified. */
function jamming(s: EngagementState, m: Mission, who: Who, side: "A" | "B"): Act { const c = m.aim ? s.world.intel[side].contacts[m.aim.targetId] : undefined, id = c?.equipment; return { kind: "jam", who, radar: c && id && kindOf(id)?.kind === "air-defence" ? { id, country: c.country } : null }; }

/** The last hour of fighting of a unit at the front. */
export function fighting(s: EngagementState, u: DUnit): Engagement | null {
  const w = s.world, x = sectorOf(w, u.base, sidesOf(s.setup)), last = x && landState(w).last[x.x.s.id];
  if (!x || !last || u.move || u.count < 1) return null;
  const foe = x.x.groups[1 - x.i as 0 | 1], seen = w.intel[intelSideOf(s)].contacts[`base:${foe.id}`]?.contents?.find((c) => kindOf(c.equipment)?.kind === "ground" && !c.equipment.endsWith("-team")), lost = last.lost[x.i], fire = last.attacks[0] || last.attacks[1];
  if (!fire) return null;
  return { id: `front:${x.x.s.id}`, s: last.s, title: `Fighting at the front, ${x.x.s.name}`, result: `${last.attacks[x.i] ? "Your group attacks." : "Your group holds."} Lost in the last hour: ${lost} ${lost === 1 ? "vehicle" : "vehicles"} of yours. The line ${last.kmDay ? `moves ${last.kmDay.toFixed(1)} km a day ${last.pushed === x.i ? "forward" : "back"}` : "does not move"}.`,
    act: { kind: "guns", who: { id: u.equipment, country: u.country }, target: { name: seen ? nameOf(seen.equipment) : "the enemy's supplies", things: [{ id: seen?.equipment ?? "@dump", country: foe.country }], sea: false }, shots: 3, hits: 2 } };
}

/** What the open item is doing at this moment, when there is something to see. Pure. */
export function doingNow(s: EngagementState): Doing | null {
  const w = s.world, t = w.timeS, side = intelSideOf(s), shown = shownSides(s), units = w.deployment.units;
  if (s.specContact || !s.specId) return null;
  const all = Object.values(w.missions), lead = s.specUnit ? units[s.specUnit] : undefined, one = lead && shown.has(sidesOf(s.war?.campaign.setup ?? s.setup)(w.deployment.countries[lead.country]?.mapId ?? "") ?? (side === "A" ? "B" : "A")) ? lead.id : null, open = s.specMission ? w.missions[s.specMission] : undefined;
  const m = open ?? (one ? all.filter((x) => x.unit === one && !x.parent && !x.lost && x.leaveS[0]! <= t && x.arriveS[x.arriveS.length - 1]! > t).sort((a, b) => b.count - a.count)[0] : undefined);
  if (m) {
    const st = missionAt(m, t), ours = shown.has(m.side), n = Math.max(1, m.count - (m.downed?.length ?? 0)), who: Who = { id: m.equipment, country: m.country }, to = m.aim?.name ?? `the ${(m.labels[m.targetIndex] ?? "target").toLowerCase()}`, over = countryAt(st.position.lat, st.position.lon) ? "land" as const : "sea" as const, e = kindOf(m.equipment), name = `${n > 1 ? `${n} × ` : ""}${nameOf(m.equipment)}`;
    if (!["outbound", "returning", "holding", "flying"].includes(st.status)) return ours && open && st.status === "preparing" && m.kind !== "missile" ? { id: `${m.id}:pre`, text: `Takes off at ${formatClock(m.leaveS[0]!)}.`, act: { kind: "takeoff", who, weapon: m.aim?.weapon ?? null, text: `${name} ${n > 1 ? "take" : "takes"} off.` } } : null;
    if (e?.kind === "torpedo") return { id: `${m.id}:run`, text: `On its way to ${to}.`, act: { kind: "cruise", weapon: who, n, over: "deep", text: `${name} on the way to ${to}.` } };
    if (m.kind === "missile") return { id: `${m.id}:run`, text: ours ? `On the way to ${to}, there at ${formatClock(at(m))}.` : "In the air.", act: { kind: "cruise", weapon: who, n, over: e?.kind === "missile" && (e.threat === "ballistic" || e.threat === "hypersonic") && e.rangeKm.value > 150 ? "space" : over, text: ours ? `${name} on the way to ${to}.` : `${name} in the air.` } };
    if (!ours) return { id: `${m.id}:fly`, text: "In the air. Where it is going is not known.", act: { kind: "fly", who, n, weapon: null, text: `${name} in the air.` } };
    if (st.status === "holding" && m.role === "jam") return { id: `${m.id}:jam`, text: `Jamming near ${to}.`, act: jamming(s, m, who, side) };
    if (st.status === "holding" && e?.kind === "aircraft" && e.role === "awacs") return { id: `${m.id}:aew`, text: "Watching the air.", act: { kind: "sweep", who, friend: null, sees: null } };
    if (st.status === "holding" && (m.task === "recon" || (e?.kind === "aircraft" && e.role === "sigint"))) return { id: `${m.id}:see`, text: "On watch.", act: watching(m, who) };
    if (st.status === "holding" && m.kind === "tanker") { const r = all.find((x) => x.tanker === m.id && x.refuelAt.some((i) => Math.abs(x.arriveS[i]! - t) < 900)); if (r) return { id: `${m.id}:give`, text: `Giving fuel to ${r.count > 1 ? plural(r.count, r.equipment) : aOf(r.equipment)}.`, act: { kind: "refuel", tanker: who, taker: { id: r.equipment, country: r.country }, n: r.count } }; }
    const says = st.status === "returning" ? "on the way home" : st.status === "holding" ? (m.kind === "tanker" ? "waiting for the aircraft it gives fuel to" : m.role === "hunt" ? "waiting for radars to switch on" : "on patrol") : m.kind === "tanker" ? "on the way to the refuelling point" : m.cargo ? `on the way to ${w.deployment.bases[m.cargo.to]?.name ?? "the base"}` : `on the way to ${to}`;
    return { id: `${m.id}:${st.status}`, text: `${says.charAt(0).toUpperCase()}${says.slice(1)}.`, act: { kind: "fly", who, n, weapon: st.status === "returning" ? null : m.aim?.weapon ?? null, text: `${name} ${says}.`, ...(e?.kind === "drone" ? { over } : {}) } };
  }
  const u = one ? units[one] : undefined, e = u && kindOf(u.equipment), base = u && w.deployment.bases[u.base];
  if (!u || !e || !base || u.count < 1) return null;
  const who: Who = { id: u.equipment, country: u.country };
  if (e.kind === "ship") {
    const sub = e.role === "submarine", state = seaState(w).subs[u.id], sailing = !!u.move || !!base.move;
    if ((!base.atSea && !u.move) || base.readyAtS > t) return null; // in port, or in repair
    const mates = unitsAt(w.deployment, u.base).here.filter((x) => x.id !== u.id && x.cls === "ship" && kindOf(x.equipment)?.kind === "ship" && !(kindOf(x.equipment) as { submarine?: unknown }).submarine).map((x) => ({ id: x.equipment, country: x.country })), text = sub ? { post: "Waiting at its post under water.", sail: "On its way under water.", stalk: `Closing in on ${state?.target?.name ?? "ships"}.`, evade: "Getting away from hunters.", home: "On its way to port." }[state?.phase ?? "post"] : sailing ? "Sailing." : `At sea with ${base.name}.`;
    return { id: `${u.id}:${sub ? state?.phase ?? "post" : sailing ? "sail" : "sea"}`, text, act: { kind: "sail", who, under: sub, mates: sub ? [] : mates.slice(0, 3), heli: !!e.helicopters || e.role === "carrier", text } };
  }
  if (u.move && !u.move.withMission && ["ground", "missile", "air-defence", "radar"].includes(e.kind) && u.move.leaveS <= t && t < u.move.reachS) return { id: `${u.id}:move`, text: `On its way to ${w.deployment.bases[u.move.to]?.name ?? "its new place"}.`, act: u.move.byAir ? { kind: "fly", who: { id: u.move.byAir, country: u.country }, n: 1, weapon: null, text: `${nameOf(u.move.byAir)} flies ${nameOf(u.equipment)} to ${w.deployment.bases[u.move.to]?.name ?? "its new place"}.` } : { kind: "drive", who, n: Math.min(3, u.count), text: `${nameOf(u.equipment)} on its way to ${w.deployment.bases[u.move.to]?.name ?? "its new place"}.` } };
  if (u.move) return null;
  if (e.kind === "air-defence" || e.kind === "radar") return { id: `${u.id}:ready`, text: `${e.kind === "radar" ? "Searching the sky" : "Ready to fire"} at ${base.name}.`, act: { kind: "stand", who, sweep: true, text: `${nameOf(u.equipment)} ${e.kind === "radar" ? "searches the sky" : "is ready to fire"} at ${base.name}.` } };
  return null;
}
