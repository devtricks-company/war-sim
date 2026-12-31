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
/** Typical loads of the aircraft around the Taiwan Strait: what photos show and what the hardpoints allow. */
const TW = { estimate: true, date: "2026-12-25", note: "typical load, a game estimate" } as const;
/** An F-16 carries four MALD decoys, a B-52 sixteen (USAF, 23 Mar 2012). */
const MALD_LOAD = "https://www.barksdale.af.mil/News/Display/Article/320902/b-52-beefs-up-capabilities/";
/** Wild Weasel loads seen in the 2026 Iran war. */
const WEASEL = "https://armyrecognition.com/news/aerospace-news/2026/u-s-central-command-highlights-the-role-of-f-16-wild-weasels-in-suppressing-iranian-air-defenses";
const LOAD_JUL = "https://www.armyrecognition.com/news/aerospace-news/2026/u-s-air-force-f-16cm-vipers-unusual-loadout-reveals-its-multi-mission-role-across-the-middle-east";
const JASSM_APR = "https://theaviationist.com/2026/04/06/usaf-f-16s-flying-agm-158-jassm-iran/";
/** The P-8A carries four Harpoons on its four stations under the wings (3 May 2026). */
const P8_LOAD = "https://theaviationist.com/2026/05/03/ioc-for-p-8a-poseidon-i3b2/";

/** Loads of the war around the Baltic (read 25 Dec 2026). */
const BALT = { date: "2026-12-25" } as const;
const BALT_EST = { estimate: true, date: "2026-12-25" } as const;

/** Loads of the war between Russia and Ukraine (read 26 Dec 2026). */
const UKR_EST = { estimate: true, date: "2026-12-26" } as const;
const RUSTY = "https://www.navalnews.com/naval-news/2026/07/inside-ukraines-long-range-strike-campaign-with-the-agm-188a-rusty-dagger/";

/** Loads of Venezuela's fighters (read 26 Dec 2026). */
const CARIB_EST = { estimate: true, date: "2026-12-26", note: "typical load, a game estimate" } as const;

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
    { weapon: "jassm", perAircraft: n(2, W("AGM-158_JASSM"), { ...BALT_EST, note: "Polish F-16s" }) },
    { weapon: "eram", perAircraft: n(2, W("AGM-188_Rusty_Dagger"), { ...UKR_EST, note: "Ukrainian F-16s; two under the wings beside fuel tanks" }) },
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
    { weapon: "lrasm", perAircraft: n(2, W("AGM-158C_LRASM"), TW) },
  ],
  "fa-18cd": [
    { weapon: "gbu-31", perAircraft: n(2, W("McDonnell_Douglas_F/A-18_Hornet"), EST) },
    { weapon: "jassm", perAircraft: n(2, W("Finnish_Air_Force"), { ...BALT_EST, note: "Finnish Hornets" }) },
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
    { weapon: "lrasm", perAircraft: n(24, W("AGM-158C_LRASM"), { ...TW, note: "24 in the three internal bays, like the JASSM-ER of the same size" }) },
  ],
  "p-8a": [
    { weapon: "harpoon", perAircraft: n(4, P8_LOAD, { date: "2026-12-25", note: "Four under the wings. Its torpedoes against submarines hang inside, in a bay of their own (asw.ts)" }) },
  ],
  "p-1": [
    { weapon: "harpoon", perAircraft: n(4, W("Kawasaki_P-1"), { estimate: true, date: "2026-12-26", note: "Four under the wings, as on the P-8A; it can also carry Japan's own missiles" }) },
  ],
  "p-3c": [
    { weapon: "harpoon", perAircraft: n(4, W("Lockheed_P-3_Orion"), { estimate: true, date: "2026-12-26", note: "Four under the wings, as on the P-8A" }) },
  ],
  rafale: [
    { weapon: "storm-shadow", perAircraft: n(2, W("Dassault_Rafale"), EST) },
    { weapon: "hammer", perAircraft: n(6, W("AASM_Hammer"), { ...EST, date: "2026-12-25", note: "two racks of three" }) },
  ],
  typhoon: [
    { weapon: "storm-shadow", perAircraft: n(2, W("Eurofighter_Typhoon"), EST) },
    { weapon: "gbu-38", perAircraft: n(4, W("Eurofighter_Typhoon"), { ...BALT_EST, note: "German Eurofighters carry the GBU-54 and other laser and GPS bombs, no cruise missile" }) },
  ],
  // The war around the Taiwan Strait (step 12), read 25 Dec 2026.
  "j-16": [
    { weapon: "kd-88", perAircraft: n(2, W("Shenyang_J-16"), TW) },
    { weapon: "yj-83k", perAircraft: n(2, W("YJ-83"), TW) },
    { weapon: "yj-91", perAircraft: n(2, W("YJ-91"), TW) },
    { weapon: "ls-6", perAircraft: n(4, W("Shenyang_J-16"), TW) },
  ],
  "j-16d": [
    { weapon: "yj-91", perAircraft: n(2, W("Shenyang_J-16"), { ...TW, note: "two beside the jamming pods, like the EA-18G" }) },
  ],
  "j-10c": [
    { weapon: "ls-6", perAircraft: n(2, W("Chengdu_J-10"), TW) },
  ],
  "j-15": [
    { weapon: "yj-83k", perAircraft: n(2, W("Shenyang_J-15"), TW) },
    { weapon: "ls-6", perAircraft: n(2, W("Shenyang_J-15"), TW) },
  ],
  "su-30mkk": [
    { weapon: "kd-88", perAircraft: n(2, W("Sukhoi_Su-30MKK"), { ...TW, note: "its own missile is the Russian Kh-59, of about the same reach; the game counts it as the KD-88" }) },
    { weapon: "ls-6", perAircraft: n(4, W("Sukhoi_Su-30MKK"), { ...TW, note: "its own guided bombs are Russian; the game counts them as the LS-6" }) },
  ],
  "jh-7a": [
    { weapon: "kd-88", perAircraft: n(2, W("Xi'an_JH-7"), TW) },
    { weapon: "yj-83k", perAircraft: n(4, W("Xi'an_JH-7"), TW) },
    { weapon: "yj-91", perAircraft: n(2, W("Xi'an_JH-7"), TW) },
    { weapon: "ls-6", perAircraft: n(2, W("Xi'an_JH-7"), TW) },
  ],
  "h-6k": [
    { weapon: "cj-20", perAircraft: n(6, W("Xi'an_H-6"), { date: "2026-12-25", note: "six under the wings" }) },
    { weapon: "yj-12", perAircraft: n(6, W("Xi'an_H-6"), { date: "2026-12-25", note: "up to six" }) },
  ],
  "f-16v": [
    { weapon: "harpoon", perAircraft: n(2, F16, TW) },
    { weapon: "agm-88", perAircraft: n(2, F16, TW) },
    { weapon: "gbu-31", perAircraft: n(2, F16, TW) },
  ],
  "f-ck-1": [
    { weapon: "wan-chien", perAircraft: n(2, W("AIDC_F-CK-1_Ching-kuo"), { date: "2026-12-25" }) },
  ],
  "f-2a": [
    { weapon: "asm-3a", perAircraft: n(2, W("ASM-3"), { ...TW, note: "it carries up to four of the older, lighter ASM-2" }) },
    { weapon: "gbu-38", perAircraft: n(4, W("Mitsubishi_F-2"), TW) },
  ],
  "fa-50ph": [
    { weapon: "gbu-38", perAircraft: n(2, W("KAI_T-50_Golden_Eagle"), TW) },
  ],
  "tornado-ids": [
    { weapon: "storm-shadow", perAircraft: n(2, W("Panavia_Tornado"), { note: "Saudi and British Tornados carried two" }) },
    { weapon: "taurus", perAircraft: n(2, W("Taurus_KEPD_350"), { ...BALT_EST, note: "German Tornados" }) },
  ],
  "tornado-ecr": [
    { weapon: "agm-88", perAircraft: n(2, "https://www.key.aero/article/germanys-tornado-wild-weasels", { ...BALT_EST, note: "Two HARMs with fuel tanks; up to four" }) },
  ],
  gripen: [
    { weapon: "gbu-39", perAircraft: n(4, W("Saab_JAS_39_Gripen"), { ...BALT_EST, note: "One rack of four; up to two racks" }) },
    { weapon: "rbs-15", perAircraft: n(2, W("RBS_15"), BALT_EST) },
  ],
  "fa-50": [
    { weapon: "gbu-38", perAircraft: n(2, W("KAI_T-50_Golden_Eagle"), BALT_EST) },
  ],
  "su-34": [
    { weapon: "kh-59", perAircraft: n(2, W("Sukhoi_Su-34"), BALT_EST) },
    { weapon: "umpk", perAircraft: n(4, W("UMPK_(bomb_kit)"), { ...BALT_EST, note: "Seen with four glide bombs over Ukraine" }) },
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), BALT_EST) },
  ],
  "su-35s": [
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), BALT_EST) },
    { weapon: "kh-59", perAircraft: n(2, W("Kh-59"), BALT_EST) },
  ],
  "su-30sm": [
    { weapon: "kh-59", perAircraft: n(2, W("Kh-59"), BALT_EST) },
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), BALT_EST) },
  ],
  "su-30mk2": [
    { weapon: "kh-31a", perAircraft: n(2, W("Kh-31"), CARIB_EST) },
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), CARIB_EST) },
    { weapon: "kh-29t", perAircraft: n(2, W("Kh-29"), CARIB_EST) },
  ],
  "su-24mk": [
    { weapon: "kh-59", perAircraft: n(2, W("Sukhoi_Su-24"), { ...BALT_EST, note: "Russian Su-24M" }) },
    { weapon: "umpk", perAircraft: n(2, W("UMPK_(bomb_kit)"), BALT_EST) },
    { weapon: "storm-shadow", perAircraft: n(2, W("Storm_Shadow"), { ...UKR_EST, note: "Ukrainian Su-24M, changed to carry one under each wing" }) },
  ],
  // The war between Russia and Ukraine (step 12, read 26 Dec 2026).
  "mig-29": [
    { weapon: "eram", perAircraft: n(2, RUSTY, { ...UKR_EST, note: "Ukrainian MiG-29s" }) },
    { weapon: "agm-88", perAircraft: n(2, W("AGM-88_HARM"), { ...UKR_EST, note: "Ukrainian MiG-29s have fired them since August 2022" }) },
  ],
  "su-27": [
    { weapon: "eram", perAircraft: n(2, RUSTY, { ...UKR_EST, note: "Ukrainian Su-27s" }) },
    { weapon: "agm-88", perAircraft: n(2, W("AGM-88_HARM"), { ...UKR_EST, note: "Ukrainian Su-27s" }) },
  ],
  "mirage-2000-5": [
    { weapon: "storm-shadow", perAircraft: n(1, W("Dassault_Mirage_2000"), { ...UKR_EST, note: "Changed in France to carry the SCALP and the Hammer; one under the centre line" }) },
    { weapon: "hammer", perAircraft: n(2, W("AASM_Hammer"), UKR_EST) },
  ],
  "su-57": [
    { weapon: "kh-59", perAircraft: n(2, W("Kh-59"), { ...UKR_EST, note: "Kh-69, made for its weapon bays; the game counts it with the Kh-59" }) },
  ],
  "tu-160": [
    { weapon: "kh-101", perAircraft: n(12, W("Tupolev_Tu-160"), { date: "2026-12-26", note: "twelve in two bays" }) },
  ],
  "mig-31k": [
    { weapon: "kinzhal", perAircraft: n(1, W("Kh-47M2_Kinzhal"), { ...BALT, note: "one under the body" }) },
  ],
  "tu-22m3": [
    { weapon: "kh-32", perAircraft: n(1, W("Tupolev_Tu-22M"), { ...BALT_EST, note: "up to three; usually one or two on a long flight" }) },
  ],
  "tu-95ms": [
    { weapon: "kh-101", perAircraft: n(8, W("Tupolev_Tu-95"), { ...BALT, note: "eight under the wings" }) },
  ],
  // India and Pakistan (step 12, read 25 Dec 2026).
  "su-30mki": [
    { weapon: "brahmos-a", perAircraft: n(1, W("BrahMos"), { date: "2026-12-25", note: "one under the centre line; about 50 aircraft are to be changed for it" }) },
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), { ...EST, date: "2026-12-25" }) },
    { weapon: "spice-2000", perAircraft: n(2, W("Spice_(bomb)"), { ...EST, date: "2026-12-25" }) },
  ],
  "mirage-2000": [
    { weapon: "spice-2000", perAircraft: n(1, W("Dassault_Mirage_2000"), { ...EST, date: "2026-12-25", note: "one under the centre line, as over Balakot in 2019" }) },
  ],
  jaguar: [
    { weapon: "rampage", perAircraft: n(2, W("Rampage_(missile)"), { ...EST, date: "2026-12-25" }) },
  ],
  "mig-29upg": [
    { weapon: "rampage", perAircraft: n(1, W("Rampage_(missile)"), { ...EST, date: "2026-12-25" }) },
  ],
  "mig-29k": [
    { weapon: "rampage", perAircraft: n(1, W("Rampage_(missile)"), { ...EST, date: "2026-12-25" }) },
    { weapon: "kh-31p", perAircraft: n(2, W("Kh-31"), { ...EST, date: "2026-12-25" }) },
  ],
  tejas: [
    { weapon: "hammer", perAircraft: n(2, W("HAL_Tejas"), { ...EST, date: "2026-12-25" }) },
  ],
  "jf-17": [
    { weapon: "cm-400akg", perAircraft: n(2, W("CM-400AKG"), { ...EST, date: "2026-12-25", note: "two under the wings" }) },
    { weapon: "rek", perAircraft: n(2, "https://quwa.org/daily-news/pakistan-integrates-jf-17-stand-off-range-weapon-gids-rek/", { ...EST, date: "2026-12-25" }) },
    { weapon: "mar-1", perAircraft: n(2, W("MAR-1"), { ...EST, date: "2026-12-25" }) },
  ],
  "mirage-iii": [
    { weapon: "h-4", perAircraft: n(1, W("H-4_SOW"), { ...EST, date: "2026-12-25", note: "one, with the data link pod" }) },
    { weapon: "mar-1", perAircraft: n(2, W("MAR-1"), { ...EST, date: "2026-12-25" }) },
  ],
};

export function loadsFor(aircraft: string): readonly Load[] {
  return LOADOUTS[aircraft] ?? [];
}

/** Weapons that aircraft carry (bombs and air-launched missiles). These are stored at bases and flown between them by cargo planes. */
export const AIR_WEAPONS: ReadonlySet<string> = new Set(Object.values(LOADOUTS).flatMap((ls) => ls.map((l) => l.weapon)));
export const isAirWeapon = (id: string): boolean => AIR_WEAPONS.has(id);
