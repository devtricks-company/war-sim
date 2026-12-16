import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, PRE_WAR, W } from "./sources";

/**
 * United States forces in the theatre, as they stood on 27 Feb 2026, after the build-up of
 * January-February 2026. Read 16 Dec 2026. Where reports give totals only ("over 100 fighters",
 * "100+ tankers"), the split between bases is our estimate and marked as one.
 */
const WAR = W("2026_Iran_war");
const SPLIT = "Game estimate: reported regional total split between bases";
const CVW = "Typical carrier air wing";

export const USA: CountryForces = {
  id: "USA",
  mapId: "840",
  name: "United States",
  forces: "US Central Command (CENTCOM) and forces sent to the region",
  asOf: PRE_WAR,
  summary:
    "The power that decides the war: two carrier groups, over a hundred land-based fighters including " +
    "F-22s and F-35s, more than a hundred tankers, stealth bombers within reach, and the only " +
    "bunker-busting bomb able to reach Iran's deepest sites. Its limits are distance and interceptor stocks.",
  bases: [
    { id: "al-udeid", name: "Al Udeid Air Base (CENTCOM forward HQ)", lat: 25.117, lon: 51.315, kind: "air", host: "QAT", source: OA("OTBH") },
    { id: "al-dhafra", name: "Al Dhafra Air Base", lat: 24.248, lon: 54.548, kind: "air", host: "ARE", source: OA("OMAM") },
    { id: "prince-sultan", name: "Prince Sultan Air Base", lat: 24.063, lon: 47.581, kind: "air", host: "SAU", source: OA("OEPS") },
    { id: "muwaffaq-salti", name: "Muwaffaq Salti Air Base", lat: 31.826, lon: 36.782, kind: "air", host: "JOR", source: OA("OJMS") },
    { id: "ali-al-salem", name: "Ali Al Salem Air Base", lat: 29.347, lon: 47.52, kind: "air", host: "KWT", source: OA("OKAS") },
    { id: "arifjan", name: "Camp Arifjan", lat: 28.878, lon: 48.158, kind: "army", host: "KWT", source: W("Camp_Arifjan") },
    { id: "nsa-bahrain", name: "Naval Support Activity Bahrain (Fifth Fleet HQ)", lat: 26.21, lon: 50.61, kind: "naval", host: "BHR", source: W("Naval_Support_Activity_Bahrain") },
    { id: "al-asad", name: "Al Asad Air Base", lat: 33.786, lon: 42.441, kind: "air", host: "IRQ", source: OA("ORAA") },
    { id: "erbil", name: "Erbil Air Base", lat: 36.236, lon: 43.947, kind: "air", host: "IRQ", source: OA("ORER") },
    { id: "israel-f22", name: "Air base in southern Israel (F-22 detachment)", lat: 29.94, lon: 34.936, kind: "air", host: "ISR", source: OA("LLOV"), note: "Reports say 'a base in Israel'; Ovda used as the game position." },
    { id: "israel-thaad", name: "THAAD site in Israel", lat: 31.2, lon: 35.0, kind: "air-defence", host: "ISR", source: NE, note: "Approximate; the real site is not public." },
    { id: "akrotiri", name: "RAF Akrotiri (UK base used by US aircraft)", lat: 34.59, lon: 32.988, kind: "air", host: "CYP", source: OA("LCRA") },
    { id: "diego-garcia", name: "Diego Garcia", lat: -7.313, lon: 72.411, kind: "air", host: "IOT", source: OA("FJDG"), note: "Bomber base 3,800 km from Iran." },
    { id: "lincoln-csg", name: "USS Abraham Lincoln carrier group (Arabian Sea)", lat: 21.5, lon: 62.5, kind: "naval", atSea: true, source: WAR, note: "At sea; position approximate." },
    { id: "ford-csg", name: "USS Gerald R. Ford carrier group (eastern Mediterranean)", lat: 33.6, lon: 33.6, kind: "naval", atSea: true, source: WAR, note: "At sea; position approximate." },
    { id: "home", name: "United States (forces based at home)", lat: 38.871, lon: -77.056, kind: "command", source: NE, note: "Pentagon; holds satellites and home-based bombers." },
  ],
  units: [
    // Land-based fighters: reports say over 100-120 in total.
    { id: "f22", name: "F-22A detachment", equipment: "f-22a", base: "israel-f22", count: n(12, WAR) },
    { id: "f35-dhafra", name: "F-35A squadron", equipment: "f-35a", base: "al-dhafra", count: r(12, 24, WAR, { estimate: true, note: SPLIT }) },
    { id: "f15e-salti", name: "F-15E squadrons", equipment: "f-15e", base: "muwaffaq-salti", count: r(24, 48, WAR, { estimate: true, note: `${SPLIT}; 50+ aircraft at Muwaffaq Salti` }) },
    { id: "f16-psab", name: "F-16 squadrons", equipment: "f-16", base: "prince-sultan", count: r(18, 36, WAR, { estimate: true, note: SPLIT }) },
    // Carriers
    { id: "cvn72", name: "USS Abraham Lincoln", equipment: "nimitz", base: "lincoln-csg", count: n(1, WAR) },
    { id: "cvw-lincoln-f35", name: "Lincoln air wing: F-35C", equipment: "f-35c", base: "lincoln-csg", count: n(10, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "cvw-lincoln-f18", name: "Lincoln air wing: F/A-18E/F", equipment: "fa-18ef", base: "lincoln-csg", count: n(36, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "cvw-lincoln-ea18", name: "Lincoln air wing: EA-18G", equipment: "ea-18g", base: "lincoln-csg", count: n(5, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "cvw-lincoln-e2", name: "Lincoln air wing: E-2D", equipment: "e-2d", base: "lincoln-csg", count: n(4, W("Nimitz-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "ddg-lincoln", name: "Lincoln group destroyers", equipment: "arleigh-burke", base: "lincoln-csg", count: n(3, WAR) },
    { id: "cvn78", name: "USS Gerald R. Ford", equipment: "ford", base: "ford-csg", count: n(1, WAR) },
    { id: "cvw-ford-f18", name: "Ford air wing: F/A-18E/F", equipment: "fa-18ef", base: "ford-csg", count: n(44, W("Gerald_R._Ford-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "cvw-ford-ea18", name: "Ford air wing: EA-18G", equipment: "ea-18g", base: "ford-csg", count: n(5, W("Gerald_R._Ford-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "cvw-ford-e2", name: "Ford air wing: E-2D", equipment: "e-2d", base: "ford-csg", count: n(4, W("Gerald_R._Ford-class_aircraft_carrier"), { estimate: true, note: CVW }) },
    { id: "ddg-ford", name: "Ford group destroyers", equipment: "arleigh-burke", base: "ford-csg", count: n(3, WAR) },
    { id: "ddg-bahrain", name: "Fifth Fleet destroyers", equipment: "arleigh-burke", base: "nsa-bahrain", count: r(2, 4, W("United_States_Fifth_Fleet"), { estimate: true, note: "16+ US Navy ships in the region in total" }) },
    // Support
    { id: "e3", name: "E-3 Sentry", equipment: "e-3", base: "prince-sultan", count: n(6, WAR) },
    { id: "kc135", name: "KC-135R tankers", equipment: "kc-135r", base: "al-udeid", count: r(60, 80, WAR, { estimate: true, note: `${SPLIT}; 100+ tankers in total` }) },
    { id: "kc46", name: "KC-46A tankers", equipment: "kc-46a", base: "prince-sultan", count: r(20, 40, WAR, { estimate: true, note: SPLIT }) },
    { id: "rc135", name: "RC-135 Rivet Joint", equipment: "rc-135", base: "al-udeid", count: r(2, 4, W("Boeing_RC-135"), { estimate: true }) },
    { id: "u2", name: "U-2S", equipment: "u-2s", base: "al-dhafra", count: r(2, 4, W("Lockheed_U-2"), { estimate: true }) },
    { id: "rq4", name: "RQ-4B Global Hawk", equipment: "rq-4b", base: "al-dhafra", count: r(2, 4, W("Northrop_Grumman_RQ-4_Global_Hawk"), { estimate: true }) },
    { id: "mq9", name: "MQ-9A Reaper", equipment: "mq-9a", base: "ali-al-salem", count: r(15, 30, W("General_Atomics_MQ-9_Reaper"), { estimate: true }) },
    // Bombers
    { id: "b2", name: "B-2A Spirit", equipment: "b-2a", base: "diego-garcia", count: r(0, 6, W("Northrop_B-2_Spirit"), { estimate: true, note: "B-2s can also fly from the US, as in June 2025" }) },
    { id: "b52", name: "B-52H", equipment: "b-52h", base: "diego-garcia", count: r(4, 6, W("Boeing_B-52_Stratofortress"), { estimate: true }) },
    // Air and missile defence
    { id: "thaad-isr", name: "THAAD battery in Israel", equipment: "thaad", base: "israel-thaad", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { note: "deployed since October 2024" }) },
    { id: "thaad-gulf", name: "THAAD batteries in the Gulf", equipment: "thaad", base: "prince-sultan", count: r(1, 2, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, note: "US Army has 8 batteries in total" }) },
    { id: "tpy2", name: "AN/TPY-2 radars", equipment: "tpy-2", base: "israel-thaad", count: r(2, 3, W("AN/TPY-2_transportable_radar"), { estimate: true }) },
    { id: "patriot-udeid", name: "Patriot batteries, Al Udeid", equipment: "patriot-pac3", base: "al-udeid", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-kwt", name: "Patriot batteries, Kuwait", equipment: "patriot-pac3", base: "arifjan", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-psab", name: "Patriot batteries, Prince Sultan", equipment: "patriot-pac3", base: "prince-sultan", count: r(2, 3, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-dhafra", name: "Patriot battery, Al Dhafra", equipment: "patriot-pac3", base: "al-dhafra", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-iraq", name: "Patriot battery, Iraq", equipment: "patriot-pac3", base: "al-asad", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    { id: "patriot-jor", name: "Patriot battery, Jordan", equipment: "patriot-pac3", base: "muwaffaq-salti", count: r(1, 2, W("MIM-104_Patriot"), { estimate: true }) },
    // Space
    { id: "kh11", name: "KH-11 reconnaissance satellites", equipment: "kh-11", base: "home", count: r(4, 5, W("KH-11_KENNEN"), { estimate: true }) },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: n(2330, WAR, { note: "CSIS: about 2,330 US Patriot interceptors before the war (whole US stock, not all in the region)" }) },
    { equipment: "thaad", count: r(350, 500, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, note: "about a quarter was used in June 2025" }) },
    { equipment: "sm-3", count: r(250, 400, W("RIM-161_Standard_Missile_3"), { estimate: true }) },
    { equipment: "sm-6", count: r(400, 700, W("RIM-66_Standard"), { estimate: true }) },
    { equipment: "sm-2", count: r(1000, 2000, W("RIM-66_Standard"), { estimate: true }) },
    { equipment: "tomahawk", count: r(3000, 4000, W("Tomahawk_(missile)"), { estimate: true, note: "whole US Navy stock" }) },
    { equipment: "jassm-er", count: r(2500, 4000, W("AGM-158_JASSM"), { estimate: true }) },
    { equipment: "gbu-57", count: r(10, 20, W("GBU-57A/B_MOP"), { estimate: true, note: "14 were dropped on Iran in June 2025" }) },
    { equipment: "gbu-31", count: r(10000, 30000, W("GBU-31"), { estimate: true }) },
    { equipment: "agm-88", count: r(1000, 3000, W("AGM-88_HARM"), { estimate: true }) },
    { equipment: "prsm", count: r(50, 200, W("Precision_Strike_Missile"), { estimate: true }) },
    { equipment: "atacms", count: r(500, 1500, W("MGM-140_ATACMS"), { estimate: true }) },
  ],
  strengths: [
    "Stealth aircraft (F-22, F-35, B-2) that Iran's damaged air defence cannot reliably see.",
    "Over 100 tankers: aircraft can reach anywhere in Iran.",
    "Satellites, U-2s, RC-135s and drones: the best picture of the battlefield by far.",
    "Ship-based SM-3 and SM-6 add a layer of missile defence that can move.",
    "The GBU-57 is the only bomb able to reach Fordow.",
  ],
  weaknesses: [
    "Interceptors run out faster than they are built: CSIS says about 65% of US Patriot missiles were used by July 2026.",
    "Bases in Iraq and Kuwait sit next to militias armed with drones and rockets.",
    "Carriers must stay away from Iran's coast-based anti-ship missiles.",
    "Depends on host countries agreeing to the use of their bases.",
  ],
  doctrine: [
    "Protects first: its own bases and ships, then Israel and the Gulf partners.",
    "Opens with suppression of air defence (EA-18G, HARM, cruise missiles), then hunts launchers.",
    "Uses B-2s with GBU-57s only for the deepest sites.",
    "Rations SM-3 and THAAD for long-range ballistic missiles; Patriot and SM-6 for the rest.",
  ],
  sinceThen: [
    "From 28 Feb 2026 the US struck Iran together with Israel.",
    "CSIS: about 65% of the 2,330 US Patriot interceptors were used between February and July 2026.",
    "Ceasefires came and went; fighting continued into November 2026.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia): US build-up and CSIS interceptor figures", url: WAR, date: "2026-12-16" },
    { title: "THAAD (Wikipedia)", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "United States Fifth Fleet (Wikipedia)", url: W("United_States_Fifth_Fleet"), date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
