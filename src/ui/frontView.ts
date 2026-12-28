import type { WarSetup } from "../data";
import type { FrontArea } from "../render";
import { landState, landTaken, lineAt, sectorsOf, type Outlook, type Sector, type Side, type SideOf, type World } from "../sim";
import { direct } from "../shared";
import { SIDE_COLORS } from "./colors";
import { visibleSides } from "./deployView";

/** Lighter than the colours of the sides, so that an arrow shows on land in their colour. */
const ARROW: Record<Side, string> = { A: "#a9d2ff", B: "#ffb3a5" };

/** How long the arrow of an attack is on the map, metres. */
const ARROW_M = 34_000;

/** How far a line has moved, in either direction: "4 km", "0.3 km". */
export const kmText = (km: number): string => `${Math.abs(km) < 10 ? Math.round(Math.abs(km) * 10) / 10 : Math.round(Math.abs(km))} km`;

/** Which groups of a sector are seen attacking: your own by their orders, the enemy's once it fights. */
function attackers(w: World, x: Sector, seen: ReadonlySet<Side>): [boolean, boolean] {
  const now = landState(w).last[x.s.id];
  return [0, 1].map((i) => !!now?.attacks[i] || (seen.has(x.sides[i]!) && !!landState(w).attack[x.groups[i]!.id])) as [boolean, boolean];
}

/** The front on land as the map draws it: the line now, the land that changed hands, and an arrow for every attack. */
export function frontAreas(w: World, setup: WarSetup, sideOf: SideOf): FrontArea[] {
  const seen = visibleSides(setup);
  return sectorsOf(w, sideOf).map((x) => {
    const km = landState(w).km[x.s.id] ?? 0;
    const line = lineAt(x.s, km);
    const middle = line[Math.floor(line.length / 2)]!;
    const winner: 0 | 1 = km > 0 ? 1 : 0;
    const attacks = attackers(w, x, seen);
    return {
      line, taken: landTaken(x.s, km), color: SIDE_COLORS[x.sides[winner]].you, label: `${x.s.name}${Math.abs(km) >= 0.1 ? ` · moved ${kmText(km)}` : ""}`,
      labelAt: middle,
      arrows: ([0, 1] as const).filter((i) => attacks[i]).map((i) => {
        const bearing = (x.s.push + (i === 1 ? 0 : 180)) % 360;
        // Side by side when both attack.
        const at = attacks[0] && attacks[1] ? direct(middle, (bearing + 90) % 360, ARROW_M * 0.3) : middle;
        return { at, bearing, lengthM: ARROW_M, color: ARROW[x.sides[i]] };
      }),
    };
  });
}

/** What is going on in a sector, in a few words, for one side. */
export function sectorText(w: World, l: Outlook, side: Side): string {
  const now = landState(w).last[l.sector.s.id];
  if (!now) return l.attacking ? "Your attack starts within the hour" : "Quiet";
  const mine = l.sector.sides[0] === side ? 0 : 1;
  const both = now.attacks[0] && now.attacks[1];
  const who = both ? "Both sides attack" : now.attacks[mine] ? "You attack" : "The enemy attacks";
  if (now.kmDay <= 0) return `${who}: the line does not move`;
  return `${who}: ${now.pushed === mine ? "you gain" : "you lose"} ${now.kmDay < 1 ? "less than 1" : Math.round(now.kmDay)} km a day`;
}
