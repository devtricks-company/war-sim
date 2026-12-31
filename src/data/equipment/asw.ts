import { n, r, type Sourced } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * Hunting submarines, and ship against ship: what each warship and sea patrol aircraft brings for it.
 * Kept in one list, like the loads of aircraft, so that all of it can be read side by side. Read 26 Dec 2026.
 *
 * How far a sonar hears is secret, so the game has three kinds only (SonarKind). What the game does with
 * all this is in src/sim/asw.ts and src/sim/surface.ts.
 */
const D = "2026-12-26";
const s = (value: number, source: string, note?: string): Sourced => n(value, source, { date: D, ...(note ? { note } : {}) });
const e = (value: number, source: string, note: string): Sourced => n(value, source, { date: D, estimate: true, note });

/**
 * towed: microphones on a long cable behind the ship, down in the layer where submarines hide.
 * hull: a sonar in the bow only, which hears much less far.
 * none: no sonar of its own, only helicopters.
 */
export type SonarKind = "towed" | "hull" | "none";

export interface ShipAsw {
  sonar: { kind: SonarKind; name: string };
  /** Helicopters on board that can hunt submarines, with a sonar on a cable or sonobuoys, and light torpedoes. */
  helicopters: { name: string; count: Sourced } | null;
  /** The light torpedo its helicopters and its own tubes use, by catalogue id. Null: it only listens. */
  torpedo: string | null;
  /** Whether it has torpedo tubes of its own. */
  tubes: boolean;
  source: string;
}

const H60 = W("Sikorsky_SH-60_Seahawk");
const ship = (kind: SonarKind, name: string, source: string, torpedo: string | null, tubes: boolean, helicopters: ShipAsw["helicopters"] = null): ShipAsw => ({ sonar: { kind, name }, helicopters, torpedo, tubes, source });
const heli = (name: string, count: number, source: string, note = "") => ({ name, count: note ? e(count, source, note) : s(count, source) });

export const SHIP_ASW: Readonly<Record<string, ShipAsw>> = {
  nimitz: ship("none", "none of its own; its escorts listen", W("Carrier_air_wing"), "mk-54", false, heli("MH-60R Seahawk", 4, W("Carrier_air_wing"), "a squadron of about 11, most of them on the escorts")),
  ford: ship("none", "none of its own; its escorts listen", W("Carrier_air_wing"), "mk-54", false, heli("MH-60R Seahawk", 4, W("Carrier_air_wing"), "a squadron of about 11, most of them on the escorts")),
  "arleigh-burke": ship("towed", "AN/SQQ-89 (bow and towed sonar)", W("AN/SQQ-89"), "mk-54", true, heli("MH-60R Seahawk", 1, H60, "two on ships from Flight IIA on, none on older ones")),
  "saar-6": ship("hull", "sonar in the bow", W("Sa%27ar_6-class_corvette"), "mk-54", true, heli("SH-60F Seahawk", 1, W("Sa%27ar_6-class_corvette"), "Israel bought eight used Seahawks for these ships")),
  "saar-5": ship("towed", "towed sonar", W("Sa%27ar_5-class_corvette"), "mk-46", true),
  moudge: ship("hull", "sonar in the bow", W("Moudge-class_frigate"), "mk-46", true),
  "type-055": ship("towed", "bow and towed sonar", W("Type_055_destroyer"), "yu-7", true, heli("Z-20F", 2, W("Type_055_destroyer"))),
  "type-052d": ship("towed", "bow and towed sonar", W("Type_052D_destroyer"), "yu-7", true, heli("Z-9C or Z-20F", 1, W("Type_052D_destroyer"))),
  "type-054a": ship("towed", "bow and towed sonar", W("Type_054A_frigate"), "yu-7", true, heli("Z-9C", 1, W("Type_054A_frigate"))),
  fujian: ship("none", "none of its own; its escorts listen", W("Chinese_aircraft_carrier_Fujian"), "yu-7", false, heli("Z-20F", 4, W("Chinese_aircraft_carrier_Fujian"), "not published")),
  shandong: ship("none", "none of its own; its escorts listen", W("Chinese_aircraft_carrier_Shandong"), "yu-7", false, heli("Z-18F", 4, W("Chinese_aircraft_carrier_Shandong"), "not published")),
  "kee-lung": ship("hull", "AN/SQS-53 bow sonar", W("Kidd-class_destroyer"), "mk-46", true, heli("S-70C", 1, W("Kidd-class_destroyer"))),
  "cheng-kung": ship("towed", "bow and towed sonar", W("Cheng_Kung-class_frigate"), "mk-46", true, heli("S-70C", 1, W("Cheng_Kung-class_frigate"))),
  "kang-ding": ship("towed", "bow and towed sonar", W("Kang_Ding-class_frigate"), "mk-46", true, heli("S-70C", 1, W("Kang_Ding-class_frigate"))),
  maya: ship("towed", "AN/SQQ-89 (bow and towed sonar)", W("Maya-class_destroyer"), "type-97", true, heli("SH-60K", 1, W("Maya-class_destroyer"), "none on the Kongo class")),
  hobart: ship("towed", "bow and towed sonar", W("Hobart-class_destroyer"), "mu90", true, heli("MH-60R Seahawk", 1, W("Hobart-class_destroyer"))),
  kolkata: ship("towed", "HUMSA bow sonar and towed sonar", W("Kolkata-class_destroyer"), "shyena", true, heli("Sea King or MH-60R", 2, W("Kolkata-class_destroyer"))),
  talwar: ship("hull", "HUMSA bow sonar", W("Talwar-class_frigate"), "shyena", true, heli("Ka-28 or Dhruv", 1, W("Talwar-class_frigate"))),
  vikrant: ship("none", "none of its own; its escorts listen", W("INS_Vikrant_(2013)"), "mk-54", false, heli("MH-60R Seahawk", 4, W("INS_Vikrant_(2013)"), "not published")),
  vikramaditya: ship("none", "none of its own; its escorts listen", W("INS_Vikramaditya"), "shyena", false, heli("Ka-28", 4, W("INS_Vikramaditya"), "not published")),
  tughril: ship("towed", "bow and towed sonar", W("Tughril-class_frigate"), "yu-7", true, heli("Z-9EC", 1, W("Tughril-class_frigate"))),
  zulfiquar: ship("hull", "sonar in the bow", W("Zulfiquar-class_frigate"), "yu-7", true, heli("Z-9EC", 1, W("Zulfiquar-class_frigate"))),
  "babur-corvette": ship("hull", "sonar in the bow", W("Babur-class_corvette"), "yu-7", true),
  steregushchiy: ship("towed", "Zarya bow sonar and Minotavr towed sonar", W("Steregushchiy-class_corvette"), "paket", true, heli("Ka-27", 1, W("Steregushchiy-class_corvette"))),
  neustrashimy: ship("towed", "Zvezda bow and towed sonar", W("Neustrashimy-class_frigate"), "paket", true, heli("Ka-27", 1, W("Neustrashimy-class_frigate"))),
  "admiral-grigorovich": ship("hull", "sonar in the bow", W("Admiral_Grigorovich-class_frigate"), "paket", true, heli("Ka-27", 1, W("Admiral_Grigorovich-class_frigate"))),
  "visby-corvette": ship("towed", "Hydra sonar: hull, towed and lowered", W("Visby-class_corvette"), "torped-47", true),
  sachsen: ship("hull", "DSQS-24B bow sonar", W("Sachsen-class_frigate"), "mu90", true, heli("Sea Lynx", 2, W("Sachsen-class_frigate"))),
  "iver-huitfeldt": ship("hull", "Atlas ASO 94 bow sonar", W("Iver_Huitfeldt-class_frigate"), "mu90", true, heli("MH-60R Seahawk", 1, W("Iver_Huitfeldt-class_frigate"))),
  hamina: ship("towed", "towed sonar, since the refit", W("Hamina-class_missile_boat"), "torped-47", true),
};

/** What a sea patrol aircraft carries against submarines. */
export interface AirAsw {
  /** Floating microphones (sonobuoys) on board. */
  buoys: Sourced;
  /** Light torpedoes on an armed patrol, and which, by catalogue id. */
  torpedoes: Sourced;
  torpedo: string;
}
export const AIR_ASW: Readonly<Record<string, AirAsw>> = {
  "p-8a": { buoys: s(129, "https://www.boeing.com/content/dam/boeing/v2/products/p-8-poseidon/pdf/P-8-Product-Card-one-sheet.pdf", "96 in racks and 33 in rotary launchers"), torpedoes: s(5, W("Boeing_P-8_Poseidon"), "five in the bay behind the wings"), torpedo: "mk-54" },
  "p-1": { buoys: s(100, W("Kawasaki_P-1"), "30 and more ready to drop, 70 and more inside"), torpedoes: e(8, W("Kawasaki_P-1"), "not published; its bay is about as large as that of the P-3"), torpedo: "type-97" },
  "p-3c": { buoys: s(84, W("Lockheed_P-3_Orion"), "84 in the usual load"), torpedoes: s(8, W("Lockheed_P-3_Orion"), "eight Mk 46"), torpedo: "mk-46" },
  "kq-200": { buoys: s(100, "https://www.armyrecognition.com/news/navy-news/2026/china-trains-kq-200-aircraft-for-continuous-submarine-hunts-in-contested-waters-near-taiwan", "about 100 in four turning racks, an outside estimate"), torpedoes: e(4, "https://www.armyrecognition.com/news/navy-news/2026/china-trains-kq-200-aircraft-for-continuous-submarine-hunts-in-contested-waters-near-taiwan", "up to ten; four on a long flight with many buoys"), torpedo: "yu-7" },
};

/**
 * Missiles against ships on warships whose cells are otherwise for targets on land, or for air defence:
 * they have launchers of their own on deck, so firing them takes nothing from the cells. (Ships that attack
 * other ships first of all have `antiShip` in the catalogue instead.)
 */
export interface ShipToShip { weapon: string; perShip: Sourced }
export const SHIP_TO_SHIP: Readonly<Record<string, ShipToShip>> = {
  "arleigh-burke": { weapon: "harpoon-ship", perShip: r(0, 8, W("Arleigh_Burke-class_destroyer"), { date: D, note: "Eight on the 28 older ships (Flight I and II), none on the newer ones; the game counts four on every ship" }) },
  "saar-6": { weapon: "blue-spear", perShip: e(8, W("Sa%27ar_6-class_corvette"), "16 launchers for Gabriel V, from the same family as the Blue Spear; half in one war") },
  "saar-5": { weapon: "harpoon-ship", perShip: s(8, W("Sa%27ar_5-class_corvette")) },
  maya: { weapon: "type-90", perShip: s(8, W("Maya-class_destroyer"), "eight Type 90 or Type 17") },
  hobart: { weapon: "harpoon-ship", perShip: s(8, W("Hobart-class_destroyer"), "Harpoons, being replaced by the Naval Strike Missile") },
};

/** Missiles that ships fire at other ships from launchers on deck. The strike planner does not offer them. */
export const DECK_MISSILES: ReadonlySet<string> = new Set(Object.values(SHIP_TO_SHIP).map((x) => x.weapon));

/** A ship's or aircraft's gear against submarines; ships' missiles against ships. By catalogue id. */
export const shipAsw = (id: string): ShipAsw | undefined => SHIP_ASW[id];
export const airAsw = (id: string): AirAsw | undefined => AIR_ASW[id];
export const shipToShip = (id: string): ShipToShip | undefined => SHIP_TO_SHIP[id];

/** The two ship-launched missiles that this needs. */
export const SHIP_MISSILES: Equipment[] = [
  {
    id: "harpoon-ship", kind: "missile", name: "RGM-84 Harpoon (ship)", origin: "USA", threat: "cruise", launch: "ship", target: "ship",
    summary: "The Harpoon that warships fire at other ships. It skims the waves for about 124 km.",
    sources: [W("Harpoon_(missile)")],
    rangeKm: s(124, W("Harpoon_(missile)"), "67 nautical miles for the older ship version; newer ones fly farther"), speedKmh: s(864, W("Harpoon_(missile)")), warheadKg: s(221, W("Harpoon_(missile)")),
    guidance: "Own radar near the target", jammable: false, manoeuvring: false,
  },
  {
    id: "type-90", kind: "missile", name: "Type 90 ship missile", origin: "JPN", threat: "cruise", launch: "ship", target: "ship",
    summary: "Japan's anti-ship missile on destroyers. It skims the waves for 150 to 200 km; the newer Type 17 flies farther.",
    sources: [W("Type_90_ship-to-ship_missile")],
    rangeKm: r(150, 200, W("Type_90_ship-to-ship_missile"), { date: D }), speedKmh: s(1150, W("Type_90_ship-to-ship_missile")), warheadKg: s(260, W("Type_90_ship-to-ship_missile")),
    guidance: "Own radar near the target", jammable: false, manoeuvring: false,
  },
];
