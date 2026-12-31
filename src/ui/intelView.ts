import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, regionOf, sideOf } from "../data";
import { equipmentIcon, flightIcon, type BaseMarker, type IntelRing, type MissionDot } from "../render";
import { ISR_RULES, airPicture, doubtKm, enemyTargets, flightSensor, sensorOf, stillThere, subContacts, subName, watchRadiusKm, watchesOf, type Contact, type LatLon, type Sighted, type World } from "../sim";
import { capRings } from "./capView";
import { formatDuration, visibleSides } from "./deployView";
import { intelSideOf, sidesOf, type useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

/** "2 h 10 min ago" or "just now". */
export function ago(world: World, s: number): string {
  const d = world.timeS - s;
  return d < 60 ? "just now" : `${formatDuration(d)} ago`;
}

const LEVEL_TEXT: Record<Contact["level"], string> = { suspected: "Suspected", located: "Located", identified: "Identified" };
export const levelText = (c: Contact) => LEVEL_TEXT[c.level];

/** One step in how a contact became known, in words. */
export function howText(x: Sighted): string {
  if (x.how === "launch") return `seen firing from space (${x.by.replace(/ missile-warning satellites$/, "")})`;
  if (x.how === "moving") return `vehicles seen driving by ${x.by}`;
  if (x.how === "followed") return `followed to a new place by ${x.by}`;
  return `${x.level === "identified" ? "seen clearly" : x.level === "located" ? "located" : "noticed"} by ${x.by}`;
}

/** The equipment type your side knows a contact to be: null while it is only suspected, so the screen never gives it away. */
export function knownType(c: Contact): string | null {
  return c.level === "suspected" ? null : c.equipment;
}

/**
 * Hidden enemy groups your side has found, as markers: the equipment's own silhouette once its type is known,
 * "?" before that. Bases are drawn by the base markers.
 */
export function contactMarkers(s: State): BaseMarker[] {
  const side = intelSideOf(s);
  const out: BaseMarker[] = [];
  for (const c of Object.values(s.world.intel[side].contacts)) {
    // Destroyed groups come off the map; they stay in the Find targets list, marked destroyed.
    if (c.kind !== "group" || c.destroyedS !== null) continue;
    // Free play: its country was taken off its side, so what was found of it leaves the map with its bases.
    if (!s.war && !sideOf(s.setup, s.world.deployment.countries[c.country]?.mapId ?? "")) continue;
    const still = stillThere(c, s.world.timeS);
    const ad = c.cls === "air-defence";
    const type = knownType(c);
    out.push({
      id: `contact:${c.id}`,
      name: `${c.name} · ${levelText(c)} · seen ${ago(s.world, c.seenS)} by ${c.by}${c.goneS !== null ? " · has moved" : ` · ${Math.round(still * 100)}% still there`}`,
      lat: c.lat, lon: c.lon,
      icon: c.level === "suspected" ? "?" : ad ? "◎" : "▲",
      ...(type ? { svg: equipmentIcon(type) } : {}),
      leadSelected: c.id === s.specContact,
      cls: ["contact", `side-${side === "A" ? "b" : "a"}`, `lvl-${c.level}`, c.goneS !== null ? "gone" : still < 0.5 ? "old" : "", c.id === s.selectedContactId ? "selected" : ""].join(" "),
      badge: c.count ? String(c.count) : "",
      priority: (c.id === s.selectedContactId ? 1e6 : 0) + 500 + Math.round(still * 100),
    });
  }
  // The truth replay after a war: where every hidden enemy group really was.
  if (s.war?.phase === "replay") {
    const t = s.world.timeS;
    for (const g of enemyTargets(s.world, side, sidesOf(s.setup), t)) {
      if (g.kind !== "group") continue;
      const known = s.world.intel[side].contacts[g.id];
      const found = !!known && known.goneS === null && Math.hypot(known.lat - g.pos.lat, known.lon - g.pos.lon) < 0.02;
      out.push({
        id: `truth:${g.id}`, name: `Really here: ${g.name}${g.decoy ? " (dummies)" : ""}${found ? " · you knew" : " · you did not know"}`,
        lat: g.pos.lat, lon: g.pos.lon, icon: g.cls === "air-defence" ? "◎" : "▲",
        cls: ["contact", "truth", found ? "found" : "missed"].join(" "), badge: String(g.count), priority: 400,
      });
    }
  }
  return out;
}

/** Submarines of the enemy that your side has heard: the drawing of any submarine, because nobody can tell which it is. */
export function subMarkers(s: State): BaseMarker[] {
  const side = intelSideOf(s);
  if (s.war?.phase === "replay") return []; // every submarine is drawn where it really is
  return subContacts(s.world, side).map((c) => ({
    id: `contact:${c.id}`, name: `${subName(c)} · heard ${ago(s.world, c.seenS)} by ${c.by} · within ${Math.round(doubtKm(c, s.world.timeS))} km`,
    lat: c.lat, lon: c.lon, icon: "?", svg: equipmentIcon("__submarine"), leadSelected: c.id === s.specContact,
    cls: ["contact", "sub-mark", `side-${side === "A" ? "b" : "a"}`, c.sure ? "lvl-identified" : "lvl-suspected", c.id === s.selectedContactId ? "selected" : ""].join(" "),
    badge: c.sure ? "" : "?", priority: (c.id === s.selectedContactId ? 1e6 : 0) + 700,
  }));
}

/** An eye in the middle of each area you keep in sight. A click opens Surveillance. */
export function watchMarkers(s: State): BaseMarker[] {
  const side = intelSideOf(s);
  return watchesOf(s.world, side).map((x) => ({
    id: `watch:${x.id}`, name: `Watching ${x.name}`, lat: x.at.lat + ISR_RULES.watchKm / 111.2, lon: x.at.lon,
    icon: "👁", cls: `watch-mark${x.problem ? " trouble" : ""}`, badge: "", priority: 450,
  }));
}

/** Circles on the map: known enemy air defence reach, how far off a fix may be, and what the plan being drawn will see. */
export function intelRings(s: State): IntelRing[] {
  const side = intelSideOf(s);
  const out: IntelRing[] = [];
  for (const c of Object.values(s.world.intel[side].contacts)) {
    if (c.kind !== "group" || c.goneS !== null || c.destroyedS !== null) continue;
    if (c.errorKm >= 2) out.push({ center: c, radiusM: c.errorKm * 1000, kind: "error" });
    const e = c.equipment ? EQUIPMENT_BY_ID.get(c.equipment) : undefined;
    const env = e?.kind === "air-defence" ? e.envelopes.find((v) => v.threat === "aircraft") : undefined;
    if (env && stillThere(c, s.world.timeS) > 0) out.push({ center: c, radiusM: env.rangeKm.value * 1000, kind: "danger" });
  }
  // Where a submarine that was heard can be by now.
  if (s.war?.phase !== "replay") for (const c of subContacts(s.world, side)) out.push({ center: c, radiusM: Math.max(1, doubtKm(c, s.world.timeS)) * 1000, kind: "error" });
  for (const x of watchesOf(s.world, side)) out.push({ center: x.at, radiusM: watchRadiusKm(x) * 1000, kind: "watch" });
  out.push(...capRings(s));
  const d = s.draft;
  if (d?.target && (d.mode === "flight" || d.mode === "retarget")) {
    const u = s.world.deployment.units[d.unit];
    const planned = d.plan?.ok ? d.plan.value.missions.find((m) => m.kind === "flight") : undefined;
    const sensor = planned ? flightSensor(planned) : sensorOf(u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined);
    if (sensor) out.push({ center: d.target, radiusM: sensor.rangeKm * 1000, kind: "sensor" });
    const e = u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined;
    if (e?.kind === "aircraft" && e.electronicWarfare) out.push({ center: d.target, radiusM: e.electronicWarfare.jamKm.value * 1000, kind: "jam" });
  }
  if (s.photoDraft?.point) {
    const u = s.world.deployment.units[s.photoDraft.unit];
    const sensor = sensorOf(u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined);
    if (sensor) out.push({ center: s.photoDraft.point, radiusM: sensor.rangeKm * 1000, kind: "sensor" });
  }
  for (const r of s.world.intel[side].requests) {
    if (r.state !== "waiting" || r.watch) continue;
    const u = s.world.deployment.units[r.unit];
    const sensor = sensorOf(u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined);
    if (sensor) out.push({ center: r.point, radiusM: sensor.rangeKm * 1000, kind: "frame" });
  }
  for (const t of s.strike?.pkg.targets ?? []) out.push({ center: t.pos, radiusM: Math.max(4000, t.errorKm * 1000), kind: "target" });
  // Flights in the air carry their own jamming and sensor rings, which move with them (missionView reachRings).
  return out;
}

/** Enemy aircraft and missiles your flying radars and ground radars see now, as red silhouettes; a click opens their drawer. */
export function enemyTrackDots(s: State, t: number): MissionDot[] {
  const side = intelSideOf(s);
  if (visibleSides(s.setup).size === 2 || s.war?.phase === "replay") return []; // both sides are drawn in full already
  return airPicture(s.world, side, sidesOf(s.setup), t).map((a) => {
    const selected = a.id === s.selectedMissionId;
    return {
      lat: a.pos.lat, lon: a.pos.lon, side: side === "A" ? "B" : "A", kind: a.kind === "missile" ? "missile" : "flight", selected,
      ...(selected ? { label: `Enemy: ${a.count} × ${EQUIPMENT_BY_ID.get(a.equipment)?.name ?? a.equipment}` } : {}),
      id: a.id, svg: flightIcon(a.equipment), next: a.next, count: a.count,
    };
  });
}

/** The box to draw clouds in: around the countries at war, leaving out continent-sized ones (the United States). */
export function theatreBox(s: State): { s: number; n: number; w: number; e: number } | null {
  let box: { s: number; n: number; w: number; e: number } | null = null;
  for (const id of [...s.setup.A.countries, ...s.setup.B.countries]) {
    if (!sideOf(s.setup, id)) continue;
    const c = COUNTRY_BY_ID.get(id);
    if (!c) continue;
    const [w, so, e, n] = c.bbox;
    if ((e - w) * (n - so) > 1500) continue;
    box = box ? { s: Math.min(box.s, so), n: Math.max(box.n, n), w: Math.min(box.w, w), e: Math.max(box.e, e) } : { s: so, n, w, e };
  }
  if (!box) return null;
  return { s: Math.max(-80, box.s - 4), n: Math.min(80, box.n + 4), w: box.w - 4, e: box.e + 4 };
}

/** The middle of the war, for "next pass over the region": the region's own, and in free play that of the countries on a side. */
export function warMiddle(s: State): LatLon {
  const r = regionOf(s.world), box = r.parts ? theatreBox(s) : null;
  return box ? { lat: (box.s + box.n) / 2, lon: (box.w + box.e) / 2 } : r.view;
}

export function pointText(p: LatLon): string {
  return `${Math.abs(p.lat).toFixed(2)}°${p.lat >= 0 ? "N" : "S"} ${Math.abs(p.lon).toFixed(2)}°${p.lon >= 0 ? "E" : "W"}`;
}
