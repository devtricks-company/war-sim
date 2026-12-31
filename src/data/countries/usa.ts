import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W, MADE, SUPPLY_READ } from "./sources";

/**
 * United States forces as they stand on 20 Dec 2026, ten months into the 2026 Iran war, with the US
 * Navy blockading Iran's ports. Ships and carriers from the USNI News fleet tracker of 14 Dec 2026.
 * Aircraft: an OSINT count of 15 Dec 2026 gives 367 US combat aircraft around Iran (253 on land,
 * 114 on carriers); which base each squadron uses is rarely published, so the split between bases
 * is our estimate and marked as one. Until 18 Dec 2026 this file described 27 Feb 2026.
 */
const WAR = W("2026_Iran_war");
const CVW = "Typical carrier air wing";
/** Forces outside the region, added 18 Dec 2026 at Jay's request. */
const NOW = "2026-12-18";
const HOME = "Game estimate: typical aircraft at this home base; squadrons rotate and some are away";
const AMPHIB = "Game estimate: amphibious ships in home port, ready to sail after loading Marines";
const READY = "Game estimate of how long before it could sail, from its state in Dec 2026";
/** Read 20 Dec 2026, when the file moved to today. */
const DEC = "2026-12-20";
const FLEET_DEC = "https://news.usni.org/2026/12/14/usni-news-fleet-and-marine-tracker-dec-14-2026";
const CARRIERS_DEC = "https://www.twz.com/sea/navys-only-forward-deployed-carrier-uss-george-washington-returns-to-japan-after-combat-ops-against-iran";
const INSS_DEC = "https://www.inss.org.il/publication/us-forces-november-29-december-6/";
const ORBAT_DEC = "https://www.jfeed.com/middleeast/us-367-warplanes-iran-orbat-tracker";
const FORD_PIA = "https://news.usni.org/2026/07/14/carrier-uss-gerald-r-ford-starts-first-major-post-deployment-maintenance-period";
const JFK = "https://news.usni.org/2026/09/29/navy-partially-accepts-carrier-john-f-kennedy-from-hii-newport-news-shipbuilding";
const STENNIS_NOV = "https://www.19fortyfive.com/2026/11/100000-ton-nimitz-class-uss-john-c-stennis-cvn-74-was-due-back-in-august-2025-the-navy-added-14-months-the-aircraft-carrier-missed-that-too/";
const NIMITZ_EXT = "https://www.stripes.com/branches/navy/2026-03-15/uss-nimitz-service-life-extended-21073175.html";
const IWO_HOME = "https://www.stripes.com/branches/navy/2026-06-06/uss-iwo-jima-returns-10-month-deployment-21888851.html";
const F22_HOME = "https://theaviationist.com/2026/07/14/langley-f22s-return-epic-fury/";
const ROTATE = "https://www.airandspaceforces.com/more-fighters-deploy-to-middle-east-amid-readiness-concerns/";
/** The Wild Weasel F-16s (added 24 Dec 2026, Jay asked). */
const WEASEL_JUL = "https://taskandpurpose.com/news/air-force-wild-weasel-iran/";
const WEASEL_READ = "2026-12-24";
const F16_DEC = "https://www.itamilradar.com/2026/12/14/us-f-16s-head-to-the-middle-east-after-stopover-at-aviano-air-base/";
const LOSSES = "https://www.globalmilitary.net/conflicts/iran-2026/";
/** The 120 Reapers added on 31 Dec 2026 (Jay's number): with the 15 in Kuwait they make 135, the size of the Air Force's fleet in May 2026. */
const REAPERS = "2026-12-31";
const FLEET_MQ9 = "https://www.airforcetimes.com/news/pentagon-congress/2026/05/13/air-force-mq-9-fleet-drops-to-135-aircraft-after-iran-combat-losses/";
const MQ9_JORDAN = "https://defencesecurityasia.com/en/iran-destroys-mq9-reaper-drones-jordan-muwaffaq-salti-strike-us-air-force-attrition-crisis-2026/";
const MQ9_UAE = "https://www.afcent.af.mil/Units/380th-Air-Expeditionary-Wing/News/Tag/1090/mq-9-reaper";
const reapers = (count: number, src: string, note: string) =>
  n(count, src, { estimate: true, date: REAPERS, note: `Game choice: 120 more Reapers, split between five bases. The Air Force had about 135 in May 2026 and has lost more since. ${note}` });
const NAVY_DEC = "https://news.usni.org/2026/12/18/fulfill-the-demands-of-our-country";
/** Where the Tritons are: the loss of one and the size of the fleet, and the flight of another to Sicily. */
const TRITON_APR = "https://www.stripes.com/theaters/middle_east/2026-04-17/drone-persian-gulf-navy-triton-sigonella-21404402.html";
const TRITON_DEC = "https://www.itamilradar.com/2026/12/12/us-navy-mq-4c-triton-approaches-sigonella-after-transatlantic-flight-from-jacksonville/";
/** Where the P-8As are (added 25 Dec 2026, Jay asked). */
const P8_PSAB = "https://x.com/EGYOSINT/status/2065187601896947771";
const P8_DIEGO = "https://www.meforum.org/mef-reports/out-of-range-poised-to-strike-mapping-americas-force-posture-against-iran";
const P8_SIG = "https://www.dvidshub.net/image/10155067";
const P8_KADENA = "https://www.dvidshub.net/news/562418/vp-26-arrives-us-7th-fleet-routine-operations";
const P8_WINGS = "https://www.scramble.nl/military-news/us-navy-plans-to-shift-active-vp-squadrons-to-reserve";
const SUBS_READ = "2026-12-26";
const DENA = "https://news.usni.org/2026/03/04/video-u-s-attack-boat-torpedoes-iranian-frigate-off-sri-lanka";
const SSGN = "https://www.twz.com/sea/prized-ohio-class-guided-missile-submarine-uss-georgia-heading-into-retirement";
const SUBRON15 = W("Submarine_Squadron_15");
const HARPOON_NEW = "https://www.navy.mil/Press-Office/News-Stories/display-news/Article/4582449/navy-completes-final-deliveries-of-300-harpoon-missiles/";
/** The day the pages about radar and missile-warning satellites were read. */
const ISR_READ = "2026-12-25";
/** HIMARS and M270 launchers and their missiles (added 30 Dec 2026, Jay asked). */
const KUWAIT_FIRES = "https://fox11online.com/news/local/second-group-of-wisconsin-soldiers-return-home-after-middle-east-duty-mobilization-appleton-1st-battalion-army-national-guard-centcom-deployment-home-military-family-fox-valley-greenville";
const SPENT = "https://www.militarytimes.com/industry/techwatch/2026/08/04/us-used-virtually-all-long-range-precision-missiles-during-iran-war-sources-say/";
const CSIS_NOV = "https://www.csis.org/index.php/analysis/munition-inventories-update-amid-renewed-war-risk";
const ER_GMLRS = "https://news.lockheedmartin.com/2026-10-19-ER-GMLRS-Advances-Toward-Operational-Fielding-and-Expanded-Production";
const fires = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, note, date: HIMARS_READ });
/** Today's split of a reported total between bases. */
const LAND = "Game estimate: 253 US combat aircraft on land around Iran (OSINT count, 15 Dec 2026), split between bases";
const WARUSE = "Game estimate after ten months of war: stock before the war, less what was used, plus new production";
const dec = (lo: number, hi: number, src: string, note = LAND) => r(lo, hi, src, { estimate: true, note, date: DEC });
const est = (lo: number, hi: number, src: string, note = HOME) => r(lo, hi, src, { estimate: true, note, date: NOW });

export const USA: CountryForces = {
  id: "USA",
  mapId: "840",
  name: "United States",
  forces: "US Central Command (CENTCOM), forces sent to the region, and the main forces at home, in Europe and in the Pacific that can be sent",
  asOf: TODAY,
  summary:
    "Ten months into the war and blockading Iran's ports: two carrier groups and an amphibious group " +
    "in the Arabian Sea, about 250 land-based combat aircraft (mostly F-16s, F-35s and F-15Es), around " +
    "200 tankers, stealth bombers at home, and the only bunker-busting bomb able to reach Iran's deepest " +
    "sites. Its limits are tired ships and crews, carriers in repair, and interceptors used up in the war.",
  bases: [
    { id: "al-udeid", name: "Al Udeid Air Base (CENTCOM forward HQ)", lat: 25.117, lon: 51.315, kind: "air", host: "QAT", source: OA("OTBH") },
    { id: "caoc", name: "Combined Air Operations Center (Al Udeid)", lat: 25.104, lon: 51.336, kind: "command", host: "QAT", source: "https://www.jpost.com/middle-east/article-883254", note: "Inside Al Udeid Air Base: game position beside the runway. Runs the coalition's network (the regional air defence cell)." },
    { id: "al-dhafra", name: "Al Dhafra Air Base", lat: 24.248, lon: 54.548, kind: "air", host: "ARE", source: OA("OMAM") },
    { id: "prince-sultan", name: "Prince Sultan Air Base", lat: 24.063, lon: 47.581, kind: "air", host: "SAU", source: OA("OEPS") },
    { id: "muwaffaq-salti", name: "Muwaffaq Salti Air Base", lat: 31.826, lon: 36.782, kind: "air", host: "JOR", source: OA("OJMS") },
    { id: "ali-al-salem", name: "Ali Al Salem Air Base", lat: 29.347, lon: 47.52, kind: "air", host: "KWT", source: OA("OKAS") },
    { id: "arifjan", name: "Camp Arifjan", lat: 28.878, lon: 48.158, kind: "army", host: "KWT", source: W("Camp_Arifjan") },
    { id: "nsa-bahrain", name: "Naval Support Activity Bahrain (Fifth Fleet HQ)", lat: 26.21, lon: 50.61, kind: "naval", host: "BHR", source: W("Naval_Support_Activity_Bahrain") },
    { id: "al-asad", name: "Al Asad Air Base", lat: 33.786, lon: 42.441, kind: "air", host: "IRQ", source: OA("ORAA") },
    { id: "erbil", name: "Erbil Air Base", lat: 36.236, lon: 43.947, kind: "air", host: "IRQ", source: OA("ORER") },
    { id: "israel-thaad", name: "THAAD site in Israel", lat: 31.2, lon: 35.0, kind: "air-defence", host: "ISR", source: NE, note: "Approximate; the real site is not public." },
    { id: "sigonella", name: "Naval Air Station Sigonella (Triton drones)", lat: 37.402, lon: 14.922, kind: "air", host: "ITA", source: OA("LICZ") },
    { id: "akrotiri", name: "RAF Akrotiri (UK base used by US aircraft)", lat: 34.59, lon: 32.988, kind: "air", host: "CYP", source: OA("LCRA") },
    { id: "diego-garcia", name: "Diego Garcia", lat: -7.313, lon: 72.411, kind: "air", host: "IOT", source: OA("FJDG"), note: "Bomber base 3,800 km from Iran." },
    { id: "lincoln-csg", name: "USS Abraham Lincoln (Bremerton, in maintenance)", lat: 47.55, lon: -122.5, kind: "naval", atSea: true, readyInDays: 300, source: CARRIERS_DEC, note: `Moved to its new home port, Bremerton, on 12 Dec 2026 and starts a long maintenance period. ${READY}: about 10 months.` },
    { id: "ford-csg", name: "USS Gerald R. Ford (Norfolk, in maintenance)", lat: 36.9, lon: -75.75, kind: "naval", atSea: true, readyInDays: 75, source: FORD_PIA, note: `Back from an 11-month deployment in May 2026; in maintenance at Norfolk Naval Shipyard since Jul 2026 (usually 6 to 8 months). ${READY}: about 2 to 3 months.` },
    { id: "home", name: "United States (forces based at home)", lat: 38.871, lon: -77.056, kind: "command", source: NE, note: "Pentagon; holds satellites and home-based bombers." },
    // Outside the region: main home bases in the United States.
    { id: "whiteman", name: "Whiteman Air Force Base (B-2 bombers)", lat: 38.73, lon: -93.548, kind: "air", source: OA("KSZL") },
    { id: "barksdale", name: "Barksdale Air Force Base (B-52 bombers)", lat: 32.502, lon: -93.663, kind: "air", source: OA("KBAD") },
    { id: "dyess", name: "Dyess Air Force Base (B-1 bombers)", lat: 32.421, lon: -99.855, kind: "air", source: OA("KDYS") },
    { id: "ellsworth", name: "Ellsworth Air Force Base (B-1 bombers)", lat: 44.145, lon: -103.104, kind: "air", source: OA("KRCA") },
    { id: "langley", name: "Joint Base Langley-Eustis (F-22)", lat: 37.083, lon: -76.36, kind: "air", source: OA("KLFI") },
    { id: "hill", name: "Hill Air Force Base (F-35A)", lat: 41.124, lon: -111.973, kind: "air", source: OA("KHIF") },
    { id: "seymour-johnson", name: "Seymour Johnson Air Force Base (F-15E)", lat: 35.339, lon: -77.961, kind: "air", source: OA("KGSB") },
    { id: "shaw", name: "Shaw Air Force Base (F-16)", lat: 33.973, lon: -80.473, kind: "air", source: OA("KSSC") },
    { id: "mcconnell", name: "McConnell Air Force Base (tankers)", lat: 37.623, lon: -97.268, kind: "air", source: OA("KIAB") },
    { id: "tinker", name: "Tinker Air Force Base (E-3 Sentry)", lat: 35.415, lon: -97.387, kind: "air", source: OA("KTIK") },
    { id: "elmendorf", name: "Joint Base Elmendorf-Richardson, Alaska (F-22)", lat: 61.251, lon: -149.806, kind: "air", source: OA("PAED") },
    { id: "eielson", name: "Eielson Air Force Base, Alaska (F-35A)", lat: 64.666, lon: -147.101, kind: "air", source: OA("PAEI") },
    { id: "creech", name: "Creech Air Force Base (MQ-9 Reapers)", lat: 36.587, lon: -115.673, kind: "air", source: OA("KINS") },
    { id: "holloman", name: "Holloman Air Force Base (MQ-9 Reapers)", lat: 32.853, lon: -106.107, kind: "air", source: OA("KHMN") },
    { id: "cannon", name: "Cannon Air Force Base (special operations, MQ-9 Reapers)", lat: 34.383, lon: -103.322, kind: "air", source: OA("KCVS") },
    { id: "fort-bliss", name: "Fort Bliss (Army air defence)", lat: 31.813, lon: -106.422, kind: "army", source: W("Fort_Bliss") },
    { id: "fort-bragg", name: "Fort Bragg (HIMARS, 18th Field Artillery Brigade)", lat: 35.139, lon: -78.999, kind: "army", source: W("Fort_Bragg") },
    { id: "fort-sill", name: "Fort Sill (M270 and HIMARS, 75th Field Artillery Brigade)", lat: 34.671, lon: -98.39, kind: "army", source: W("Fort_Sill") },
    { id: "mayport", name: "Naval Station Mayport (home of the Tritons)", lat: 30.392, lon: -81.424, kind: "air", source: OA("KNRB") },
    { id: "jacksonville", name: "Naval Air Station Jacksonville (P-8A)", lat: 30.236, lon: -81.681, kind: "air", source: OA("KNIP") },
    { id: "whidbey-island", name: "Naval Air Station Whidbey Island (P-8A)", lat: 48.352, lon: -122.656, kind: "air", source: OA("KNUW") },
    { id: "norfolk", name: "Naval Station Norfolk", lat: 36.946, lon: -76.313, kind: "naval", source: W("Naval_Station_Norfolk") },
    { id: "san-diego", name: "Naval Base San Diego", lat: 32.684, lon: -117.129, kind: "naval", source: W("Naval_Base_San_Diego") },
    { id: "pearl-harbor", name: "Joint Base Pearl Harbor-Hickam, Hawaii", lat: 21.355, lon: -157.95, kind: "naval", source: W("Joint_Base_Pearl_Harbor\u2013Hickam") },
    { id: "andersen", name: "Andersen Air Force Base, Guam", lat: 13.584, lon: 144.93, kind: "air", source: OA("PGUA") },
    { id: "bush-csg", name: "USS George H.W. Bush carrier group (Arabian Sea)", lat: 22.8, lon: 61.2, kind: "naval", atSea: true, source: FLEET_DEC, note: "Enforcing the blockade of Iran; 258 days deployed on 14 Dec 2026. Position approximate." },
    // Amphibious forces (Navy ships with Marines on board).
    { id: "tripoli-arg", name: "USS Tripoli amphibious group (Sasebo, Japan)", lat: 33.05, lon: 129.55, kind: "naval", atSea: true, readyInDays: 7, source: FLEET_DEC, note: `In port at Sasebo on 14 Dec 2026. ${READY}: about a week.` },
    { id: "iwojima-arg", name: "USS Iwo Jima (Norfolk)", lat: 36.93, lon: -75.65, kind: "naval", atSea: true, readyInDays: 180, source: IWO_HOME, note: `Back from a 10-month deployment in Jun 2026. ${READY}: about 6 months (four big-deck amphibious ships are in maintenance).` },
    // Amphibious assault ships in home port: each leads its own group, so each shows and sails on its own.
    { id: "america-sd", name: "USS America (San Diego, in maintenance)", lat: 32.5, lon: -117.55, kind: "naval", atSea: true, readyInDays: 180, source: CARRIERS_DEC, note: `${READY}: about 6 months (four big-deck amphibious ships are in maintenance; which four is not published).` },
    { id: "boxer-arg", name: "USS Boxer amphibious group (Indian Ocean, heading home)", lat: 4.0, lon: 78.0, kind: "naval", atSea: true, source: FLEET_DEC, note: "Deployed since 18 Mar 2026 with the 11th Marine Expeditionary Unit; relieved by Makin Island. Position approximate." },
    { id: "essex-sd", name: "USS Essex (San Diego)", lat: 32.4, lon: -117.5, kind: "naval", atSea: true, readyInDays: 180, source: CARRIERS_DEC, note: `${READY}: about 6 months (four big-deck amphibious ships are in maintenance).` },
    { id: "makin-arg", name: "USS Makin Island amphibious group (Arabian Sea)", lat: 19.5, lon: 61.0, kind: "naval", atSea: true, source: FLEET_DEC, note: "Arrived in the Middle East on 6 Dec 2026 with the 13th Marine Expeditionary Unit. Position approximate." },
    { id: "wasp-nf", name: "USS Wasp (Norfolk)", lat: 36.9, lon: -75.6, kind: "naval", atSea: true, readyInDays: 60, source: FLEET_DEC, note: `Back in Norfolk on 7 Dec 2026. ${READY}: about 2 months.` },
    { id: "kearsarge-nf", name: "USS Kearsarge (off North Carolina, getting ready)", lat: 34.3, lon: -76.4, kind: "naval", atSea: true, readyInDays: 21, source: FLEET_DEC, note: `Training with the 26th Marine Expeditionary Unit; the next amphibious group to deploy. ${READY}: about 3 weeks.` },
    { id: "bataan-nf", name: "USS Bataan (Norfolk)", lat: 36.98, lon: -75.5, kind: "naval", atSea: true, readyInDays: 180, source: CARRIERS_DEC, note: `${READY}: about 6 months (four big-deck amphibious ships are in maintenance).` },
    { id: "yuma", name: "Marine Corps Air Station Yuma (F-35B)", lat: 32.657, lon: -114.606, kind: "air", source: OA("KNYL") },
    { id: "cherry-point", name: "Marine Corps Air Station Cherry Point (F-35B)", lat: 34.901, lon: -76.881, kind: "air", source: OA("KNKT") },
    { id: "iwakuni", name: "Marine Corps Air Station Iwakuni (F-35B)", lat: 34.144, lon: 132.236, kind: "air", host: "JPN", source: OA("RJOI") },
    // Airlift: cargo planes.
    { id: "charleston", name: "Joint Base Charleston (C-17)", lat: 32.899, lon: -80.04, kind: "air", source: OA("KCHS") },
    { id: "mcchord", name: "Joint Base Lewis-McChord (C-17 and HIMARS)", lat: 47.138, lon: -122.476, kind: "air", source: OA("KTCM") },
    { id: "dover", name: "Dover Air Force Base (C-5 and C-17)", lat: 39.13, lon: -75.466, kind: "air", source: OA("KDOV") },
    { id: "travis", name: "Travis Air Force Base (C-5 and C-17)", lat: 38.263, lon: -121.927, kind: "air", source: OA("KSUU") },
    // Europe
    { id: "lakenheath", name: "RAF Lakenheath (F-15E and F-35A)", lat: 52.409, lon: 0.561, kind: "air", host: "GBR", source: OA("EGUL") },
    { id: "mildenhall", name: "RAF Mildenhall (tankers)", lat: 52.362, lon: 0.486, kind: "air", host: "GBR", source: OA("EGUN") },
    { id: "spangdahlem", name: "Spangdahlem Air Base (F-16)", lat: 49.973, lon: 6.692, kind: "air", host: "DEU", source: OA("ETAD") },
    { id: "aviano", name: "Aviano Air Base (F-16)", lat: 46.032, lon: 12.597, kind: "air", host: "ITA", source: OA("LIPA") },
    { id: "rota", name: "Naval Station Rota (missile defence destroyers)", lat: 36.645, lon: -6.349, kind: "naval", host: "ESP", source: W("Naval_Station_Rota") },
    // Pacific
    { id: "yokosuka", name: "Yokosuka Naval Base (Seventh Fleet)", lat: 35.292, lon: 139.665, kind: "naval", host: "JPN", source: W("United_States_Fleet_Activities_Yokosuka") },
    { id: "washington-csg", name: "USS George Washington (Yokosuka, Japan)", lat: 35.15, lon: 139.75, kind: "naval", atSea: true, readyInDays: 90, source: FLEET_DEC, note: `Back in Yokosuka on 12 Dec 2026 after a 7-month deployment that included combat against Iran. ${READY}: about 3 months.` },
    // The other carriers, in home ports or in repair on 27 Feb 2026. Each shows when it could sail.
    { id: "roosevelt-csg", name: "USS Theodore Roosevelt carrier group (Arabian Sea)", lat: 20.5, lon: 63.5, kind: "naval", atSea: true, source: FLEET_DEC, note: "Enforcing the blockade of Iran; 78 days deployed on 14 Dec 2026. Position approximate." },
    { id: "vinson-csg", name: "USS Carl Vinson (San Diego)", lat: 32.55, lon: -117.4, kind: "naval", atSea: true, readyInDays: 45, source: CARRIERS_DEC, note: `The only carrier in port in San Diego on 14 Dec 2026. ${READY}: about 6 weeks.` },
    { id: "nimitz-csg", name: "USS Nimitz (Norfolk)", lat: 36.98, lon: -75.7, kind: "naval", atSea: true, readyInDays: 14, source: CARRIERS_DEC, note: `Kept in service until Mar 2027 because of the war; trained pilots off Virginia on 3-10 Dec 2026. ${READY}: about 2 weeks.` },
    { id: "reagan-csg", name: "USS Ronald Reagan (Bremerton)", lat: 47.5, lon: -122.45, kind: "naval", atSea: true, readyInDays: 90, source: CARRIERS_DEC, note: `In Bremerton after an overhaul due to end in late 2026. ${READY}: about 3 months.` },
    { id: "truman-csg", name: "USS Harry S. Truman (Newport News, in overhaul until 2031)", lat: 36.95, lon: -75.95, kind: "naval", atSea: true, readyInDays: 1800, source: JFK, note: "Mid-life refuelling overhaul; the contract runs to Nov 2031." },
    { id: "eisenhower-csg", name: "USS Dwight D. Eisenhower (Norfolk, getting ready to deploy)", lat: 36.85, lon: -75.85, kind: "naval", atSea: true, readyInDays: 30, source: CARRIERS_DEC, note: `Expected to deploy early in 2027 to relieve the Bush. ${READY}: about a month.` },
    { id: "stennis-csg", name: "USS John C. Stennis (Newport News, overhaul running late)", lat: 36.75, lon: -75.8, kind: "naval", atSea: true, readyInDays: 450, source: STENNIS_NOV, note: "Still at the shipyard in Nov 2026; sea trials perhaps in 2027 and ready to deploy in 2028." },
    { id: "kennedy-csg", name: "USS John F. Kennedy (Norfolk, not yet handed over)", lat: 36.8, lon: -75.7, kind: "naval", atSea: true, readyInDays: 540, source: JFK, note: "New Ford-class carrier, 99% complete; left the shipyard on 29 Sep 2026 and is due to be handed to the Navy in Mar 2027. Game estimate: about 18 months before it could deploy." },
    // Destroyers on their own at sea, Dec 2026 (USNI tracker, 30 Nov and 14 Dec 2026).
    { id: "blockade-ddg", name: "Destroyers on the blockade line (Gulf of Oman)", lat: 24.4, lon: 58.9, kind: "naval", atSea: true, source: INSS_DEC, note: "12 US destroyers were in the region on 30 Nov 2026, 10 of them in the Arabian Sea; those not escorting a carrier are shown here. Position approximate." },
    { id: "redsea-ddg", name: "Destroyers in the Red Sea", lat: 20.0, lon: 38.8, kind: "naval", atSea: true, source: INSS_DEC, note: "USS Jason Dunham and USS Gonzalez, 30 Nov 2026. Position approximate." },
    { id: "med-ddg", name: "Destroyer in the eastern Mediterranean", lat: 34.0, lon: 31.0, kind: "naval", atSea: true, source: INSS_DEC, note: "USS Bulkeley, 30 Nov 2026. Position approximate." },
    // Submarines (step 14). The Navy never says where they are.
    { id: "ssn-oman", name: "Attack submarine in the Gulf of Oman", lat: 24.75, lon: 58.45, kind: "naval", atSea: true, source: DENA, note: "Game position: where submarines are is secret. That one is in the region is likely: a US submarine sank the frigate Dena off Sri Lanka on 4 Mar 2026." },
    { id: "ssgn-indian", name: "Cruise missile submarine in the Indian Ocean", lat: 8.0, lon: 66.0, kind: "naval", atSea: true, source: SSGN, note: "Game position: where submarines are is secret. From here it needs about a day to come within Tomahawk range of Iran." },
    { id: "guam-naval", name: "Naval Base Guam (submarines)", lat: 13.443, lon: 144.665, kind: "naval", source: SUBRON15 },
    { id: "kadena", name: "Kadena Air Base, Okinawa", lat: 26.356, lon: 127.768, kind: "air", host: "JPN", source: OA("RODN") },
    { id: "misawa", name: "Misawa Air Base (F-16)", lat: 40.703, lon: 141.368, kind: "air", host: "JPN", source: OA("RJSM") },
    { id: "osan", name: "Osan Air Base (F-16)", lat: 37.091, lon: 127.03, kind: "air", host: "KOR", source: OA("RKSO") },
    { id: "kunsan", name: "Kunsan Air Base (F-16)", lat: 35.904, lon: 126.616, kind: "air", host: "KOR", source: OA("RKJK") },
    { id: "humphreys", name: "Camp Humphreys (Army air defence)", lat: 36.963, lon: 127.031, kind: "army", host: "KOR", source: W("Camp_Humphreys") },
    { id: "camp-casey", name: "Camp Casey (M270, 210th Field Artillery Brigade)", lat: 37.922, lon: 127.071, kind: "army", host: "KOR", source: W("Camp_Casey,_South_Korea") },
    { id: "seongju", name: "THAAD site, Seongju", lat: 35.95, lon: 128.12, kind: "air-defence", host: "KOR", source: W("Terminal_High_Altitude_Area_Defense"), note: "Approximate position." },
  ],
  units: [
    // Land-based fighters around Iran, Dec 2026: 253 combat aircraft on land (OSINT count, 15 Dec 2026).
    { id: "f35-dhafra", name: "F-35A squadrons", equipment: "f-35a", base: "al-dhafra", count: dec(18, 30, ORBAT_DEC, `${LAND}; 83 F-35s in all, about 25 of them on ships; units from Lakenheath and the Wisconsin Air National Guard`) },
    { id: "f15e-salti", name: "F-15E squadrons", equipment: "f-15e", base: "muwaffaq-salti", count: dec(24, 36, ROTATE, `${LAND}; 4 F-15Es lost in the war`) },
    { id: "f16-psab", name: "F-16 squadrons (Oklahoma, Ohio and South Dakota units)", equipment: "f-16", base: "prince-sultan", count: dec(18, 26, ORBAT_DEC, `${LAND}; the land force is built around F-16s (Spangdahlem, Oklahoma, Ohio and South Dakota units). Until 24 Dec 2026 one unit of 36 to 48 with the Wild Weasels below`) },
    { id: "f16cj-psab", name: "F-16CM Wild Weasel squadron (480th, from Spangdahlem)", equipment: "f-16cj", base: "prince-sultan", count: dec(18, 22, WEASEL_JUL, `${LAND}; the 480th Fighter Squadron, the only Wild Weasel squadron in Europe, went back to the Middle East in Jul 2026. Split from the F-16 squadrons above on 24 Dec 2026`) },
    { id: "f16-salem", name: "F-16 squadrons, Kuwait", equipment: "f-16", base: "ali-al-salem", count: dec(18, 30, F16_DEC) },
    { id: "f16-salti", name: "F-16 squadron, Jordan", equipment: "f-16", base: "muwaffaq-salti", count: dec(12, 24, ROTATE) },
    { id: "f35-salti", name: "F-35A squadron, Jordan", equipment: "f-35a", base: "muwaffaq-salti", count: dec(12, 24, ROTATE) },
    { id: "f15e-udeid", name: "F-15E squadron, Qatar", equipment: "f-15e", base: "al-udeid", count: dec(12, 18, ROTATE) },
    // Carriers
    { id: "cvn72", name: "USS Abraham Lincoln", equipment: "nimitz", base: "lincoln-csg", count: n(1, CARRIERS_DEC, { date: DEC, note: "Its air wing is ashore at home while the ship is in maintenance" }) },
    { id: "cvn78", name: "USS Gerald R. Ford", equipment: "ford", base: "ford-csg", count: n(1, FORD_PIA, { date: DEC, note: "Its air wing is ashore while the ship is in maintenance" }) },
    { id: "ddg-blockade", name: "Blockade destroyers", equipment: "arleigh-burke", base: "blockade-ddg", count: n(5, INSS_DEC, { estimate: true, date: DEC, note: "12 destroyers in the region on 30 Nov 2026, 10 in the Arabian Sea; 5 escort the carriers. USS Donald Cook is one of them." }) },
    { id: "ddg-redsea", name: "Red Sea destroyers", names: ["USS Jason Dunham", "USS Gonzalez"], equipment: "arleigh-burke", base: "redsea-ddg", count: n(2, INSS_DEC, { date: DEC }) },
    { id: "ddg-med", name: "Mediterranean destroyer", names: ["USS Bulkeley"], equipment: "arleigh-burke", base: "med-ddg", count: n(1, INSS_DEC, { date: DEC }) },
    // Submarines (step 14).
    { id: "ssn-oman", name: "Attack submarine, Gulf of Oman", equipment: "los-angeles", base: "ssn-oman", count: n(1, DENA, { estimate: true, date: SUBS_READ, note: "Game estimate: a submarine of this class, USS Charlotte, fought in this war" }) },
    { id: "ssgn-indian", name: "USS Florida", equipment: "ohio-ssgn", base: "ssgn-indian", count: n(1, SSGN, { estimate: true, date: SUBS_READ, note: "Game estimate: three are left in service, Ohio, Michigan and Florida. That this one is here is a game choice" }) },
    // Support
    { id: "e3", name: "E-3 Sentry", equipment: "e-3", base: "prince-sultan", count: dec(4, 6, LOSSES, "Game estimate: 6 were at Prince Sultan in Feb 2026; one E-3 was lost in the war") },
    { id: "kc135", name: "KC-135R tankers", equipment: "kc-135r", base: "al-udeid", count: dec(50, 70, INSS_DEC, "Game estimate: 207 KC-135s and KC-46s in Europe and the Middle East on 1 Dec 2026, split between bases") },
    { id: "kc135-psab", name: "KC-135R tankers, Saudi Arabia", equipment: "kc-135r", base: "prince-sultan", count: dec(20, 30, INSS_DEC, "Game estimate: share of the 207 tankers in Europe and the Middle East") },
    { id: "kc46", name: "KC-46A tankers", equipment: "kc-46a", base: "prince-sultan", count: dec(20, 30, INSS_DEC, "Game estimate: share of the 207 tankers in Europe and the Middle East") },
    { id: "rc135", name: "RC-135 Rivet Joint", equipment: "rc-135", base: "al-udeid", count: r(2, 4, W("Boeing_RC-135"), { estimate: true }) },
    { id: "u2", name: "U-2S", equipment: "u-2s", base: "al-dhafra", count: r(2, 4, W("Lockheed_U-2"), { estimate: true }) },
    { id: "triton", name: "MQ-4C Triton detachment (Sigonella)", equipment: "mq-4c", base: "sigonella", count: r(1, 3, TRITON_DEC, { estimate: true, date: ISR_READ, note: "A detachment of VUP-19 that has flown over the Persian Gulf from Sicily since its stay at Al Dhafra ended in May 2026. One was lost over the Persian Gulf on 9 Apr 2026; another arrived on 12 Dec 2026. The number is not published" }) },
    { id: "p8-psab", name: "P-8A Poseidon detachment (Prince Sultan)", equipment: "p-8a", base: "prince-sultan", count: r(2, 6, P8_PSAB, { estimate: true, date: ISR_READ, note: "Game estimate: 4 or 5 were at Isa Air Base in Bahrain until the start of Jul 2026 (@EGYOSINT, 12 Jul 2026) and one moved to Prince Sultan in Jun; where they are now is not published" }) },
    { id: "p8-diego", name: "P-8A Poseidon detachment (Diego Garcia)", equipment: "p-8a", base: "diego-garcia", count: n(2, P8_DIEGO, { date: ISR_READ, note: "Two seen on a satellite photo of 24 Oct 2026" }) },
    { id: "p8-sig", name: "P-8A Poseidon detachment (Sigonella)", equipment: "p-8a", base: "sigonella", count: r(2, 4, P8_SIG, { estimate: true, date: ISR_READ, note: "A detachment flies from Sicily over the Mediterranean; the number is not published" }) },
    { id: "rq4", name: "RQ-4B Global Hawk", equipment: "rq-4b", base: "al-dhafra", count: r(2, 4, W("Northrop_Grumman_RQ-4_Global_Hawk"), { estimate: true }) },
    { id: "mq9", name: "MQ-9A Reaper", equipment: "mq-9a", base: "ali-al-salem", count: dec(10, 20, LOSSES, "Game estimate: about 50 MQ-9s were lost in the war, 8 US drones in Nov 2026 alone; replacements keep arriving") },
    { id: "mq9-salti", name: "MQ-9A Reaper squadron, Jordan", equipment: "mq-9a", base: "muwaffaq-salti", count: reapers(20, MQ9_JORDAN, "Reapers stood here in Jul 2026, when Iran struck the base; how many are here now is not published") },
    { id: "mq9-dhafra", name: "MQ-9A Reaper squadron, UAE", equipment: "mq-9a", base: "al-dhafra", count: reapers(20, MQ9_UAE, "The wing at this base has flown Reapers for years; how many are here now is not published") },
    { id: "mq9-creech", name: "MQ-9A Reaper wing (Creech, 432nd)", equipment: "mq-9a", base: "creech", count: reapers(40, W("Creech_Air_Force_Base"), "The main Reaper base; its number of aircraft is not published") },
    { id: "mq9-holloman", name: "MQ-9A Reaper training wing (Holloman, 49th)", equipment: "mq-9a", base: "holloman", count: reapers(20, W("Holloman_Air_Force_Base"), "The Air Force trains its Reaper crews here; the number of aircraft is not published") },
    { id: "mq9-cannon", name: "MQ-9A Reapers, special operations (Cannon, 27th)", equipment: "mq-9a", base: "cannon", count: reapers(20, W("Cannon_Air_Force_Base"), "The number of aircraft is not published") },
    // Bombers
    // Air and missile defence
    { id: "thaad-isr", name: "THAAD battery in Israel", equipment: "thaad", base: "israel-thaad", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { note: "deployed since October 2024" }) },
    { id: "thaad-gulf", name: "THAAD batteries in the Persian Gulf", equipment: "thaad", base: "prince-sultan", count: r(1, 2, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, note: "US Army has 8 batteries in total" }) },
    { id: "tpy2", name: "AN/TPY-2 radars", equipment: "tpy-2", base: "israel-thaad", count: r(2, 3, W("AN/TPY-2_transportable_radar"), { estimate: true }) },
    { id: "patriot-udeid", name: "Patriot batteries, Al Udeid", equipment: "patriot-pac3", base: "al-udeid", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-kwt", name: "Patriot batteries, Kuwait", equipment: "patriot-pac3", base: "arifjan", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-psab", name: "Patriot batteries, Prince Sultan", equipment: "patriot-pac3", base: "prince-sultan", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-dhafra", name: "Patriot battery, Al Dhafra", equipment: "patriot-pac3", base: "al-dhafra", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-iraq", name: "Patriot battery, Iraq", equipment: "patriot-pac3", base: "al-asad", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-jor", name: "Patriot battery, Jordan", equipment: "patriot-pac3", base: "muwaffaq-salti", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    // Space
    { id: "kh11", name: "KH-11 reconnaissance satellites", equipment: "kh-11", base: "home", count: r(4, 5, W("KH-11_KENNEN"), { estimate: true }) },
    // Added with ISR (Jay asked, 25 Dec 2026).
    { id: "topaz", name: "Topaz radar satellites", equipment: "topaz", base: "home", count: n(5, W("Future_Imagery_Architecture"), { estimate: true, date: ISR_READ, note: "Five launched from 2010 to 2018; whether all still work is not published" }) },
    { id: "sbirs", name: "SBIRS missile-warning satellites", equipment: "sbirs", base: "home", count: n(6, "https://www.airandspaceforces.com/weapons/sbirs/", { date: ISR_READ, note: "Six satellites in high fixed orbits, plus sensors on others" }) },
    // Outside the region (home, Europe, Pacific). Can be sent to the war; it takes hours for aircraft and days or weeks for ships.
    { id: "b2-home", name: "B-2A Spirit wing", equipment: "b-2a", base: "whiteman", count: est(12, 16, W("Northrop_B-2_Spirit"), "19 in service; no B-2s seen at Diego Garcia in early Dec 2026, so all are at home; some in maintenance") },
    { id: "b52-home", name: "B-52H wings", equipment: "b-52h", base: "barksdale", count: est(24, 34, W("Boeing_B-52_Stratofortress"), "76 in service; the six at Fairford, UK, went home in Jul 2026") },
    { id: "b1-dyess", name: "B-1B wing (Dyess)", equipment: "b-1b", base: "dyess", count: est(12, 18, W("Rockwell_B-1_Lancer"), "45 in service, split between Dyess and Ellsworth") },
    { id: "b1-ellsworth", name: "B-1B wing (Ellsworth)", equipment: "b-1b", base: "ellsworth", count: est(12, 18, W("Rockwell_B-1_Lancer"), "45 in service, split between Dyess and Ellsworth") },
    { id: "f22-langley", name: "F-22A wing (Langley)", equipment: "f-22a", base: "langley", count: est(24, 36, F22_HOME, "F-22s came home from Israel and the Middle East in Jul 2026; some are in repair") },
    { id: "f22-elmendorf", name: "F-22A wing (Alaska)", equipment: "f-22a", base: "elmendorf", count: est(24, 36, W("Lockheed_Martin_F-22_Raptor")) },
    { id: "f35-hill", name: "F-35A wing (Hill)", equipment: "f-35a", base: "hill", count: est(48, 72, W("Hill_Air_Force_Base")) },
    { id: "f35-eielson", name: "F-35A wing (Alaska)", equipment: "f-35a", base: "eielson", count: est(40, 54, W("Eielson_Air_Force_Base")) },
    { id: "f15e-sj", name: "F-15E wing (Seymour Johnson)", equipment: "f-15e", base: "seymour-johnson", count: est(48, 72, W("Seymour_Johnson_Air_Force_Base")) },
    { id: "f16-shaw", name: "F-16CM Wild Weasel wing (Shaw)", equipment: "f-16cj", base: "shaw", count: est(36, 54, W("Shaw_Air_Force_Base")) },
    { id: "kc46-mcconnell", name: "KC-46A tankers (McConnell)", equipment: "kc-46a", base: "mcconnell", count: est(24, 36, W("McConnell_Air_Force_Base")) },
    { id: "kc135-mcconnell", name: "KC-135R tankers (McConnell)", equipment: "kc-135r", base: "mcconnell", count: est(12, 24, W("McConnell_Air_Force_Base")) },
    { id: "e3-tinker", name: "E-3 Sentry wing (Tinker)", equipment: "e-3", base: "tinker", count: est(6, 10, W("Boeing_E-3_Sentry"), "16 left in service; 6 already counted in the region") },
    { id: "patriot-bliss", name: "Patriot battalions (Fort Bliss)", equipment: "patriot-pac3", base: "fort-bliss", count: est(4, 8, W("Fort_Bliss")) },
    { id: "thaad-bliss", name: "THAAD battery (Fort Bliss)", equipment: "thaad", base: "fort-bliss", count: est(1, 2, W("Terminal_High_Altitude_Area_Defense"), "US Army has 8 batteries in total") },
    { id: "ddg-norfolk", name: "Atlantic Fleet destroyers", equipment: "arleigh-burke", base: "norfolk", count: est(6, 10, W("Naval_Station_Norfolk"), "Game estimate: destroyers ready to sail, not counting ones in repair") },
    { id: "ssn-norfolk", name: "Atlantic Fleet attack submarines", equipment: "virginia", base: "norfolk", count: est(2, 4, W("Virginia-class_submarine"), "Game estimate: those ready to sail of the submarines at Norfolk and Groton") },
    { id: "ddg-sandiego", name: "Pacific Fleet destroyers (San Diego)", equipment: "arleigh-burke", base: "san-diego", count: est(6, 10, W("Naval_Base_San_Diego"), "Game estimate: destroyers ready to sail, not counting ones in repair") },
    { id: "ssn-sandiego", name: "Pacific Fleet attack submarines (San Diego)", equipment: "los-angeles", base: "san-diego", count: est(1, 3, W("Los_Angeles-class_submarine"), "Game estimate: those ready to sail") },
    { id: "ddg-pearl", name: "Pacific Fleet destroyers (Pearl Harbor)", equipment: "arleigh-burke", base: "pearl-harbor", count: est(4, 8, W("Joint_Base_Pearl_Harbor\u2013Hickam"), "Game estimate: destroyers ready to sail") },
    { id: "ssn-pearl", name: "Pacific Fleet attack submarines (Pearl Harbor)", equipment: "virginia", base: "pearl-harbor", count: est(2, 4, W("Virginia-class_submarine"), "Game estimate: those ready to sail") },
    { id: "triton-home", name: "VUP-19 Triton squadron", equipment: "mq-4c", base: "mayport", count: r(4, 8, TRITON_APR, { estimate: true, date: ISR_READ, note: "The Navy had about 20 Tritons in Apr 2026, some still in test or training; how many are ready at Mayport is not published" }) },
    { id: "p8-jax", name: "P-8A Poseidon squadrons (Jacksonville)", equipment: "p-8a", base: "jacksonville", count: r(20, 30, P8_WINGS, { estimate: true, date: ISR_READ, note: "Six squadrons and the training squadron, of about 136 P-8As in all; how many are at home and ready is not published" }) },
    { id: "p8-whidbey", name: "P-8A Poseidon squadrons (Whidbey Island)", equipment: "p-8a", base: "whidbey-island", count: r(15, 25, P8_WINGS, { estimate: true, date: ISR_READ, note: "Six squadrons and one of the reserve; how many are at home and ready is not published" }) },
    { id: "triton-guam", name: "MQ-4C Triton detachment (Guam)", equipment: "mq-4c", base: "andersen", count: r(1, 3, TRITON_APR, { estimate: true, date: ISR_READ, note: "On Guam since 2020 for the Pacific" }) },
    { id: "b52-guam", name: "B-52H bomber rotation (Guam)", equipment: "b-52h", base: "andersen", count: est(4, 6, W("Andersen_Air_Force_Base"), "Bombers rotate through Guam") },
    { id: "cvn77", name: "USS George H.W. Bush", equipment: "nimitz", base: "bush-csg", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "cvw-bush-f18", name: "Bush air wing: F/A-18E/F", equipment: "fa-18ef", base: "bush-csg", count: n(44, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-bush-ea18", name: "Bush air wing: EA-18G", equipment: "ea-18g", base: "bush-csg", count: n(5, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-bush-e2", name: "Bush air wing: E-2D", equipment: "e-2d", base: "bush-csg", count: n(4, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "ddg-bush", name: "Bush group destroyers", equipment: "arleigh-burke", base: "bush-csg", count: est(2, 3, FLEET_DEC, "Destroyer Squadron 22; its ships are not named in the tracker") },
    // Amphibious forces
    { id: "lha7", name: "USS Tripoli", equipment: "america-lha", base: "tripoli-arg", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "lpd-tripoli", name: "Sasebo transport docks", equipment: "san-antonio-lpd", base: "tripoli-arg", count: est(1, 2, W("Fleet_Activities_Sasebo"), "Game estimate: forward-deployed transport docks at Sasebo; USS Anchorage sailed from Japan on 7 Dec 2026") },
    { id: "f35b-tripoli", name: "31st MEU: F-35B", equipment: "f-35b", base: "tripoli-arg", count: est(6, 10, W("America-class_amphibious_assault_ship"), "Game estimate: one Marine F-35B detachment") },
    { id: "lhd7", name: "USS Iwo Jima", equipment: "wasp-lhd", base: "iwojima-arg", count: n(1, IWO_HOME, { date: DEC }) },
    { id: "lpd-iwojima", name: "Iwo Jima group transport docks", names: ["USS Fort Lauderdale", "USS San Antonio"], equipment: "san-antonio-lpd", base: "iwojima-arg", count: n(2, IWO_HOME, { date: DEC }) },
    { id: "lha-sd", name: "USS America", equipment: "america-lha", base: "america-sd", count: n(1, CARRIERS_DEC, { date: DEC, note: AMPHIB }) },
    { id: "lhd4", name: "USS Boxer", equipment: "wasp-lhd", base: "boxer-arg", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "lpd-boxer", name: "Boxer group transport dock", names: ["USS Portland"], equipment: "san-antonio-lpd", base: "boxer-arg", count: n(1, FLEET_DEC, { date: DEC, note: "The dock landing ship USS Comstock sails with them too; the game has no dock landing ship" }) },
    { id: "f35b-boxer", name: "11th MEU: F-35B", equipment: "f-35b", base: "boxer-arg", count: n(6, W("Wasp-class_amphibious_assault_ship"), { estimate: true, date: DEC, note: "Game estimate: one Marine F-35B detachment" }) },
    { id: "lhd2", name: "USS Essex", equipment: "wasp-lhd", base: "essex-sd", count: n(1, CARRIERS_DEC, { date: DEC, note: AMPHIB }) },
    { id: "lhd8", name: "USS Makin Island", equipment: "wasp-lhd", base: "makin-arg", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "lpd-makin", name: "Makin Island group transport docks", names: ["USS John P. Murtha", "USS Anchorage"], equipment: "san-antonio-lpd", base: "makin-arg", count: n(2, FLEET_DEC, { date: DEC }) },
    { id: "f35b-makin", name: "13th MEU: F-35B", equipment: "f-35b", base: "makin-arg", count: est(6, 10, W("Wasp-class_amphibious_assault_ship"), "Game estimate: one Marine F-35B detachment") },
    { id: "lpd-sd", name: "Pacific transport docks", equipment: "san-antonio-lpd", base: "america-sd", count: est(2, 4, W("San_Antonio-class_amphibious_transport_dock"), AMPHIB) },
    { id: "lhd1", name: "USS Wasp", equipment: "wasp-lhd", base: "wasp-nf", count: n(1, FLEET_DEC, { date: DEC, note: AMPHIB }) },
    { id: "lhd3", name: "USS Kearsarge", equipment: "wasp-lhd", base: "kearsarge-nf", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "f35b-kearsarge", name: "26th MEU: F-35B", equipment: "f-35b", base: "kearsarge-nf", count: n(6, W("Wasp-class_amphibious_assault_ship"), { estimate: true, date: DEC, note: "Game estimate: one Marine jet detachment, shown as F-35B" }) },
    { id: "lhd5", name: "USS Bataan", equipment: "wasp-lhd", base: "bataan-nf", count: n(1, CARRIERS_DEC, { date: DEC, note: AMPHIB }) },
    { id: "lpd-norfolk", name: "Atlantic transport docks", equipment: "san-antonio-lpd", base: "wasp-nf", count: est(2, 4, W("San_Antonio-class_amphibious_transport_dock"), AMPHIB) },
    { id: "f35b-yuma", name: "Marine F-35B squadrons (Yuma)", equipment: "f-35b", base: "yuma", count: est(30, 40, W("Marine_Corps_Air_Station_Yuma")) },
    { id: "f35b-cherry", name: "Marine F-35B squadrons (Cherry Point)", equipment: "f-35b", base: "cherry-point", count: est(16, 24, W("Marine_Corps_Air_Station_Cherry_Point")) },
    { id: "f35b-iwakuni", name: "Marine F-35B squadrons (Iwakuni)", equipment: "f-35b", base: "iwakuni", count: est(16, 24, W("Marine_Corps_Air_Station_Iwakuni")) },
    // Airlift. 219 C-17s in service (Jan 2026, 157 active duty) and 52 C-5Ms; the split between bases is a game estimate.
    { id: "c17-charleston", name: "C-17 airlift wing (Charleston)", equipment: "c-17a", base: "charleston", count: est(36, 44, W("Boeing_C-17_Globemaster_III"), "Game estimate: share of the 157 active-duty C-17s") },
    { id: "c17-mcchord", name: "C-17 airlift wing (McChord)", equipment: "c-17a", base: "mcchord", count: est(36, 44, W("Boeing_C-17_Globemaster_III"), "Game estimate: share of the 157 active-duty C-17s") },
    { id: "c17-dover", name: "C-17 squadron (Dover)", equipment: "c-17a", base: "dover", count: est(12, 14, W("Boeing_C-17_Globemaster_III"), "Game estimate") },
    { id: "c17-travis", name: "C-17 squadron (Travis)", equipment: "c-17a", base: "travis", count: est(12, 14, W("Boeing_C-17_Globemaster_III"), "Game estimate") },
    { id: "c5-dover", name: "C-5M squadron (Dover)", equipment: "c-5m", base: "dover", count: est(16, 18, W("Lockheed_C-5_Galaxy"), "Game estimate: share of the 52 C-5Ms, some in the reserve wings") },
    { id: "c5-travis", name: "C-5M squadron (Travis)", equipment: "c-5m", base: "travis", count: est(16, 18, W("Lockheed_C-5_Galaxy"), "Game estimate: share of the 52 C-5Ms") },
    // Europe
    { id: "f15e-lakenheath", name: "F-15E squadrons (Lakenheath)", equipment: "f-15e", base: "lakenheath", count: est(20, 30, W("RAF_Lakenheath")) },
    { id: "f35-lakenheath", name: "F-35A squadrons (Lakenheath)", equipment: "f-35a", base: "lakenheath", count: dec(12, 20, ROTATE, "Game estimate: one F-35 squadron deployed to the Middle East since Jul 2026") },
    { id: "kc135-mildenhall", name: "KC-135R tankers (Mildenhall and other European bases)", equipment: "kc-135r", base: "mildenhall", count: dec(30, 50, INSS_DEC, "Game estimate: tankers staged in Europe for the war, from the 207 counted on 1 Dec 2026") },
    { id: "f16-spang", name: "F-16CM Wild Weasel squadron (Spangdahlem)", equipment: "f-16cj", base: "spangdahlem", count: dec(0, 6, ROTATE, "Game estimate: its 480th Fighter Squadron is deployed to the Middle East since Jul 2026") },
    { id: "f16-aviano", name: "F-16 squadrons (Aviano)", equipment: "f-16", base: "aviano", count: est(36, 42, W("Aviano_Air_Base")) },
    { id: "ddg-rota", name: "Missile defence destroyers (Rota)", equipment: "arleigh-burke", base: "rota", count: est(4, 6, W("Naval_Station_Rota"), "Being raised from 4 to 6 destroyers") },
    // Pacific
    { id: "ddg-yokosuka", name: "Seventh Fleet destroyers (Yokosuka)", equipment: "arleigh-burke", base: "yokosuka", count: est(6, 9, W("United_States_Fleet_Activities_Yokosuka"), "Game estimate: forward-deployed destroyers ready to sail") },
    { id: "ssn-guam", name: "Submarine Squadron 15 (Guam)", equipment: "los-angeles", base: "guam-naval", count: est(2, 4, SUBRON15, "Game estimate: four or five are based here, of two classes; some are out at sea or in repair") },
    { id: "cvn73", name: "USS George Washington", equipment: "nimitz", base: "washington-csg", count: n(1, FLEET_DEC, { date: DEC, note: "Its air wing flies from Iwakuni while the ship is in port" }) },
    { id: "cvw-gw-f35", name: "Washington air wing (ashore at Iwakuni): F-35C", equipment: "f-35c", base: "iwakuni", count: n(10, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-gw-f18", name: "Washington air wing (ashore at Iwakuni): F/A-18E/F", equipment: "fa-18ef", base: "iwakuni", count: n(36, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-gw-ea18", name: "Washington air wing (ashore at Iwakuni): EA-18G", equipment: "ea-18g", base: "iwakuni", count: n(5, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-gw-e2", name: "Washington air wing (ashore at Iwakuni): E-2D", equipment: "e-2d", base: "iwakuni", count: n(4, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvn71", name: "USS Theodore Roosevelt", equipment: "nimitz", base: "roosevelt-csg", count: n(1, FLEET_DEC, { date: DEC }) },
    { id: "ddg-roosevelt", name: "Roosevelt group destroyers", names: ["USS Paul Hamilton", "USS Decatur", "USS Chosin"], equipment: "arleigh-burke", base: "roosevelt-csg", count: n(3, FLEET_DEC, { date: DEC, note: "USS Chosin is a cruiser; the game shows it as a destroyer, the nearest type" }) },
    { id: "cvw-roosevelt-f35", name: "Roosevelt air wing: F-35C", equipment: "f-35c", base: "roosevelt-csg", count: n(10, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: NOW }) },
    { id: "cvw-roosevelt-f18", name: "Roosevelt air wing: F/A-18E/F", equipment: "fa-18ef", base: "roosevelt-csg", count: n(36, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: NOW }) },
    { id: "cvw-roosevelt-ea18", name: "Roosevelt air wing: EA-18G", equipment: "ea-18g", base: "roosevelt-csg", count: n(5, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: NOW }) },
    { id: "cvw-roosevelt-e2", name: "Roosevelt air wing: E-2D", equipment: "e-2d", base: "roosevelt-csg", count: n(4, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: NOW }) },
    { id: "cvn75", name: "USS Harry S. Truman", equipment: "nimitz", base: "truman-csg", count: n(1, JFK, { date: DEC, note: "No air wing while in overhaul" }) },
    { id: "cvn68", name: "USS Nimitz", equipment: "nimitz", base: "nimitz-csg", count: n(1, NIMITZ_EXT, { date: DEC, note: "Game estimate: no air wing on board between training periods" }) },
    { id: "cvn70", name: "USS Carl Vinson", equipment: "nimitz", base: "vinson-csg", count: n(1, CARRIERS_DEC, { date: DEC, note: "Game estimate: no air wing on board while in port" }) },
    { id: "cvn76", name: "USS Ronald Reagan", equipment: "nimitz", base: "reagan-csg", count: n(1, CARRIERS_DEC, { date: DEC, note: "Game estimate: no air wing on board after its overhaul" }) },
    { id: "cvn69", name: "USS Dwight D. Eisenhower", equipment: "nimitz", base: "eisenhower-csg", count: n(1, CARRIERS_DEC, { date: DEC }) },
    { id: "cvw-ike-f18", name: "Eisenhower air wing: F/A-18E/F", equipment: "fa-18ef", base: "eisenhower-csg", count: n(44, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-ike-ea18", name: "Eisenhower air wing: EA-18G", equipment: "ea-18g", base: "eisenhower-csg", count: n(5, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvw-ike-e2", name: "Eisenhower air wing: E-2D", equipment: "e-2d", base: "eisenhower-csg", count: n(4, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW, date: DEC }) },
    { id: "cvn74", name: "USS John C. Stennis", equipment: "nimitz", base: "stennis-csg", count: n(1, STENNIS_NOV, { date: DEC, note: "No air wing while in overhaul" }) },
    { id: "cvn79", name: "USS John F. Kennedy", equipment: "ford", base: "kennedy-csg", count: n(1, JFK, { date: DEC, note: "Not yet handed to the Navy; no air wing" }) },
    { id: "f35-kadena", name: "Fighter rotation (Kadena)", equipment: "f-35a", base: "kadena", count: est(12, 24, W("Kadena_Air_Base"), "F-15C/D left in 2024-25; fighters now rotate through Kadena") },
    { id: "p8-kadena", name: "P-8A Poseidon squadron (Kadena)", equipment: "p-8a", base: "kadena", count: r(4, 8, P8_KADENA, { estimate: true, date: ISR_READ, note: "A squadron from home is always there in turn (VP-26 came on 1 Apr 2026); the number is not published" }) },
    { id: "kc135-kadena", name: "KC-135R tankers (Kadena)", equipment: "kc-135r", base: "kadena", count: est(12, 15, W("Kadena_Air_Base")) },
    { id: "f16-misawa", name: "F-16CM Wild Weasel wing (Misawa)", equipment: "f-16cj", base: "misawa", count: est(36, 44, W("Misawa_Air_Base")) },
    { id: "f16-osan", name: "F-16 squadron (Osan)", equipment: "f-16", base: "osan", count: est(18, 24, W("Osan_Air_Base")) },
    { id: "f16-kunsan", name: "F-16 wing (Kunsan)", equipment: "f-16", base: "kunsan", count: est(36, 44, W("Kunsan_Air_Base")) },
    { id: "patriot-kor", name: "Patriot batteries (Korea)", equipment: "patriot-pac3", base: "humphreys", count: est(4, 8, W("Camp_Humphreys")) },
    { id: "thaad-kor", name: "THAAD battery (Korea)", equipment: "thaad", base: "seongju", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { date: NOW }) },
    // Rocket artillery: HIMARS on wheels and M270 on tracks.
    { id: "himars-kwt", name: "HIMARS batteries, Kuwait", equipment: "himars", base: "arifjan", count: fires(8, 18, KUWAIT_FIRES, "Game estimate: a battalion of the Wisconsin National Guard fired ATACMS at Iran from Kuwait and went home by 6 October 2026; which unit took over, and how many launchers it has, is not published") },
    { id: "himars-bragg", name: "18th Field Artillery Brigade, HIMARS", equipment: "himars", base: "fort-bragg", count: fires(36, 54, W("18th_Field_Artillery_Brigade"), "Two battalions of three batteries with nine launchers each; some may be away") },
    { id: "himars-sill", name: "75th Field Artillery Brigade, HIMARS", equipment: "himars", base: "fort-sill", count: fires(16, 27, W("75th_Field_Artillery_Brigade"), "Game estimate: one battalion") },
    { id: "m270-sill", name: "75th Field Artillery Brigade, M270", equipment: "m270", base: "fort-sill", count: fires(48, 72, W("75th_Field_Artillery_Brigade"), "Game estimate: four battalions, some of them away in turns") },
    { id: "himars-lewis", name: "17th Field Artillery Brigade, HIMARS", equipment: "himars", base: "mcchord", count: fires(32, 54, W("17th_Field_Artillery_Brigade"), "Game estimate: two battalions") },
    { id: "m270-kor", name: "210th Field Artillery Brigade, M270 (Korea)", equipment: "m270", base: "camp-casey", count: fires(32, 48, W("210th_Field_Artillery_Brigade"), "Game estimate: two battalions, and a third from home in turns") },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: r(600, 1100, WAR, { estimate: true, date: DEC, note: `${WARUSE}. CSIS: 2,330 before the war, about 65% used by Jul 2026` }) },
    { equipment: "thaad", count: r(100, 250, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, date: DEC, note: `${WARUSE}; 350-500 before the war` }) },
    { equipment: "sm-3", count: r(150, 300, W("RIM-161_Standard_Missile_3"), { estimate: true, date: DEC, note: WARUSE }) },
    { equipment: "sm-6", count: r(250, 500, W("RIM-66_Standard"), { estimate: true, date: DEC, note: WARUSE }) },
    { equipment: "sm-2", count: r(800, 1600, W("RIM-66_Standard"), { estimate: true, date: DEC, note: WARUSE }) },
    { equipment: "tomahawk", count: r(2500, 3500, W("Tomahawk_(missile)"), { estimate: true, date: DEC, note: `${WARUSE}; whole US Navy stock` }) },
    { equipment: "jassm-er", count: r(2000, 3500, W("AGM-158_JASSM"), { estimate: true, date: DEC, note: WARUSE }) },
    { equipment: "gbu-57", count: r(5, 15, W("GBU-57A/B_MOP"), { estimate: true, date: DEC, note: WARUSE }) },
    { equipment: "gbu-31", count: r(10000, 30000, W("GBU-31"), { estimate: true }) },
    { equipment: "agm-88", count: r(1000, 3000, W("AGM-88_HARM"), { estimate: true }) },
    { equipment: "harpoon", count: r(300, 700, HARPOON_NEW, { estimate: true, date: ISR_READ, note: "Game estimate: the number of missiles for aircraft in US stores is not published; the 300 built in the last contract (Apr 2026) went mainly to other countries" }) },
    { equipment: "harpoon-ship", count: r(100, 400, W("Harpoon_(missile)"), { estimate: true, date: SUBS_READ, note: "Game estimate: eight on each of the 28 oldest destroyers, and some in store" }) },
    { equipment: "gbu-39", count: r(4000, 10000, W("GBU-39_Small_Diameter_Bomb"), { estimate: true, date: WEASEL_READ, note: `${WARUSE}; more than 17,000 built for all buyers` }) },
    { equipment: "gbu-38", count: r(10000, 30000, W("Joint_Direct_Attack_Munition"), { estimate: true, date: WEASEL_READ, note: "Game estimate: 550,000 JDAM kits of all sizes built by Jan 2024" }) },
    { equipment: "mald", count: r(1000, 3000, W("ADM-160_MALD"), { estimate: true, date: "2026-12-24", note: `${WARUSE}; the 1,000th MALD-J was delivered in May 2014 and production went on; MALD wreckage was found in Iran in Sep 2026` }) },
    { equipment: "prsm", count: fires(10, 60, SPENT, "Game estimate: nearly all were fired at Iran by August 2026; a few new ones came since. Until 30 Dec 2026 the game had 50 to 200") },
    { equipment: "atacms", count: fires(40, 200, SPENT, "Game estimate: nearly all were fired at Iran by August 2026, and the US Army no longer buys new ones. Until 30 Dec 2026 the game had 500 to 1,500") },
    { equipment: "gmlrs", count: fires(5000, 15000, MADE.gmlrs, "Game estimate: the stock is not published. The factory can build 14,000 a year for all buyers") },
    { equipment: "er-gmlrs", count: fires(20, 100, ER_GMLRS, "Game estimate: the first ones from the factory; they were approved for production in October 2026") },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "gmlrs", perDay: fires(10, 25, MADE.gmlrs, "Game estimate: the US part of the 14,000 a year (38 a day) that the factory can build for all buyers") },
    { equipment: "prsm", perDay: fires(0.3, 1, CSIS_NOV, "Game estimate: 964 are on order from the budgets of 2024 to 2026; how many come each day is not published") },
    { equipment: "patriot-pac3", perDay: n(0.6, MADE.pac3, { estimate: true, date: SUPPLY_READ, note: "Game estimate: this country's part of the 620 built in 2025 for all buyers (about 1.7 a day)" }) },
    { equipment: "thaad", perDay: r(0.1, 0.26, MADE.thaad, { estimate: true, date: SUPPLY_READ, note: "96 a year are built, for the US and other buyers; 400 a year are planned" }) },
    { equipment: "sm-6", perDay: r(0.34, 0.68, MADE.rtx, { estimate: true, date: SUPPLY_READ, note: "Worked out from the plan: more than 500 a year, two to four times what is built now" }) },
    { equipment: "tomahawk", perDay: r(0.7, 1.4, MADE.rtx, { estimate: true, date: SUPPLY_READ, note: "Worked out from the plan: more than 1,000 a year, two to four times what is built now" }) },
  ],
  strengths: [
    "Stealth aircraft (F-35, B-2, and F-22s at home) that Iran's battered air defence cannot reliably see.",
    "About 200 tankers in Europe and the Middle East: aircraft can reach anywhere in Iran.",
    "Photo and radar satellites, U-2s, RC-135s and drones: the best picture of the battlefield by far.",
    "MQ-4C Tritons search the sea for a day at a time, 500 km all around them.",
    "P-8A Poseidons search the sea too, and sink ships with Harpoon missiles from more than 100 km away.",
    "Missile-warning satellites (SBIRS) see every ballistic missile launch, and roughly where it came from.",
    "Ship-based SM-3 and SM-6 add a layer of missile defence that can move.",
    "The GBU-57 is the only bomb able to reach Fordow.",
  ],
  weaknesses: [
    "Interceptors run out faster than they are built: about 65% of US Patriot missiles were used by Jul 2026.",
    "Ten months of war: most carriers are in repair, and the ships at sea have been deployed a long time.",
    "Bases in Iraq and Kuwait sit next to militias armed with drones and rockets.",
    "Carriers must stay away from Iran's coast-based anti-ship missiles.",
    "Depends on host countries agreeing to the use of their bases.",
  ],
  doctrine: [
    "Protects first: its own bases and ships, then Israel and the Persian Gulf partners.",
    "Opens with suppression of air defence (EA-18G, HARM, cruise missiles), then hunts launchers.",
    "Uses B-2s with GBU-57s only for the deepest sites.",
    "Rations SM-3 and THAAD for long-range ballistic missiles; Patriot and SM-6 for the rest.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 0, gapH: 12, most: 4 }, scouts: 4, patrols: { areas: 2, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.5,
    air: { gapH: 8, baseGapH: 18, groups: 1, maxRisk: 0.35, joint: true },
    wants: { missile: 3, "air-defence": 2, air: 1.5, naval: 1, command: 1, army: 1, ships: 1.5 },
    against: { IRN: 1.5 }, guards: ["air", "naval"],
  },
  politics: { stays: true, support: 100, why: "Leads the coalition." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "Link 16 on its aircraft, ships and air defence. CEC lets Aegis ships fire on what other ships and E-2D radar planes see, without seeing it themselves. Since 12 Jan 2026 it runs the regional air defence cell at Al Udeid.", source: "https://en.wikipedia.org/wiki/Cooperative_Engagement_Capability", post: { base: "USA:caoc", what: "The Combined Air Operations Center at Al Udeid directs coalition air power, and the regional air defence cell inside it (MEAD-CDOC) shares warnings among the partners since 13 Jan 2026. US command can also run from Shaw Air Force Base in South Carolina (first done on 28 Sep 2019), so US forces stay linked to each other.", ifCut: "own", source: "https://www.af.mil/News/Article-Display/Article/1982367/afcent-executes-command-and-control-of-afcent-from-shaw-afb-us/" } },
  sinceThen: [
    "The war began on 28 Feb 2026. After about two months of strikes the Navy moved to a blockade of Iran's ports, which is still its main task in Dec 2026.",
    "About 100 US aircraft were lost or damaged by May 2026; most losses were drones (around 50 MQ-9s).",
    "CSIS: about 65% of the 2,330 US Patriot interceptors were used by Jul 2026; more than 1,000 Patriots fired in all.",
    "A ceasefire on 8 Jul 2026 collapsed; Iran still attacks ships and bases (a Patriot radar in Bahrain was destroyed on 21 Nov 2026).",
  ],
  sources: [
    { title: "USNI News Fleet and Marine Tracker, 14 Dec 2026 (carrier and amphibious positions)", url: FLEET_DEC, date: DEC },
    { title: "The War Zone, 14 Dec 2026: where all 11 carriers are", url: CARRIERS_DEC, date: DEC },
    { title: "INSS, 6 Dec 2026: US force posture around Iran (destroyers, tankers, drones)", url: INSS_DEC, date: DEC },
    { title: "JFeed, 15 Dec 2026: OSINT count of 367 US combat aircraft around Iran", url: ORBAT_DEC, date: DEC },
    { title: "Air & Space Forces, Sep 2026: fighter squadrons rotating through the Middle East", url: ROTATE, date: DEC },
    { title: "ItaMilRadar, 14 Dec 2026: South Dakota F-16s on their way to the Middle East", url: F16_DEC, date: DEC },
    { title: "Task & Purpose, Jul 2026: the 480th Wild Weasel F-16s go back to the Middle East", url: WEASEL_JUL, date: WEASEL_READ },
    { title: "The Aviationist, 14 Jul 2026: F-22s home from the war", url: F22_HOME, date: DEC },
    { title: "USNI News, 14 Jul 2026: Ford starts its maintenance period", url: FORD_PIA, date: DEC },
    { title: "USNI News, 29 Sep 2026: Kennedy leaves the shipyard; Truman overhaul to 2031", url: JFK, date: DEC },
    { title: "19FortyFive, Nov 2026: Stennis overhaul running late", url: STENNIS_NOV, date: DEC },
    { title: "Stars and Stripes, 15 Mar 2026: Nimitz kept in service to 2027", url: NIMITZ_EXT, date: DEC },
    { title: "Stars and Stripes, 6 Jun 2026: Iwo Jima home after 10 months", url: IWO_HOME, date: DEC },
    { title: "USNI News, 18 Dec 2026: the Navy's blockade of Iran", url: NAVY_DEC, date: DEC },
    { title: "Military Times, 4 Aug 2026: nearly all ATACMS and PrSM missiles used in the war", url: SPENT, date: HIMARS_READ },
    { title: "Defence Industry Europe, 18 Nov 2026: 14,000 GMLRS rockets a year", url: MADE.gmlrs, date: HIMARS_READ },
    { title: "18th Field Artillery Brigade (Wikipedia): HIMARS battalions", url: W("18th_Field_Artillery_Brigade"), date: HIMARS_READ },
    { title: "Global Military, 2026 Iran war losses tracker (to 4 Dec 2026)", url: LOSSES, date: DEC },
    { title: "2026 Iran war (Wikipedia): CSIS interceptor figures", url: WAR, date: "2026-12-16" },
    { title: "THAAD (Wikipedia)", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "Air Force Times, 13 May 2026: about 135 MQ-9 Reapers left", url: FLEET_MQ9, date: REAPERS },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
