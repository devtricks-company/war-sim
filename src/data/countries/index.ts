import { CountrySchema, type CountryForces } from "./schema";
import { USA } from "./usa";
import { ISR } from "./isr";
import { ARE } from "./are";
import { QAT } from "./qat";
import { BHR } from "./bhr";
import { OMN } from "./omn";
import { KWT } from "./kwt";
import { SAU } from "./sau";
import { JOR } from "./jor";
import { IRN } from "./irn";
import { YEM } from "./yem";
import { IRQ } from "./irq";
import { LBN } from "./lbn";

export * from "./schema";
export * from "./summary";

/** Every country file, checked against the schema when the game loads. */
export const FORCES: readonly CountryForces[] = [USA, ISR, ARE, QAT, BHR, OMN, KWT, SAU, JOR, IRN, YEM, IRQ, LBN].map(
  (c) => CountrySchema.parse(c),
);

/** Country forces by map id (ISO numeric), the id the map and the war setup use. */
export const FORCES_BY_MAP_ID: ReadonlyMap<string, CountryForces> = new Map(FORCES.map((c) => [c.mapId, c]));
