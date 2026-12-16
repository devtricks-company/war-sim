import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { CSIS, NE, OA, PRE_WAR, W, WAF } from "./sources";

/**
 * Iran, as it stood on 27 Feb 2026. Read 16 Dec 2026.
 * Missile totals: JINSA (6 Mar 2026, quoted in the 2026 Iran war article) gives about 2,000
 * medium-range and 6,000-8,000 short-range missiles and about 400 launchers before the war.
 * The split between missile types is our estimate; every split number is marked as one.
 */
const IRIAF = W("Islamic_Republic_of_Iran_Air_Force");
const WAR = W("2026_Iran_war");
const BMP = W("Ballistic_missile_program_of_Iran");
const SPLIT = "Game estimate: JINSA pre-war total split by type using CSIS profiles";

export const IRN: CountryForces = {
  id: "IRN",
  mapId: "364",
  name: "Iran",
  forces: "Armed forces of the Islamic Republic of Iran (Army, Air Force, IRGC Aerospace Force, IRGC Navy)",
  asOf: PRE_WAR,
  summary:
    "The largest missile and drone force in the Middle East, with an old air force. Its punch is " +
    "thousands of ballistic missiles and one-way attack drones; its weak spot is defending its own " +
    "sky: Israeli strikes in October 2024 and the twelve-day war of June 2025 (when the US also " +
    "bombed Fordow, Natanz and Isfahan) wrecked much of its long-range air defence.",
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
    { id: "kharg", name: "Kharg Island oil terminal", lat: 29.245, lon: 50.31, kind: "oil", source: W("Kharg_Island") },
  ],
  units: [
    { id: "f14", name: "F-14A squadrons", equipment: "f-14a", base: "isfahan", count: r(20, 25, IRIAF, { note: `${WAF}: up to 25 flyable` }) },
    { id: "mig29", name: "MiG-29 squadrons", equipment: "mig-29", base: "mehrabad", count: n(24, IRIAF, { note: WAF }) },
    { id: "f4-bushehr", name: "F-4D/E squadrons, Bushehr", equipment: "f-4e", base: "bushehr", count: n(21, IRIAF, { estimate: true, note: "63 F-4 in total (WAF), shared between Bushehr, Bandar Abbas and Hamadan" }) },
    { id: "f4-bandar", name: "F-4 squadron, Bandar Abbas", equipment: "f-4e", base: "bandar-abbas", count: n(21, IRIAF, { estimate: true, note: "share of 63" }) },
    { id: "f4-hamadan", name: "F-4 squadrons, Hamadan", equipment: "f-4e", base: "hamadan", count: n(21, IRIAF, { estimate: true, note: "share of 63" }) },
    { id: "su24", name: "Su-24MK squadrons", equipment: "su-24mk", base: "shiraz", count: n(21, IRIAF, { note: WAF }) },
    { id: "su25", name: "IRGC Su-25 squadron", equipment: "su-25", base: "kermanshah", count: r(7, 10, IRIAF, { estimate: true }) },
    // Missiles: launchers, by brigade. JINSA: about 400 launchers in total.
    { id: "srbm-west", name: "IRGC short-range missile brigades, west", equipment: "fateh-110", base: "kermanshah", count: r(80, 120, WAR, { estimate: true, note: "launchers; share of about 400" }) },
    { id: "srbm-south", name: "IRGC short-range missile brigades, south", equipment: "zolfaghar", base: "shiraz-missile", count: r(60, 100, WAR, { estimate: true, note: "launchers; share of about 400" }) },
    { id: "mrbm-west", name: "IRGC medium-range missile brigades, Khorramabad", equipment: "ghadr", base: "khorramabad", count: r(40, 70, WAR, { estimate: true, note: "launchers; share of about 400" }) },
    { id: "mrbm-north", name: "IRGC medium-range missile brigades, Tabriz", equipment: "emad", base: "tabriz-missile", count: r(30, 50, WAR, { estimate: true, note: "launchers; share of about 400" }) },
    { id: "mrbm-solid", name: "Solid-fuel medium-range brigades", equipment: "kheibar-shekan", base: "kermanshah", count: r(20, 40, WAR, { estimate: true, note: "launchers; share of about 400" }) },
    { id: "sejjil", name: "Sejjil brigade", equipment: "sejjil", base: "semnan", count: r(5, 15, BMP, { estimate: true }) },
    { id: "cruise", name: "Cruise missile batteries", equipment: "paveh", base: "khorramabad", count: r(10, 30, CSIS("paveh"), { estimate: true, note: "launchers" }) },
    { id: "drones", name: "IRGC one-way drone units", equipment: "shahed-136", base: "shiraz-missile", count: r(30, 80, WAR, { estimate: true, note: "launch racks of 5" }) },
    { id: "mohajer", name: "Mohajer-6 reconnaissance drones", equipment: "mohajer-6", base: "bandar-abbas", count: r(20, 40, W("Qods_Mohajer-6"), { estimate: true }) },
    { id: "shahed129", name: "Shahed-129 armed drones", equipment: "shahed-129", base: "kermanshah", count: r(10, 25, W("Shahed_129"), { estimate: true }) },
    // Air defence
    { id: "bavar", name: "Bavar-373 batteries", equipment: "bavar-373", base: "tehran-ad", count: r(2, 6, W("Bavar-373"), { estimate: true }) },
    { id: "s300", name: "S-300PMU2 batteries", equipment: "s-300pmu2", base: "isfahan", count: r(0, 2, W("S-300_missile_system"), { note: "4 delivered in 2016; Israel's October 2024 strikes disabled most of them" }) },
    { id: "khordad", name: "3rd Khordad batteries", equipment: "khordad-3", base: "bushehr", count: r(6, 12, W("3rd_Khordad"), { estimate: true }) },
    { id: "tor", name: "Tor-M1 batteries", equipment: "tor-m1", base: "natanz", count: n(29, W("Tor_missile_system"), { note: "IISS 2025: 29 launchers" }) },
    // Navy
    { id: "moudge", name: "Moudge-class frigates", equipment: "moudge", base: "bandar-abbas", count: r(3, 5, W("Moudge-class_frigate"), { estimate: true, note: "Sahand capsized in 2024" }) },
    { id: "noor-ships", name: "IRGC Navy anti-ship missile batteries", equipment: "noor", base: "bandar-abbas", count: r(20, 40, W("Noor_(missile)"), { estimate: true, note: "coastal launchers and fast boats" }) },
    { id: "satellite", name: "Noor-3 reconnaissance satellite", equipment: "noor-3", base: "semnan", count: n(1, W("Noor_(satellite)")) },
  ],
  stocks: [
    { equipment: "fateh-110", count: r(3000, 4000, WAR, { estimate: true, note: `${SPLIT}; short-range total 6,000-8,000` }) },
    { equipment: "zolfaghar", count: r(1500, 2000, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "dezful", count: r(300, 500, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "qiam-1", count: r(1200, 1500, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "ghadr", count: r(600, 800, WAR, { estimate: true, note: `${SPLIT}; medium-range total about 2,000` }) },
    { equipment: "emad", count: r(400, 600, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "shahab-3", count: r(100, 200, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "kheibar-shekan", count: r(200, 400, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "sejjil", count: r(50, 100, WAR, { estimate: true, note: SPLIT }) },
    { equipment: "fattah-1", count: r(20, 60, CSIS("fattah-1"), { estimate: true }) },
    { equipment: "khorramshahr", count: r(20, 50, CSIS("khorramshahr"), { estimate: true }) },
    { equipment: "paveh", count: r(100, 300, CSIS("paveh"), { estimate: true }) },
    { equipment: "hoveyzeh", count: r(100, 300, CSIS("hoveyzeh"), { estimate: true }) },
    { equipment: "noor", count: r(300, 600, W("Noor_(missile)"), { estimate: true }) },
    { equipment: "shahed-136", count: r(3000, 10000, CSIS("shahed-136"), { estimate: true, note: "Iran can build hundreds a month" }) },
    { equipment: "shahed-238", count: r(100, 500, W("HESA_Shahed_136"), { estimate: true }) },
    { equipment: "bavar-373", count: r(50, 150, W("Bavar-373"), { estimate: true, note: "interceptors" }) },
    { equipment: "khordad-3", count: r(100, 300, W("3rd_Khordad"), { estimate: true, note: "interceptors" }) },
  ],
  strengths: [
    "About 8,000-10,000 ballistic missiles before the war (JINSA), enough to fire large salvos for weeks.",
    "Cheap one-way drones in the thousands, which use up expensive interceptors.",
    "Medium-range missiles reach Israel and every Gulf base; short-range missiles reach all Gulf states from the coast.",
    "Missile bases deep in mountains and tunnels; mobile launchers are hard to find.",
    "Partners in Yemen, Iraq and Lebanon can open more fronts.",
  ],
  weaknesses: [
    "Air force of 1970s-80s aircraft with little spare parts; no match for F-35s or F-22s.",
    "Long-range air defence badly damaged in October 2024 and June 2025.",
    "Few satellites: Iran depends on drones and partners to find targets far away.",
    "Launchers, not missiles, limit how fast it can fire: about 400 before the war.",
    "Oil export runs through Kharg Island, a single point that is easy to hit.",
  ],
  doctrine: [
    "Protects first: the leadership in Tehran, the nuclear sites (Natanz, Fordow) and the missile force.",
    "Answers an attack with large mixed salvos: drones first to load defences, then cruise and ballistic missiles together.",
    "Aims at air bases, air defence radars and oil sites of the states that host US forces.",
    "Keeps part of the missile force hidden in reserve, and asks partners to strike at the same time.",
    "Keeps its fighters close to home for defence; does not seek air battles over the Gulf.",
  ],
  sinceThen: [
    "From 28 Feb 2026 US and Israeli strikes hit missile bases, launchers and air defence; the US and Israel claim 190+ launchers destroyed.",
    "FDD (May 2026): Iran lost a third to a half of its missile force; a New York Times report says it kept about 70%.",
    "Ceasefires came and went; fighting continued into November 2026.",
  ],
  sources: [
    { title: "Islamic Republic of Iran Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: IRIAF, date: "2026-12-16" },
    { title: "2026 Iran war (Wikipedia), JINSA and IDF missile estimates", url: WAR, date: "2026-12-16" },
    { title: "Ballistic missile program of Iran (Wikipedia)", url: BMP, date: "2026-12-16" },
    { title: "CSIS Missile Threat: Iran", url: "https://missilethreat.csis.org/country/iran/", date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/IR/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
