import { EQUIPMENT_BY_ID } from "../equipment";
import type { Equipment } from "../equipment/schema";
import type { Sourced } from "../sourced";
import type { CountryForces } from "./schema";

/** A total over several sourced numbers: low end, middle and high end. */
export interface Total { lo: number; mid: number; hi: number; estimated: boolean }

const ZERO: Total = { lo: 0, mid: 0, hi: 0, estimated: false };
const add = (t: Total, s: Sourced): Total => ({
  lo: t.lo + (s.range?.[0] ?? s.value),
  mid: t.mid + s.value,
  hi: t.hi + (s.range?.[1] ?? s.value),
  estimated: t.estimated || !!s.estimate,
});

/** Groups shown on a capability sheet, in order. */
export type SheetGroup = "air" | "support" | "drones" | "strike" | "defence" | "ground" | "navy" | "space";

export const GROUP_TITLES: Record<SheetGroup, string> = {
  air: "Combat aircraft",
  support: "Tankers, radar and spy planes",
  drones: "Drones",
  strike: "Missiles and rockets",
  defence: "Air and missile defence",
  ground: "Army at the front",
  navy: "Navy",
  space: "Satellites and radars",
};

export function groupOf(e: Equipment): SheetGroup {
  switch (e.kind) {
    case "aircraft": return ["fighter", "strike", "bomber"].includes(e.role) ? "air" : "support";
    case "drone": return "drones";
    case "launcher":
    case "missile": return "strike";
    case "air-defence": return "defence";
    case "torpedo":
    case "ship": return "navy";
    case "satellite":
    case "warning-satellite":
    case "radar": return "space";
    case "ground": return "ground";
  }
}

export interface SheetTotals {
  combatAircraft: Total;
  /** Missiles, rockets and guided bombs in stock (not interceptors). */
  missiles: Total;
  /** One-way attack drones in stock. */
  attackDrones: Total;
  /** Air defence interceptors in stock. */
  interceptors: Total;
  ships: Total;
  bases: number;
}

/** Headline numbers for the top of a capability sheet. */
export function sheetTotals(c: CountryForces): SheetTotals {
  let combatAircraft = ZERO, missiles = ZERO, attackDrones = ZERO, interceptors = ZERO, ships = ZERO;
  for (const u of c.units) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (!e) continue;
    if (groupOf(e) === "air") combatAircraft = add(combatAircraft, u.count);
    if (e.kind === "ship") ships = add(ships, u.count);
  }
  for (const s of c.stocks) {
    const e = EQUIPMENT_BY_ID.get(s.equipment);
    if (!e) continue;
    if (e.kind === "missile") missiles = add(missiles, s.count);
    else if (e.kind === "drone" && e.role === "one-way-attack") attackDrones = add(attackDrones, s.count);
    else if (e.kind === "air-defence") interceptors = add(interceptors, s.count);
  }
  return { combatAircraft, missiles, attackDrones, interceptors, ships, bases: c.bases.length };
}
