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
    { weapon: "agm-88", perAircraft: n(2, F16, { note: "F-16CJ air defence suppression load" }) },
    { weapon: "jassm-er", perAircraft: n(2, F16, EST) },
    { weapon: "rampage", perAircraft: n(2, W("Rampage_(missile)"), EST) },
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
  ],
  "b-1b": [
    { weapon: "jassm-er", perAircraft: n(24, W("AGM-158_JASSM"), { note: "24 in the three internal bays" }) },
    { weapon: "gbu-31", perAircraft: n(24, W("Rockwell_B-1_Lancer")) },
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
