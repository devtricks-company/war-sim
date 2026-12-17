import { AIR_DEFENCE } from "./air-defence";
import { AIRCRAFT } from "./aircraft";
import { DRONES } from "./drones";
import { MISSILES } from "./missiles";
import { EquipmentSchema, type Equipment } from "./schema";
import { SHIPS } from "./ships";
import { SPACE } from "./space";

export * from "./schema";

/** Every equipment type, checked by its schema when the game loads. */
export const EQUIPMENT: readonly Equipment[] = [...AIRCRAFT, ...DRONES, ...MISSILES, ...AIR_DEFENCE, ...SHIPS, ...SPACE].map(
  (e) => EquipmentSchema.parse(e),
);

export const EQUIPMENT_BY_ID: ReadonlyMap<string, Equipment> = new Map(EQUIPMENT.map((e) => [e.id, e]));
export * from "./loadouts";
