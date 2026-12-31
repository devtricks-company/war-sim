/**
 * The computer's scouts and air strikes. Step 10.
 *
 * Scouts: a country keeps some drones and spy planes out over the places it knows least about, stays
 * as far back as their sensors allow, and asks its satellites for photos. A country that attacks looks
 * for hidden launchers around missile bases; others look into the bases they want to hit.
 *
 * Air strikes: a country that attacks strikes launcher groups its side has just found, before they
 * move, and now and then the base it wants most; a country that answers does the same once its side has
 * been struck. It builds the same strike packages as the planner suggests to a player, with its own
 * units and those of computer-run allies that join, and leaves out a target when a flight would run too
 * high a risk of being shot down by the air defence it knows of.
 * A country whose playbook says so (air.joint) strikes a target behind air defence it knows of with a
 * joint attack (decoys.ts), as its own package: a base, or a launcher group if the joint attack, which
 * takes longer to be ready, still gets there before the launchers are likely to have moved.
 * A country whose playbook gives air.supportRisk leaves escorts and radar hunters out of a package when air
 * defence it knows of would shoot them down with a higher chance than that: cruise missiles do not need them.
 */
import { EQUIPMENT_BY_ID, airAsw, forceOf, type Playbook } from "../data";
import { distanceM, intermediate } from "./detmath";
import { threatOf } from "./defence";
import type { DUnit, LatLon, Side, SideOf } from "./deployment";
import { busyCount, launch, planFlight, type Mission, type Plan, type World } from "./missions";
import { mindOf, other, remember, wantedBases } from "./opponent";
import { struckBetween } from "./opponent-waves";
import { addNote, knownDanger, missionEndS, requestPhoto, sensorOf, stillThere, type Contact } from "./recon";
import {
  knownSamsCovering, orderPackage, planPackage, suggestPackage, targetFromBase, targetFromContact, type Package, type PackageStyle, type StrikeTarget, type UnitFilter,
} from "./strike";
import { antiShipLoad } from "./seahunt";
import { ASW_RULES } from "./asw";
import { subContacts } from "./undersea";
import { SEA_RULES, overSea, seaPatrolOf, seaSpots } from "./seapatrol";
import { weaselKit } from "./weasel";
import { beforeWar, clockText, crosses } from "./prewar";

export const AIR_RULES = {
  /** Hours a scout watches one place. */
  watchH: 4,
  /** It does not look at a place again within this many hours. */
  lookAgainH: 6,
  /** Two scouts of a side do not watch places closer than this, km. */
  apartKm: 60,
  /** Launchers hide this far around their base: a scout stays close enough to see all of it, km. */
  seeRoundKm: 45,
  /** Places it considers each time, and the risk a scout may run when the playbook gives none. */
  tryPlaces: 4,
  scoutRisk: 0.4,
  /** A launcher group is struck only if the chance that it is still there on arrival is at least this. */
  freshShare: 0.6,
  /** Hours it expects a strike to take from order to target when it judges that. */
  strikeH: 2,
  /** How much it wants to destroy one launcher, by what it fires: the long-ranged ones matter most. */
  launcherValue: { ballistic: 1, hypersonic: 1.2, cruise: 1, drone: 0.7, rocket: 0.15 } as Record<string, number>,
  /** A base with this share of its aim points hit is left alone. */
  enoughHit: 0.9,
  /** Known air defence batteries that reach a target before a country with air.joint sends a joint attack there. */
  jointSites: 1,
} as const;

const H = 3600;
const KM = 1000;

const flying = (m: Mission, t: number) => !m.cancelled && t < missionEndS(m);

interface Place { id: string; name: string; pos: LatLon; value: number }

/** Places worth a look, most wanted first: rough launcher contacts, then bases, those not seen for longest first. */
function placesToLook(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): Place[] {
  const looked = mindOf(w, iso).looked ?? {};
  const out: Place[] = [];
  const stale = (id: string) => { const l = looked[id]; return l === undefined ? 1 : t - l < AIR_RULES.lookAgainH * H ? 0 : Math.min(1, (t - l) / (24 * H)); };
  for (const c of Object.values(w.intel[side].contacts)) {
    if (c.kind !== "group" || c.cls !== "launcher" || c.goneS !== null || c.destroyedS !== null || c.errorKm <= 1 || stillThere(c, t) < 0.5) continue;
    out.push({ id: c.id, name: c.name, pos: { lat: c.lat, lon: c.lon }, value: 5 * stale(c.id) });
  }
  if (p.posture === "attack") {
    // Launchers hide around the bases they belong to: missile bases, and wherever launches were seen.
    for (const b of Object.values(w.deployment.bases)) {
      const c = w.deployment.countries[b.country];
      if (!c || b.atSea || b.built || sideOf(c.mapId) !== other(side)) continue;
      const source = t - (w.sources?.[side][b.id] ?? -Infinity) < 24 * H;
      if (b.kind !== "missile" && !source) continue;
      out.push({ id: `base:${b.id}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, value: 2 * (source ? 1.5 : 1) * (p.against[b.country] ?? 1) * stale(`base:${b.id}`) });
    }
  } else {
    for (const x of wantedBases(w, iso, side, p, sideOf, t)) out.push({ id: `base:${x.base.id}`, name: x.base.name, pos: x.pos, value: x.value * stale(`base:${x.base.id}`) });
  }
  return out.filter((x) => x.value > 0).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
}

/**
 * Keeps one sea patrol drone or aircraft out over the water off an enemy naval base, if the country has
 * any: of those that can go, the one that is there soonest and stays longest. One that carries anti-ship
 * missiles goes as an armed patrol (seahunt.ts).
 */
function seaTick(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const units = Object.values(w.deployment.units).filter((u) => u.country === iso && !u.move && seaPatrolOf(u.equipment) && u.count - busyCount(w, u.id, t) > 0).sort((a, b) => a.id.localeCompare(b.id));
  if (!units.length) return w;
  const out = Object.values(w.missions).filter((m) => m.side === side && m.kind === "flight" && !m.lost && seaPatrolOf(m.equipment) && flying(m, t));
  if (out.some((m) => m.leaveS[m.targetIndex]! > t + SEA_RULES.computerNextH * H)) return w;
  // Where its side has just heard a submarine first, then off the enemy's ports.
  const marks = subContacts(w, side).filter((c) => t - c.seenS <= ASW_RULES.goFreshH * H && overSea(c)).map((c) => ({ at: { lat: c.lat, lon: c.lon } }));
  for (const spot of [...marks, ...seaSpots(w, side, sideOf)].slice(0, AIR_RULES.tryPlaces)) {
    let best: { plan: Plan; score: number } | null = null;
    for (const u of units) {
      for (const loiterH of SEA_RULES.computerStayH) {
        const r = planFlight(w, { unit: u.id, count: 1, task: antiShipLoad(u.equipment) || airAsw(u.equipment) ? "patrol" : "recon", target: spot.at, loiterH }, sideOf);
        if (!r.ok) continue;
        const m = r.value.missions[0]!;
        if (tooRisky(w, side, m, p, sideOf)) break;
        const there = m.arriveS[m.targetIndex]!, stayH = (m.leaveS[m.targetIndex]! - there) / H;
        const score = Math.sqrt(stayH) / (1 + (there - t) / H);
        if (!best || score > best.score) best = { plan: r.value, score };
        break;
      }
    }
    if (best) return launch(w, best.plan);
  }
  return w;
}

/** Sends a scout, and asks a satellite for a photo, if there is something worth looking at. */
export function scoutTick(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const w1 = p.scouts > 0 ? seaTick({ ...w0, timeS: t }, iso, side, p, sideOf, t) : { ...w0, timeS: t };
  const done = Object.keys(w1.missions).length > Object.keys(w0.missions).length ? { ...w1, timeS: w0.timeS } : w0;
  let w = w1;
  const mine = Object.values(w.deployment.units).filter((u) => u.country === iso && !u.move && u.count > 0 && !seaPatrolOf(u.equipment)).sort((a, b) => a.id.localeCompare(b.id));
  const sats = mine.filter((u) => u.cls === "space" && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "satellite" && !w.intel[side].requests.some((r) => r.unit === u.id && r.state === "waiting"));
  const watching = Object.values(w.missions).filter((m) => m.side === side && m.task === "recon" && flying(m, t) && !seaPatrolOf(m.equipment));
  const out = watching.filter((m) => m.country === iso).length;
  const drones = out < p.scouts ? mine.filter((u) => ["imaging", "sigint"].includes(sensorOf(EQUIPMENT_BY_ID.get(u.equipment))?.kind ?? "") && !weaselKit(u.equipment) && u.count - busyCount(w, u.id, t) > 0) : [];
  if (!sats.length && !drones.length) return done;
  const places = placesToLook(w, iso, side, p, sideOf, t);
  if (!places.length) return done;
  let looked = { ...mindOf(w, iso).looked };

  let sent = false;
  if (drones.length) {
    const listening = watching.some((m) => sensorOf(EQUIPMENT_BY_ID.get(m.equipment))?.kind === "sigint");
    for (const place of places.slice(0, AIR_RULES.tryPlaces)) {
      if (watching.some((m) => distanceM(m.waypoints[m.targetIndex]!, place.pos) < AIR_RULES.apartKm * KM)) continue;
      const plan = scoutPlan(w, side, drones.filter((u) => !(listening && sensorOf(EQUIPMENT_BY_ID.get(u.equipment))?.kind === "sigint")), place, p, sideOf);
      if (!plan) continue;
      w = launch(w, plan);
      looked[place.id] = t;
      sent = true;
      break;
    }
  }
  for (const u of sats) {
    const place = places.find((x) => looked[x.id] !== t);
    const r = place ? requestPhoto(w, u.id, place.pos, sideOf) : null;
    if (!place || !r?.ok) continue;
    w = r.value;
    looked = { ...looked, [`${place.id}`]: t };
    sent = true;
  }
  return sent ? { ...remember(w, iso, { looked }), timeS: w0.timeS } : done;
}

/** The best scout for a place: far-seeing and soon there. It stays back as far as its sensor lets it see the whole place. */
/** Whether a scout would run into too much air defence. Before the war it keeps outside the enemy's borders, where nobody fires at it. */
const tooRisky = (w: World, side: Side, m: Mission, p: Playbook, sideOf: SideOf): boolean =>
  beforeWar(w) ? crosses(w, m, other(side), sideOf) : knownDanger(w, side, m).risk > (p.air?.maxRisk ?? AIR_RULES.scoutRisk);

function scoutPlan(w: World, side: Side, units: DUnit[], place: Place, p: Playbook, sideOf: SideOf) {
  const options = units.flatMap((u) => {
    const e = EQUIPMENT_BY_ID.get(u.equipment)!;
    const s = sensorOf(e)!;
    const b = w.deployment.bases[u.base];
    if (!b || (e.kind !== "aircraft" && e.kind !== "drone")) return [];
    const D = distanceM(b, place.pos);
    const back = Math.max(0, s.rangeKm - AIR_RULES.seeRoundKm) * KM;
    const at = back > 0 && D > 0 ? intermediate(place.pos, b, Math.min(0.95, back / D)) : place.pos;
    return [{ u, at, score: Math.min(s.rangeKm, 100) / (1 + distanceM(b, at) / KM / e.cruiseSpeedKmh.value) }];
  }).sort((a, b) => b.score - a.score || a.u.id.localeCompare(b.u.id));
  for (const { u, at } of options) {
    const r = planFlight(w, { unit: u.id, count: 1, task: "recon", target: at, loiterH: AIR_RULES.watchH }, sideOf);
    if (!r.ok || tooRisky(w, side, r.value.missions[0]!, p, sideOf)) continue;
    return r.value;
  }
  return null;
}

/** Targets of the side that a strike or salvo is already on its way to. */
function underAttack(w: World, side: Side, t: number): Set<string> {
  const out = new Set<string>();
  for (const m of Object.values(w.missions)) if (m.side === side && m.aim && m.result === null && flying(m, t)) out.add(m.aim.targetId);
  return out;
}

/** What goes along to help the attack, and can be left at home. */
const SUPPORT: ReadonlySet<string> = new Set(["escort", "sead", "hunt"]);

/** Plans and orders an air strike if the country is due and its side knows something worth striking. */
export function airTick(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const air = p.air;
  if (!air || p.posture === "defend") return w0;
  // A country that answers waits as long as with its missiles (playbook waves.answerH) after the first strike on its side.
  if (p.posture === "answer" && !struckBetween(w0, side, -1, t - (p.waves?.answerH ?? 1) * H)) return w0;
  const mind = mindOf(w0, iso);
  if (mind.strikeS !== undefined && t - mind.strikeS < air.gapH * H) return w0;
  const w = { ...w0, timeS: t };
  const busy = underAttack(w, side, t);
  const canUse: UnitFilter = (u) => u.country === iso || (w.ai.includes(u.country) && !!forceOf(w, u.country)?.playbook.joins);

  /** The best package, without the escorts and radar hunters that would fly into air defence the side knows of (air.supportRisk). */
  const suggest = (world: World, xs: StrikeTarget[], style: PackageStyle = "usual"): Package => {
    const pkg = suggestPackage(world, side, sideOf, canUse, xs, style);
    const limit = air.supportRisk;
    if (limit === undefined || !pkg.elements.some((e) => SUPPORT.has(e.role))) return pkg;
    const plan = planPackage(world, side, pkg, sideOf);
    if (!plan.ok) return pkg;
    const lost = new Set(plan.value.missions.filter((m) => m.role && SUPPORT.has(m.role) && m.kind === "flight" && knownDanger(world, side, m).risk > limit).map((m) => `${m.role} ${m.unit}`));
    return lost.size ? { ...pkg, elements: pkg.elements.filter((e) => !lost.has(`${e.role} ${e.unit}`)) } : pkg;
  };

  /** Whether a package against this one target can be flown, at a risk the country accepts. */
  const works = (x: StrikeTarget, style: PackageStyle = "usual"): boolean => {
    const pkg = suggest(w, [x], style);
    if (!pkg.elements.some((e) => e.role === "strike" || e.role === "standoff")) return false;
    // A joint attack needs at least one of its own parts: decoys, jamming or Wild Weasels.
    if (style === "joint" && !pkg.elements.some((e) => e.role === "decoy" || e.role === "jam" || e.role === "hunt")) return false;
    const plan = planPackage(w, side, pkg, sideOf);
    if (!plan.ok) return false;
    if (x.kind === "group" && stillThere(w.intel[side].contacts[x.id]!, plan.value.tot) < AIR_RULES.freshShare) return false;
    return plan.value.missions.every((m) => m.role !== "strike" || m.kind !== "flight" || knownDanger(w, side, m).risk <= air.maxRisk);
  };

  const groupValue = (c: Contact) => (c.count ?? 6) * (AIR_RULES.launcherValue[threatOf(EQUIPMENT_BY_ID.get(c.equipment ?? "")) ?? "ballistic"] ?? 1) * (p.against[c.country] ?? 1) * stillThere(c, t);
  const groups = Object.values(w.intel[side].contacts)
    .filter((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && c.destroyedS === null && c.errorKm <= 1 && !busy.has(c.id) && stillThere(c, t + AIR_RULES.strikeH * H) >= AIR_RULES.freshShare)
    .sort((a, b) => groupValue(b) - groupValue(a) || a.id.localeCompare(b.id));
  const targets: StrikeTarget[] = [];
  /** Targets behind air defence it knows of, for a joint attack (air.joint). */
  const jointTargets: StrikeTarget[] = [];
  const covered = (x: StrikeTarget) => !!air.joint && knownSamsCovering(w, side, x.pos).length >= AIR_RULES.jointSites;
  for (const c of groups.slice(0, air.groups * 2)) {
    if (targets.length + jointTargets.length >= air.groups) break;
    const x = targetFromContact(c);
    // Behind air defence: a joint attack, if it still gets there before the launchers move.
    if (covered(x) && works(x, "joint")) jointTargets.push(x);
    else if (works(x)) targets.push(x);
  }
  let base = false;
  if (mind.baseS === undefined || t - mind.baseS >= air.baseGapH * H) {
    const wanted = wantedBases(w, iso, side, p, sideOf, t).filter((x) => !busy.has(`base:${x.base.id}`) && (w.damage[x.base.id] ?? 0) < AIR_RULES.enoughHit);
    for (const x of wanted.slice(0, 3)) {
      const target = targetFromBase(w, side, x.base.id);
      if (!target) continue;
      if (covered(target) && works(target, "joint")) { jointTargets.push(target); break; }
      if (!works(target)) continue;
      targets.push(target);
      base = true;
      break;
    }
  }
  if (jointTargets.length) {
    // The usual package first, then the joint attack as its own package; each with fewer targets if it cannot be flown.
    let world = w;
    const ops: string[] = [];
    const names: string[] = [];
    let tot = 0;
    let baseDone = false;
    const order = (ts: StrikeTarget[], style: PackageStyle): StrikeTarget[] => {
      const list = [...ts];
      while (list.length) {
        const r = orderPackage(world, side, suggest(world, list, style), sideOf);
        if (r.ok) {
          const next = Object.values(r.value.missions).filter((m) => !world.missions[m.id] && m.aim);
          ops.push(next[0]?.op ?? "Strike");
          tot = Math.max(tot, ...next.filter((m) => !m.aim!.released).map((m) => m.arriveS[m.targetIndex]!));
          names.push(...list.map((x) => x.name));
          baseDone ||= list.some((x) => x.kind === "base");
          world = r.value;
          return list;
        }
        list.pop();
      }
      return [];
    };
    order(targets, "usual");
    const joint = order(jointTargets, "joint");
    if (!names.length) return w0;
    const how = joint.length ? `; a joint attack on ${joint.map((x) => x.name).join(", ")}: decoys first, jamming aircraft and Wild Weasels waiting` : "";
    const said = addNote(world, side, t, `${ops.join(" and ")} ordered by ${w.deployment.countries[iso]!.name}: ${names.join(", ")}, on target about ${clockText(tot, w)}${how}.`);
    return { ...remember(said, iso, { strikeS: t, ...(baseDone ? { baseS: t } : {}) }), timeS: w0.timeS };
  }
  // All together; with fewer targets if there are not enough aircraft or tankers for all.
  while (targets.length) {
    const r = orderPackage(w, side, suggest(w, targets), sideOf);
    if (r.ok) {
      const next = Object.values(r.value.missions).filter((m) => !w.missions[m.id] && m.aim);
      const op = next[0]?.op ?? "Strike";
      const tot = Math.max(...next.filter((m) => !m.aim!.released).map((m) => m.arriveS[m.targetIndex]!));
      const said = addNote(r.value, side, t, `${op} ordered by ${w.deployment.countries[iso]!.name}: ${targets.map((x) => x.name).join(", ")}, on target about ${clockText(tot, w)}.`);
      return { ...remember(said, iso, { strikeS: t, ...(base ? { baseS: t } : {}) }), timeS: w0.timeS };
    }
    const dropped = targets.pop()!;
    if (dropped.kind === "base") base = false;
  }
  return w0;
}
