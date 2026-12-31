import { z } from "zod";
import { SourcedSchema } from "../sourced";
import { PlaybookSchema } from "./playbook";

/** The kinds of base a player can build during a war, or add to a made one. The rules for each are in RULES.build (src/sim/deployment.ts). */
export const BUILD_KINDS = ["air", "naval", "army", "artillery", "missile", "air-defence"] as const;
export type BuildKind = (typeof BUILD_KINDS)[number];

/**
 * A country's forces in the theatre (its order of battle), as data. Units are groups: a squadron,
 * a battery, a missile brigade, a ship. See .claude/skills/add-country.
 */
export const BaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /**
   * front: an army group that faces the enemy in a sector of the region's front (src/data/fronts.ts). It moves with the line.
   * artillery: gun and rocket launcher positions. Only bases that players build are of this kind so far.
   */
  kind: z.enum(["air", "naval", "missile", "air-defence", "army", "artillery", "command", "nuclear", "oil", "front"]),
  /** ISO alpha-3 of the host when the base is in another country (US forces at Al Dhafra: "ARE"). */
  host: z.string().length(3).optional(),
  /**
   * The base stands on land its owner holds inside `host` in a war, not by agreement (Russia's bases in Crimea):
   * the screen says "in occupied Ukraine", and ground units drive there from home.
   */
  occupied: z.literal(true).optional(),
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

/** What reaches a country each day during the war: new production, orders and aid (step 11). */
export const SupplySchema = z.object({
  /** Catalogue id, as in the stocks. */
  equipment: z.string(),
  /** How many per day. Less than one: one every few days. */
  perDay: SourcedSchema,
});

/**
 * How long a country stays in the war (step 11). Game settings, not measurements: `why` says what they
 * rest on. The rules are in src/sim/politics.ts.
 */
export const PoliticsSchema = z.object({
  /** It leads its coalition or fights for itself: it never leaves. */
  stays: z.boolean(),
  /** Support for the war at the start, 1 to 100. Hits on its soil lower it; at 0 the country leaves. */
  support: z.number().min(1).max(100),
  why: z.string().min(1),
});

/**
 * Network-centric warfare (Jay asked 24 Dec 2026): the network a country shares its live picture in.
 * Countries that join the same network share what their radar planes, early-warning radars, satellites
 * and drones see, and fire on each other's tracks. The rules are in src/sim/network.ts.
 */
/**
 * The command post a country's network runs through. Badly hit, it cuts the network until it is
 * repaired (src/sim/network.ts): `ifCut` "own" keeps the country's own forces linked to each other
 * (only the sharing with partners stops), "alone" leaves every battery fighting with its own radar.
 */
export const NetworkPostSchema = z.object({
  /** The base, as "ISO:id" (a base of any country's file, e.g. "USA:caoc"). */
  base: z.string().regex(/^[A-Z]{3}:[a-z0-9-]+$/),
  /** What it does for the network, in plain words. */
  what: z.string().min(1),
  ifCut: z.enum(["own", "alone"]),
  source: z.string().url(),
  estimate: z.literal(true).optional(),
});

export const NetworkSchema = z.object({
  /** The network it joins (countries with the same name share), or null when it fights with its own sensors only. */
  joins: z.string().min(1).nullable(),
  /** Its combat aircraft carry a data link (Link 16) that brings them new target positions on the way. */
  aircraftLink: z.boolean(),
  /** How it is linked, in plain words. */
  how: z.string().min(1),
  source: z.string().url(),
  /** The command post it runs through, or null when there is none to strike (no network, or none known). */
  post: NetworkPostSchema.nullable(),
  /** No public source says it outright: our judgement, and `how` says on what. */
  estimate: z.literal(true).optional(),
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
  /** What comes in each day; empty when nothing is known to. */
  supply: z.array(SupplySchema).default([]),
  strengths: z.array(z.string()).min(1),
  weaknesses: z.array(z.string()).min(1),
  /** How the computer plays this country: what it protects first, how it answers, what it saves. */
  doctrine: z.array(z.string()).min(1),
  /** The same as settings the engine follows when the computer plays this country (step 10). */
  playbook: PlaybookSchema,
  politics: PoliticsSchema,
  network: NetworkSchema,
  /**
   * Its fighters and strike aircraft fly low the whole way, because the enemy's long-range air defence
   * covers the land they fly over: ground radars see them only from close by (src/sim/highflight.ts).
   */
  lowFlight: z.object({ how: z.string().min(1), source: z.string().url() }).optional(),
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
