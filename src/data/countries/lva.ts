import { LVA_ARMY, LVA_GUESTS } from "../armies/baltic";
import { r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/** Latvia on 20 Dec 2026, with the Spanish air defence unit that is based there for NATO. */
const READ = "2026-12-25";
const LNAF = W("Latvian_National_Armed_Forces");
const SPAIN = "https://emad.defensa.gob.es/en/operaciones/operaciones-en-el-exterior/36_Persistent_Effort/36.6_UDAA_Letonia/";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const LVA: CountryForces = {
  id: "LVA",
  mapId: "428",
  name: "Latvia",
  forces: "Latvian National Armed Forces and a Spanish air defence unit under NATO command",
  asOf: TODAY,
  summary:
    "In the middle of the three Baltic states, with borders with both Russia and Belarus. It has ordered IRIS-T, HIMARS " +
    "and coastal missiles, but none of them has arrived. Until then a Spanish NASAMS battery at Lielvārde guards it, and " +
    "a Canadian-led brigade of 14 nations stands on its soil.",
  bases: [
    { id: "lielvarde", name: "Lielvārde air base", lat: 56.778, lon: 24.854, kind: "air", source: OA("EVGA") },
    { id: "adazi", name: "Ādaži army base", lat: 57.08, lon: 24.33, kind: "army", source: NE, note: "Approximate: position of the town." },
    ...LVA_ARMY.bases,
  ],
  units: [
    { id: "nasams", name: "Spanish NASAMS battery", equipment: "nasams", base: "lielvarde", count: est(1, 1, SPAIN, "a Spanish unit, there since June 2022 and relieved every few months") },
    ...LVA_ARMY.units,
    ...LVA_GUESTS,
  ],
  stocks: [
    { equipment: "nasams", count: est(24, 60, SPAIN, "Game estimate: one to two loads") },
  ],
  supply: [],
  strengths: [
    "Troops of many NATO countries are in the country.",
    "Lielvārde is a modern air base that allies can use.",
  ],
  weaknesses: [
    "No combat aircraft and no long-range weapons yet.",
    "One medium-range battery, and it is Spain's.",
    "Borders with both Russia and Belarus.",
  ],
  doctrine: [
    "Defends its own land and the bases its allies use.",
    "Does not strike: it has nothing that reaches far enough.",
  ],
  playbook: { posture: "defend", scouts: 0, hides: false, decoys: 0, saveBelow: 0.8, wants: {}, guards: ["air", "army"] },
  politics: { stays: false, support: 95, why: "Sees the war as one for its own existence." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: false,
    how: "Its radars and the Spanish battery at Lielvārde work in NATO's integrated air and missile defence.",
    source: SPAIN,
    post: { base: "DEU:caoc-uedem", what: "The air operations centre at Uedem runs the air policing of the Baltic states and joins them to the rest of NATO.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem" },
  },
  sinceThen: [],
  sources: [
    { title: "Spanish air defence unit in Latvia (Spanish Defence Staff)", url: SPAIN, date: READ },
    { title: "Latvian National Armed Forces (Wikipedia)", url: LNAF, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/LV/", date: READ },
  ],
  airlift: false,
  approved: null,
};
