import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, PRE_WAR, W, WAF } from "./sources";

/** United Arab Emirates, as it stood on 27 Feb 2026. Read 16 Dec 2026. */
const UAEAF = W("United_Arab_Emirates_Air_Force");
const PATRIOT = W("MIM-104_Patriot");

export const ARE: CountryForces = {
  id: "ARE",
  mapId: "784",
  name: "United Arab Emirates",
  forces: "UAE Armed Forces (Air Force and Air Defence, Navy)",
  asOf: PRE_WAR,
  summary:
    "A small, rich and well-equipped force: modern F-16 Block 60s and Mirages, Saab GlobalEye radar " +
    "planes, and the only Gulf state besides Saudi Arabia with THAAD. Its cities, oil and Al Dhafra " +
    "(home to US aircraft) are within reach of Iran's short-range missiles.",
  bases: [
    { id: "al-dhafra", name: "Al Dhafra Air Base", lat: 24.248, lon: 54.548, kind: "air", source: OA("OMAM") },
    { id: "al-minhad", name: "Al Minhad Air Base", lat: 25.027, lon: 55.366, kind: "air", source: OA("OMDM") },
    { id: "liwa", name: "Liwa Air Base", lat: 23.651, lon: 53.824, kind: "air", source: OA("OMLW") },
    { id: "sweihan", name: "Sweihan Air Base", lat: 24.527, lon: 54.975, kind: "air", source: W("Sweihan_Air_Base"), note: "Drone base." },
    { id: "abu-dhabi-ad", name: "Air defence sites, Abu Dhabi", lat: 24.42, lon: 54.45, kind: "air-defence", source: NE, note: "Game position near the capital." },
    { id: "dubai-ad", name: "Air defence sites, Dubai", lat: 25.15, lon: 55.3, kind: "air-defence", source: NE, note: "Game position." },
    { id: "abu-dhabi-naval", name: "Abu Dhabi naval base", lat: 24.52, lon: 54.39, kind: "naval", source: NE, note: "Approximate." },
    { id: "ruwais", name: "Ruwais refinery and port", lat: 24.11, lon: 52.73, kind: "oil", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "f16", name: "F-16E/F Block 60 wing", equipment: "f-16", base: "al-dhafra", count: n(76, UAEAF, { note: `${WAF}: 55 E and 21 F` }) },
    { id: "mirage", name: "Mirage 2000-9 wing", equipment: "mirage-2000-9", base: "al-minhad", count: n(59, UAEAF, { note: `${WAF}: 44 single-seat and 15 two-seat` }) },
    { id: "mrtt", name: "A330 MRTT tankers", equipment: "a330-mrtt", base: "al-dhafra", count: n(5, UAEAF, { note: WAF }) },
    { id: "globaleye", name: "GlobalEye early warning", equipment: "globaleye", base: "al-dhafra", count: n(5, W("Saab_GlobalEye"), { note: "5 ordered; most delivered by 2026" }) },
    { id: "wing-loong", name: "Wing Loong II drones", equipment: "wing-loong-2", base: "sweihan", count: r(15, 30, W("CAIG_Wing_Loong_II"), { estimate: true }) },
    { id: "thaad", name: "THAAD batteries", equipment: "thaad", base: "abu-dhabi-ad", count: n(2, W("Terminal_High_Altitude_Area_Defense")) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac3", base: "dubai-ad", count: r(8, 12, PATRIOT, { estimate: true, note: "based on interceptor purchases" }) },
    { id: "km-sam", name: "KM-SAM (Cheongung II) batteries", equipment: "km-sam", base: "abu-dhabi-ad", count: r(0, 4, W("KM-SAM"), { note: "12 ordered in 2022; deliveries began 2024-25", estimate: true }) },
    { id: "pantsir", name: "Pantsir-S1 vehicles", equipment: "pantsir-s1", base: "al-dhafra", count: n(42, W("Pantsir_missile_system")) },
  ],
  stocks: [
    { equipment: "thaad", count: r(96, 192, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, note: "96 in the 2011 deal, more ordered later; some used in January 2022" }) },
    { equipment: "patriot-pac3", count: n(740, PATRIOT, { note: "288 PAC-3 (2014) and 452 PAC-3 MSE (2019) bought; stock after use is lower" }) },
    { equipment: "patriot-pac2", count: n(216, PATRIOT, { note: "216 GEM-T bought in 2014" }) },
    { equipment: "km-sam", count: r(0, 100, W("KM-SAM"), { estimate: true }) },
    { equipment: "pantsir-s1", count: r(400, 600, W("Pantsir_missile_system"), { estimate: true, note: "12 ready missiles per vehicle plus reloads" }) },
  ],
  strengths: [
    "Modern US and French fighters and its own airborne radar (GlobalEye).",
    "THAAD and Patriot cover the main cities; the US adds more at Al Dhafra.",
    "Combat experience in Yemen and Libya; trained with US forces for decades.",
  ],
  weaknesses: [
    "Its cities, ports and oil sites are 150-300 km from Iran's coast: very short warning time.",
    "Few interceptors compared with what Iran can fire; THAAD was already used against the Houthis in 2022.",
    "Small population: pilots and crews are few.",
  ],
  doctrine: [
    "Protects first: Abu Dhabi, Dubai, the oil and gas sites and Al Dhafra.",
    "Prefers to defend rather than strike Iran directly; strikes only alongside the US.",
    "Uses THAAD for ballistic missiles aimed at cities, Patriot for the rest, Pantsir for drones.",
  ],
  sinceThen: [
    "The UAE joined the coalition against Iran in the 2026 war.",
  ],
  sources: [
    { title: "United Arab Emirates Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: UAEAF, date: "2026-12-16" },
    { title: "MIM-104 Patriot (Wikipedia): operator purchases", url: PATRIOT, date: "2026-12-16" },
    { title: "THAAD (Wikipedia): operators", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/AE/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
