import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { CSIS, NE, OA, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * Iran on 20 Dec 2026, ten months into the war and under a US naval blockade. Until 18 Dec 2026
 * this file described 27 Feb 2026, the eve of the war.
 * Before the war JINSA gave about 2,000 medium-range and 6,000-8,000 short-range missiles and
 * about 400 launchers. Now: US intelligence estimates 1,500-2,500 missiles left (WSJ, Nov 2026);
 * Israeli officials say more than 1,500-1,700 that can reach Israel; the US and Israel claim 190+
 * launchers destroyed. The split between types and bases is our estimate and marked as one.
 * Aircraft: the pre-war inventory less the losses documented by a public tracker (to 4 Dec 2026);
 * more were likely destroyed on the ground without being counted.
 */
const IRIAF = W("Islamic_Republic_of_Iran_Air_Force");
const WAR = W("2026_Iran_war");
const BMP = W("Ballistic_missile_program_of_Iran");
const DEC = "2026-12-20";
const SPLIT = "Game estimate: the reported total left in Nov 2026 split by type, in the same shares as before the war";
const LEFT = "https://www.israelhayom.com/2026/11/15/iran-rebuilds-missile-arsenal-intelligence-estimates-up-to-2500-missiles";
const ALMA = "https://israel-alma.org/irans-missile-arsenal-erosion-rebuilding-renewed-erosion-and-a-further-attempt-to-rebuild/";
const LOSSES = "https://www.globalmilitary.net/conflicts/iran-2026/";
const TOMCATS = "https://www.npr.org/2026/03/24/nx-s1-5752380/f14-tomcats-iran-us-israel-airstrikes-top-gun";
const LAUNCH = "Game estimate: about 400 launchers before the war; 190+ claimed destroyed, some rebuilt; this group's share";
const TEE = "https://www.irishtimes.com/world/middle-east/2026/04/15/iran-used-chinese-spy-satellite-to-target-us-bases/";
const SUBS_DAY = "2026-12-26";
const GHADIR = "https://aerocorner.com/blog/how-many-submarines-does-iran-have/";
const GHADIRS = "Game estimate: the US says that none of Iran's submarines are left, but about ten small ones were never accounted for; at least five may still work. Its larger submarines are lost";
const BOATS_DAY = "2026-12-25";
const IRGCN = W("Islamic_Revolutionary_Guard_Corps_Navy");
const BOATS_LEFT = "https://aerocorner.com/blog/iranian-navy/";
const BOATS_HALF = "https://www.israelhayom.com/2026/04/23/irans-shadow-fleet-survives-us-strikes-still-threatens-hormuz/";
const MISSILE_BOATS = "Game estimate: 31 missile boats before the war (IISS: 25 Peykaap II, 6 Zolfaghar). The US says about half of the fast attack boats were destroyed, the Wall Street Journal that more than 60% were left in April 2026. This port's share is a game value";
const SPEEDBOATS = "Game estimate: 3,000 to 5,000 small boats before the war (IISS), most of them unarmed or lightly armed. Nobody has published how many armed ones are left, or where: this port's share is a game value";
const BEAT = "Game estimate: long-range air defence was a main target of the 2026 strikes";

export const IRN: CountryForces = {
  id: "IRN",
  mapId: "364",
  name: "Iran",
  forces: "Armed forces of the Islamic Republic of Iran (Army, Air Force, IRGC Aerospace Force, IRGC Navy)",
  asOf: TODAY,
  summary:
    "Battered after ten months of war and blockaded at sea, but still the largest missile and drone " +
    "force in the Middle East: perhaps 1,200-1,900 medium-range missiles that can reach Israel, thousands of " +
    "short-range ones and about half its launchers are left, and it keeps building more. Its air force is old and smaller, its long-range air defence " +
    "and navy were hit hard, and it answers the blockade with attacks on ships and Persian Gulf bases.",
  bases: [
    { id: "mehrabad", name: "Mehrabad (Tehran)", lat: 35.689, lon: 51.314, kind: "air", source: OA("OIII") },
    { id: "tabriz", name: "Tabriz 2nd Tactical Air Base", lat: 38.134, lon: 46.235, kind: "air", source: OA("OITT") },
    { id: "isfahan", name: "Isfahan 8th Tactical Air Base", lat: 32.755, lon: 51.884, kind: "air", source: OA("OIFM") },
    { id: "shiraz", name: "Shiraz 7th Tactical Air Base", lat: 29.539, lon: 52.59, kind: "air", source: OA("OISS") },
    { id: "bushehr", name: "Bushehr 6th Tactical Air Base", lat: 28.945, lon: 50.835, kind: "air", source: OA("OIBB") },
    { id: "bandar-abbas", name: "Bandar Abbas 9th Tactical Air Base and naval HQ", lat: 27.218, lon: 56.378, kind: "naval", source: OA("OIKB") },
    { id: "hamadan", name: "Nojeh (Hamadan) 3rd Tactical Air Base", lat: 35.212, lon: 48.653, kind: "air", source: OA("OIHS") },
    { id: "dezful", name: "Vahdati (Dezful) 4th Tactical Air Base", lat: 32.434, lon: 48.398, kind: "air", source: OA("OIAD") },
    { id: "chabahar", name: "Chabahar Konarak 10th Tactical Air Base", lat: 25.443, lon: 60.382, kind: "air", source: OA("OIZC") },
    { id: "kermanshah", name: "Kermanshah missile base", lat: 34.346, lon: 47.158, kind: "missile", source: OA("OICC"), note: "Position of the airport; the IRGC missile base is close by." },
    { id: "khorramabad", name: "Khorramabad missile base", lat: 33.48, lon: 48.35, kind: "missile", source: NE, note: "Approximate: city position." },
    { id: "tabriz-missile", name: "Tabriz missile base", lat: 38.08, lon: 46.3, kind: "missile", source: NE, note: "Approximate: city position." },
    { id: "shiraz-missile", name: "Shiraz missile base", lat: 29.6, lon: 52.5, kind: "missile", source: NE, note: "Approximate: city position." },
    { id: "semnan", name: "Semnan space and missile centre", lat: 35.555, lon: 53.374, kind: "missile", source: NE, note: "Approximate." },
    { id: "shahrud", name: "Shahrud missile and space site", lat: 36.423, lon: 54.963, kind: "missile", source: NE, note: "Approximate." },
    { id: "parchin", name: "Parchin military complex", lat: 35.527, lon: 51.778, kind: "army", source: W("Parchin") },
    { id: "natanz", name: "Natanz enrichment plant", lat: 33.725, lon: 51.725, kind: "nuclear", source: W("Natanz_Nuclear_Facility") },
    { id: "fordow", name: "Fordow enrichment plant", lat: 34.885, lon: 50.995, kind: "nuclear", source: W("Fordow_Fuel_Enrichment_Plant"), note: "About 30 km north of Qom; approximate. Bombed by the US in June 2025." },
    { id: "tehran-ad", name: "Tehran air defence belt", lat: 35.7, lon: 51.42, kind: "air-defence", source: NE, note: "Game position for batteries around the capital." },
    { id: "ad-hq", name: "Khatam al-Anbiya air defence HQ (Tehran)", lat: 35.76, lon: 51.47, kind: "command", source: "https://www.washingtoninstitute.org/pdf/view/3108/en", note: "Where it is has not been published: a game position in Tehran. Runs Iran's air defence network." },
    // Bases of the Revolutionary Guard Navy's fast boats (Jay asked, 25 Dec 2026).
    { id: "jask", name: "Jask naval base", lat: 25.65, lon: 57.772, kind: "naval", source: "https://www.globalsecurity.org/military/world/iran/irgcn.htm", note: "Port of Jask, on the Gulf of Oman. Vessels here were bombed on 2 Mar 2026." },
    { id: "bushehr-naval", name: "Bushehr naval base", lat: 28.879, lon: 50.838, kind: "naval", source: "https://www.globalmilitary.net/naval_bases/bushehr-naval-base/", note: "Headquarters of the Guard Navy's 2nd region. Storage halls and boats here were hit in March 2026. The source gives a point in the city; this is the harbour nearest to it, 4 km away, so the position is approximate." },
    { id: "bandar-lengeh", name: "Bandar Lengeh naval base", lat: 26.548, lon: 54.885, kind: "naval", source: "https://israel-alma.org/irgc-naval-installations-targeted/", note: "Headquarters of the Guard Navy's 5th region, for the islands near the Strait of Hormuz. Position of the port, approximate." },
    // Submarines at sea (step 14).
    { id: "ghadir-hormuz", name: "Midget submarine in the Strait of Hormuz", lat: 26.42, lon: 56.62, kind: "naval", atSea: true, source: GHADIR, note: "Game position: where submarines are is secret." },
    { id: "ghadir-jask", name: "Midget submarine off Jask", lat: 25.35, lon: 57.75, kind: "naval", atSea: true, source: GHADIR, note: "Game position: where submarines are is secret." },
    { id: "kharg", name: "Kharg Island oil terminal", lat: 29.245, lon: 50.31, kind: "oil", source: W("Kharg_Island") },
  ],
  units: [
    { id: "f14", name: "F-14A squadrons", equipment: "f-14a", base: "isfahan", count: r(2, 8, TOMCATS, { estimate: true, date: "2026-12-24", note: "about 10 flyable before the war (Tom Cooper, NPR); 2 to 8 destroyed at Isfahan in March 2026, but some of the 8 seen were decoys. Nobody has a confirmed count" }) },
    { id: "mig29", name: "MiG-29 squadrons", equipment: "mig-29", base: "mehrabad", count: r(16, 24, IRIAF, { estimate: true, date: DEC, note: `${WAF}: 24 before the war; Mehrabad was struck, losses not documented` }) },
    { id: "f4-bushehr", name: "F-4D/E squadrons, Bushehr", equipment: "f-4e", base: "bushehr", count: n(21, IRIAF, { estimate: true, note: "63 F-4 in total (WAF), shared between Bushehr, Bandar Abbas and Hamadan" }) },
    { id: "f4-bandar", name: "F-4 squadron, Bandar Abbas", equipment: "f-4e", base: "bandar-abbas", count: n(20, IRIAF, { estimate: true, date: DEC, note: "share of 63 before the war; 1 documented loss" }) },
    { id: "f4-hamadan", name: "F-4 squadrons, Hamadan", equipment: "f-4e", base: "hamadan", count: n(21, IRIAF, { estimate: true, note: "share of 63" }) },
    { id: "su24", name: "Su-24MK squadrons", equipment: "su-24mk", base: "shiraz", count: n(18, LOSSES, { date: DEC, note: `${WAF}: 21 before the war; 3 documented losses` }) },
    { id: "su25", name: "IRGC Su-25 squadron", equipment: "su-25", base: "kermanshah", count: r(7, 10, IRIAF, { estimate: true }) },
    // Missiles: launchers, by brigade. JINSA: about 400 launchers in total.
    { id: "srbm-west", name: "IRGC short-range missile brigades, west", equipment: "fateh-110", base: "kermanshah", count: r(45, 75, WAR, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "srbm-south", name: "IRGC short-range missile brigades, south", equipment: "zolfaghar", base: "shiraz-missile", count: r(35, 60, WAR, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "mrbm-west", name: "IRGC medium-range missile brigades, Khorramabad", equipment: "ghadr", base: "khorramabad", count: r(20, 40, WAR, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "mrbm-north", name: "IRGC medium-range missile brigades, Tabriz", equipment: "emad", base: "tabriz-missile", count: r(15, 30, WAR, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "mrbm-solid", name: "Solid-fuel medium-range brigades", equipment: "kheibar-shekan", base: "kermanshah", count: r(10, 25, WAR, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "sejjil", name: "Sejjil brigade", equipment: "sejjil", base: "semnan", count: r(3, 10, BMP, { estimate: true, date: DEC, note: LAUNCH }) },
    { id: "cruise", name: "Cruise missile batteries", equipment: "paveh", base: "khorramabad", count: r(8, 20, CSIS("paveh"), { estimate: true, date: DEC, note: "launchers" }) },
    { id: "drones", name: "IRGC one-way drone units", equipment: "shahed-136", base: "shiraz-missile", count: r(25, 60, WAR, { estimate: true, date: DEC, note: "launch racks of 5; drones are cheap and quick to replace" }) },
    { id: "mohajer", name: "Mohajer-6 reconnaissance drones", equipment: "mohajer-6", base: "bandar-abbas", count: r(20, 40, W("Qods_Mohajer-6"), { estimate: true }) },
    { id: "shahed129", name: "Shahed-129 armed drones", equipment: "shahed-129", base: "kermanshah", count: r(10, 25, W("Shahed_129"), { estimate: true }) },
    // Air defence
    { id: "bavar", name: "Bavar-373 batteries", equipment: "bavar-373", base: "tehran-ad", count: r(0, 3, W("Bavar-373"), { estimate: true, date: DEC, note: BEAT }) },
    { id: "s300", name: "S-300PMU2 batteries", equipment: "s-300pmu2", base: "isfahan", count: r(0, 1, W("S-300_missile_system"), { estimate: true, date: DEC, note: `4 delivered in 2016; most disabled in Oct 2024. ${BEAT}` }) },
    { id: "khordad", name: "3rd Khordad batteries", equipment: "khordad-3", base: "bushehr", count: r(3, 8, W("3rd_Khordad"), { estimate: true, date: DEC, note: BEAT }) },
    { id: "tor", name: "Tor-M1 batteries", equipment: "tor-m1", base: "natanz", count: r(15, 25, W("Tor_missile_system"), { estimate: true, date: DEC, note: "IISS 2025: 29 launchers before the war; some lost in the strikes" }) },
    // Navy
    { id: "moudge", name: "Moudge-class frigates", equipment: "moudge", base: "bandar-abbas", count: r(0, 2, LOSSES, { estimate: true, date: DEC, note: "Sabalan, Jamaran and others are listed as lost in 2026; the US and Israel claim 155 Iranian vessels destroyed or damaged" }) },
    { id: "noor-ships", name: "IRGC Navy anti-ship missile batteries", equipment: "noor", base: "bandar-abbas", count: r(10, 30, W("Noor_(missile)"), { estimate: true, date: DEC, note: "coastal launchers and fast boats; still attacking ships in the Strait of Hormuz" }) },
    // Fast attack boats: each unit is a flotilla (Jay asked, 25 Dec 2026).
    { id: "boats-abbas", name: "Missile boat flotilla, Bandar Abbas", equipment: "peykaap", base: "bandar-abbas", count: r(4, 8, BOATS_HALF, { estimate: true, date: BOATS_DAY, note: MISSILE_BOATS }) },
    { id: "boats-jask", name: "Missile boat flotilla, Jask", equipment: "peykaap", base: "jask", count: r(4, 8, BOATS_LEFT, { estimate: true, date: BOATS_DAY, note: MISSILE_BOATS }) },
    { id: "boats-bushehr", name: "Missile boat flotilla, Bushehr", equipment: "peykaap", base: "bushehr-naval", count: r(2, 6, "https://jamestown.org/assessing-the-state-of-irans-naval-infrastructure-and-tactics/", { estimate: true, date: BOATS_DAY, note: `${MISSILE_BOATS}. Boats at Bushehr were hit in March 2026` }) },
    { id: "speed-abbas", name: "Speedboat swarm, Bandar Abbas", equipment: "seraj", base: "bandar-abbas", count: r(15, 45, IRGCN, { estimate: true, date: BOATS_DAY, note: SPEEDBOATS }) },
    { id: "speed-jask", name: "Speedboat swarm, Jask", equipment: "seraj", base: "jask", count: r(10, 30, IRGCN, { estimate: true, date: BOATS_DAY, note: SPEEDBOATS }) },
    { id: "speed-lengeh", name: "Speedboat swarm, Bandar Lengeh", equipment: "seraj", base: "bandar-lengeh", count: r(15, 45, IRGCN, { estimate: true, date: BOATS_DAY, note: SPEEDBOATS }) },
    // Submarines. Iran had about 23 small ones before the war; the US says none are left, Iran said in May 2026 that they were out in the strait.
    { id: "ghadir-hormuz", name: "Ghadir-class midget submarine, Strait of Hormuz", equipment: "ghadir", base: "ghadir-hormuz", count: n(1, GHADIR, { estimate: true, date: SUBS_DAY, note: GHADIRS }) },
    { id: "ghadir-jask", name: "Ghadir-class midget submarine, off Jask", equipment: "ghadir", base: "ghadir-jask", count: n(1, GHADIR, { estimate: true, date: SUBS_DAY, note: GHADIRS }) },
    { id: "ghadir-abbas", name: "Ghadir-class midget submarines, Bandar Abbas", equipment: "ghadir", base: "bandar-abbas", count: r(1, 5, GHADIR, { estimate: true, date: SUBS_DAY, note: GHADIRS }) },
    { id: "satellite", name: "Noor-3 reconnaissance satellite", equipment: "noor-3", base: "semnan", count: n(1, W("Noor_(satellite)")) },
    // Added with ISR (Jay asked, 25 Dec 2026).
    { id: "tee-01b", name: "TEE-01B satellite (bought from China)", equipment: "tee-01b", base: "semnan", count: n(1, TEE, { estimate: true, date: "2026-12-25", note: "Used in March 2026 to photograph US bases before and after strikes. It is run through ground stations of a Chinese company; whether Iran can still use it is not published" }) },
  ],
  stocks: [
    { equipment: "fateh-110", count: r(2100, 2800, WAR, { estimate: true, date: DEC, note: "Game estimate: about 70% of the 3,000-4,000 before the war; short-range numbers are not public" }) },
    { equipment: "zolfaghar", count: r(1050, 1400, WAR, { estimate: true, date: DEC, note: "Game estimate: about 70% of the stock before the war" }) },
    { equipment: "dezful", count: r(210, 350, WAR, { estimate: true, date: DEC, note: "Game estimate: about 70% of the stock before the war" }) },
    { equipment: "qiam-1", count: r(840, 1050, WAR, { estimate: true, date: DEC, note: "Game estimate: about 70% of the stock before the war" }) },
    { equipment: "ghadr", count: r(500, 700, LEFT, { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "emad", count: r(340, 510, LEFT, { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "shahab-3", count: r(85, 170, LEFT, { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "kheibar-shekan", count: r(170, 340, LEFT, { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "sejjil", count: r(40, 85, LEFT, { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "fattah-1", count: r(15, 50, CSIS("fattah-1"), { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "khorramshahr", count: r(15, 40, CSIS("khorramshahr"), { estimate: true, date: DEC, note: SPLIT }) },
    { equipment: "paveh", count: r(80, 250, CSIS("paveh"), { estimate: true, date: DEC }) },
    { equipment: "hoveyzeh", count: r(80, 250, CSIS("hoveyzeh"), { estimate: true, date: DEC }) },
    { equipment: "noor", count: r(200, 500, W("Noor_(missile)"), { estimate: true, date: DEC }) },
    { equipment: "nasr-1", count: r(60, 200, "https://en.wikipedia.org/wiki/Nasr-1", { estimate: true, date: BOATS_DAY, note: "Game estimate: a few full loads for the missile boats that are left. Stocks are not published" }) },
    { equipment: "rocket-107", count: r(2000, 6000, W("Type_63_multiple_rocket_launcher"), { estimate: true, date: BOATS_DAY, note: "Game estimate: cheap and made in Iran in large numbers" }) },
    { equipment: "shahed-136", count: r(2000, 8000, CSIS("shahed-136"), { estimate: true, date: DEC, note: "Iran still has large numbers and builds hundreds a month" }) },
    { equipment: "shahed-238", count: r(50, 400, W("HESA_Shahed_136"), { estimate: true, date: DEC }) },
    { equipment: "bavar-373", count: r(20, 80, W("Bavar-373"), { estimate: true, date: DEC, note: "interceptors" }) },
    { equipment: "khordad-3", count: r(50, 150, W("3rd_Khordad"), { estimate: true, date: DEC, note: "interceptors" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "fateh-110", perDay: n(0.7, MADE.iranMissiles, { estimate: true, date: SUPPLY_READ, note: "About 50 ballistic missiles a month in all, half the pre-war rate; the split by type is a game estimate" }) },
    { equipment: "zolfaghar", perDay: n(0.3, MADE.iranMissiles, { estimate: true, date: SUPPLY_READ, note: "About 50 ballistic missiles a month in all, half the pre-war rate; the split by type is a game estimate" }) },
    { equipment: "kheibar-shekan", perDay: n(0.3, MADE.iranMissiles, { estimate: true, date: SUPPLY_READ, note: "About 50 ballistic missiles a month in all, half the pre-war rate; the split by type is a game estimate" }) },
    { equipment: "emad", perDay: n(0.2, MADE.iranMissiles, { estimate: true, date: SUPPLY_READ, note: "About 50 ballistic missiles a month in all, half the pre-war rate; the split by type is a game estimate" }) },
    { equipment: "ghadr", perDay: n(0.17, MADE.iranMissiles, { estimate: true, date: SUPPLY_READ, note: "About 50 ballistic missiles a month in all, half the pre-war rate; the split by type is a game estimate" }) },
    { equipment: "shahed-136", perDay: r(10, 30, MADE.shahed, { estimate: true, date: SUPPLY_READ, note: "Game estimate: hundreds a month. No rate is published for now; capacity was put at up to 10,000 a month in March 2026" }) },
  ],
  strengths: [
    "Perhaps 1,500-2,500 medium-range missiles left (US and Israeli estimates, Nov 2026) and thousands of short-range ones, and it keeps building more.",
    "Cheap one-way drones in the thousands, which use up expensive interceptors.",
    "Medium-range missiles reach Israel and every Persian Gulf base; short-range missiles reach all Persian Gulf states from the coast.",
    "Missile bases deep in mountains and tunnels; mobile launchers are hard to find.",
    "Partners in Yemen, Iraq and Lebanon can open more fronts.",
    "Fast attack boats by the dozen, small, low and hidden in coves and tunnels: they reach ships in the Strait of Hormuz and the Gulf of Oman within hours.",
  ],
  weaknesses: [
    "Air force of 1970s-80s aircraft with little spare parts; no match for F-35s or F-22s.",
    "Long-range air defence wrecked in Oct 2024, Jun 2025 and again in the 2026 war.",
    "Large warships nearly all sunk or damaged; ports blockaded by the US Navy.",
    "Its fast boats have no air defence: helicopters sink them if they find them in time.",
    "Few satellites (one coarse camera of its own and one sharp one bought from China): Iran depends on drones and partners to find targets far away.",
    "Launchers, not missiles, limit how fast it can fire: about 400 before the war, perhaps half left.",
    "Oil export runs through Kharg Island, a single point that is easy to hit.",
  ],
  doctrine: [
    "Protects first: the leadership in Tehran, the nuclear sites (Natanz, Fordow) and the missile force.",
    "Answers an attack with large mixed salvos: drones first to load defences, then cruise and ballistic missiles together.",
    "Aims at air bases, air defence radars and oil sites of the states that host US forces.",
    "Keeps part of the missile force hidden in reserve, and asks partners to strike at the same time.",
    "Sends fast boats against warships near its coast: several groups from different ports, arriving at the same time.",
    "Keeps its fighters close to home for defence; does not seek air battles over the Persian Gulf.",
  ],
  /**
   * Decoys: Iran said in Jun 2025 that some launchers Israel hit were dummies (defence-blog.com, 15 Jun 2025).
   * Nobody publishes how many it has: the number here is a game value.
   */
  playbook: {
    posture: "answer", submarines: { answerH: 1, gapH: 12, most: 3 }, scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 4, saveBelow: 1,
    waves: { answerH: 1, gapH: 6, share: 0.2, targets: 3, dronesFirstMin: 15, reserve: 0.25 },
    boats: { answerH: 2, gapH: 12, flotillas: 4 },
    wants: { air: 3, "air-defence": 2, naval: 2, ships: 2.5, command: 1, army: 1 },
    against: { USA: 1.5, ISR: 1.4 }, guards: ["command", "nuclear", "missile"],
  },
  politics: { stays: true, support: 100, why: "Leads the coalition and fights at home." },
  network: { joins: "Iran's air defence network", aircraftLink: false, how: "The Khatam al-Anbiya air defence command links radars and batteries, but only partly: in May 2025 its command centre showed radars on separate screens, not one picture. It has no radar planes, and its 1970s fighters have no data link.", source: "https://www.armscontrolwonk.com/archive/1220441/irans-not-so-integrated-air-defenses-at-natanz/", post: { base: "IRN:ad-hq", what: "The national air defence operations centre of the Khatam al-Anbiya air defence HQ joins all radar reports into one picture for more than seven sector centres. If it is cut off, the sectors, and even single batteries, act on their own (Washington Institute, 2017). Where it is has not been published.", ifCut: "alone", source: "https://www.washingtoninstitute.org/pdf/view/3108/en", estimate: true } },
  sinceThen: [
    "From 28 Feb 2026 US and Israeli strikes hit missile bases, launchers, air defence and the navy; the US and Israel claim 190+ launchers and 155 vessels destroyed or damaged.",
    "Iran fired about 650 ballistic missiles at Israel and many more missiles and drones at Persian Gulf bases; most were intercepted.",
    "A ceasefire on 8 Jul 2026 collapsed after Iran attacked ships in the Strait of Hormuz; since then the US Navy blockades Iran's ports.",
    "Iran rebuilds its missiles from stored parts, more slowly than before the war, and keeps attacking ships and Persian Gulf bases.",
  ],
  sources: [
    { title: "Islamic Republic of Iran Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: IRIAF, date: "2026-12-16" },
    { title: "2026 Iran war (Wikipedia), JINSA and IDF missile estimates", url: WAR, date: "2026-12-16" },
    { title: "Israel Hayom, 15 Nov 2026: US intelligence estimates 1,500-2,500 missiles left", url: LEFT, date: DEC },
    { title: "Alma Center, 12 Nov 2026: Iran's missile arsenal, erosion and rebuilding", url: ALMA, date: DEC },
    { title: "Global Military, 2026 Iran war losses tracker (to 4 Dec 2026)", url: LOSSES, date: DEC },
    { title: "NPR, 24 Mar 2026: Iran's last F-14s", url: TOMCATS, date: "2026-12-24" },
    { title: "The War Zone, March 2026: F-14s destroyed at Isfahan", url: "https://www.twz.com/air/iranian-f-14-tomcats-meet-their-doom-in-israeli-airstrikes", date: "2026-12-24" },
    { title: "Aerocorner, 13 Nov 2026: what is left of Iran's navy, with the Wall Street Journal's figure for the fast boats", url: BOATS_LEFT, date: BOATS_DAY },
    { title: "Israel Hayom, 23 Apr 2026: the fast boats that survived, and how they hide", url: BOATS_HALF, date: BOATS_DAY },
    { title: "Jamestown Foundation, 12 Jun 2026: Iran's naval bases and tactics", url: "https://jamestown.org/assessing-the-state-of-irans-naval-infrastructure-and-tactics/", date: BOATS_DAY },
    { title: "Admiralty Trilogy: small boats of the Guard Navy, their weapons and speed", url: "https://admiraltytrilogy.com/scensupp/H002_OriginsHcon2021_IRGCN_Small_Boats_Briefing.pdf", date: BOATS_DAY },
    { title: "Ballistic missile program of Iran (Wikipedia)", url: BMP, date: "2026-12-16" },
    { title: "CSIS Missile Threat: Iran", url: "https://missilethreat.csis.org/country/iran/", date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/IR/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. Jay asked for fewer F-14s on 24 Dec 2026. */
  approved: "2026-12-23",
};
