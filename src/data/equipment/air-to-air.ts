import { z } from "zod";
import { n, r, SourcedSchema, type Sourced } from "../sourced";
import { W } from "./sources";

/**
 * Air-to-air missiles that fighters on patrol carry (src/sim/cap.ts), and which fighter carries which.
 * Jay asked on 31 Dec 2026 to choose the weapon of a patrol. Read 31 Dec 2026.
 *
 * `rangeKm` is the longest range published. A missile fired from that far off does not catch a fighter that
 * turns away, so the game fires within a share of it (CAP_RULES.rangeShare).
 * `chance` is a game value: nobody publishes how often such a missile hits. It depends only on the kind of
 * seeker, so it is the same for every country:
 *   - "radar": the missile has its own radar. The chance the game used before missiles could be chosen.
 *   - "semi-active": the fighter must keep its own radar on the target until the missile hits. Lower.
 *   - "infrared": it homes on heat, from close by. Higher, and the target's radar signature does not matter.
 *
 * They are not part of the equipment catalogue: they have no stock, no 3D model and no card of their own.
 * Left out, because no range is published: the Chinese PL-10. A fighter that is not listed in AIR_LOADS
 * keeps the average missiles of the game (CAP_RULES).
 */
export const AirSeeker = z.enum(["radar", "semi-active", "infrared"]);
export type AirSeeker = z.infer<typeof AirSeeker>;

export const AirMissileSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "lowercase letters, digits and dashes only"),
  name: z.string().min(1),
  origin: z.string().length(3),
  /** One plain sentence on what it is. */
  summary: z.string().min(1),
  seeker: AirSeeker,
  rangeKm: SourcedSchema,
  /** Chance that one missile shoots down an aircraft that radar sees well. */
  chance: SourcedSchema,
  sources: z.array(z.string().url()).min(1),
});
export type AirMissile = z.infer<typeof AirMissileSchema>;

const DATE = "2026-12-31";
const D = { date: DATE } as const;

/** The game's chance per missile, by seeker. */
const SEEKER_CHANCE: Record<AirSeeker, { value: number; note: string }> = {
  radar: { value: 0.4, note: "Game value for a missile with its own radar: no figure is published" },
  "semi-active": { value: 0.3, note: "Game value: the fighter must keep its radar on the target until the missile hits. No figure is published" },
  infrared: { value: 0.5, note: "Game value for a heat-seeking missile fired from close by: no figure is published" },
};
const chance = (seeker: AirSeeker, source: string): Sourced => n(SEEKER_CHANCE[seeker].value, source, { estimate: true, date: DATE, note: SEEKER_CHANCE[seeker].note });

const AMRAAM = W("AIM-120_AMRAAM");
const SIDEWINDER = W("AIM-9_Sidewinder");
const METEOR = W("Meteor_(missile)");
const MICA = W("MICA_(missile)");
const PL15 = W("PL-15");
const R77 = W("R-77");
const R73 = W("R-73_(missile)");
const R37 = W("R-37_(missile)");
const R27 = W("R-27_(air-to-air_missile)");
const ASTRA = W("Astra_(missile)");
const AAM4 = W("AAM-4");

const RAW: readonly AirMissile[] = [
  {
    id: "aim-120c", name: "AIM-120C AMRAAM", origin: "USA", seeker: "radar", sources: [AMRAAM],
    summary: "The usual medium-range missile of American and many allied fighters. It finds the target with its own radar.",
    rangeKm: n(90, AMRAAM, D), chance: chance("radar", AMRAAM),
  },
  {
    id: "aim-120d", name: "AIM-120D AMRAAM", origin: "USA", seeker: "radar", sources: [AMRAAM],
    summary: "The newest AMRAAM, with more range and a two-way data link.",
    rangeKm: r(130, 160, AMRAAM, D), chance: chance("radar", AMRAAM),
  },
  {
    id: "aim-9x", name: "AIM-9X Sidewinder", origin: "USA", seeker: "infrared", sources: [SIDEWINDER],
    summary: "Short-range missile that homes on heat. The pilot aims it by looking at the target.",
    rangeKm: n(35, SIDEWINDER, { date: DATE, estimate: true, note: "The page gives 0.6 to 22 miles and marks the figure as not checked" }), chance: chance("infrared", SIDEWINDER),
  },
  {
    id: "meteor", name: "Meteor", origin: "GBR", seeker: "radar", sources: [METEOR],
    summary: "European long-range missile with a ramjet engine, which keeps its speed to the end of its flight.",
    rangeKm: r(120, 200, METEOR, { date: DATE, note: "120 km (Saab) to over 200 km; a target cannot escape it within about 60 km" }), chance: chance("radar", METEOR),
  },
  {
    id: "mica", name: "MICA", origin: "FRA", seeker: "radar", sources: [MICA],
    summary: "French missile for short and medium range, on the Rafale and the Mirage 2000.",
    rangeKm: r(60, 80, MICA, D), chance: chance("radar", MICA),
  },
  {
    id: "pl-15", name: "PL-15", origin: "CHN", seeker: "radar", sources: [PL15],
    summary: "China's long-range missile, on the J-20, J-16 and J-10C.",
    rangeKm: n(200, PL15, { date: DATE, range: [145, 300], note: "150 to 300 km, or 200 km, in different studies; the export PL-15E 145 km" }), chance: chance("radar", PL15),
  },
  {
    id: "r-77", name: "R-77 / R-77-1", origin: "RUS", seeker: "radar", sources: [R77],
    summary: "Russia's medium-range missile with its own radar.",
    rangeKm: r(80, 110, R77, { date: DATE, note: "R-77 80 km, R-77-1 110 km" }), chance: chance("radar", R77),
  },
  {
    id: "r-73", name: "R-73 / R-74", origin: "RUS", seeker: "infrared", sources: [R73],
    summary: "Russian short-range missile that homes on heat.",
    rangeKm: r(30, 40, R73, { date: DATE, note: "R-73 30 km, R-74 40 km" }), chance: chance("infrared", R73),
  },
  {
    id: "r-37m", name: "R-37M", origin: "RUS", seeker: "radar", sources: [R37],
    summary: "Very long-range Russian missile, made to shoot down tankers and flying radars from far away.",
    rangeKm: n(300, R37, { date: DATE, range: [200, 400], note: "R-37M 300 to 400 km; the export RVV-BD 200 km" }), chance: chance("radar", R37),
  },
  {
    id: "r-27", name: "R-27R", origin: "RUS", seeker: "semi-active", sources: [R27],
    summary: "Older Soviet medium-range missile. The fighter must keep its radar on the target until it hits.",
    rangeKm: n(73, R27, D), chance: chance("semi-active", R27),
  },
  {
    id: "astra", name: "Astra Mk-1", origin: "IND", seeker: "radar", sources: [ASTRA],
    summary: "India's own medium-range missile with its own radar.",
    rangeKm: n(110, ASTRA, D), chance: chance("radar", ASTRA),
  },
  {
    id: "aam-4", name: "AAM-4", origin: "JPN", seeker: "radar", sources: [AAM4],
    summary: "Japan's own medium-range missile, on the F-15J and the F-2.",
    rangeKm: r(85, 120, AAM4, { date: DATE, note: "AAM-4 85 km, AAM-4B 120 km" }), chance: chance("radar", AAM4),
  },
];

/** Every air-to-air missile, checked by its schema when the game loads. */
export const AIR_MISSILES: readonly AirMissile[] = RAW.map((m) => AirMissileSchema.parse(m));
export const AIR_MISSILE_BY_ID: ReadonlyMap<string, AirMissile> = new Map(AIR_MISSILES.map((m) => [m.id, m]));

/** Missiles of one type a fighter carries when that type is chosen. The first of a fighter's list is its usual one. */
export interface AirLoad {
  /** Id of the air-to-air missile. */
  weapon: string;
  perAircraft: Sourced;
}

/** A typical load: public figures give the stations of an aircraft, not what it flies with. */
const TYPICAL = { estimate: true, date: DATE, note: "typical air-to-air load, a game estimate" } as const;
const load = (weapon: string, per: number, aircraft: string, o: { date?: string; estimate?: boolean; note?: string } = TYPICAL): AirLoad => ({ weapon, perAircraft: n(per, W(aircraft), o) });

const F22 = "Lockheed_Martin_F-22_Raptor";
const F35 = "Lockheed_Martin_F-35_Lightning_II";
const F15 = "McDonnell_Douglas_F-15_Eagle";
const F15E = "McDonnell_Douglas_F-15E_Strike_Eagle";
const F16 = "General_Dynamics_F-16_Fighting_Falcon";
const SH = "Boeing_F/A-18E/F_Super_Hornet";
const HORNET = "McDonnell_Douglas_F/A-18_Hornet";
const FLANKER_E = "Sukhoi_Su-35";
const SU30 = "Sukhoi_Su-30";
const SU30MKI = "Sukhoi_Su-30MKI";
const MIG29 = "Mikoyan_MiG-29";
const M2000 = "Dassault_Mirage_2000";

/** Four AMRAAMs inside keep the F-35 stealthy. */
const F35_LOAD: readonly AirLoad[] = [
  load("aim-120d", 4, F35, { date: DATE, estimate: true, note: "four in the internal bays, which keeps it stealthy" }),
  load("aim-120c", 4, F35, { date: DATE, estimate: true, note: "four in the internal bays, which keeps it stealthy" }),
];
const F16_LOAD: readonly AirLoad[] = [load("aim-120c", 4, F16), load("aim-9x", 2, F16)];
const FLANKER_LOAD: readonly AirLoad[] = [load("r-77", 6, SU30), load("r-73", 4, SU30)];
const MIRAGE_LOAD: readonly AirLoad[] = [load("mica", 4, M2000)];

export const AIR_LOADS: Readonly<Record<string, readonly AirLoad[]>> = {
  "f-22a": [
    load("aim-120d", 6, F22, { date: DATE, note: "six in the main bay" }),
    load("aim-9x", 2, F22, { date: DATE, note: "one in each side bay" }),
  ],
  "f-35a": F35_LOAD,
  "f-35b": F35_LOAD,
  "f-35c": F35_LOAD,
  "f-15c": [load("aim-120c", 4, F15), load("aim-120d", 4, F15), load("aim-9x", 4, F15)],
  "f-15e": [load("aim-120c", 4, F15E), load("aim-9x", 2, F15E)],
  "f-16": F16_LOAD,
  "f-16cj": F16_LOAD,
  "f-16v": F16_LOAD,
  "fa-18ef": [load("aim-120d", 4, SH), load("aim-120c", 4, SH), load("aim-9x", 2, SH)],
  "fa-18cd": [load("aim-120c", 4, HORNET), load("aim-9x", 2, HORNET)],
  "f-15j": [load("aam-4", 4, "Mitsubishi_F-15J")],
  "f-2a": [load("aam-4", 4, "Mitsubishi_F-2")],
  typhoon: [load("aim-120c", 4, "Eurofighter_Typhoon"), load("meteor", 4, "Eurofighter_Typhoon")],
  rafale: [load("mica", 4, "Dassault_Rafale"), load("meteor", 2, "Dassault_Rafale")],
  gripen: [load("aim-120c", 4, "Saab_JAS_39_Gripen"), load("meteor", 4, "Saab_JAS_39_Gripen")],
  "mirage-2000-5": MIRAGE_LOAD,
  "mirage-2000-9": MIRAGE_LOAD,
  "mirage-2000": MIRAGE_LOAD,
  "su-35s": [load("r-77", 6, FLANKER_E), load("r-37m", 2, FLANKER_E), load("r-73", 4, FLANKER_E)],
  "su-30sm": FLANKER_LOAD,
  "su-30mk2": FLANKER_LOAD,
  "su-30mkk": FLANKER_LOAD,
  "su-30mki": [load("r-77", 6, SU30MKI), load("astra", 4, SU30MKI), load("r-73", 4, SU30MKI)],
  "su-27": [load("r-27", 6, "Sukhoi_Su-27"), load("r-73", 4, "Sukhoi_Su-27")],
  "su-57": [load("r-77", 4, "Sukhoi_Su-57", { date: DATE, estimate: true, note: "four in the main bays" }), load("r-73", 2, "Sukhoi_Su-57", { date: DATE, estimate: true, note: "one in each side bay" })],
  "mig-31bm": [load("r-37m", 4, "Mikoyan_MiG-31", { date: DATE, estimate: true, note: "four under the body" })],
  "mig-29": [load("r-27", 2, MIG29), load("r-73", 4, MIG29)],
  "mig-29upg": [load("r-77", 2, MIG29), load("r-73", 4, MIG29)],
  "mig-29k": [load("r-77", 4, "Mikoyan_MiG-29K"), load("r-73", 4, "Mikoyan_MiG-29K")],
  tejas: [load("astra", 2, "HAL_Tejas")],
  "j-20a": [load("pl-15", 4, "Chengdu_J-20", { date: DATE, estimate: true, note: "four in the main bay" })],
  "j-16": [load("pl-15", 4, "Shenyang_J-16")],
  "j-10c": [load("pl-15", 4, "Chengdu_J-10")],
};

/** The air-to-air missiles a fighter type can carry, its usual one first. Empty: the average missiles of the game. */
export function airLoadsFor(aircraft: string): readonly AirLoad[] {
  return AIR_LOADS[aircraft] ?? [];
}
