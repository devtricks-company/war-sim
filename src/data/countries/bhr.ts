import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, PRE_WAR, W, WAF } from "./sources";

/** Bahrain, as it stood on 27 Feb 2026. Read 16 Dec 2026. */
const RBAF = W("Royal_Bahraini_Air_Force");

export const BHR: CountryForces = {
  id: "BHR",
  mapId: "048",
  name: "Bahrain",
  forces: "Bahrain Defence Force (Royal Bahraini Air Force, Navy, Air Defence)",
  asOf: PRE_WAR,
  summary:
    "An island state with a small F-16 force, newly upgraded to Block 70, and home of the US Fifth " +
    "Fleet. Its own air defence is light; it relies on US ships and Saudi Patriot cover.",
  bases: [
    { id: "isa", name: "Isa Air Base", lat: 25.918, lon: 50.591, kind: "air", source: OA("OBBS") },
    { id: "manama-ad", name: "Air defence sites, Manama", lat: 26.2, lon: 50.58, kind: "air-defence", source: NE, note: "Game position." },
    { id: "sitra", name: "Sitra refinery", lat: 26.15, lon: 50.62, kind: "oil", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "f16v", name: "F-16 Block 70 squadron", equipment: "f-16", base: "isa", count: n(16, RBAF, { note: "delivered from 2023" }) },
    { id: "f16c", name: "F-16C/D squadron", equipment: "f-16", base: "isa", count: n(20, RBAF, { note: WAF }) },
    { id: "hawk", name: "I-Hawk battery", equipment: "hawk", base: "manama-ad", count: r(1, 2, W("MIM-23_Hawk"), { estimate: true }) },
    { id: "patriot", name: "Patriot battery", equipment: "patriot-pac3", base: "manama-ad", count: r(0, 1, W("MIM-104_Patriot"), { estimate: true, note: "bought in 2019; delivery status not public" }) },
  ],
  stocks: [
    { equipment: "hawk", count: r(50, 100, W("MIM-23_Hawk"), { estimate: true }) },
    { equipment: "patriot-pac3", count: r(0, 60, W("MIM-104_Patriot"), { estimate: true }) },
  ],
  strengths: ["New F-16 Block 70s.", "US Fifth Fleet headquarters and its ships next door."],
  weaknesses: [
    "Very little air defence of its own.",
    "Small island: the Fifth Fleet base, the air base and the refinery are all close together.",
  ],
  doctrine: [
    "Protects first: Manama, the Fifth Fleet base and the refinery.",
    "Defends only, under the cover of US and Saudi forces.",
  ],
  sinceThen: ["Bahrain joined the coalition against Iran in the 2026 war."],
  sources: [
    { title: "Royal Bahraini Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: RBAF, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/BH/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
