/**
 * Air patrols on the map: a mark and a ring for each standing patrol, and the missiles of each air fight.
 * A fight is decided at a tick of the simulation (cap.ts); from that moment it is played for a few real
 * seconds, whatever the speed of the clock.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { flightIcon, type BaseMarker, type Burst, type InterceptDrawing, type IntelRing, type LaunchLabel, type MissionDot, type Trail } from "../render";
import { CAP_RULES, areaAt, areaFlights, capAreas, capOf, gearOf, type AirFight, type CapArea, type LatLon, type World } from "../sim";
import { shortName, shownSides, shownTime } from "./missionView";
import { intelSideOf, type useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

export const FIGHT_VIEW = {
  /** Real milliseconds: the missiles fly, then the explosions fade; and the time between two missiles. */
  flyMs: 1800,
  burstMs: 1300,
  gapMs: 160,
  /** Most missiles drawn for each side in one fight. */
  most: 8,
  /** A fight that was longer ago than this, game seconds, is not played: the clock was moved ahead. */
  freshS: 1500,
} as const;

/** The region of a squadron, or how far the missiles of the fighters that are there now reach. */
function ringKm(w: World, a: CapArea): number {
  if (a.squadron) return a.squadron.radiusKm;
  const m = areaFlights(w, a.id)[0];
  return m ? gearOf(m).reachKm : CAP_RULES.reachKm;
}

/** A fighter in the middle of each area your patrols stay over. A click shows it under Standing orders. */
export function capMarkers(s: State): BaseMarker[] {
  const t = s.world.timeS;
  return capAreas(s.world, intelSideOf(s)).filter((a) => !a.by).map((a) => {
    const at = areaAt(s.world, a), busy = areaFlights(s.world, a.id, t).some((m) => m.cap?.chase);
    return {
      id: `cap:${a.id}`, name: busy ? `Air patrol over ${a.name}: going for attackers` : `Air patrol over ${a.name}`, lat: at.lat - ringKm(s.world, a) / 111.2, lon: at.lon,
      icon: "✈", cls: `cap-mark${busy ? " fighting" : a.problem ? " trouble" : ""}`, badge: "", priority: 440,
    };
  });
}

/** The ring round each of your standing patrols: how far its missiles reach from its place, or the region of a squadron. Also the region that is being planned. */
export function capRings(s: State): IntelRing[] {
  const d = s.squadDraft;
  return [
    ...capAreas(s.world, intelSideOf(s)).filter((a) => !a.by).map((a) => ({ center: areaAt(s.world, a), radiusM: ringKm(s.world, a) * 1000, kind: "cap" as const })),
    ...(d?.at ? [{ center: d.at, radiusM: d.radiusKm * 1000, kind: "cap" as const }] : []),
  ];
}

/** A point part of the way between two places, pushed sideways by a share of the distance (short distances, for drawing only). */
function between(a: LatLon, b: LatLon, f: number, side = 0): LatLon {
  const k = Math.max(0.2, Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)));
  const dLat = b.lat - a.lat, dLon = ((((b.lon - a.lon) % 360) + 540) % 360) - 180;
  return { lat: a.lat + dLat * f - dLon * k * side, lon: a.lon + dLon * f + (dLat / k) * side };
}

export interface FightFrame { dots: MissionDot[]; drawing: InterceptDrawing }

/** What is seen of one fight so many real milliseconds after it began; null when it is over. */
export function drawFight(f: AirFight, ms: number): FightFrame | null {
  const V = FIGHT_VIEW, foe = f.side === "A" ? "B" : "A";
  const kills = f.downed.reduce((n, d) => n + d.count, 0);
  const dots: MissionDot[] = [], trails: Trail[] = [], bursts: Burst[] = [];
  let live = false;
  const salvo = (n: number, hits: number, from: LatLon, to: LatLon, side: "A" | "B") => {
    const shown = Math.min(n, V.most);
    for (let i = 0; i < shown; i++) {
      const age = ms - i * V.gapMs, bow = shown > 1 ? 0.35 * (i / (shown - 1) - 0.5) : 0.06;
      if (age > V.flyMs + V.burstMs) continue;
      live = true;
      if (age < 0) continue;
      const point = (x: number) => between(from, to, x, bow * 4 * x * (1 - x) * 0.5);
      const p = Math.min(1, age / V.flyMs), over = Math.max(0, age - V.flyMs) / V.burstMs;
      trails.push({ points: Array.from({ length: 13 }, (_, k) => point((p * k) / 12)), side, fade: 1 - over });
      if (p < 1) dots.push({ ...point(p), side, kind: "missile", selected: false, interceptor: true, svg: flightIcon("__interceptor"), next: point(Math.min(1, p + 0.05)) });
      else bursts.push({ ...to, kind: i < hits ? "hit" : "miss", age: over, dx: ((i * 7) % 23) - 11, dy: ((i * 5) % 19) - 9 });
    }
  };
  salvo(f.fired, Math.min(kills, V.most), f.from, f.pos, f.side);
  salvo(f.back, Math.min(f.lost, V.most), f.pos, f.from, foe);
  if (!live) return null;
  const labels: LaunchLabel[] = [{ ...f.from, side: f.side, text: `${f.weapon ?? shortName(EQUIPMENT_BY_ID.get(f.equipment)?.name ?? f.equipment)} ×${f.fired}` }];
  return { dots, drawing: { trails, bursts, labels } };
}

/** Plays the air fights as they happen. One per map. */
export function fightPlayer(): (s: State, nowMs: number) => FightFrame {
  const began = new Map<string, number>();
  let seen: readonly AirFight[] | null = null;
  return (s, nowMs) => {
    const all = capOf(s.world).fights, t = shownTime(s, nowMs);
    if (all !== seen) {
      const old = new Set((seen ?? all).map((f) => f.id));
      for (const f of all) if (!old.has(f.id) && t - f.s <= FIGHT_VIEW.freshS) began.set(f.id, nowMs);
      seen = all;
    }
    const out = { dots: [] as MissionDot[], trails: [] as Trail[], bursts: [] as Burst[], labels: [] as LaunchLabel[] };
    if (began.size) {
      const shown = shownSides(s);
      for (const f of all) {
        const from = began.get(f.id);
        if (from === undefined) continue;
        const x = shown.has("A") || shown.has("B") ? drawFight(f, nowMs - from) : null;
        if (!x) { began.delete(f.id); continue; }
        out.dots.push(...x.dots); out.trails.push(...x.drawing.trails); out.bursts.push(...x.drawing.bursts); out.labels.push(...x.drawing.labels);
      }
    }
    return { dots: out.dots, drawing: { trails: out.trails, bursts: out.bursts, labels: out.labels } };
  };
}
