import { n, type Sourced } from "../sourced";
import { W } from "./sources";

/**
 * Strike weapons each aircraft type carries on one sortie: a typical load for that weapon, not the
 * most it could lift. Read 17 Dec 2026. Public figures give hardpoints and totals; a combat load
 * with fuel tanks and self-defence missiles is smaller, so most of these are marked estimates.
 * Which weapons a country can actually use still depends on its stock (country files).
 */
export interface Load {
  /** Catalogue id of the weapon. */
  weapon: string;
  perAircraft: Sourced;
}

const F35 = W("Lockheed_Martin_F-35_Lightning_II");
const F15E = W("McDonnell_Douglas_F-15E_Strike_Eagle");
const F16 = W("General_Dynamics_F-16_Fighting_Falcon");
const SH = W("Boeing_F/A-18E/F_Super_Hornet");
const EST = { estimate: true } as const;
/** An F-16 carries four MALD decoys, a B-52 sixteen (USAF, 23 Mar 2012). */
const MALD_LOAD = "https://www.barksdale.af.mil/News/Display/Article/320902/b-52-beefs-up-capabilities/";
/** Wild Weasel loads seen in the 2026 Iran war. */
const WEASEL = "https://armyrecognition.com/news/aerospace-news/2026/u-s-central-command-highlights-the-role-of-f-16-wild-weasels-in-suppressing-iranian-air-defenses";
const LOAD_JUL = "https://www.armyrecognition.com/news/aerospace-news/2026/u-s-air-force-f-16cm-vipers-unusual-loadout-reveals-its-multi-mission-role-across-the-middle-east";
const JASSM_APR = "https://theaviationist.com/2026/04/06/usaf-f-16s-flying-agm-158-jassm-iran/";
/** The P-8A carries four Harpoons on its four stations under the wings (3 May 2026). */
const P8_LOAD = "https://theaviationist.com/2026/05/03/ioc-for-p-8a-poseidon-i3b2/";

export const LOADOUTS: Readonly<Record<string, readonly Load[]>> = {
  "f-35a": [
    { weapon: "gbu-31", perAircraft: n(2, F35, { note: "two 2,000 lb bombs in the internal bays keep it stealthy" }) },
  ],
  "f-35c": [
    { weapon: "gbu-31", perAircraft: n(2, F35, { note: "internal bays" }) },
  ],
  "f-35b": [
    { weapon: "gbu-31", perAircraft: n(1, F35, { ...EST, note: "its smaller bays take two 1,000 lb bombs; the game counts them as one 2,000 lb JDAM" }) },
  ],
  "f-15e": [
    { weapon: "gbu-31", perAircraft: n(4, F15E, { ...EST, note: "can lift more; four with fuel tanks and air-to-air missiles" }) },
    { weapon: "jassm-er", perAircraft: n(2, F15E, EST) },
    { weapon: "rampage", perAircraft: n(2, W("Rampage_(missile)"), { ...EST, note: "Israeli F-15I and F-16I" }) },
    { weapon: "lora", perAircraft: n(1, W("LORA_(missile)"), { ...EST, note: "Air LORA, one under the centre line" }) },
  ],
  "f-16": [
    { weapon: "gbu-31", perAircraft: n(2, F16, EST) },
    // HARMs moved to the Wild Weasel F-16 (f-16cj) on 24 Dec 2026: in US service only F-16s with the HTS pod hunt radars.
    { weapon: "jassm-er", perAircraft: n(2, F16, EST) },
    { weapon: "rampage", perAircraft: n(2, W("Rampage_(missile)"), EST) },
    { weapon: "mald", perAircraft: n(4, MALD_LOAD, { date: "2026-12-24", note: "Four decoys under the wings (USAF, 2012)" }) },
  ],
  "f-16cj": [
    { weapon: "agm-88", perAircraft: n(2, WEASEL, { date: "2026-12-24", note: "Two HARMs, as photographed on Wild Weasels flying over Iran in Mar 2026. In the game they stay on board whatever else it carries, to fire at radars that switch on" }) },
    { weapon: "gbu-39", perAircraft: n(4, LOAD_JUL, { date: "2026-12-24", note: "One rack of four, as photographed on an F-16CM in Jul 2026 (with the HTS and Litening pods)" }) },
    { weapon: "gbu-38", perAircraft: n(2, WEASEL, { ...EST, date: "2026-12-24", note: "Two 500 lb bombs beside the HARMs; mixed HARM and bomb loads were seen later in the war" }) },
    { weapon: "gbu-31", perAircraft: n(2, F16, EST) },
    { weapon: "jassm-er", perAircraft: n(2, JASSM_APR, { ...EST, date: "2026-12-24", note: "US F-16s flew with JASSMs over Iran in Apr 2026" }) },
  ],
  "fa-18ef": [
    { weapon: "gbu-31", perAircraft: n(4, SH, EST) },
    { weapon: "jassm-er", perAircraft: n(2, SH, EST) },
    { weapon: "agm-88", perAircraft: n(2, SH, EST) },
  ],
  "fa-18cd": [
    { weapon: "gbu-31", perAircraft: n(2, W("McDonnell_Douglas_F/A-18_Hornet"), EST) },
  ],
  "ea-18g": [
    { weapon: "agm-88", perAircraft: n(2, W("Boeing_EA-18G_Growler"), { note: "two HARMs with jamming pods" }) },
  ],
  "b-2a": [
    { weapon: "gbu-57", perAircraft: n(2, W("GBU-57A/B_MOP"), { note: "two per B-2, as used against Fordow in June 2025" }) },
    { weapon: "gbu-31", perAircraft: n(16, W("Northrop_B-2_Spirit"), { note: "sixteen 2,000 lb JDAMs on rotary launchers" }) },
  ],
  "b-52h": [
    { weapon: "jassm-er", perAircraft: n(20, W("AGM-158_JASSM"), { ...EST, note: "12 under the wings and 8 inside" }) },
    { weapon: "mald", perAircraft: n(16, MALD_LOAD, { date: "2026-12-24", note: "Sixteen decoys (USAF, 2012)" }) },
  ],
  "b-1b": [
    { weapon: "jassm-er", perAircraft: n(24, W("AGM-158_JASSM"), { note: "24 in the three internal bays" }) },
    { weapon: "gbu-31", perAircraft: n(24, W("Rockwell_B-1_Lancer")) },
  ],
  "p-8a": [
    { weapon: "harpoon", perAircraft: n(4, P8_LOAD, { date: "2026-12-25", note: "Four under the wings. Its torpedoes and depth charges are for submarines, which are not in the game yet" }) },
  ],
  rafale: [
    { weapon: "storm-shadow", perAircraft: n(2, W("Dassault_Rafale"), EST) },
  ],
  typhoon: [
    { weapon: "storm-shadow", perAircraft: n(2, W("Eurofighter_Typhoon"), EST) },
  ],
  "tornado-ids": [
    { weapon: "storm-shadow", perAircraft: n(2, W("Panavia_Tornado"), { note: "Saudi and British Tornados carried two" }) },
  ],
};

export function loadsFor(aircraft: string): readonly Load[] {
  return LOADOUTS[aircraft] ?? [];
}

/** Weapons that aircraft carry (bombs and air-launched missiles). These are stored at bases and flown between them by cargo planes. */
export const AIR_WEAPONS: ReadonlySet<string> = new Set(Object.values(LOADOUTS).flatMap((ls) => ls.map((l) => l.weapon)));
export const isAirWeapon = (id: string): boolean => AIR_WEAPONS.has(id);
