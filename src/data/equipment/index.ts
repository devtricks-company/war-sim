import { AIR_DEFENCE } from "./air-defence";
import { AIRCRAFT } from "./aircraft";
import { BALTIC } from "./baltic";
import { CARIBBEAN_EQUIPMENT } from "./caribbean";
import { DRONES } from "./drones";
import { GROUND } from "./ground";
import { LAUNCHERS } from "./launchers";
import { MISSILES } from "./missiles";
import { EquipmentSchema, type Equipment } from "./schema";
import { SEA_PATROL_AIRCRAFT } from "./sea-patrol";
import { SHIPS } from "./ships";
import { SHIP_MISSILES } from "./asw";
import { SUBMARINES, TORPEDOES } from "./submarines";
import { SOUTH_ASIA } from "./south-asia";
import { SPACE } from "./space";
import { TAIWAN } from "./taiwan";
import { UKRAINE_WAR } from "./ukraine";

export * from "./schema";

/** Every equipment type, checked by its schema when the game loads. */
export const EQUIPMENT: readonly Equipment[] = [...AIRCRAFT, ...DRONES, ...MISSILES, ...AIR_DEFENCE, ...SHIPS, ...SPACE, ...BALTIC, ...TAIWAN, ...SOUTH_ASIA, ...UKRAINE_WAR, ...CARIBBEAN_EQUIPMENT, ...SEA_PATROL_AIRCRAFT, ...SHIP_MISSILES, ...SUBMARINES, ...TORPEDOES, ...GROUND, ...LAUNCHERS].map(
  (e) => EquipmentSchema.parse(e),
);

export const EQUIPMENT_BY_ID: ReadonlyMap<string, Equipment> = new Map(EQUIPMENT.map((e) => [e.id, e]));
export * from "./loadouts";
export * from "./air-to-air";
export * from "./asw";

/** Missiles in pods for rocket launchers: each one's id, with how many fit in one pod. They are kept at bases, like interceptors. */
const PODS: ReadonlyMap<string, number> = new Map(EQUIPMENT.flatMap((e) => (e.kind === "launcher" ? e.loads.map((l) => [l.weapon, l.perPod.value] as const) : [])));
export const isPodMissile = (id: string): boolean => PODS.has(id);
/** How many of a missile are in one pod (0 when it does not come in pods). */
export const perPod = (id: string): number => PODS.get(id) ?? 0;
/** Pods one launcher of this type carries for a missile: 0 when it does not fire it. */
export function podsFor(launcher: string, missile: string): number {
  const e = EQUIPMENT_BY_ID.get(launcher);
  return e?.kind === "launcher" && e.loads.some((l) => l.weapon === missile) ? e.pods.value : 0;
}
