import { z } from "zod";
import { CoalitionSchema, SideSchema } from "./scenario";
import { EQUIPMENT_BY_ID } from "./equipment";
import { BUILD_KINDS } from "./countries/schema";

/**
 * A war somebody made in the scenario builder, as data (step 13). It is small enough to fit in a link:
 * it holds the countries on each side, the goals, the texts, and only what was changed in the forces.
 * The rest comes from the country files. src/sim/scenario.ts turns it into a war that can be played.
 *
 * Links come from strangers, so everything here has a limit, and the game reads a link only through this schema.
 */
const IsoSchema = z.string().regex(/^[A-Z]{3}$/);
/** A base or unit of any country: "UKR:myrhorod". */
const RefSchema = z.string().regex(/^[A-Z]{3}:[a-z0-9.-]{1,60}$/);
const EquipmentIdSchema = z.string().regex(/^[a-z0-9.-]{1,60}$/);
const LatSchema = z.number().min(-85).max(85);
const LonSchema = z.number().min(-180).max(180);

/** The most of one unit, and of one weapon, a scenario may have. */
export const SCENARIO_LIMITS = { count: 400, stock: 20_000, added: 60, bases: 12, goals: 8, days: 10, name: 60, by: 40, story: 1500 } as const;

const CountSchema = z.number().int().min(0).max(SCENARIO_LIMITS.count);

/** What is different in one country's forces. Everything left out is as in its country file. */
export const ForceChangesSchema = z.object({
  /** Units of the country file, by "ISO:unit": another number (0: not in this war) or another base at the start. */
  units: z.record(RefSchema, z.object({ n: CountSchema.optional(), base: RefSchema.optional() })).optional(),
  /** Units the country does not have in reality, or not there. */
  add: z.array(z.object({ id: z.string().regex(/^x\d{1,3}$/), equipment: EquipmentIdSchema, n: CountSchema.min(1), base: RefSchema })).max(SCENARIO_LIMITS.added).optional(),
  /** Missiles, bombs, drones and interceptors at the start, by catalogue id. */
  stocks: z.record(EquipmentIdSchema, z.number().int().min(0).max(SCENARIO_LIMITS.stock)).optional(),
  /** Groups at sea that start somewhere else, ready to sail. */
  places: z.record(RefSchema, z.object({ lat: LatSchema, lon: LonSchema })).optional(),
  /** Extra bases, ready from the start: air bases, unless `kind` says otherwise. */
  bases: z.array(z.object({ id: z.string().regex(/^n\d{1,2}$/), name: z.string().trim().min(1).max(60), lat: LatSchema, lon: LonSchema, kind: z.enum(BUILD_KINDS).optional() })).max(SCENARIO_LIMITS.bases).optional(),
});
export type ForceChanges = z.infer<typeof ForceChangesSchema>;

const GoalCount = z.number().int().min(1).max(2000);
const Share = z.number().min(0.05).max(1);
const BaseKind = z.enum(["air", "naval", "missile", "air-defence", "army", "artillery", "command", "nuclear", "oil"]);

/** The goals of a war (campaigns.ts says what each one means). One number counts for everybody: whoever plays, person or computer. */
export const GoalSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("launchers"), count: GoalCount }),
  z.object({ kind: z.literal("bases"), baseKinds: z.array(BaseKind).min(1).max(9), count: GoalCount, share: Share }),
  z.object({ kind: z.literal("named"), bases: z.array(RefSchema).min(1).max(12), share: Share }),
  z.object({ kind: z.literal("destroy"), what: z.enum(["aircraft", "air-defence", "ship"]), count: GoalCount }),
  z.object({ kind: z.literal("defend"), count: z.number().int().min(0).max(200), share: Share }),
  z.object({ kind: z.literal("protect"), bases: z.array(RefSchema).min(1).max(12), share: Share }),
  z.object({ kind: z.literal("aircraft"), max: z.number().int().min(0).max(2000) }),
  z.object({ kind: z.literal("coalition"), max: z.number().int().min(0).max(30) }),
  z.object({ kind: z.literal("push"), km: z.number().min(1).max(40), count: z.number().int().min(1).max(30) }),
  z.object({ kind: z.literal("line"), km: z.number().min(0).max(40) }),
]);
export type ScenarioGoal = z.infer<typeof GoalSchema>;
/** Goals to reach; the others are limits not to break. */
export const ATTACK_GOALS: ReadonlySet<ScenarioGoal["kind"]> = new Set(["launchers", "bases", "named", "destroy", "push"]);

/** How the computer plays a side: as each country file says, every country strikes from the first hour, or none strikes by itself. */
export const StanceSchema = z.enum(["usual", "attack", "defend"]);
export type Stance = z.infer<typeof StanceSchema>;

export const ScenarioSchema = z.object({
  v: z.literal(1),
  name: z.string().trim().min(1).max(SCENARIO_LIMITS.name),
  /** Who made it, as they want to be called. */
  by: z.string().trim().max(SCENARIO_LIMITS.by).default(""),
  /** The region whose country files are used: "world" has every country, with all its forces. */
  region: z.string().regex(/^[a-z-]{1,30}$/),
  /** The war of the game it was started from, for its briefing. */
  from: z.string().regex(/^[a-z0-9-]{1,30}$/).optional(),
  A: CoalitionSchema.extend({ countries: z.array(z.string().regex(/^\d{3}$/)).max(60) }),
  B: CoalitionSchema.extend({ countries: z.array(z.string().regex(/^\d{3}$/)).max(60) }),
  /** The side that must reach the goals in time. The other side wins by stopping it. */
  attacker: SideSchema,
  /** The side its maker suggests to play. */
  player: SideSchema,
  days: z.number().int().min(1).max(SCENARIO_LIMITS.days),
  /** What each side is told at the start. Empty: the game writes a line itself. */
  story: z.object({ A: z.string().max(SCENARIO_LIMITS.story), B: z.string().max(SCENARIO_LIMITS.story) }),
  goals: z.array(GoalSchema).max(SCENARIO_LIMITS.goals),
  stance: z.object({ A: StanceSchema, B: StanceSchema }),
  /** By ISO code. */
  changes: z.record(IsoSchema, ForceChangesSchema),
}).refine((s) => !s.A.countries.some((c) => s.B.countries.includes(c)), { message: "a country cannot be on both sides" });
export type Scenario = z.infer<typeof ScenarioSchema>;

/** A new war with nothing in it yet. */
export const EMPTY_SCENARIO: Scenario = {
  v: 1, name: "My war", by: "", region: "world",
  A: { name: "Side A", countries: [] }, B: { name: "Side B", countries: [] },
  attacker: "A", player: "A", days: 3, story: { A: "", B: "" }, goals: [], stance: { A: "attack", B: "usual" }, changes: {},
};

/** The name of an equipment type for a list, or its id when this version of the game does not have it. */
export const equipmentName = (id: string): string => EQUIPMENT_BY_ID.get(id)?.name ?? id;

/** The scenario as it goes into a link or a list: without empty parts, and without changes to countries that are not in it. */
export function tidy(s: Scenario, isoOf: (mapId: string) => string | undefined): Scenario {
  const inWar = new Set([...s.A.countries, ...s.B.countries].map(isoOf));
  const some = <T extends object>(x: T | undefined): x is T => !!x && (Array.isArray(x) ? x.length > 0 : Object.keys(x).length > 0);
  const changes: Record<string, ForceChanges> = {};
  for (const [iso, c] of Object.entries(s.changes)) {
    const kept = Object.fromEntries(Object.entries(c).filter(([, v]) => some(v as object | undefined))) as ForceChanges;
    if (inWar.has(iso) && some(kept)) changes[iso] = kept;
  }
  return {
    ...s, changes, goals: s.goals.filter((g) => !("bases" in g) || g.bases.length > 0), name: s.name.trim() || EMPTY_SCENARIO.name, by: s.by.trim(),
    A: { ...s.A, name: s.A.name.trim() || "Side A" }, B: { ...s.B, name: s.B.name.trim() || "Side B" },
  };
}
