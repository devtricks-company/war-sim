import { z } from "zod";
import { SourcedSchema } from "../sourced";

/**
 * A country's forces in the theatre (its order of battle), as data. Units are groups: a squadron,
 * a battery, a missile brigade, a ship. See .claude/skills/add-country.
 */
export const BaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  kind: z.enum(["air", "naval", "missile", "air-defence", "army", "command", "nuclear", "oil"]),
  /** ISO alpha-3 of the host when the base is in another country (US forces at Al Dhafra: "ARE"). */
  host: z.string().length(3).optional(),
  /** A group at sea (a carrier strike group) rather than a fixed place. It moves with its ships. */
  atSea: z.boolean().optional(),
  /** A group at sea that is in port or in repair: days from the start of the war before it can sail. */
  readyInDays: z.number().min(0).optional(),
  /** Where the position comes from. */
  source: z.string().min(1),
  note: z.string().optional(),
});

export const UnitSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** Catalogue id. */
  equipment: z.string(),
  /** Aircraft, launchers, batteries or ships in the unit. */
  count: SourcedSchema,
  /**
   * Ships only: the name of each ship, when known. In the game every ship is its own unit, so a
   * unit of three destroyers becomes three ships; without names they are numbered "(1 of 3)".
   */
  names: z.array(z.string().min(1)).optional(),
  /** Base id, in this country file. */
  base: z.string(),
  note: z.string().optional(),
});

export const StockSchema = z.object({
  /** Catalogue id of the missile, drone or interceptor (for air defence: the system id). */
  equipment: z.string(),
  count: SourcedSchema,
});

export const CountrySchema = z.object({
  /** ISO alpha-3, also the file name. */
  id: z.string().length(3),
  /** ISO numeric, as used by the map. */
  mapId: z.string(),
  name: z.string().min(1),
  /** Who actually fights: for Lebanon and Yemen these are armed groups, not the state. */
  forces: z.string().min(1),
  /** The date the numbers describe. */
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string().min(1),
  bases: z.array(BaseSchema),
  units: z.array(UnitSchema),
  stocks: z.array(StockSchema),
  strengths: z.array(z.string()).min(1),
  weaknesses: z.array(z.string()).min(1),
  /** How the computer plays this country: what it protects first, how it answers, what it saves. */
  doctrine: z.array(z.string()).min(1),
  /** What has happened in the war up to `asOf`, already counted in the numbers (until 20 Dec 2026 this was what changed after the eve of the war). */
  sinceThen: z.array(z.string()),
  sources: z.array(z.object({ title: z.string(), url: z.string().url(), date: z.string() })).min(1),
  /** Whether it has transport aircraft to fly ground units (batteries, launchers) to other countries. */
  airlift: z.boolean().default(true),
  /** Date Jay approved the capability sheet, or null while waiting. */
  approved: z.string().nullable(),
});

/** A country file as written (airlift may be left out). */
export type CountryForces = z.input<typeof CountrySchema>;
/** A country file after checking, with defaults filled in. */
export type CheckedForces = z.output<typeof CountrySchema>;
export type Base = z.infer<typeof BaseSchema>;
export type Unit = z.infer<typeof UnitSchema>;
