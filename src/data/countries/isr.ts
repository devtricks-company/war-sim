import { ISR_ARMY } from "../armies/levant";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, NE, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * Israel on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described 27 Feb
 * 2026). Fighter numbers barely changed; drones and interceptors were used up. Interceptor stocks
 * are never published, so they are our estimates and marked as such.
 */
const SUBS_READ = "2026-12-26";
const IAF = W("Israeli_Air_Force");
const WAR = W("2026_Iran_war");

export const ISR: CountryForces = {
  id: "ISR",
  mapId: "376",
  name: "Israel",
  forces: "Israel Defense Forces (Israeli Air Force, Israeli Navy, Air Defence Command)",
  asOf: TODAY,
  summary:
    "The strongest air force in the region, with F-35Is and long-range strike experience over Iran, " +
    "and the most complete missile defence in the world: Arrow 3 in space, Arrow 2 and David's Sling " +
    "high up, Iron Dome low down. Its limit is interceptor stocks, which large salvos drain fast.",
  bases: [
    { id: "nevatim", name: "Nevatim Air Base", lat: 31.208, lon: 35.012, kind: "air", source: OA("LLNV") },
    { id: "ramon", name: "Ramon Air Base", lat: 30.776, lon: 34.667, kind: "air", source: OA("LLRM") },
    { id: "hatzerim", name: "Hatzerim Air Base", lat: 31.233, lon: 34.663, kind: "air", source: OA("LLHB") },
    { id: "tel-nof", name: "Tel Nof Air Base", lat: 31.84, lon: 34.822, kind: "air", source: OA("LLEK") },
    { id: "ramat-david", name: "Ramat David Air Base", lat: 32.665, lon: 35.18, kind: "air", source: OA("LLRD") },
    { id: "hatzor", name: "Hatzor Air Base", lat: 31.763, lon: 34.727, kind: "air", source: OA("LLHS") },
    { id: "palmachim", name: "Palmachim Air Base and space launch site", lat: 31.898, lon: 34.691, kind: "air", source: W("Palmachim_Airbase") },
    { id: "haifa", name: "Haifa naval base", lat: 32.82, lon: 35.0, kind: "naval", source: NE, note: "Approximate: port position." },
    { id: "kirya", name: "Kirya (General Staff, Tel Aviv)", lat: 32.074, lon: 34.787, kind: "command", source: NE, note: "Approximate." },
    { id: "ad-centre", name: "Air defence sites, centre", lat: 31.95, lon: 34.85, kind: "air-defence", source: NE, note: "Game position: batteries cover Tel Aviv and Jerusalem." },
    { id: "ad-north", name: "Air defence sites, north", lat: 32.8, lon: 35.2, kind: "air-defence", source: NE, note: "Game position: covers Haifa and the Lebanese border." },
    { id: "ad-south", name: "Air defence sites, south", lat: 31.0, lon: 34.9, kind: "air-defence", source: NE, note: "Game position: covers the Negev bases and Dimona." },
    { id: "dimona", name: "Shimon Peres Negev Nuclear Research Center (Dimona)", lat: 31.001, lon: 35.146, kind: "nuclear", source: W("Shimon_Peres_Negev_Nuclear_Research_Center") },
    ...ISR_ARMY.bases,
  ],
  units: [
    { id: "f35i", name: "F-35I Adir squadrons", equipment: "f-35a", base: "nevatim", count: n(48, IAF, { note: WAF }) },
    { id: "f15i", name: "F-15I Ra'am squadron", equipment: "f-15e", base: "hatzerim", count: n(25, IAF, { note: WAF }) },
    { id: "f15c", name: "F-15A/B/C/D Baz squadrons", equipment: "f-15c", base: "tel-nof", count: n(87, IAF, { note: `${WAF}: 66 single-seat and 21 two-seat` }) },
    { id: "f16-ramon", name: "F-16I Sufa squadrons", equipment: "f-16", base: "ramon", count: n(98, IAF, { note: "F-16I total; WAF lists 173 F-16C/I and 49 D" }) },
    { id: "f16-ramat", name: "F-16C/D Barak squadrons", equipment: "f-16", base: "ramat-david", count: n(124, IAF, { note: "remaining F-16C/D of the WAF total of 222" }) },
    { id: "tankers", name: "Boeing 707 Re'em tankers", equipment: "kc-135r", base: "nevatim", count: n(7, IAF, { note: `${WAF}. Modelled as KC-135R: same airframe family` }) },
    { id: "aew", name: "G550 Eitam early warning", equipment: "g550-eitam", base: "nevatim", count: n(2, IAF, { note: WAF }) },
    { id: "heron", name: "Heron TP (Eitan) drones", equipment: "heron-tp", base: "palmachim", count: r(7, 17, W("IAI_Eitan"), { estimate: true, date: "2026-12-20", note: "3 Eitan losses documented in 2026" }) },
    { id: "hermes", name: "Hermes 900 drones", equipment: "hermes-900", base: "palmachim", count: r(5, 14, W("Elbit_Hermes_900"), { estimate: true, date: "2026-12-20", note: "8 Hermes 900 losses documented in 2026; replacements arrive" }) },
    { id: "arrow3", name: "Arrow 3 batteries", equipment: "arrow-3", base: "ad-centre", count: r(2, 3, W("Arrow_3"), { estimate: true }) },
    { id: "arrow2", name: "Arrow 2 batteries", equipment: "arrow-2", base: "ad-south", count: r(2, 3, W("Arrow_(missile)"), { estimate: true }) },
    { id: "davids-sling", name: "David's Sling batteries", equipment: "davids-sling", base: "ad-centre", count: r(2, 4, W("David's_Sling"), { estimate: true }) },
    { id: "iron-dome-c", name: "Iron Dome batteries, centre and south", equipment: "iron-dome", base: "ad-centre", count: n(5, W("Iron_Dome"), { estimate: true, note: "half of 10 batteries (Wikipedia)" }) },
    { id: "iron-dome-n", name: "Iron Dome batteries, north", equipment: "iron-dome", base: "ad-north", count: n(5, W("Iron_Dome"), { estimate: true, note: "half of 10 batteries" }) },
    { id: "green-pine", name: "Green Pine radars", equipment: "green-pine", base: "ad-centre", count: r(2, 4, W("Arrow_(missile)"), { estimate: true }) },
    { id: "saar6", name: "Sa'ar 6 corvettes", equipment: "saar-6", base: "haifa", count: n(4, W("Sa'ar_6-class_corvette")) },
    { id: "saar5", name: "Sa'ar 5 corvettes", equipment: "saar-5", base: "haifa", count: n(3, W("Sa'ar_5-class_corvette")) },
    { id: "ofek-o", name: "Ofek optical satellites", equipment: "ofek-optical", base: "palmachim", count: r(2, 4, W("Ofeq"), { estimate: true }) },
    { id: "ofek-r", name: "Ofek radar satellites", equipment: "ofek-radar", base: "palmachim", count: r(1, 2, W("Ofeq"), { estimate: true }) },
    { id: "lora", name: "LORA missile launchers", equipment: "lora", base: "ad-south", count: r(2, 6, W("LORA_(missile)"), { estimate: true }) },
    // Submarines (step 14).
    { id: "dolphin", name: "Dolphin-class submarines", equipment: "dolphin", base: "haifa", count: r(2, 4, W("Dolphin-class_submarine"), { estimate: true, date: SUBS_READ, note: "Game estimate of those ready to sail: six in all, the newest, Drakon, arrived in September 2026" }) },
    ...ISR_ARMY.units,
  ],
  stocks: [
    { equipment: "harpoon-ship", count: r(16, 60, W("Harpoon_(missile)"), { estimate: true, date: SUBS_READ, note: "Game estimate: eight on each older corvette, and some in store" }) },
    { equipment: "blue-spear", count: r(32, 90, W("Gabriel_(missile)"), { estimate: true, date: SUBS_READ, note: "Game estimate: eight on each Sa'ar 6, and some in store. Israel calls it Gabriel V" }) },
    { equipment: "arrow-3", count: r(20, 80, WAR, { estimate: true, date: "2026-12-20", note: `${"Game estimate after ten months of war: what was there before, less what was used, plus resupply"}; no public number` }) },
    { equipment: "arrow-2", count: r(20, 80, WAR, { estimate: true, date: "2026-12-20", note: `${"Game estimate after ten months of war: what was there before, less what was used, plus resupply"}; no public number` }) },
    { equipment: "davids-sling", count: r(50, 150, W("David's_Sling"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "iron-dome", count: r(800, 1800, W("Iron_Dome"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "rampage", count: r(100, 400, W("Rampage_(missile)"), { estimate: true }) },
    { equipment: "lora", count: r(20, 60, W("LORA_(missile)"), { estimate: true }) },
    { equipment: "gbu-31", count: r(2000, 6000, W("GBU-31"), { estimate: true, note: "US deliveries since 2023 are in the thousands" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "iron-dome", perDay: r(5, 15, W("Iron_Dome"), { estimate: true, date: SUPPLY_READ, note: "Game estimate: no production rate is published" }) },
    { equipment: "arrow-3", perDay: r(0.1, 0.3, MADE.arrow, { estimate: true, date: SUPPLY_READ, note: "Game estimate: production is being raised, no numbers are published" }) },
    { equipment: "arrow-2", perDay: r(0.1, 0.3, MADE.arrow, { estimate: true, date: SUPPLY_READ, note: "Game estimate: production is being raised, no numbers are published" }) },
    { equipment: "gbu-31", perDay: r(20, 60, W("GBU-31"), { estimate: true, date: SUPPLY_READ, note: "Game estimate: US deliveries since 2023 are in the thousands" }) },
  ],
  strengths: [
    "F-35Is and F-15Is with real experience striking Iran (October 2024, June 2025).",
    "Four layers of missile defence, the most complete in the world, joined to US radars and ships.",
    "Own reconnaissance satellites and the best intelligence on Iran in the region.",
    "Close coordination with US forces, including US THAAD batteries in Israel.",
  ],
  weaknesses: [
    "Small country: a few air bases and cities hold most of what matters.",
    "Interceptor stocks are limited and slow to rebuild; Arrow interceptors cost millions each.",
    "Iran is 1,000-1,500 km away: strikes need tankers, and Israel has only seven old ones.",
    "Fronts in Lebanon, Yemen, Iraq and Iran at the same time split the defence.",
  ],
  doctrine: [
    "Protects first: cities, air bases (Nevatim, Tel Nof, Ramat David) and the Dimona centre.",
    "Strikes first at what threatens it most: launchers, air defence, then leadership and nuclear sites.",
    "Uses Arrow 3 against long-range missiles early, saving Arrow 2 and David's Sling for what gets through.",
    "Lets Iron Dome ignore rockets heading for open ground.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 1, gapH: 24, most: 1 }, scouts: 3, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.5,
    air: { gapH: 10, baseGapH: 24, groups: 1, maxRisk: 0.35 },
    wants: { missile: 3, "air-defence": 2, air: 1.5, army: 1.5, command: 1, naval: 1 },
    against: { LBN: 1.4, IRN: 1.3 }, guards: ["air", "command", "nuclear"],
  },
  politics: { stays: true, support: 100, why: "Fights for its own safety and does not depend on the coalition." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "Its own network joins Arrow, David's Sling and Iron Dome with Green Pine radars and Eitam radar planes. Part of the US Central Command since 2021, so it shares warning with the US and the Persian Gulf states.", source: "https://jinsa.org/wp-content/uploads/2026/03/The-Eroding-Shield-3.26.pdf", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. Israel keeps its own national network.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "From 28 Feb 2026 Israel struck Iran together with the US; Iran fired about 650 ballistic missiles at Israel.",
    "About 24 Israeli aircraft were lost or damaged, mostly drones (21 drone losses documented by 4 Dec 2026).",
    "A new war with Hezbollah ran alongside; a renewed ceasefire in Lebanon was announced on 19 Jun 2026.",
    "The Houthis have fired at Israel since 28 Mar 2026.",
  ],
  sources: [
    { title: "Israeli Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: IAF, date: "2026-12-16" },
    { title: "Iron Dome (Wikipedia)", url: W("Iron_Dome"), date: "2026-12-16" },
    { title: "Arrow 3 (Wikipedia)", url: W("Arrow_3"), date: "2026-12-16" },
    { title: "2026 Iran war (Wikipedia)", url: WAR, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/IL/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
