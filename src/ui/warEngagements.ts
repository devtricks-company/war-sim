import { EQUIPMENT_BY_ID } from "../data";
import { nameOf, type Act, type Guard, type Volley, type Who } from "../render/model3d/film/act";
import { boatsState, landState, RECON_RULES, sectorOf, unitsAt, type Mission } from "../sim";
import { at, doingNow, fallsOf, fighting, gunner, kindOf, plural, strikeAct, unitOf, type Doing, type Engagement, type EngagementState } from "./engagements";
import { shownSides } from "./missionView";
import { incomingAt, intelSideOf, ownTarget, sidesOf } from "./store";
import { formatClock } from "./clock";

/**
 * Every engagement of the war that the player's side knows of, whoever fought it, for the 3D view of the war: own
 * strikes, attacks on own bases and ships with what the own air defence did, and aircraft and boats that were lost on
 * either side. All that arrives at one place at one moment is one engagement, shown from the launch to the last hit.
 * The same things are told in Results and in the notes of the war; nothing here is new to the player.
 */
export interface Fight extends Engagement {
  /** The missions it is about: the 3D view of one item tells the same fight in its own way. */
  of: readonly string[];
  /** Where it was: the target of the attack, as the war calls it ("base:…"), if there is one. */
  target: string | null;
  /** How much there is to see. With more than fits, the greatest are shown first. */
  weight: number;
}
const MOST = 40;
const sum = <T,>(l: readonly T[], f: (x: T) => number): number => l.reduce((n, x) => n + f(x), 0);
const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** All of them so far, newest first. Pure. */
export function warEngagements(s: EngagementState): Fight[] {
  const w = s.world, t = w.timeS, side = intelSideOf(s), shown = shownSides(s), sides = sidesOf(s.war?.campaign.setup ?? s.setup), all = Object.values(w.missions), own = (country: string): boolean => sides(w.deployment.countries[country]?.mapId ?? "") === side;
  const found: { s: number; make: () => Fight }[] = [], children = new Map<string, Mission>(), salvos = new Map<string, Mission[]>();
  for (const m of all) if (m.parent && m.aim && !children.has(m.parent)) children.set(m.parent, m);
  const last = (m: Mission): Mission => children.get(m.id) ?? m;
  for (const m of all) {
    const ours = m.side === side, x = last(m);
    if (m.kind === "flight" || m.kind === "tanker") for (const f of fallsOf(m)) if (f.s <= t) found.push({ s: f.s, make: () => fell(m, f, ours) });
    if (!m.aim || m.parent || m.cancelled || m.cargo || m.kind === "tanker" || x.result === null || !x.aim || x.aim.weapons < 1 || at(x) > t || (m.lost && m.lost.s < at(m) && x === m)) continue;
    if (!(shown.has(m.side) || ownTarget(w, m, side, sides)) || isDecoy(x.aim.weapon)) continue;
    // Torpedoes run under water and meet no air defence: each attack is a story of its own.
    const key = [m.side, m.aim.targetId.startsWith("base:") ? m.aim.name : m.aim.targetId, Math.ceil(at(x) / RECON_RULES.tickS), kindOf(x.aim.weapon)?.kind === "torpedo" ? m.id : ""].join("|");
    const had = salvos.get(key); if (had) had.push(m); else salvos.set(key, [m]);
  }
  for (const l of salvos.values()) found.push({ s: Math.max(...l.map((m) => at(last(m)))), make: () => attack(l) });
  for (const r of Object.values(boatsState(w).raids)) if (r.side !== side || shown.has(r.side)) for (const k of r.sunk) if (k.s <= t) found.push({ s: k.s, make: () => boats(r, k) });
  return found.sort((a, b) => b.s - a.s).slice(0, MOST).map((x) => x.make()).sort((a, b) => b.s - a.s || a.id.localeCompare(b.id));

  /** All that one side sent to one place at one moment. */
  function attack(list: Mission[]): Fight {
    const l = [...list].sort((a, b) => a.id.localeCompare(b.id)), first = l[0]!, theirs = first.side !== side;
    const acts = l.map((m) => { const u = w.deployment.units[m.unit], x = last(m); return { m, x, a: strikeAct(s, theirs ? x : m, theirs ? { id: x.aim!.weapon, country: m.country } : { id: m.kind === "missile" && u ? u.equipment : m.equipment, country: m.country }, side) }; });
    const id = `${first.id}:fight`, s_ = Math.max(...l.map((m) => at(last(m)))), of = l.map((m) => m.id), target = first.aim!.targetId, place = first.aim!.name;
    const title = (weapons: string) => (theirs ? `Enemy attack on ${place}: ${weapons}` : `Your strike on ${place}: ${weapons}`);
    if (acts[0]!.a.kind === "torpedo") { const a = acts[0]!.a; return { id, s: s_, title: title(plural(a.fired, a.weapon)), result: acts[0]!.x.result!, act: theirs ? { ...a, from: "under" } : a, of, target, weight: a.hits ? 6 : 3 }; }
    const strikes = acts.flatMap(({ m, x, a }) => (a.kind === "strike" ? [{ m, x, a }] : [])), volleys = new Map<string, Volley>(), guards = new Map<string, Guard & { most: number }>();
    for (const { x, a } of strikes) {
      const k = `${a.who.id}|${a.weapon}`, had = volleys.get(k);
      volleys.set(k, had ? { ...had, n: had.n + a.n, fired: had.fired + a.fired, hits: had.hits + a.hits } : { who: a.who, n: a.n, weapon: a.weapon, fired: a.fired, from: theirs ? "air" : a.from, hits: a.hits });
      for (const g of x.intercepts?.groups ?? []) {
        if (!g.shots.length) continue;
        const unit = w.deployment.units[unitOf(g.key)], fighter = g.layer === "fighter", from = fighter ? "air" as const : unit && kindOf(unit.equipment)?.kind === "ship" ? "sea" as const : "ground" as const, who: Who = { id: from === "sea" ? unit!.equipment : g.equipment, country: g.country };
        const key = `${who.id}|${g.equipment}`, was = guards.get(key), down = g.shots.filter((y) => y.hit).length, fired = sum(g.shots, (y) => y.fired);
        // What it is seen shooting at: the kind it shot down most of.
        guards.set(key, was ? { ...was, ...(down > was.most ? { threat: { id: a.weapon, country: a.who.country }, most: down } : {}), ...(was.mixed || was.threat.id !== a.weapon ? { mixed: true } : {}), threats: was.threats + g.shots.length, fired: was.fired + fired, down: was.down + down } : { who, weapon: fighter ? "__interceptor" : g.equipment, from, threat: { id: a.weapon, country: a.who.country }, threats: g.shots.length, fired, down, most: down });
      }
    }
    const row = [...volleys.values()].sort((a, b) => b.fired - a.fired || a.weapon.localeCompare(b.weapon)), destroyed = (x: Mission) => sum(x.report?.destroyed ?? [], (d) => d.count), best = [...strikes].sort((a, b) => destroyed(b.x) - destroyed(a.x) || b.a.hits - a.a.hits)[0]!;
    const n = (f: (a: Extract<Act, { kind: "strike" }>) => number) => sum(strikes, (x) => f(x.a)), fired = n((a) => a.fired), stopped = n((a) => a.stopped), hits = n((a) => a.hits), missed = n((a) => a.missed), lost = n((a) => a.lost ?? 0);
    const act: Act = { kind: "attack", theirs, volleys: row, guards: [...guards.values()].map(({ most, ...g }) => g).sort((a, b) => b.down - a.down || b.fired - a.fired), target: best.a.target, fired, stopped, hits, missed, lost, sunk: strikes.some((x) => x.a.sunk) };
    const what = [`${stopped} of ${fired} shot down`, `${hits} ${hits === 1 ? "hit" : "hits"}`, ...(missed ? [`${missed} missed`] : []), ...(lost ? [`${lost} failed on the way`] : [])].join(", ");
    return { id, s: s_, title: title(row.length > 2 ? `${fired} missiles and drones` : row.map((v) => plural(v.fired, v.weapon)).join(" and ")), result: strikes.length === 1 ? best.x.result! : `${cap(what)}.${hits ? ` ${best.x.result}` : ""}`, act, of, target, weight: (hits ? 5 : stopped ? 3 : 1) + Math.min(2, fired / 10) };
  }

  /** Aircraft that were shot down. */
  function fell(m: Mission, f: ReturnType<typeof fallsOf>[number], ours: boolean): Fight {
    const who: Who = { id: m.equipment, country: m.country }, by = ours ? undefined : gunner(s, f, own), system = f.sam && { id: f.sam.id, country: by?.country ?? f.sam.origin };
    const act: Act = !ours && system ? { kind: "defend", who: system, weapon: system.id, from: "ground", threat: who, threats: f.n, fired: f.n, down: f.n } : { kind: "shotat", who, n: m.count + (m.downed?.length ?? 0), weapon: ours ? m.aim?.weapon ?? null : null, by: system, byName: f.by ?? (ours ? "the enemy" : "your side"), shots: f.n, lost: f.n };
    return { id: `${m.id}:fell:${f.key}`, s: f.s, title: ours ? `${f.n > 1 ? plural(f.n, who.id) : `Your ${nameOf(who.id)}`} shot down${f.by ? ` by ${f.by}` : ""}` : `Enemy ${f.n > 1 ? plural(f.n, who.id) : nameOf(who.id)} shot down${f.by ? ` by ${f.by}` : ""}`, result: f.why, act, of: [m.id], target: null, weight: 5 };
  }

  /** Fast boats sunk before they came close. */
  function boats(r: ReturnType<typeof boatsState>["raids"][string], k: { s: number; count: number; by: string }): Fight {
    const boat: Who = { id: w.deployment.units[r.unit]?.equipment ?? "zolfaghar-boat", country: r.country }, theirs = r.side !== side, base = w.deployment.bases[r.target.slice(5)], ship = base && unitsAt(w.deployment, base.id).here.find((u) => kindOf(u.equipment)?.kind === "ship"), plane = [...EQUIPMENT_BY_ID.values()].find((e) => e.kind === "aircraft" && k.by.startsWith(e.name));
    const target = { name: theirs ? "fast attack boats" : "your boats", things: Array.from({ length: Math.min(3, k.count) }, () => boat), sea: true }, who: Who = plane ? { id: plane.id, country: base?.country ?? plane.origin } : { id: "@helicopter", country: base?.country ?? "" };
    const act: Act = /gun/i.test(k.by) && ship ? { kind: "guns", who: { id: ship.equipment, country: ship.country }, target, shots: k.count + 1, hits: k.count }
      : { kind: "attack", theirs: false, volleys: [{ who, n: 1, weapon: "@missile", fired: k.count, from: "air", hits: k.count }], guards: [], target, fired: k.count, stopped: 0, hits: k.count, missed: 0, lost: 0, sunk: true };
    return { id: `${r.id}:sunk:${k.s}:${k.by}`, s: k.s, title: `${theirs ? "Enemy" : "Your"} ${k.count === 1 ? "boat" : "boats"} sunk by ${/gun/i.test(k.by) ? "the ships' guns" : k.by}`, result: `${k.count} ${k.count === 1 ? "boat" : "boats"} sunk at ${formatClock(k.s)}.`, act, of: [], target: null, weight: 4 };
  }
}
const isDecoy = (id: string): boolean => { const e = kindOf(id); return e?.kind === "missile" && !!(e as { decoy?: unknown }).decoy; };

/** What goes on in the war at this moment, best first, one of each kind: to look at until something happens. Pure. */
export function goingOn(s: EngagementState): Doing[] {
  const w = s.world, t = w.timeS, side = intelSideOf(s), sides = sidesOf(s.setup), out: Doing[] = [], had = new Set<string>(), units = Object.values(w.deployment.units);
  const add = (d: Doing | null, kind: string) => { if (d && !had.has(kind)) { had.add(kind); out.push(d); } }, open = (x: Partial<EngagementState>): EngagementState => ({ ...s, specId: null, specUnit: null, specMission: null, specContact: null, ...x });
  for (const m of incomingAt(w, side, sides).filter((x) => x.leaveS[0]! <= t && x.aim).sort((a, b) => at(a) - at(b)).slice(0, 12)) {
    const id = m.aim!.weapon, e = kindOf(id), n = m.aim!.weapons || m.count; if (!e || e.kind === "torpedo") continue;
    add({ id: `in:${m.id}`, text: `Enemy: ${n} × ${nameOf(id)} on the way to ${m.aim!.name}, there at ${formatClock(at(m))}`, act: { kind: "cruise", weapon: { id, country: m.country }, n, over: e.kind === "missile" && (e.threat === "ballistic" || e.threat === "hypersonic") && e.rangeKm.value > 150 ? "space" : "land", text: `Enemy: ${n} × ${nameOf(id)} on the way to ${m.aim!.name}.` } }, `in:${id}`);
    if (out.length >= 2) break;
  }
  const flying = Object.values(w.missions).filter((m) => m.side === side && !m.lost && !m.cancelled && m.leaveS[0]! <= t && m.arriveS[m.arriveS.length - 1]! > t);
  const rank = (m: Mission): number => (m.kind === "missile" ? 0 : m.aim && t < at(m) ? 1 : m.role || m.task === "recon" ? 2 : 3);
  for (const m of flying.sort((a, b) => rank(a) - rank(b) || at(a) - at(b)).slice(0, 40)) {
    if (out.length >= 5) break;
    const d = doingNow(open({ specId: m.equipment, specMission: m.id }));
    add(d && { ...d, text: d.act.kind === "fly" || d.act.kind === "cruise" ? d.act.text.replace(/\.$/, "") : `${nameOf(m.equipment)}: ${d.text.charAt(0).toLowerCase()}${d.text.slice(1).replace(/\.$/, "")}` }, `${m.kind === "missile" ? "out" : "fly"}:${m.equipment}`);
  }
  for (const u of units) {
    if (sides(u.mapId) !== side || u.count < 1 || u.move || kindOf(u.equipment)?.kind !== "ground") continue;
    const x = sectorOf(w, u.base, sides); if (!x || had.has(`front:${x.x.s.id}`) || !landState(w).last[x.x.s.id] || t - landState(w).last[x.x.s.id]!.s > 7200) continue;
    const f = fighting(s, u); if (f) add({ id: f.id, text: f.title, act: f.act }, f.id);
    if (out.length >= 7) break;
  }
  const quiet = (kind: string, most: number, text: (id: string, d: Doing) => string) => { let n = 0; for (const u of units) { if (n >= most) break; if (sides(u.mapId) !== side || u.count < 1 || kindOf(u.equipment)?.kind !== kind) continue; const d = doingNow(open({ specId: u.equipment, specUnit: u.id })); if (d && !had.has(`${kind}:${u.equipment}`)) { add({ ...d, text: text(u.name, d) }, `${kind}:${u.equipment}`); n++; } } };
  if (out.length < 6) quiet("ship", out.length < 5 ? 2 : 1, (name, d) => `${name}: ${d.text.charAt(0).toLowerCase()}${d.text.slice(1).replace(/ \([^)]*\)|\.$/g, "")}`);
  if (out.length < 5) quiet("air-defence", 2, (_, d) => (d.act.kind === "stand" || d.act.kind === "drive" ? d.act.text.replace(/\.$/, "") : d.text));
  return out;
}
