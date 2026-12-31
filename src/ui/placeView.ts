import { EQUIPMENT_BY_ID, countryAt, type Country } from "../data";
import { makeClip, togetherWith, type Clip } from "../render/base3d/clip";
import type { PlaceSpec } from "../render/base3d/place";
import type { Weather } from "../render/base3d/sky";
import { busyCount, isCloudy, solarHour, type LatLon, type Mission, type World } from "../sim";
import { baseSide, visibleSides } from "./deployView";
import { intelSideOf, type useUi } from "./store";

/**
 * What the 3D view shows of a place: only what the player's side knows. At its own bases that is everything
 * that stands there now; at an enemy base what reconnaissance last saw, and nothing before it looked.
 */
type State = Pick<ReturnType<typeof useUi.getState>, "world" | "setup" | "intelView">;

export interface ShownPlace { spec: PlaceSpec; name: string; sub: string; at: LatLon; known: boolean; /** Share of the base out of action, 0 to 1. */ damage: number }

const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 11) % 100_000;
/** Vehicles are sand-coloured where the land is dry, and green elsewhere. */
const dry = ({ lat, lon }: LatLon) => lat > 10 && lat < 39 && lon > -18 && lon < 78;

export function shownPlace(s: State, target: string, mission?: Mission): ShownPlace | null {
  const w = s.world, side = intelSideOf(s), contact = w.intel[side].contacts[target], extra = lostThere(mission), gone = !!mission?.report?.missed && mission.report.hits === 0;
  const spec = (at: LatLon, kind: string, atSea: boolean, country: string, units: PlaceSpec["units"]): PlaceSpec => ({ lat: at.lat, lon: at.lon, kind, atSea, coat: atSea ? "navy" : dry(at) ? "sand" : "green", air: country === "IRN" || country === "ISR" ? "sand" : "grey", country, units: [...units, ...extra], seed: hash(target) });
  if (target.startsWith("base:")) {
    const b = w.deployment.bases[target.slice(5)];
    if (!b) return null;
    const of = baseSide(w.deployment, s.setup, b), known = !of || visibleSides(s.setup).has(of), damage = Math.min(1, w.damage[b.id] ?? 0);
    const owner = w.deployment.countries[b.country]?.name ?? "";
    if (known) {
      const units = Object.values(w.deployment.units).filter((u) => u.base === b.id && !u.move && u.count > 0).map((u) => ({ equipment: u.equipment, count: Math.max(0, u.count - (u.cls === "aircraft" ? busyCount(w, u.id) : 0)) })).filter((u) => u.count > 0);
      return { spec: spec(b, b.kind, !!b.atSea, b.country, units), name: b.name, sub: owner, at: b, known, damage };
    }
    // An enemy base: its place is public, what stands there is not. Ships at sea are where they were last seen.
    const at = b.atSea ? contact : b;
    if (!at) return null;
    const seen = b.atSea && gone ? [] : contact?.contents ?? [];
    return { spec: spec(at, b.kind, !!b.atSea, b.country, seen.map((x) => ({ equipment: x.equipment, count: x.count }))), name: contact?.name ?? b.name, sub: contact?.contents ? `${owner} · as your reconnaissance last saw it` : `${owner} · what stands here is not known yet`, at, known, damage: contact?.damage?.share ?? 0 };
  }
  // A launcher group or a battery in the open, or a bare point. A strike that found nothing there shows an empty field.
  const at = (gone ? mission?.aim?.pos : undefined) ?? contact ?? mission?.aim?.pos;
  if (!at) return null;
  if (gone) return { spec: spec(at, "field", false, contact?.country ?? "", []), name: contact?.name ?? mission?.aim?.name ?? "Target", sub: "They were not here any more", at, known: false, damage: 0 };
  return { spec: spec(at, contact ? "group" : "field", false, contact?.country ?? "", contact?.equipment ? [{ equipment: contact.equipment, count: contact.count ?? 1 }] : []), name: contact?.name ?? mission?.aim?.name ?? "Target", sub: contact ? w.deployment.countries[contact.country]?.name ?? "" : "", at, known: false, damage: 0 };
}
/** What the attack destroyed is gone now: it is put back, to be seen being hit. */
function lostThere(m: Mission | undefined): PlaceSpec["units"] {
  return (m?.report?.destroyed ?? []).filter((d) => !d.backS && EQUIPMENT_BY_ID.has(d.equipment)).map((d) => ({ equipment: d.equipment, count: d.count }));
}

/** Light and clouds at a place at a moment of the war. */
export function weatherAt(w: World, at: LatLon, t: number): Weather {
  // The wars start on 20 December.
  return { hour: solarHour(t, at.lon), lat: at.lat, day: (354 + Math.floor(t / 86_400)) % 365, cloudy: isCloudy(w, at.lat, at.lon, t) };
}
export function clockOf(hour: number): string { const m = Math.floor(hour * 60 + 0.5) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }

/** Whether a strike or attack can be watched: it is over, and it reached or was fired at. */
export const canWatch = (m: Mission): boolean => !!m.aim && m.result !== null && !m.cargo && !m.cancelled && !m.parent && !(m.lost && m.lost.s < m.arriveS[m.targetIndex]!);

export function clipOf(s: State, m: Mission, name: string): Clip | null {
  if (!canWatch(m)) return null;
  const all = Object.values(s.world.missions), side = intelSideOf(s), b = m.aim!.targetId.startsWith("base:") ? s.world.deployment.bases[m.aim!.targetId.slice(5)] : undefined;
  return makeClip({ salvos: togetherWith(m, all), at: m.aim!.pos, atSea: !!b?.atSea, own: m.side === side, title: m.side === side ? `Your strike on ${name}` : `Attack on ${name}` });
}

/**
 * The country meant by a click on the sea close to a coast, while sides are picked: the nearest land, or null.
 * Bahrain and Kuwait are only a few pixels wide in the first view, and no base icon marks them before they are chosen.
 */
export function countryNear(at: LatLon, withinKm: number): Country | null {
  const k = Math.max(0.05, Math.cos((at.lat * Math.PI) / 180));
  for (let ring = 1; ring <= 3; ring++) {
    const r = (withinKm * ring) / 3 / 111.32;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6, lon = at.lon + (Math.cos(a) * r) / k;
      const c = countryAt(at.lat + Math.sin(a) * r, ((lon + 540) % 360) - 180);
      if (c) return c;
    }
  }
  return null;
}

/** The base nearest to a point of the map, within so many kilometres: only one whose country is in the war, as the others are not on the map. */
export function baseNear(s: State, at: LatLon, withinKm: number): string | null {
  const k = Math.cos((at.lat * Math.PI) / 180), side = intelSideOf(s), seen = visibleSides(s.setup);
  let best: string | null = null, least = withinKm;
  for (const b of Object.values(s.world.deployment.bases)) {
    const of = baseSide(s.world.deployment, s.setup, b);
    if (!of) continue;
    const hidden = !seen.has(of) && (b.atSea || b.kind === "front");
    const p = hidden ? s.world.intel[side].contacts[`base:${b.id}`] : b;
    if (!p) continue;
    const dl = ((p.lon - at.lon + 540) % 360) - 180, km = Math.hypot(p.lat - at.lat, dl * k) * 111.32;
    if (km < least) { least = km; best = b.id; }
  }
  return best;
}
/** What changed at a place between two moments: attacks that were decided, and own aircraft and missiles that left. */
export interface Happened { attacks: Mission[]; left: Mission[] }
export function happened(before: World, now: World, target: string, known: boolean): Happened {
  const attacks: Mission[] = [], left: Mission[] = [], base = target.startsWith("base:") ? target.slice(5) : null;
  for (const m of Object.values(now.missions)) {
    if (m.aim?.targetId === target && canWatch(m) && !before.missions[m.id]?.result) attacks.push(m);
    if (known && base && !m.parent && !m.cancelled && m.leaveS[0]! > before.timeS && m.leaveS[0]! <= now.timeS && now.deployment.units[m.unit]?.base === base) left.push(m);
  }
  return { attacks, left };
}
