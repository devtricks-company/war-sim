import { isControlled, sideOf, type WarSetup } from "../data";

/** Coalition colours. Bright when you control the country, darker when the computer does. */
export const SIDE_COLORS = {
  A: { you: "#2f7de1", ai: "#1f4a80" },
  B: { you: "#e0533d", ai: "#86312a" },
} as const;
/** Land held by a country that is on no side. */
export const NEUTRAL_COLOR = "#5b6b76";

export function countryFills(setup: WarSetup): Map<string, string> {
  const m = new Map<string, string>();
  for (const id of [...setup.A.countries, ...setup.B.countries]) {
    const side = sideOf(setup, id)!;
    m.set(id, isControlled(setup, id) ? SIDE_COLORS[side].you : SIDE_COLORS[side].ai);
  }
  return m;
}

export function labelClasses(setup: WarSetup): Map<string, string> {
  const m = new Map<string, string>();
  for (const id of setup.A.countries) m.set(id, "side-a");
  for (const id of setup.B.countries) m.set(id, "side-b");
  return m;
}
