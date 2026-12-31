import type { CheckedForces } from "../countries/schema";
import { BALTIC } from "./baltic";
import { CARIBBEAN } from "./caribbean";
import { GULF } from "./gulf";
import { checked, type Region } from "./region";
import { SOUTH_ASIA } from "./south-asia";
import { TAIWAN } from "./taiwan";
import { UKRAINE } from "./ukraine";

/**
 * The whole world, for free play (Jay asked 26 Dec 2026): the forces of every country in every region at
 * once, so any of them can be put on a side. It has no wars of its own and is not on the start screen.
 *
 * A country with a file in one region is taken as it is. Two have a file in several: the United States
 * and Russia. Their files describe parts of the same forces, so they are put together here, and what
 * stands in both is counted once.
 */
const PARTS: readonly Region[] = [GULF, SOUTH_ASIA, TAIWAN, BALTIC, UKRAINE, CARIBBEAN];

const fileOf = (r: Region, iso: string): CheckedForces => {
  const f = r.forces.find((c) => c.id === iso);
  if (!f) throw new Error(`${r.id} has no file for ${iso}`);
  return f;
};

interface Joined {
  /** Units of the later files that are in the first one under another id. */
  same?: readonly string[];
  /** Units of the later files that share an id with other units of the first one: they get this one. */
  renamed?: Readonly<Record<string, string>>;
  /** Units of the first file that a later file knows better: left out here, and taken from the later file. */
  newer?: readonly string[];
  /** Stocks that belong to the units in each file (interceptors with their batteries): added up. Of the rest the larger figure counts, because each file gives the country's total or a part of it. */
  added?: readonly string[];
}

/** One file out of the files of a country in several regions: every base and every unit once. Texts and settings come from the first file, unless `changes` has them. */
function together(files: readonly [CheckedForces, ...CheckedForces[]], { same = [], renamed = {}, newer = [], added = [] }: Joined, changes: Partial<CheckedForces>): CheckedForces {
  const [first, ...rest] = files;
  const bases = new Map(first.bases.map((b) => [b.id, b]));
  const units = new Map(first.units.filter((u) => !newer.includes(u.id)).map((u) => [u.id, u]));
  const stocks = new Map(first.stocks.map((s) => [s.equipment, s]));
  const supply = new Map(first.supply.map((s) => [s.equipment, s]));
  for (const f of rest) {
    for (const b of f.bases) if (!bases.has(b.id)) bases.set(b.id, b);
    for (const u of f.units) {
      if (same.includes(u.id)) continue;
      const id = renamed[u.id] ?? u.id;
      if (!units.has(id)) units.set(id, { ...u, id });
    }
    for (const s of f.stocks) {
      const now = stocks.get(s.equipment);
      if (now && added.includes(s.equipment)) {
        const range = now.count.range && s.count.range ? { range: [now.count.range[0] + s.count.range[0], now.count.range[1] + s.count.range[1]] as [number, number] } : {};
        stocks.set(s.equipment, { ...now, count: { ...now.count, value: now.count.value + s.count.value, ...range } });
      } else if (!now || s.count.value > now.count.value) stocks.set(s.equipment, s);
    }
    for (const s of f.supply) if (s.perDay.value > (supply.get(s.equipment)?.perDay.value ?? 0)) supply.set(s.equipment, s);
  }
  // Every list of texts once, and the sheet is approved when the sheets it is made of are.
  const all = <T>(get: (f: CheckedForces) => readonly T[], key: (x: T) => string) => [...new Map(files.flatMap(get).map((x) => [key(x), x])).values()];
  const approved = files.map((f) => f.approved);
  return checked({
    ...first,
    bases: [...bases.values()], units: [...units.values()], stocks: [...stocks.values()], supply: [...supply.values()],
    playbook: { ...first.playbook, against: Object.assign({}, ...files.map((f) => f.playbook.against)) },
    sinceThen: all((f) => f.sinceThen, (x) => x),
    sources: all((f) => f.sources, (x) => x.url),
    approved: approved.includes(null) ? null : approved.map(String).sort().at(-1)!,
    ...changes,
  });
}

const USA_ALL = together([fileOf(GULF, "USA"), fileOf(TAIWAN, "USA"), fileOf(BALTIC, "USA"), fileOf(CARIBBEAN, "USA")], {
  // Around Taiwan the file knows better who is at Kadena, in Alaska and at sea from Yokosuka now.
  newer: ["f35-kadena", "f22-elmendorf", "ddg-yokosuka"],
}, {
  forces: "All US forces in the game: in the Middle East, Europe, the Pacific, around the Caribbean and at home",
  summary:
    "The only country with forces on every side of the world: ten large carriers and their aircraft, stealth bombers, about 200 tankers " +
    "in Europe and the Middle East, and the best satellites. But ten months of war with Iran hold much of it in the Middle East, most " +
    "carriers are in repair, and it used up a large part of its Patriot, THAAD and Tomahawk missiles.",
});

const RUS_NORTH = fileOf(BALTIC, "RUS"), RUS_SOUTH = fileOf(UKRAINE, "RUS");
const RUS_ALL = together([RUS_SOUTH, RUS_NORTH], {
  same: ["il20", "su34", "geran-smolensk-2"],
  renamed: { frigate: "frigate-baltic", buyan: "buyan-baltic", "voronezh-radar": "voronezh-radar-baltic" },
  added: ["buk-m3", "pantsir-s1", "s-400", "tor-m2"],
}, {
  forces: "Russian Aerospace Forces, missile brigades and drone units, the Baltic Fleet and the Black Sea Fleet",
  summary:
    "Ballistic missiles, cruise missile bombers, thousands of attack drones and long-range air defence all at once, from Kaliningrad and " +
    "St Petersburg to Crimea. Nearly five years of war in Ukraine have worn it down: about half its Tu-95 and most of its Tu-22M3 bombers " +
    "are gone, its air defence has thinned out, and missiles are used about as fast as they are made.",
  strengths: [...RUS_SOUTH.strengths, "S-400 and S-300 in Kaliningrad and around St Petersburg reach far over Poland, the Baltic states and the sea."],
  weaknesses: [...RUS_SOUTH.weaknesses, "Kaliningrad is cut off: everything there is within reach of artillery rockets and short-range missiles from Poland and Lithuania."],
  // Belarus shares the picture, as in the Baltic; the command post is the one in the south, where most of these forces are.
  network: { ...RUS_SOUTH.network, joins: RUS_NORTH.network.joins },
});

/** The US shares its picture with its partners in every region, so their networks are one here. Each keeps its own command post. */
const US_NETWORKS = new Set(PARTS.flatMap((r) => r.forces.filter((c) => c.id === "USA").map((c) => c.network.joins)));
const linkedUp = (c: CheckedForces): CheckedForces =>
  US_NETWORKS.has(c.network.joins) ? { ...c, network: { ...c.network, joins: USA_ALL.network.joins } } : c;

const FORCES_ALL: readonly CheckedForces[] = [...new Map(PARTS.flatMap((r) => r.forces).map((c) => [c.id, c])).values()]
  .map((c) => (c.id === "USA" ? USA_ALL : c.id === "RUS" ? RUS_ALL : linkedUp(c)));

export const WORLD: Region = {
  id: "world",
  name: "The whole world",
  about: "Every country of every region, for a war you set up yourself.",
  view: { lat: 38, lon: 62, altitude: 2.4 },
  forces: FORCES_ALL,
  parts: PARTS,
  clouds: GULF.clouds,
  dated: "20 to 26 Dec 2026",
  sinceHeading: "What has happened so far",
  held: PARTS.flatMap((r) => r.held ?? []),
  fronts: PARTS.flatMap((r) => r.fronts ?? []),
  campaigns: [],
};
