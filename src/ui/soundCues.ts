import { MOODS, type Mood } from "../audio/music";
import type { RadioCall } from "../audio/radio-lines";
import { sound } from "../audio/sound";
import { isControlled } from "../data";
import { lookOf } from "../render/base3d/clip";
import { subContacts, type Mission, type World } from "../sim";
import { closedBases } from "./Repairs";
import { incomingAt, intelSideOf, ownTarget, sidesOf, useUi } from "./store";

/**
 * What the player hears of the war: an alarm when something is on its way to one of their bases, calls on
 * the radio about their own forces, and music that follows how serious it is. Only what the player's side
 * knows is ever heard.
 */
type State = Pick<ReturnType<typeof useUi.getState>, "world" | "setup" | "intelView" | "war" | "turns" | "view3d" | "build">;

export interface Cues { alarm: boolean; /** Most important first. */ calls: RadioCall[] }
const NOTHING: Cues = { alarm: false, calls: [] };
const arrival = (m: Mission) => m.arriveS[m.targetIndex]!;

/** What there is to hear about what changed from one moment to the next. */
export function cuesBetween(a: State, b: State): Cues {
  if (b.build || b.turns) return NOTHING; // two players at one computer: a sound would tell the other one something
  const phase = b.war?.phase, was = a.war?.phase;
  if (b.war && phase === "ended" && was !== "ended") return { alarm: false, calls: [b.war.status.outcome === "victory" ? "won" : "over"] };
  if (b.war && phase === "playing" && was === "briefing" && a.war?.campaign === b.war.campaign) return { alarm: false, calls: ["start"] };
  if (a.world === b.world || a.war?.startS !== b.war?.startS || a.world.seed !== b.world.seed || phase === "briefing" || phase === "replay" || phase === "ended") return NOTHING;
  const side = intelSideOf(b), sides = sidesOf(b.setup), calls: RadioCall[] = [], old = a.world.missions;
  if (b.world.timeS < a.world.timeS) return NOTHING;
  // The calls about a base that is open in 3D are heard there, with the pictures.
  const there = b.view3d?.target;

  if (Object.keys(b.world.left ?? {}).length > Object.keys(a.world.left ?? {}).length) calls.push("left");
  const before = new Set(incomingAt(a.world, side, sides).map((m) => m.id)), fresh = incomingAt(b.world, side, sides).filter((m) => !before.has(m.id));
  const first = fresh.sort((x, y) => arrival(x) - arrival(y))[0];
  if (first) calls.push(callFor(first, b.world));
  let hit = false, stopped = false, ourHit = false, ourMiss = false, ourStopped = false, shipHit = false;
  for (const m of Object.values(b.world.missions)) {
    const o = old[m.id];
    if (o === m) continue;
    if (m.side === side) {
      if ((m.lost && !o?.lost) || (m.downed?.length ?? 0) > (o?.downed?.length ?? 0)) calls.push("lost");
      if (m.result && !o?.result && m.aim && !m.cargo && !m.parent && !m.cancelled && m.aim.targetId !== there) {
        if (m.report && m.report.hits > 0) ourHit = true; else if (m.report && m.report.arrived > 0) ourMiss = true; else if (m.kind === "missile" || Object.values(b.world.missions).some((c) => c.parent === m.id)) ourStopped = true;
      }
      // Orders are answered by the forces the player commands; allies talk among themselves.
      if (!isControlled(b.setup, b.world.deployment.countries[m.country]?.mapId ?? "")) continue;
      if (!o && m.kind === "missile" && !m.parent && !m.firedBy) calls.push(m.leaveS[0]! <= b.world.timeS ? "launch" : "ordered");
      else if (!o && m.kind === "flight" && m.role) calls.push("ordered");
    } else if (m.result && !o?.result && m.report && ownTarget(b.world, m, side, sides) && m.aim?.targetId !== there) {
      if (m.report.hits > 0) { hit = true; if (b.world.deployment.bases[m.aim!.targetId.slice(5)]?.atSea) shipHit = true; } else stopped = true;
    }
  }
  if (hit) calls.push(shipHit ? "shiphit" : "impact"); else if (stopped) calls.push("allstopped");
  if (ourHit) calls.push("hit"); else if (ourStopped) calls.push("stopped"); else if (ourMiss) calls.push("miss");
  const shut = closedBases(b), shutBefore = closedBases(a), ours = (id: string) => { const base = b.world.deployment.bases[id], c = base && b.world.deployment.countries[base.country]; return !!c && sides(c.mapId) === side; };
  if ([...shut].some((id) => !shutBefore.has(id) && ours(id))) calls.push("closed");
  if (subContacts(b.world, side).length > subContacts(a.world, side).length) calls.push("submarine");
  const spotted = (w: World) => Object.values(w.intel[side].contacts).filter((c) => c.kind === "group" && c.goneS === null && c.destroyedS === null && c.level === "identified").length;
  if (a.world.intel !== b.world.intel && spotted(b.world) > spotted(a.world)) calls.push("found");
  return { alarm: !!first, calls };
}
const callFor = (m: Mission, w: World): RadioCall => {
  const look = lookOf(m.aim?.weapon ?? m.equipment, !!w.deployment.bases[m.aim?.targetId.slice(5) ?? ""]?.atSea);
  return look === "torpedo" ? "torpedo" : look === "drone" ? "drone" : look === "rocket" ? "boats" : look === "ballistic" || look === "hypersonic" ? "ballistic" : m.kind === "flight" ? "aircraft" : "cruise";
};

/** Which music fits. `fought`: real seconds since the last hits or interceptions. */
export function moodOf(s: State, fought: number): Mood {
  if (s.build || !s.war || s.war.phase === "briefing" || (s.turns && s.turns.phase !== "plan")) return MOODS[0]!;
  if (s.war.phase === "ended" || s.war.phase === "replay") return s.war.status.outcome === "victory" ? "won" : "lost";
  if (fought < 24) return "combat";
  return !s.turns && incomingAt(s.world, intelSideOf(s), sidesOf(s.setup)).length > 0 ? "tension" : "calm";
}

/** Real seconds before the same call is heard again: at fast clock speeds much happens at once. */
const REST: Partial<Record<RadioCall, number>> = { found: 45, ordered: 14, launch: 12, takeoff: 20, submarine: 60, closed: 40, hit: 10, miss: 14, stopped: 14, lost: 10, impact: 12, shiphit: 10, allstopped: 12 };

/** Listens to the war and makes it heard, until it is told to stop. */
export function followSounds(): () => void {
  let last: State = useUi.getState(), fought = -1e9, alarmed = -1e9;
  const heard = new Map<RadioCall, number>();
  const mood = () => sound.mood(moodOf(useUi.getState(), (performance.now() - fought) / 1000));
  const off = useUi.subscribe((s) => {
    if (s.world === last.world && s.war === last.war && s.build === last.build && s.turns === last.turns) return;
    const before = last, now = performance.now();
    last = s;
    const c = cuesBetween(before, s);
    if (c.alarm && now - alarmed > 9000) { alarmed = now; sound.alarm(); }
    if (c.calls.some((x) => x === "impact" || x === "shiphit" || x === "allstopped" || x === "hit")) fought = now;
    // The most important call that was not just heard. An alarm sounds first.
    const call = c.calls.find((x) => now - (heard.get(x) ?? -1e9) > (REST[x] ?? 8) * 1000);
    if (call) { heard.set(call, now); if (c.alarm) setTimeout(() => sound.radio(call), 1300); else sound.radio(call); }
    mood();
  });
  const id = setInterval(mood, 1500);
  mood();
  // The 3D view tells when a fight is on the screen.
  fight = () => { fought = performance.now(); mood(); };
  return () => { off(); clearInterval(id); fight = () => {}; };
}
/** A fight is being watched in 3D: the music goes with it. */
export let fight: () => void = () => {};
