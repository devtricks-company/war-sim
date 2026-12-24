/**
 * Interceptor missiles on the map. When enemy missiles or drones come in, the side's batteries, ships
 * and fighters are seen firing: each interceptor flies from where it was launched to where it meets
 * the threat, and what is shot down leaves the map there. What gets through lands on the target.
 *
 * The engine decides an attack at the tick after it arrives (defence.ts), which is too late to draw the
 * defence of it. The same war with the same orders always goes the same way, so the map steps a copy of
 * the world a few minutes ahead and draws what is about to happen. The copy is thrown away: it changes
 * nothing in the war, and only the player's own side's fire is shown from it.
 *
 * Interceptors really take seconds, and at the war's usual speed that is a blink. So a salvo's last minutes
 * are played in no less than INTERCEPT_VIEW.minPlayS real seconds, a little behind the clock when it runs fast.
 * And like every symbol on the map, interceptors are drawn bigger than life when the map is zoomed out: they meet
 * the threat at least INTERCEPT_VIEW.minPx pixels out. Zoomed in, they meet it inside the system's real reach.
 */
import { EQUIPMENT_BY_ID, type Side } from "../data";
import { flightIcon, type Burst, type InterceptDrawing, type LaunchLabel, type MissionDot, type Trail } from "../render";
import { DEFENCE_RULES, RECON_RULES, distanceM, missionAt, step, type Intercepts, type LatLon, type Mission, type World } from "../sim";
import { shortName, shownSides, shownTime } from "./missionView";
import { sidesOf, withAi, type useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

export const INTERCEPT_VIEW = {
  /** The last part of an attack that is played, game seconds before it arrives: at least, and at most (slow drones on a wide map). */
  windowS: { min: 300, max: 1800 },
  /** Real seconds that part takes at least, whatever the speed of the clock. */
  minPlayS: 3,
  /** Real seconds an interceptor is in the air at least, and an explosion is seen. */
  minFlightS: 1.6,
  burstS: 1.2,
  /** Average speed drawn for an interceptor when the clock is slow enough to show it, km/s. */
  kmPerS: 1.5,
  /** Meet a threat at this share of the system's reach, as far out as the drawn part of the attack allows. */
  reachShare: 0.85,
  /** Shortest path of an interceptor on the screen, pixels, and how much farther out the outer layers meet the threat. */
  minPx: 110,
  layerOut: { fighter: 1.6, exo: 1.6, upper: 1.3, medium: 1, short: 0.75, point: 0.55 } as Record<string, number>,
  /** That minimum never goes beyond this, km. */
  maxMinKm: 300,
  /** The threat is met in this last share of the part played, so there is time to see the interceptor climb. */
  meetWithin: 0.65,
  /** Fighters fire from this far. */
  fighterKm: 40,
  /** Most interceptors drawn for one salvo. */
  maxShots: 80,
  /** Truth replay: it moves half an hour four times a second. */
  replaySpeed: 7200,
} as const;

/** One interceptor: its path, when it leaves and when it meets its threat. */
export interface InterceptorFlight { path: LatLon[]; launchS: number; meetS: number; hit: boolean; group: number }

/** One attack and the defence against it, timed for the map. */
export interface Scene {
  mission: Mission;
  /** The part that is played, in game seconds; the explosions fade until endS. */
  startS: number;
  arriveS: number;
  endS: number;
  /** Game seconds played per real second at most. */
  play: number;
  /** Game seconds an explosion is seen. */
  burstS: number;
  flights: InterceptorFlight[];
  /** When each missile or drone that is shot down is destroyed. */
  kills: number[];
  weapons: number;
  failed: number;
  groups: { equipment: string; from: LatLon; fighter: boolean; fired: number; firstS: number; lastS: number; meet: LatLon }[];
}

const arrival = (m: Mission) => m.arriveS[m.targetIndex]!;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const KM = 1000;

/** How far out the middle layer meets a threat at least, at this zoom (km per pixel). */
const minKmAt = (kmPerPx: number) => Math.min(INTERCEPT_VIEW.maxMinKm, INTERCEPT_VIEW.minPx * kmPerPx);

/** How long before it arrives an attack is played, game seconds: long enough to meet it that far out. */
function windowOf(m: Mission, kmPerPx: number): number {
  const V = INTERCEPT_VIEW, at = arrival(m), flight = at - m.leaveS[0]!;
  const last = Math.min(60, flight / 2);
  const kmS = distanceM(missionAt(m, at - last).position, missionAt(m, at).position) / KM / last;
  const need = (minKmAt(kmPerPx) * V.layerOut["exo"]!) / Math.max(0.01, kmS) / V.meetWithin;
  return Math.min(0.8 * flight, Math.max(V.windowS.min, Math.min(V.windowS.max, need)));
}

/** A point part of the way between two places (short distances, for drawing only), pushed sideways by a share of the distance. */
function between(a: LatLon, b: LatLon, f: number, side = 0): LatLon {
  const k = Math.max(0.2, Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)));
  const dLat = b.lat - a.lat, dLon = ((((b.lon - a.lon) % 360) + 540) % 360) - 180;
  return { lat: a.lat + dLat * f - dLon * k * side, lon: a.lon + dLon * f + (dLat / k) * side };
}

/**
 * Times one attack and the interceptors fired at it. `speed` is how fast the clock runs, game seconds per
 * real second; `kmPerPx` is the zoom of the map (0: true distances only).
 */
export function planScene(m: Mission, x: Intercepts, speed: number, kmPerPx = 0): Scene {
  const V = INTERCEPT_VIEW;
  const at = arrival(m), span = windowOf(m, kmPerPx), startS = at - span;
  const play = span / V.minPlayS, rate = Math.min(speed, play);
  const pos = (t: number) => missionAt(m, Math.min(t, at)).position;
  const order = (l: string) => (DEFENCE_RULES.layers as readonly string[]).indexOf(l);
  const flights: InterceptorFlight[] = [], kills: number[] = [], groups: Scene["groups"] = [];
  let layer = "", layerMeet = startS, lastMeet = startS;
  for (const g of [...x.groups].sort((a, b) => order(a.layer) - order(b.layer))) {
    if (g.layer !== layer) { layer = g.layer; layerMeet = lastMeet; }
    // The first moment the threat is well inside the system's reach, looking back from the target.
    const reachKm = Math.max(g.reachKm * V.reachShare, minKmAt(kmPerPx) * (V.layerOut[g.layer] ?? 1));
    let meet = at - span * 0.01;
    for (let k = 1; k <= 60; k++) {
      const t = at - span * V.meetWithin * (k / 60);
      if (distanceM(pos(t), g.from) > reachKm * KM) break;
      meet = t;
    }
    meet = Math.min(at - span * 0.01, Math.max(meet, layerMeet + span * 0.01));
    const spread = Math.min(span * 0.15, (at - meet) * 0.7);
    const fighter = g.layer === "fighter";
    const total = g.shots.reduce((n, s) => n + s.fired, 0);
    const from = (to: LatLon) => { const d = distanceM(to, g.from) / KM; return fighter && d > V.fighterKm ? between(to, g.from, V.fighterKm / d) : g.from; };
    let q = 0, firstS = at, lastS = startS;
    g.shots.forEach((s, j) => {
      const meetS = meet + (spread * j) / g.shots.length;
      const to = pos(meetS), a = from(to);
      if (s.hit) kills.push(meetS);
      const flightS = Math.max(distanceM(a, to) / KM / V.kmPerS, V.minFlightS * rate);
      lastS = Math.max(lastS, meetS);
      for (let i = 0; i < s.fired; i++, q++) {
        if (flights.length >= V.maxShots) continue;
        // A salvo fans out, so each interceptor has its own trail. The last one fired at a threat is the one that hits.
        const bow = total > 1 ? Math.min(0.45, 0.1 + total * 0.02) * (q / (total - 1) - 0.5) : 0.05;
        // The battery fires them one after another, so they climb in a stream and not side by side.
        const launchS = Math.max(startS, meetS - flightS * (1.6 - (0.6 * q) / total));
        firstS = Math.min(firstS, launchS);
        const path = Array.from({ length: 17 }, (_, n) => between(a, to, n / 16, bow * 4 * (n / 16) * (1 - n / 16)));
        flights.push({ path, launchS, meetS, hit: s.hit && i === s.fired - 1, group: groups.length });
      }
    });
    lastMeet = Math.max(lastMeet, lastS);
    groups.push({ equipment: g.equipment, from: g.from, fighter, fired: total, firstS, lastS, meet: pos(meet) });
  }
  const burstS = V.burstS * rate;
  return { mission: m, startS, arriveS: at, endS: at + burstS, play, burstS, flights, kills, weapons: x.weapons, failed: x.failed.length, groups };
}

/** Missiles or drones of the attack still flying at a time of the scene. */
export function aliveAt(c: Scene, t: number): number {
  return t >= c.arriveS ? 0 : c.weapons - c.failed - c.kills.filter((k) => k <= t).length;
}

/** Whether two worlds are the same but for the clock: then the same thing happens next in both. */
export function sameButClock(a: World, b: World): boolean {
  if (a === b) return true;
  const same = <T extends object>(x: T, y: T, skip: string) => {
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    return [...keys].every((k) => k === skip || k === "timeS" || x[k as keyof T] === y[k as keyof T]);
  };
  return same(a, b, "deployment") && same(a.deployment, b.deployment, "timeS");
}

/** What the map draws for the attacks being fought off now. */
export interface InterceptFrame {
  /** The incoming missiles and drones themselves, the interceptors, and the fighters that fired. */
  dots: MissionDot[];
  /** Missions drawn here, which the rest of the map must not draw again. */
  replaced: ReadonlySet<string>;
  drawing: InterceptDrawing;
}

/** Follows the attacks from frame to frame. One per map. */
export function interceptPlayer(): (s: State, nowMs: number, kmPerPx?: number) => InterceptFrame {
  /** Null: nothing is fired at that attack, so the map draws it as always. */
  const scenes = new Map<string, { scene: Scene; t: number; src: Intercepts; rate: number; zoom: number } | null>();
  let lastT = 0, lastMs = 0;
  let ahead: { from: World; setup: State["setup"]; world: World } | null = null;

  /** The attack once it has been decided: from the war so far, from the finished war in the truth replay, or from a look ahead. */
  const decided = (s: State, m: Mission): Mission | undefined => {
    if (m.result !== null) return m;
    if (s.war?.phase === "replay") return s.war.final?.missions[m.id];
    const until = Math.ceil(arrival(m) / RECON_RULES.tickS) * RECON_RULES.tickS;
    const w = withAi(s);
    if (!ahead || ahead.setup !== s.setup || !sameButClock(ahead.from, w)) ahead = { from: w, setup: s.setup, world: w };
    if (ahead.world.timeS < until) ahead.world = step(ahead.world, until - ahead.world.timeS, sidesOf(s.setup));
    return ahead.world.missions[m.id];
  };

  return (s, nowMs, kmPerPx = 0) => {
    const V = INTERCEPT_VIEW;
    const t = shownTime(s, nowMs);
    const replaying = s.war?.phase === "replay";
    const speed = replaying ? V.replaySpeed : s.speed;
    const realS = Math.min(0.25, Math.max(0, (nowMs - lastMs) / 1000));
    // The clock was moved by hand (skip ahead, the replay's slider, a new war): what happened in between is not played.
    const limit = Math.max(5, replaying ? 1800 : speed * (s.playing ? 1.05 : 0.5));
    if (t - lastT > limit || lastT - t > limit) { scenes.clear(); ahead = null; lastT = t; }
    const shown = shownSides(s);
    for (const m of Object.values(s.world.missions)) {
      if (m.kind !== "missile" || !m.aim || m.cancelled || scenes.has(m.id) || !shown.has(other(m.side))) continue;
      const at = arrival(m);
      if (at <= lastT || t < at - windowOf(m, kmPerPx) || t < m.leaveS[0]!) continue;
      const x = decided(s, m)?.intercepts;
      const scene = x ? planScene(m, x, speed, kmPerPx) : null;
      scenes.set(m.id, scene && x ? { scene, t: Math.max(scene.startS, Math.min(t, lastT)), src: x, rate: speed, zoom: kmPerPx } : null);
    }
    lastT = t;
    lastMs = nowMs;

    const dots: MissionDot[] = [], replaced = new Set<string>();
    const trails: Trail[] = [], bursts: Burst[] = [], labels = new Map<string, LaunchLabel & { n: number }>();
    for (const [id, c] of scenes) {
      const m = s.world.missions[id];
      if (!c) { if (!m || arrival(m) <= t) scenes.delete(id); continue; }
      if (!m || m.cancelled || !shown.has(other(m.side))) { scenes.delete(id); continue; }
      // An order given in the last minutes can change how it ends: then show what really happened.
      if (m.result !== null && m.intercepts !== c.src) {
        if (m.intercepts && JSON.stringify(m.intercepts) !== JSON.stringify(c.src)) c.scene = planScene(m, m.intercepts, c.rate, c.zoom);
        if (m.intercepts) c.src = m.intercepts;
      }
      // Zoomed, or the clock's speed changed, before the first missile was met: the fight is timed again to fit.
      if ((speed !== c.rate || Math.abs(kmPerPx - c.zoom) > 0.1 * c.zoom) && c.scene.flights.every((f) => c.t < f.meetS)) {
        const again = planScene(m, c.src, speed, kmPerPx);
        if (again.flights.every((f) => c.t < f.meetS)) { c.scene = again; c.rate = speed; c.zoom = kmPerPx; }
      }
      const k = c.scene;
      c.t = Math.max(c.t, Math.min(t, c.t + realS * k.play));
      if (c.t >= k.endS) { scenes.delete(id); replaced.add(id); continue; }
      replaced.add(id);
      drawScene(s, m, k, c.t, { dots, trails, bursts, labels }, shown);
    }
    return { dots, replaced, drawing: { trails, bursts, labels: [...labels.values()].map(({ n, ...l }) => ({ ...l, text: `${l.text} ×${n}` })) } };
  };
}

/** Everything seen of one attack at a time of its scene. */
function drawScene(
  s: State, m: Mission, k: Scene, t: number,
  out: { dots: MissionDot[]; trails: Trail[]; bursts: Burst[]; labels: Map<string, LaunchLabel & { n: number }> },
  shown: ReadonlySet<Side>,
): void {
  const defender = other(m.side);
  const alive = aliveAt(k, t);
  if (alive > 0) {
    const selected = m.id === s.selectedMissionId;
    const count = Math.max(1, Math.round((m.count * alive) / k.weapons));
    out.dots.push({
      ...missionAt(m, t).position, side: m.side, kind: "missile", selected, id: m.id, svg: flightIcon(m.equipment),
      next: missionAt(m, Math.min(t + 120, k.arriveS - 1)).position, count,
      ...(selected ? { label: shown.has(m.side) ? m.name : `Enemy: ${count} × ${EQUIPMENT_BY_ID.get(m.equipment)?.name ?? m.equipment}` } : {}),
    });
  }
  const age = (since: number) => (t - since) / k.burstS;
  k.flights.forEach((f, i) => {
    if (t < f.launchS || age(f.meetS) >= 1) return;
    const p = f.meetS > f.launchS ? Math.min(1, (t - f.launchS) / (f.meetS - f.launchS)) : 1;
    const n = p * (f.path.length - 1), whole = Math.floor(n);
    const here = whole >= f.path.length - 1 ? f.path[f.path.length - 1]! : between(f.path[whole]!, f.path[whole + 1]!, n - whole);
    out.trails.push({ points: [...f.path.slice(0, whole + 1), here], side: defender, fade: p < 1 ? 1 : 1 - age(f.meetS) });
    if (p < 1) {
      const e = Math.min(f.path.length - 1, whole + 1);
      out.dots.push({ ...here, side: defender, kind: "missile", selected: false, interceptor: true, svg: flightIcon("__interceptor"), next: f.path[e]! });
    } else out.bursts.push({ ...f.path[f.path.length - 1]!, kind: f.hit ? "hit" : "miss", age: age(f.meetS), dx: ((i * 7) % 11) - 5, dy: ((i * 5) % 9) - 4 });
  });
  // What got through lands.
  const through = k.weapons - k.failed - k.kills.length;
  if (t >= k.arriveS && m.aim) {
    for (let i = 0; i < Math.min(8, through); i++) out.bursts.push({ ...m.aim.pos, kind: "impact", age: age(k.arriveS), dx: ((i * 13) % 25) - 12, dy: ((i * 17) % 21) - 10 });
  }
  for (const g of k.groups) {
    if (t < g.firstS || t > g.lastS) continue;
    let at = g.from;
    if (g.fighter) {
      // The fighters close in while their missiles fly.
      const d = distanceM(g.meet, g.from) / KM;
      const km = Math.min(d, Math.max(5, INTERCEPT_VIEW.fighterKm + 0.25 * (g.firstS - t)));
      at = d > 0 ? between(g.meet, g.from, km / d) : g.from;
      out.dots.push({ ...at, side: defender, kind: "flight", selected: false, svg: flightIcon(g.equipment), next: g.meet, count: Math.min(4, Math.ceil(g.fired / DEFENCE_RULES.fighterShots)) });
    }
    // One label for each kind of system firing from about the same place, however many attacks it is fighting.
    const key = `${g.equipment}|${Math.round(at.lat * 3)}|${Math.round(at.lon * 3)}`;
    const l = out.labels.get(key);
    if (l) l.n += g.fired;
    else out.labels.set(key, { ...at, side: defender, text: shortName(EQUIPMENT_BY_ID.get(g.equipment)?.name ?? g.equipment), n: g.fired });
  }
}
