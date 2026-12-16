import { z } from "zod";

/**
 * The first part of a scenario file: who is at war with whom, and who the player controls.
 * Step 3 adds forces, step 4 bases, later steps goals and the starting situation.
 */
export const SideSchema = z.enum(["A", "B"]);
export type Side = z.infer<typeof SideSchema>;

const CountryIdSchema = z.string().min(1);

export const CoalitionSchema = z.object({
  name: z.string().min(1).max(40),
  countries: z.array(CountryIdSchema),
});

export const ControlSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("A") }),
  z.object({ mode: z.literal("B") }),
  z.object({ mode: z.literal("both") }),
  /** Only the listed countries. Every other country in a coalition is run by the computer. */
  z.object({ mode: z.literal("countries"), countries: z.array(CountryIdSchema) }),
]);
export type Control = z.infer<typeof ControlSchema>;

export const WarSetupSchema = z
  .object({
    A: CoalitionSchema,
    B: CoalitionSchema,
    control: ControlSchema,
  })
  .refine((s) => !s.A.countries.some((c) => s.B.countries.includes(c)), {
    message: "a country cannot be in both coalitions",
  });
export type WarSetup = z.infer<typeof WarSetupSchema>;

export const EMPTY_SETUP: WarSetup = {
  A: { name: "Coalition A", countries: [] },
  B: { name: "Coalition B", countries: [] },
  control: { mode: "A" },
};

/** Jay's example war. ISO 3166 numeric codes. */
export const GULF_EXAMPLE: WarSetup = {
  A: {
    name: "US-led coalition",
    countries: ["840", "376", "784", "634", "048", "512", "414", "682", "400"],
    // United States, Israel, UAE, Qatar, Bahrain, Oman, Kuwait, Saudi Arabia, Jordan
  },
  B: {
    name: "Iran-led coalition",
    countries: ["364", "887", "368", "422"],
    // Iran, Yemen, Iraq, Lebanon
  },
  control: { mode: "A" },
};

export function sideOf(setup: WarSetup, countryId: string): Side | undefined {
  if (setup.A.countries.includes(countryId)) return "A";
  if (setup.B.countries.includes(countryId)) return "B";
  return undefined;
}

/** Puts a country in a coalition, or makes it neutral. Removes it from the other side. */
export function assign(setup: WarSetup, countryId: string, side: Side | "neutral"): WarSetup {
  const without = (ids: string[]) => ids.filter((id) => id !== countryId);
  const next: WarSetup = {
    ...setup,
    A: { ...setup.A, countries: without(setup.A.countries) },
    B: { ...setup.B, countries: without(setup.B.countries) },
  };
  if (side !== "neutral") next[side] = { ...next[side], countries: [...next[side].countries, countryId] };
  if (side === "neutral" && next.control.mode === "countries") {
    next.control = { mode: "countries", countries: without(next.control.countries) };
  }
  return next;
}

/** Whether the player controls this country. Neutral countries are never controlled. */
export function isControlled(setup: WarSetup, countryId: string): boolean {
  const side = sideOf(setup, countryId);
  if (!side) return false;
  const c = setup.control;
  if (c.mode === "both") return true;
  if (c.mode === "countries") return c.countries.includes(countryId);
  return c.mode === side;
}

/** Switches player control of one country. Moves to "countries" mode, keeping what was controlled. */
export function toggleControl(setup: WarSetup, countryId: string): WarSetup {
  if (!sideOf(setup, countryId)) return setup;
  const current = [...setup.A.countries, ...setup.B.countries].filter((id) => isControlled(setup, id));
  const countries = current.includes(countryId) ? current.filter((id) => id !== countryId) : [...current, countryId];
  return { ...setup, control: { mode: "countries", countries } };
}
