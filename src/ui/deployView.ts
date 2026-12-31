import { EQUIPMENT_BY_ID, isControlled, sideOf, type Campaign, type Scenario, type WarSetup } from "../data";
import { equipmentIcon, type BaseMarker, type MovementMarker } from "../render";
import { alongRoute, haulProgress, occupiedBases, progress, roomUsed, seenShipsName, shipsAt, unitsAt, type Contact, type DBase, type Deployment, type DUnit, type Haul, type Side } from "../sim";

/** Sides whose forces the player may see in full. The other side's bases show, but not what is in them. */
export function visibleSides(setup: WarSetup): Set<Side> {
  const c = setup.control;
  if (c.mode === "A") return new Set(["A"]);
  if (c.mode === "B") return new Set(["B"]);
  if (c.mode === "both") return new Set(["A", "B"]);
  const s = new Set<Side>();
  for (const id of c.countries) { const side = sideOf(setup, id); if (side) s.add(side); }
  return s;
}

/** The sign of each kind of base on the map, while nothing of yours stands there. */
export const BASE_ICON: Record<DBase["kind"], string> = {
  air: "✈", naval: "⚓", missile: "M", "air-defence": "D", army: "G", artillery: "A", command: "★", nuclear: "☢", oil: "⛽", front: "⚔",
};

export function baseSide(d: Deployment, setup: WarSetup, b: DBase): Side | undefined {
  const owner = d.countries[b.country];
  return owner ? sideOf(setup, owner.mapId) : undefined;
}

/**
 * Base markers for countries in the war. A country's bases come on the map when it is put on a side, and
 * leave it again with the country (Jay asked 28 Dec 2026). Enemy bases show only when your side knows of
 * them: real bases are public, but a base built during the war or a group at sea must be found first, and
 * then shows where it was seen. What is inside shows once a sensor has looked.
 */
export function baseMarkers(d: Deployment, setup: WarSetup, selectedId: string | null, intel?: Readonly<Record<string, Contact>>, specUnit: string | null = null, closed: ReadonlySet<string> = new Set()): BaseMarker[] {
  const seen = visibleSides(setup);
  const out: BaseMarker[] = [];
  const occupied = occupiedBases(d);
  for (const b of Object.values(d.bases)) {
    const side = baseSide(d, setup, b);
    if (!side) continue;
    const known = seen.has(side);
    // A group of your own whose last ship has left is gone. (An enemy one still shows where it was seen.)
    if (known && b.atSea && !occupied.has(b.id)) continue;
    const used = roomUsed(d, b.id);
    const contact = known ? undefined : intel?.[`base:${b.id}`];
    if (!known && (b.built || b.atSea) && !contact) continue;
    // An enemy group at sea is gone from the map when your strikes left it with no ship, or when it is back in port or lost from sight.
    if (contact && (contact.destroyedS !== null || (b.atSea && contact.goneS !== null))) continue;
    const owner = d.countries[b.country]!;
    const pos = contact && (b.built || b.atSea) ? contact : b.move ? alongRoute(b.move.route, progress(b.move, d.timeS)).at : b;
    const seenAircraft = contact?.contents?.reduce((n, c) => n + (isAircraft(c.equipment) ? c.count : 0), 0) ?? 0;
    const badge = !known ? (contact?.contents ? (seenAircraft ? `${seenAircraft}?` : "seen") : "") : b.atSea ? (b.capacity.aircraft || used.aircraft ? `${used.aircraft} ac` : "") : used.aircraft ? `${used.aircraft}` : "";
    out.push({
      id: b.id,
      name: `${b.atSea ? seenShipsName(b.name, contact) : b.name} (${owner.name})${b.fallen ? ": taken, behind the front now" : closed.has(b.id) ? known ? ": closed, being repaired" : ": probably closed, being repaired" : ""}`,
      lat: pos.lat,
      lon: pos.lon,
      icon: b.atSea ? "⛴" : BASE_ICON[b.kind],
      cls: [
        `side-${side.toLowerCase()}`,
        isControlled(setup, owner.mapId) ? "yours" : "",
        b.id === selectedId ? "selected" : "",
        b.readyAtS > d.timeS ? "building" : "",
        b.atSea ? "sea" : "",
        closed.has(b.id) && !b.fallen ? "closed" : "",
        b.fallen ? "fallen" : "",
      ].join(" "),
      badge: b.fallen ? "" : badge,
      ...(known ? mainIcon(d, b) : {}),
      ...(known && b.atSea ? formation(d, b, specUnit) : {}),
      ...(!known && b.atSea ? seenShipIcon(contact) : {}),
      priority: (b.id === selectedId ? 1e6 : 0) + (b.atSea ? 5000 : 0) + (b.kind === "air" ? 1000 : 0) + used.aircraft + used.ships * 10 + used.airDefence,
    });
  }
  return out;
}

/** Marks the bases that a made war names in its goals: those to hit and those to protect (step 13). */
export function markGoals(markers: BaseMarker[], s: { build: { scenario: Scenario } | null; war: { campaign: Campaign } | null }): BaseMarker[] {
  const goals = s.build?.scenario.goals ?? s.war?.campaign.goals ?? [];
  const named = new Set(goals.flatMap((g) => (g.kind === "named" || g.kind === "protect" ? g.bases : [])));
  return named.size ? markers.map((m) => (named.has(m.id) ? { ...m, cls: `${m.cls} goal-base`, name: `${m.name}: a goal of this war`, priority: (m.priority ?? 0) + 2e4 } : m)) : markers;
}

/** Which unit a base is drawn as: the ship carrying the group's aircraft, else the most aircraft, ships, launchers, then air defence. */
const CLASS_RANK: Record<DUnit["cls"], number> = { aircraft: 4, ship: 3, launcher: 2, "air-defence": 1, ground: 0.5, space: 0 };
const ROLE_RANK = { tank: 3, vehicle: 2, artillery: 1, infantry: 0 } as const;
export function mainUnit(d: Deployment, b: DBase): DUnit | undefined {
  let best: DUnit | undefined, score = -1;
  for (const u of unitsAt(d, b.id).here) {
    if (u.count < 1) continue; // destroyed: never drawn
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    // An army is drawn as a tank, not as its many small teams.
    const s = (e?.kind === "ship" && e.aircraft ? 1e6 : 0) + CLASS_RANK[u.cls] * 1e4 + (e?.kind === "ground" ? ROLE_RANK[e.role] * 1e3 + Math.min(999, u.count) : u.count);
    if (s > score) { score = s; best = u; }
  }
  return best;
}
function mainIcon(d: Deployment, b: DBase): { svg: string } | Record<string, never> {
  const u = mainUnit(d, b);
  return u ? { svg: equipmentIcon(u.equipment) } : {};
}

/**
 * A group at sea of your own: every ship gets its own icon. The carrier (or the first ship) is the
 * main icon and the others sit around it; each opens its drawer when clicked.
 */
function formation(d: Deployment, b: DBase, specUnit: string | null): Pick<BaseMarker, "svg" | "lead" | "leadSelected" | "ships"> {
  const [lead, ...rest] = shipsAt(d, b.id); // the carrier first
  if (!lead) return {};
  return {
    svg: equipmentIcon(lead.equipment), lead: lead.id, leadSelected: lead.id === specUnit,
    ships: rest.map((u) => ({ unit: u.id, name: u.name, svg: equipmentIcon(u.equipment), selected: u.id === specUnit })),
  };
}

/** An enemy group at sea your side has looked at: the type of its main ship (the carrier first), or null. */
export function seenLeadShip(c: Contact | undefined): string | null {
  const ships = (c?.contents ?? []).filter((x) => EQUIPMENT_BY_ID.get(x.equipment)?.kind === "ship");
  const carrier = ships.find((x) => { const e = EQUIPMENT_BY_ID.get(x.equipment); return e?.kind === "ship" && !!e.aircraft; });
  return (carrier ?? ships[0])?.equipment ?? null;
}
function seenShipIcon(c: Contact | undefined): { svg: string } | Record<string, never> {
  const type = seenLeadShip(c);
  return type ? { svg: equipmentIcon(type) } : {};
}

function isAircraft(id: string): boolean {
  const k = EQUIPMENT_BY_ID.get(id)?.kind;
  return k === "aircraft" || k === "drone";
}

/** What is drawn for a unit on the move: the cargo aircraft that flies a battery, until it has landed; otherwise the unit itself. */
export function movingAs(u: DUnit, t: number): string {
  return u.move?.byAir && t < u.move.reachS ? u.move.byAir : u.equipment;
}

/** Lines for units and groups on the move, for the sides the player may see. */
export function movementMarkers(d: Deployment, setup: WarSetup, selectedUnit: string | null = null, hauls: readonly Haul[] = []): MovementMarker[] {
  const seen = visibleSides(setup);
  const out: MovementMarker[] = [];
  for (const u of Object.values(d.units)) {
    if (!u.move || u.move.withMission) continue; // tankers flying with fighters show as their flight
    const side = sideOf(setup, u.mapId);
    if (!side || !seen.has(side)) continue;
    out.push({ id: u.id, from: u.move.fromPos, to: u.move.toPos, progress: progress(u.move, d.timeS), label: `${u.name}${u.move.byAir ? `, by ${EQUIPMENT_BY_ID.get(u.move.byAir)?.name}` : ""}`, side, svg: equipmentIcon(movingAs(u, d.timeS)), count: u.count, selected: u.id === selectedUnit, ...(u.move.route ? { path: u.move.route } : {}) });
  }
  // Trucks with interceptors.
  for (const h of hauls) {
    if (!seen.has(h.side)) continue;
    out.push({ id: `haul:${h.id}`, from: h.route[0]!, to: h.route.at(-1)!, path: h.route, progress: haulProgress(h, d.timeS), label: `${h.amount} ${EQUIPMENT_BY_ID.get(h.weapon)?.name} missiles on trucks`, side: h.side, svg: equipmentIcon(h.weapon) });
  }
  for (const b of Object.values(d.bases)) {
    if (!b.move) continue;
    const side = baseSide(d, setup, b);
    if (!side || !seen.has(side)) continue;
    out.push({ id: b.id, from: b.move.from, to: b.move.to, progress: progress(b.move, d.timeS), label: "", side, path: b.move.route });
  }
  return out;
}

/** Point a share of the way along a great circle (display only, so plain Math is fine). */
export function along(a: { lat: number; lon: number }, b: { lat: number; lon: number }, t: number): { lat: number; lon: number } {
  const r = Math.PI / 180;
  const v = (p: { lat: number; lon: number }) => [Math.cos(p.lat * r) * Math.cos(p.lon * r), Math.cos(p.lat * r) * Math.sin(p.lon * r), Math.sin(p.lat * r)];
  const p = v(a), q = v(b);
  const dot = Math.min(1, Math.max(-1, p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!));
  const w = Math.acos(dot);
  if (w < 1e-9) return { lat: a.lat, lon: a.lon };
  const s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w);
  const x = s1 * p[0]! + s2 * q[0]!, y = s1 * p[1]! + s2 * q[1]!, z = s1 * p[2]! + s2 * q[2]!;
  return { lat: Math.atan2(z, Math.hypot(x, y)) / r, lon: Math.atan2(y, x) / r };
}

/** "2 h 30 min", "3 days 4 h". */
export function formatDuration(s: number): string {
  const m = Math.max(0, Math.round(s / 60));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  if (d > 0) return `${d} day${d > 1 ? "s" : ""}${h ? ` ${h} h` : ""}`;
  if (h > 0) return `${h} h${min ? ` ${min} min` : ""}`;
  return `${min} min`;
}

/** Game clock: "Day 2, 14:30" counting from the start of the deployment phase. */
export function formatClock(s: number): string {
  const m = Math.floor(s / 60);
  const d = Math.floor(m / 1440) + 1, h = Math.floor((m % 1440) / 60), min = m % 60;
  return `Day ${d}, ${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
