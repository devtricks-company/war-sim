import { flightIcon, type MissionDot, type RouteLine } from "../render";
import { missionAt, missionEndS } from "../sim";
import { visibleSides } from "./deployView";
import { enemyTrackDots } from "./intelView";
import type { useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

/** Sides whose missions are drawn: yours, or both in the truth replay after a war. */
export function shownSides(s: State) {
  return s.war?.phase === "replay" ? new Set(["A", "B"] as const) : visibleSides(s.setup);
}

/** Routes of the missions the player may see that are still flying, plus the plan being drawn up. */
export function missionRoutes(s: State): RouteLine[] {
  const seen: ReadonlySet<string> = shownSides(s);
  const t = s.world.timeS;
  const out: RouteLine[] = [];
  // A flight being given new orders shows the new route instead of the old one.
  const replaced = s.draft?.mode === "retarget" && s.draft.plan?.ok ? s.draft.mission : undefined;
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
      const from = s.draft?.mode === "retarget" ? Math.max(0, m.leaveS.findIndex((x) => x >= t)) : 0;
      out.push({ id: `draft-${m.id}`, points: m.waypoints.slice(from), side: m.side, kind: "draft", selected: true });
    }
  } else if (s.draft?.mode === "retarget" && s.draft.target) {
    const m = s.world.missions[s.draft.mission ?? ""];
    if (m) out.push({ id: "draft", points: [missionAt(m, t).position, s.draft.target], side: m.side, kind: "draft", selected: true });
  } else if (s.draft?.target) {
    const u = s.world.deployment.units[s.draft.unit];
    const b = u ? s.world.deployment.bases[u.base] : undefined;
    if (b) out.push({ id: "draft", points: [b, s.draft.target], side: "A", kind: "draft", selected: true });
  }
  return out;
}

/** Where every visible mission is right now. Between simulation steps the time is carried forward so motion is smooth. */
export function missionDots(s: State, nowMs: number): MissionDot[] {
  const seen: ReadonlySet<string> = shownSides(s);
  const ahead = s.playing ? Math.min(1, (nowMs - s.steppedAt) / 1000) * s.speed : 0;
  const t = s.world.timeS + ahead;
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
    });
  }
  out.push(...enemyTrackDots(s, t));
  return out;
}
