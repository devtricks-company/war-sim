import { AIR_DEFENCE } from "./air-defence";
import { AIRCRAFT } from "./aircraft";
import { BALTIC } from "./baltic";
import { CARIBBEAN_EQUIPMENT } from "./caribbean";
import { DRONES } from "./drones";
import { GROUND } from "./ground";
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
export const EQUIPMENT: readonly Equipment[] = [...AIRCRAFT, ...DRONES, ...MISSILES, ...AIR_DEFENCE, ...SHIPS, ...SPACE, ...BALTIC, ...TAIWAN, ...SOUTH_ASIA, ...UKRAINE_WAR, ...CARIBBEAN_EQUIPMENT, ...SEA_PATROL_AIRCRAFT, ...SHIP_MISSILES, ...SUBMARINES, ...TORPEDOES, ...GROUND].map(
  (e) => EquipmentSchema.parse(e),
);

export const EQUIPMENT_BY_ID: ReadonlyMap<string, Equipment> = new Map(EQUIPMENT.map((e) => [e.id, e]));
export * from "./loadouts";
export * from "./asw";
