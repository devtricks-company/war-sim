import { EQUIPMENT_BY_ID, sideOf } from "../data";
import { flightIcon, type FlightRing, type MissionDot, type RouteLine } from "../render";
import { flightReach, missionAt, missionEndS, type Mission, type Reach, type Side, type World } from "../sim";
import { visibleSides } from "./deployView";
import { enemyTrackDots } from "./intelView";
import type { useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

/** Sides whose missions are drawn: yours, or both in the truth replay after a war. */
export function shownSides(s: Pick<State, "war" | "setup">): ReadonlySet<Side> {
  return s.war?.phase === "replay" ? new Set<Side>(["A", "B"]) : visibleSides(s.setup);
}

/** Routes of the missions the player may see that are still flying, plus the plan being drawn up. */
export function missionRoutes(s: State): RouteLine[] {
  const seen: ReadonlySet<string> = shownSides(s);
  const t = s.world.timeS;
  const out: RouteLine[] = [];
  // A flight being given new orders shows the new route instead of the old one.
  const redirect = s.draft?.mode === "retarget" || s.draft?.mode === "attack";
  const replaced = redirect && s.draft?.plan?.ok && s.draft.plan.value.missions.length ? s.draft.mission : undefined;
  for (const m of Object.values(s.world.missions)) {
    if (!seen.has(m.side) || t >= missionEndS(m) || m.id === replaced) continue;
    out.push({ id: m.id, points: m.waypoints, side: m.side, kind: m.kind, selected: m.id === s.selectedMissionId });
  }
  const sp = s.strike?.plan;
  if (sp?.ok) {
    for (const m of sp.value.missions) out.push({ id: `pkg-${m.id}`, points: m.waypoints, side: m.side, kind: m.kind === "missile" ? "missile" : "draft", selected: true });
  }
  const plan = s.draft?.plan;
  if (plan?.ok) {
    for (const m of plan.value.missions) {
      // New orders: only the route from where the flight is now.
      const from = redirect ? Math.max(0, m.leaveS.findIndex((x) => x >= t)) : 0;
      out.push({ id: `draft-${m.id}`, points: m.waypoints.slice(from), side: m.side, kind: "draft", selected: true });
    }
    // A patrol sent to attack: the way of its weapons, from where it lets them go.
    const flight = s.draft?.mode === "attack" && s.draft.target ? s.world.missions[s.draft.mission ?? ""] : undefined;
    if (flight && s.draft?.target) {
      const next = plan.value.missions[0];
      const from = next ? next.waypoints[next.targetIndex]! : missionAt(flight, t).position;
      out.push({ id: "draft-weapons", points: [from, s.draft.target], side: flight.side, kind: "missile", selected: true });
    }
  } else if (redirect && s.draft?.target) {
    const m = s.world.missions[s.draft.mission ?? ""];
    if (m) out.push({ id: "draft", points: [missionAt(m, t).position, s.draft.target], side: m.side, kind: "draft", selected: true });
  } else if (s.draft?.target) {
    const u = s.world.deployment.units[s.draft.unit];
    const b = u ? s.world.deployment.bases[u.base] : undefined;
    if (u && b) out.push({ id: "draft", points: [b, s.draft.target], side: sideOf(s.setup, u.mapId) ?? "A", kind: "draft", selected: true });
  }
  return out;
}

/** The game time shown on the map: between simulation steps it is carried forward. */
export function shownTime(s: Pick<State, "playing" | "steppedAt" | "speed" | "world">, nowMs: number): number {
  return s.world.timeS + (s.playing ? Math.min(1, (nowMs - s.steppedAt) / 1000) * s.speed : 0);
}

/** Where every visible mission is right now. Between simulation steps the time is carried forward so motion is smooth. */
export function missionDots(s: State, nowMs: number): MissionDot[] {
  const seen: ReadonlySet<string> = shownSides(s);
  const t = shownTime(s, nowMs);
  const out: MissionDot[] = [];
  for (const m of Object.values(s.world.missions)) {
    if (!seen.has(m.side)) continue;
    if (t >= missionEndS(m) || t < m.leaveS[0]!) continue;
    const st = missionAt(m, t);
    const selected = m.id === s.selectedMissionId;
    const next = missionAt(m, Math.min(t + 120, missionEndS(m) - 1)).position;
    out.push({
      lat: st.position.lat, lon: st.position.lon, side: m.side, kind: m.kind, selected,
      ...(selected ? { label: m.name } : {}),
      svg: flightIcon(m.equipment), next, id: m.id, count: m.count,
      rings: reachRings(s.world, m, t),
    });
  }
  out.push(...enemyTrackDots(s, t));
  return out;
}

/** Dashed rings around a flight: how far the weapon it carries, and its jamming or sensors, reach right now. */
export function reachRings(w: World, m: Mission, t: number): FlightRing[] {
  // Fighters over their standing patrol: the ring of the patrol itself shows it (capView.ts).
  const standing = !!m.cap?.area && !m.cap.chase;
  return flightReach(w, m, t).filter((r) => !r.air || !standing).map((r) => ({ radiusM: r.rangeKm * 1000, kind: r.kind, label: reachLabel(r) }));
}

/** "JASSM-ER 926 km", "Jamming 150 km", "Radar 400 km", "Film 59 km". */
export function reachLabel(r: Reach): string {
  const km = `${Math.round(r.rangeKm).toLocaleString("en-US")} km`;
  if (r.kind === "jam") return `Jamming ${km}`;
  if (r.kind === "sensor") return `${r.fitted ?? (r.sensor === "air" ? "Radar" : r.sensor === "sigint" ? "Listening" : "Sensors")} ${km}`;
  if (r.air) return `Air-to-air missiles ${km}`;
  return `${shortName(EQUIPMENT_BY_ID.get(r.equipment)?.name ?? r.equipment)} ${km}`;
}

/** A weapon's name without the notes in brackets or the second name after a slash: "GBU-31 JDAM", "AGM-88 HARM". */
export function shortName(name: string): string {
  return name.replace(/\s*\(.*?\)/g, "").split(" / ")[0]!.trim();
}
