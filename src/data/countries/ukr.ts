import { UKR_ARMY } from "../armies/ukraine";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, TODAY, W } from "./sources";

/**
 * Ukraine on 20 Dec 2026, in the fifth year of the war (roadmap step 12). Read 26 Dec 2026, from public
 * pages only. Ukraine publishes neither where its aircraft, batteries and launchers are nor how many missiles
 * are left: the totals come from trackers and reports, places of air bases are those everybody knows, and
 * every other place is a game position, chosen by us and not looked up. Nothing here tells where something
 * really stands.
 *
 * The army at the front is in armies/ukraine.ts. Left out: sea drones, special forces, and Ukraine's strikes on oil
 * and industry (the game has no attacks on those).
 */
const READ = "2026-12-26";
const UAF = W("Ukrainian_Air_Force");
const WAF27 = "https://en.defence-ua.com/analysis/world_air_forces_2027_puts_ukraines_fleet_at_45_mig_29s_35_f_16s_and_just_one_mirage_2000_with_some_unexpected_figures-20516.html";
const ARMS = W("List_of_equipment_of_the_Armed_Forces_of_Ukraine");
const PATRIOT = W("MIM-104_Patriot");
const NO_PAC3 = "https://united24media.com/war-in-ukraine/ukraine-has-received-no-us-patriot-interceptors-since-september-amid-russian-strikes-zelenskyy-says-25043";
const IRIS = "https://thedefensepost.com/2026/12/21/zelensky-german-iris-t-air-defense/";
const HARPOON = "https://militarnyi.com/en/news/harpoon-coastal-defense-system-shown-in-service-with-ukrainian-navy-for-the-first-time/";
const NEPTUNE = W("R-360_Neptune");
const NEPTUNE_HITS = "https://en.defence-ua.com/weapon_and_tech/five_successful_neptune_cruise_missile_strikes_in_30_days_how_many_su_34s_and_defense_industry_facilities_were_hit-20442.html";
const FLAMINGO = W("FP-5_Flamingo");
const FLAMINGO_HITS = "https://unn.ua/en/news/only-11-confirmed-successful-uses-in-a-year-why-the-flamingo-missile-failed-to-meet-the-expectations-of-the-ukrainian-armed-forces";
const SAPSAN = W("1KR1_Sapsan");
const FP7 = "https://www.aljazeera.com/amp/news/2026/12/24/whats-an-fp-7-ukraines-first-indigenously-produced-ballistic-missile";
const FP1 = W("Fire_Point_FP-1");
const FP2 = "https://militarnyi.com/en/news/fire-point-introduces-fp-2-frontline-strike-drone";
const LIUTYI = W("Liutyi");
const ERAM = W("AGM-188_Rusty_Dagger");
const SHADOW = W("Storm_Shadow");
const STING = W("Sting_(drone)");
const JETS = "https://www.pravda.com.ua/eng/news/2026/11/02/8060826/";
const WARNING = "https://euromaidanpress.com/2026/10/20/us-restores-ballistic-missile-warnings-to-ukraine-2/";
const RAYBIRD = W("Skyeton_Raybird-3");
const FRENCH = "https://militarnyi.com/en/articles/france-s-space-intelligence-where-does-two-thirds-of-ukraine-s-intelligence-come-from/";
const LINK16 = "https://euromaidanpress.com/2025/06/01/ukraine-f-16-pilots-get-nato-level-battlefield-vision-through-link-16-military-wi-fi-protocol/";
const TRUCE = "https://meduza.io/en/feature/2026/12/26/russia-attacks-kyiv-immediately-after-first-christmas-ceasefire-ends";
const ISW = "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-20-2026";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const PLACE = "Game position, chosen by us. Where it really is, is secret.";
const FIELD = "Runway position, from Wikipedia.";
const BRIGADE = (brigade: string) => `${FIELD} Home of the ${brigade} before the war; aircraft now move from field to field, so what is here is a game choice.`;
const SPLIT = "The total for the type is published, how many are at each base is not";
const ROUNDS = "Game estimate: stocks are secret, and short";
const CREWS = "Game estimate: launch crews working from one area, one drone each at a time. Ukraine sends several hundred long-range drones on many nights";
const HUNT = "Game estimate: how many there are is not published. Reconnaissance drones search the areas where satellites saw launchers";
const POINT = "Game estimate: crews that guard this place";

export const UKR: CountryForces = {
  id: "UKR",
  mapId: "804",
  name: "Ukraine",
  forces: "Armed Forces of Ukraine (Air Force, Unmanned Systems Forces, Missile Forces, Navy) and its security services",
  asOf: TODAY,
  summary:
    "A country defending itself with a mix of Soviet, Western and home-made weapons. It now builds its own long-range " +
    "drones by the thousand and its own cruise missiles by the dozen, and hits air bases and launchers deep inside " +
    "Russia. Its air defence has more practice than any other in the world and stops most drones, but it is short of the " +
    "one thing that stops ballistic missiles: Patriot interceptors.",
  bases: [
    // Air bases
    { id: "starokostiantyniv", name: "Starokostiantyniv air base", lat: 49.748, lon: 27.273, kind: "air", source: W("Starokostiantyniv_Air_Base"), note: BRIGADE("7th Tactical Aviation Brigade (Su-24)") },
    { id: "ozerne", name: "Ozerne air base (Zhytomyr)", lat: 50.158, lon: 28.738, kind: "air", source: W("Ozerne_Air_Base"), note: BRIGADE("39th Tactical Aviation Brigade (Su-27)") },
    { id: "vasylkiv", name: "Vasylkiv air base (Kyiv region)", lat: 50.235, lon: 30.301, kind: "air", source: W("Vasylkiv_Air_Base"), note: BRIGADE("40th Tactical Aviation Brigade (MiG-29)") },
    { id: "ivano-frankivsk", name: "Ivano-Frankivsk air base", lat: 48.884, lon: 24.686, kind: "air", source: W("Ivano-Frankivsk_International_Airport"), note: BRIGADE("114th Tactical Aviation Brigade (MiG-29)") },
    { id: "lutsk", name: "Lutsk air base", lat: 50.79, lon: 25.349, kind: "air", source: W("Lutsk_Airport"), note: BRIGADE("204th Tactical Aviation Brigade, moved here from Crimea in 2014 and later") },
    { id: "myrhorod", name: "Myrhorod air base", lat: 49.931, lon: 33.644, kind: "air", source: W("Myrhorod_Air_Base"), note: BRIGADE("831st Tactical Aviation Brigade (Su-27)") },
    { id: "kulbakino", name: "Kulbakino air base (Mykolaiv)", lat: 46.937, lon: 32.099, kind: "air", source: W("Kulbakino_Air_Base"), note: BRIGADE("299th Tactical Aviation Brigade (Su-25)") },
    { id: "vinnytsia", name: "Havryshivka air base (Vinnytsia)", lat: 49.239, lon: 28.614, kind: "air", source: W("Havryshivka_Vinnytsia_International_Airport"), note: BRIGADE("456th Transport Aviation Brigade") },
    { id: "khmelnytskyi", name: "Khmelnytskyi airfield (drones)", lat: 49.36, lon: 26.933, kind: "air", source: W("Khmelnytskyi_Airport"), note: BRIGADE("383rd Unmanned Aviation Brigade (TB2)") },
    { id: "stryi", name: "Stryi airfield", lat: 49.244, lon: 23.79, kind: "air", source: W("Stryi_Air_Base"), note: `${FIELD} Where the F-16s fly from is secret: that some are here is a game choice.` },
    { id: "kanatove", name: "Kanatove airfield (Kropyvnytskyi)", lat: 48.563, lon: 32.39, kind: "air", source: W("Kanatove_(air_base)"), note: `${FIELD} Where the F-16s fly from is secret: that some are here is a game choice.` },
    { id: "kolomyia", name: "Kolomyia airfield", lat: 48.53, lon: 25.127, kind: "air", source: W("Kolomyia_(air_base)"), note: `${FIELD} A field to spread aircraft to.` },
    { id: "voznesensk", name: "Voznesensk airfield", lat: 47.512, lon: 31.259, kind: "air", source: W("Voznesensk_(air_base)"), note: `${FIELD} A field to spread aircraft to.` },
    // Missiles and long-range drones
    { id: "flamingo-area", name: "Flamingo launch area, central Ukraine", lat: 49.15, lon: 31.45, kind: "missile", source: FLAMINGO, note: PLACE },
    { id: "neptune-area", name: "Long Neptune battery, Poltava region", lat: 49.35, lon: 33.85, kind: "missile", source: NEPTUNE, note: PLACE },
    { id: "neptune-coast", name: "Coastal missile battalion, Odesa region", lat: 46.75, lon: 30.75, kind: "missile", source: NEPTUNE, note: PLACE },
    { id: "ballistic-area", name: "Ballistic missile battery, Dnipro region", lat: 48.4, lon: 34.45, kind: "missile", source: SAPSAN, note: PLACE },
    { id: "drones-north", name: "Long-range drone area, north", lat: 51.05, lon: 32.6, kind: "missile", source: FP1, note: PLACE },
    { id: "drones-east", name: "Long-range drone area, east", lat: 49.6, lon: 35.1, kind: "missile", source: FP1, note: PLACE },
    { id: "drones-centre", name: "Long-range drone area, centre", lat: 48.75, lon: 33.2, kind: "missile", source: LIUTYI, note: PLACE },
    { id: "drones-south", name: "Middle-range drone area, Zaporizhzhia region", lat: 48.2, lon: 35.6, kind: "missile", source: FP2, note: PLACE },
    // Air defence
    { id: "ad-kyiv", name: "Air defence sites around Kyiv", lat: 50.35, lon: 30.85, kind: "air-defence", source: NE, note: "Game position outside the city for several batteries." },
    { id: "ad-dnipro", name: "Air defence sites, Dnipro region", lat: 48.55, lon: 35.15, kind: "air-defence", source: NE, note: "Game position outside the city for several batteries." },
    { id: "ad-odesa", name: "Air defence sites, Odesa region", lat: 46.6, lon: 30.5, kind: "air-defence", source: NE, note: "Game position outside the city for several batteries." },
    { id: "ad-kharkiv", name: "Air defence sites, Kharkiv region", lat: 49.85, lon: 35.85, kind: "air-defence", source: NE, note: "Game position outside the city for several batteries." },
    { id: "ad-west", name: "Air defence sites, Lviv region", lat: 49.65, lon: 24.15, kind: "air-defence", source: NE, note: "Game position outside the city for several batteries." },
    // Command
    { id: "air-command", name: "Air Force Command (Vinnytsia)", lat: 49.2, lon: 28.35, kind: "command", source: UAF, note: "Approximate, outside the city. Headquarters of the Air Force; Russian cruise missiles hit it in March 2022." },
    ...UKR_ARMY.bases,
  ],
  units: [
    // Fighters and strike aircraft
    { id: "f16-stryi", name: "F-16AM/BM, west", equipment: "f-16", base: "stryi", count: est(8, 14, WAF27, `35 are listed, many of them in repair or waiting for parts. ${SPLIT}`) },
    { id: "f16-kanatove", name: "F-16AM/BM, centre", equipment: "f-16", base: "kanatove", count: est(6, 12, WAF27, `35 are listed, many of them in repair or waiting for parts. ${SPLIT}`) },
    { id: "mirage", name: "Mirage 2000-5F", equipment: "mirage-2000-5", base: "lutsk", count: est(3, 8, UAF, "France sent six from February 2025 and more are arriving; one list counts a single one") },
    { id: "mig29-vasylkiv", name: "40th Tactical Aviation Brigade, MiG-29", equipment: "mig-29", base: "vasylkiv", count: est(10, 16, WAF27, `45 in all, 9 more on the way. ${SPLIT}`) },
    { id: "mig29-frankivsk", name: "114th Tactical Aviation Brigade, MiG-29", equipment: "mig-29", base: "ivano-frankivsk", count: est(10, 16, WAF27, `45 in all, 9 more on the way. ${SPLIT}`) },
    { id: "mig29-lutsk", name: "204th Tactical Aviation Brigade, MiG-29", equipment: "mig-29", base: "lutsk", count: est(8, 14, WAF27, `45 in all, 9 more on the way. ${SPLIT}`) },
    { id: "su27-ozerne", name: "39th Tactical Aviation Brigade, Su-27", equipment: "su-27", base: "ozerne", count: est(7, 11, WAF27, `19 in all. ${SPLIT}`) },
    { id: "su27-myrhorod", name: "831st Tactical Aviation Brigade, Su-27", equipment: "su-27", base: "myrhorod", count: est(7, 11, WAF27, `19 in all. ${SPLIT}`) },
    { id: "su24", name: "7th Tactical Aviation Brigade, Su-24M", equipment: "su-24mk", base: "starokostiantyniv", count: est(4, 8, WAF27, `14 in all, some of them made for photographs only. They fire Storm Shadow and SCALP. ${SPLIT}`) },
    { id: "su24-south", name: "7th Tactical Aviation Brigade, Su-24M, south", equipment: "su-24mk", base: "voznesensk", count: est(3, 6, WAF27, `14 in all. ${SPLIT}; that some fly from here is a game choice`) },
    { id: "su25", name: "299th Tactical Aviation Brigade, Su-25", equipment: "su-25", base: "kulbakino", count: est(8, 14, WAF27, "14 in all. They work over the front, which the game leaves out") },
    // Support aircraft and drones
    { id: "saab340", name: "Saab 340 AEW&C radar planes", equipment: "saab-340-aew", base: "vinnytsia", count: n(2, WAF27, { date: READ, note: "From Sweden; the place is a game choice" }) },
    { id: "an26", name: "456th Transport Aviation Brigade, An-26", equipment: "an-26", base: "vinnytsia", count: est(12, 22, WAF27, "22 An-24 and An-26 in all") },
    { id: "tb2", name: "383rd Unmanned Aviation Brigade, TB2", equipment: "bayraktar-tb2", base: "khmelnytskyi", count: est(3, 9, ARMS, "Dozens were bought and many lost; how many still fly is not published. They work mostly in the south") },
    { id: "tb2-south", name: "Navy TB2 drones", equipment: "bayraktar-tb2", base: "voznesensk", count: est(2, 6, ARMS, "Dozens were bought and many lost; how many still fly is not published") },
    { id: "raybird-east", name: "Raybird crews, east", equipment: "raybird", base: "myrhorod", count: est(8, 20, RAYBIRD, HUNT) },
    { id: "raybird-south", name: "Raybird crews, south", equipment: "raybird", base: "kanatove", count: est(8, 20, RAYBIRD, HUNT) },
    // Missiles
    { id: "flamingo", name: "FP-5 Flamingo launchers", equipment: "flamingo", base: "flamingo-area", count: est(4, 8, FLAMINGO, "Game estimate: launchers on trailers; how many there are is not published") },
    { id: "neptune-long", name: "Long Neptune launchers", equipment: "neptune-long", base: "neptune-area", count: est(4, 8, NEPTUNE, "Game estimate: a truck carries up to four missiles; a battery has four trucks") },
    { id: "neptune-long-south", name: "Long Neptune launchers, coast", equipment: "neptune-long", base: "neptune-coast", count: est(2, 6, NEPTUNE, "Game estimate: how many launchers there are is not published") },
    { id: "neptune", name: "Neptune anti-ship launchers", equipment: "neptune", base: "neptune-coast", count: est(4, 6, NEPTUNE, "Game estimate: a battalion has six launchers") },
    { id: "harpoon-coast", name: "Harpoon launchers, coast", equipment: "harpoon-coast", base: "neptune-coast", count: est(2, 6, HARPOON, "Game estimate: from Denmark and the US since 2022; the number is not published") },
    { id: "sapsan", name: "Sapsan launchers", equipment: "sapsan", base: "ballistic-area", count: est(2, 4, SAPSAN, "Game estimate: few exist") },
    { id: "fp7", name: "FP-7 launchers", equipment: "fp-7", base: "ballistic-area", count: est(2, 6, FP7, "Game estimate: first used in October 2026") },
    { id: "atacms", name: "HIMARS launchers kept for far targets", equipment: "himars", base: "ballistic-area", count: est(4, 10, ARMS, "Game estimate: about 60 HIMARS and M270 launchers are listed, nearly all of them busy at the front") },
    // Long-range one-way drones
    { id: "fp1-north", name: "FP-1 launch crews, north", equipment: "fp-1", base: "drones-north", count: est(16, 32, FP1, CREWS) },
    { id: "fp1-east", name: "FP-1 launch crews, east", equipment: "fp-1", base: "drones-east", count: est(16, 32, FP1, CREWS) },
    { id: "fp1-centre", name: "FP-1 launch crews, centre", equipment: "fp-1", base: "drones-centre", count: est(12, 28, FP1, CREWS) },
    { id: "liutyi-north", name: "Liutyi launch crews, north", equipment: "liutyi", base: "drones-north", count: est(8, 20, LIUTYI, CREWS) },
    { id: "liutyi-centre", name: "Liutyi launch crews, centre", equipment: "liutyi", base: "drones-centre", count: est(8, 20, LIUTYI, CREWS) },
    { id: "fp2-south", name: "FP-2 launch crews, south", equipment: "fp-2", base: "drones-south", count: est(16, 32, FP2, "Game estimate: launch crews that strike Donetsk and the land behind the front") },
    // Air defence: batteries
    { id: "patriot-kyiv", name: "Patriot batteries, Kyiv (PAC-3)", equipment: "patriot-pac3", base: "ad-kyiv", count: est(2, 3, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "patriot-dnipro", name: "Patriot battery, Dnipro (PAC-3)", equipment: "patriot-pac3", base: "ad-dnipro", count: est(1, 1, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "patriot-odesa", name: "Patriot battery, Odesa (PAC-3)", equipment: "patriot-pac3", base: "ad-odesa", count: est(1, 1, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "patriot-kharkiv", name: "Patriot battery, Kharkiv (PAC-2)", equipment: "patriot-pac2", base: "ad-kharkiv", count: est(1, 1, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "patriot-west", name: "Patriot battery, west (PAC-2)", equipment: "patriot-pac2", base: "ad-west", count: est(1, 1, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "patriot-staro", name: "Patriot battery, Starokostiantyniv (PAC-2)", equipment: "patriot-pac2", base: "starokostiantyniv", count: est(1, 2, PATRIOT, "About 8 to 11 batteries in all; where they stand is secret") },
    { id: "sampt-kyiv", name: "SAMP/T battery, Kyiv", equipment: "samp-t", base: "ad-kyiv", count: n(1, W("SAMP/T"), { date: READ, estimate: true, note: "Two or three in all; the place is a game choice" }) },
    { id: "sampt-south", name: "SAMP/T battery, south", equipment: "samp-t", base: "ad-odesa", count: n(1, W("SAMP/T"), { date: READ, estimate: true, note: "Two or three in all; the place is a game choice" }) },
    ...([
      ["ad-kyiv", "Kyiv", 3], ["ad-dnipro", "Dnipro", 2], ["ad-odesa", "Odesa", 2], ["ad-kharkiv", "Kharkiv", 2], ["ad-west", "west", 1], ["vinnytsia", "Vinnytsia", 1], ["myrhorod", "Myrhorod", 1],
    ] as const).map(([base, name, count]) => ({
      id: `iris-${base}`, name: `IRIS-T SLM, ${name}`, equipment: "iris-t-slm", base, count: n(count, IRIS, { date: READ, estimate: true, note: "The twelfth system arrived in December 2026; the split is a game choice" }),
    })),
    ...([
      ["ad-kyiv", "Kyiv", 2], ["ad-dnipro", "Dnipro", 1], ["ad-odesa", "Odesa", 2], ["starokostiantyniv", "Starokostiantyniv", 1], ["ozerne", "Ozerne", 1], ["neptune-area", "Poltava region", 1],
    ] as const).map(([base, name, count]) => ({
      id: `nasams-${base}`, name: `NASAMS, ${name}`, equipment: "nasams", base, count: n(count, W("NASAMS"), { date: READ, estimate: true, note: "About a dozen were promised; how many work and where is a game choice" }),
    })),
    { id: "s300-dnipro", name: "S-300PS batteries, Dnipro", equipment: "s-300ps", base: "ad-dnipro", count: est(1, 3, ARMS, "Dozens before the war; hardly any missiles are left for them") },
    { id: "s300-odesa", name: "S-300PS batteries, Odesa", equipment: "s-300ps", base: "ad-odesa", count: est(1, 2, ARMS, "Dozens before the war; hardly any missiles are left for them") },
    ...([
      ["kanatove", "Kanatove", 1], ["drones-centre", "centre", 1], ["flamingo-area", "Cherkasy region", 1], ["drones-east", "east", 1], ["drones-north", "north", 1], ["khmelnytskyi", "Khmelnytskyi", 1],
    ] as const).map(([base, name, count]) => ({
      id: `buk-${base}`, name: `Buk-M1 battery, ${name}`, equipment: "buk-m1", base, count: n(count, ARMS, { date: READ, estimate: true, note: "Three regiments are listed; how many batteries are left and where is a game choice" }),
    })),
    ...([
      ["kulbakino", "Kulbakino", 1], ["vasylkiv", "Vasylkiv", 1], ["stryi", "Stryi", 1], ["ballistic-area", "Dnipro region", 1],
    ] as const).map(([base, name, count]) => ({
      id: `hawk-${base}`, name: `Hawk battery, ${name}`, equipment: "hawk", base, count: n(count, ARMS, { date: READ, estimate: true, note: "Spain, Sweden and the US sent several; how many work and where is a game choice" }),
    })),
    ...([
      ["ad-kyiv", "Kyiv", 3], ["ad-dnipro", "Dnipro", 2], ["ad-odesa", "Odesa", 2], ["ad-kharkiv", "Kharkiv", 2], ["starokostiantyniv", "Starokostiantyniv", 1], ["myrhorod", "Myrhorod", 1],
      ["vasylkiv", "Vasylkiv", 1], ["kanatove", "Kanatove", 1], ["kulbakino", "Kulbakino", 1], ["ozerne", "Ozerne", 1], ["vinnytsia", "Vinnytsia", 1], ["air-command", "Air Force Command", 1],
      ["drones-north", "north", 1], ["drones-east", "east", 1], ["drones-south", "south", 1], ["neptune-area", "Poltava region", 1],
    ] as const).map(([base, name, count]) => ({
      id: `interceptors-${base}`, name: `Interceptor drone crews, ${name}`, equipment: "interceptor-drones", base, count: n(count, STING, { date: READ, estimate: true, note: POINT }),
    })),
    // Space
    { id: "iceye", name: "Radar pictures from ICEYE satellites", equipment: "iceye", base: "air-command", count: n(1, W("ICEYE"), { date: READ, estimate: true, note: "Ukraine has bought access since August 2022. Where the pictures arrive is a game choice" }) },
    { id: "cso", name: "Pictures from French CSO satellites", equipment: "cso", base: "air-command", count: n(1, FRENCH, { date: READ, estimate: true, note: "Not Ukraine's own: France shares what they see. Where the pictures arrive is a game choice" }) },
    { id: "us-warning", name: "Missile-launch warnings from the United States", equipment: "sbirs", base: "air-command", count: n(1, WARNING, { date: READ, estimate: true, note: "Not Ukraine's own: the US passes on what its satellites see. It stopped for some days in October 2026 and came back on the 20th" }) },
    ...UKR_ARMY.units,
  ],
  stocks: [
    { equipment: "flamingo", count: est(10, 40, FLAMINGO_HITS, "Game estimate: about 150 were built in sixteen months and most were fired") },
    { equipment: "neptune-long", count: est(20, 60, NEPTUNE_HITS, "Game estimate: about 230 in 2025 and 2026, most of them fired") },
    { equipment: "neptune", count: est(20, 60, NEPTUNE, "Game estimate: kept for ships") },
    { equipment: "harpoon-coast", count: est(10, 40, HARPOON, "Game estimate: not published") },
    { equipment: "sapsan", count: est(5, 20, SAPSAN, "Game estimate: few exist") },
    { equipment: "fp-7", count: est(5, 25, FP7, "Game estimate: used a few times since October 2026") },
    { equipment: "atacms", count: est(10, 40, W("MGM-140_ATACMS"), "Game estimate: few of those sent are left. Ukraine bought 70 older ones from Türkiye in August 2026; whether they have come is not published") },
    { equipment: "gmlrs", count: r(100, 400, W("M142_HIMARS"), { estimate: true, date: "2026-12-30", note: "Game estimate: what these launchers have. About 9,500 were fired by February 2023 alone; most go to the front at once" }) },
    { equipment: "glsdb", count: r(20, 80, W("Ground_Launched_Small_Diameter_Bomb"), { estimate: true, date: "2026-12-30", note: "Game estimate: deliveries began again in March 2025; the number is not published" }) },
    { equipment: "fp-1", count: est(1500, 4000, FP1, "Game estimate: more than a hundred are made each day, and most are used at once") },
    { equipment: "fp-2", count: est(400, 1200, FP2, "Game estimate: made in the same factory as the FP-1") },
    { equipment: "liutyi", count: est(300, 900, LIUTYI, "Game estimate: not published") },
    { equipment: "eram", count: est(150, 450, ERAM, "Game estimate: 840 were due by October 2026; how many arrived and were fired is not published") },
    { equipment: "storm-shadow", count: est(30, 100, SHADOW, "Game estimate: Britain and France sent 300 to 500 in all, most of them fired") },
    { equipment: "hammer", count: est(100, 400, W("AASM_Hammer"), "Game estimate: France sends some dozens each month, mostly used at the front") },
    { equipment: "agm-88", count: est(100, 300, W("AGM-88_HARM"), "Game estimate: not published") },
    { equipment: "mald", count: est(20, 80, W("ADM-160_MALD"), "Game estimate: wreckage shows that Ukraine has used them since 2023") },
    { equipment: "patriot-pac3", count: est(30, 90, NO_PAC3, `${ROUNDS}. None came from the US since September 2026; Ukraine asks for more each week`) },
    { equipment: "patriot-pac2", count: est(40, 120, NO_PAC3, `${ROUNDS}. New ones from Germany come in 2027`) },
    { equipment: "samp-t", count: est(16, 60, W("SAMP/T"), ROUNDS) },
    { equipment: "iris-t-slm", count: est(250, 600, IRIS, ROUNDS) },
    { equipment: "nasams", count: est(200, 500, W("NASAMS"), ROUNDS) },
    { equipment: "s-300ps", count: est(20, 80, ARMS, `${ROUNDS}. Nobody makes them for Ukraine any more`) },
    { equipment: "buk-m1", count: est(60, 180, ARMS, `${ROUNDS}. Part of them are American Sea Sparrows fitted to the launchers`) },
    { equipment: "hawk", count: est(60, 200, ARMS, ROUNDS) },
    { equipment: "interceptor-drones", count: est(3000, 9000, STING, "Game estimate: tens of thousands are made each month, for the whole country and the front") },
  ],
  supply: [
    { equipment: "flamingo", perDay: est(0.2, 1, FLAMINGO_HITS, "Game estimate: 150 in sixteen months is one in three days; the maker claims 100 a month") },
    { equipment: "neptune-long", perDay: est(0.5, 0.8, NEPTUNE, "About 20 a month in October 2026") },
    { equipment: "sapsan", perDay: est(0.05, 0.2, SAPSAN, "Game estimate: no rate is published") },
    { equipment: "fp-7", perDay: est(0.1, 0.4, FP7, "Game estimate: not yet made in large numbers") },
    { equipment: "fp-1", perDay: est(60, 120, FP1, "More than a hundred FP-1 and FP-2 a day, counted for these units") },
    { equipment: "fp-2", perDay: est(15, 40, FP2, "Game estimate: made in the same factory as the FP-1") },
    { equipment: "liutyi", perDay: est(5, 20, LIUTYI, "Game estimate: no rate is published") },
    { equipment: "patriot-pac3", perDay: est(0, 0.4, NO_PAC3, "At most a dozen a month, and none since September 2026") },
    { equipment: "iris-t-slm", perDay: est(2, 5, IRIS, "Game estimate: Germany pays for steady deliveries") },
    { equipment: "nasams", perDay: est(1, 3, W("NASAMS"), "Game estimate: AMRAAMs come from several countries") },
    { equipment: "interceptor-drones", perDay: est(200, 600, STING, "Game estimate: the share of the units here") },
  ],
  strengths: [
    "The most experienced air defence in the world, in many layers, from Patriot down to interceptor drones that cost a few thousand dollars.",
    "Its own long-range weapons: FP-1 and Liutyi drones in large numbers, Neptune and Flamingo cruise missiles, and the first ballistic missiles.",
    "Aircraft that never stay long in one place, on many fields, with small stand-off missiles (ERAM, Storm Shadow).",
    "Good pictures of the enemy: its own drones, bought satellite pictures, and warnings and information from the United States and Europe.",
    "Russia's launch areas, air bases and Crimea all lie within reach of its drones, and Russia is too large to defend everywhere.",
  ],
  weaknesses: [
    "Very few Patriot interceptors, the only weapon that reliably stops ballistic missiles. When they are gone, Iskanders get through.",
    "About 125 combat aircraft, most of them old, against some 600 modern ones, and Russian fighters and S-400s that reach far over the front.",
    "Every place in the country is within reach of Russian missiles and drones, on every night.",
    "Its strongest missiles are few: tens, not hundreds.",
    "It depends on others for interceptors, spare parts, aircraft and satellite warnings. In October 2026 the warnings stopped for some days.",
  ],
  doctrine: [
    "Strikes what strikes it: launchers, drone launch areas and air bases, before air defence and before anything else.",
    "Sends many cheap drones first, from several directions, and the few cruise missiles through the holes they make.",
    "Hits Russia's air defence in Crimea again and again, to open the way south.",
    "Keeps its Patriots for ballistic missiles and lets interceptor drones and guns deal with Gerans.",
    "Moves aircraft and launchers all the time and sets out dummies.",
    "In reality Ukraine also strikes Russia's oil industry and factories. The game leaves these out for both sides.",
  ],
  playbook: {
    posture: "attack", scouts: 5, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 4, saveBelow: 0.7,
    waves: { answerH: 1, gapH: 8, share: 0.5, targets: 3, dronesFirstMin: 20, reserve: 0.15 },
    air: { gapH: 4, baseGapH: 12, groups: 3, maxRisk: 0.1, supportRisk: 0.1 },
    wants: { air: 5, missile: 3, "air-defence": 1.5, command: 1, naval: 1, ships: 1.5, army: 1, front: 1 },
    ground: { from: 1.3, most: 1, answerH: 0 },
    guards: ["air", "missile", "command", "air-defence"],
  },
  politics: { stays: true, support: 100, why: "It fights for its own country." },
  network: {
    joins: "Ukraine's air defence network", aircraftLink: true,
    how: "The Air Force Command joins radars, batteries, mobile crews and thousands of listening posts in one picture, on screens and tablets of its own making. F-16s, Patriots and other Western systems use the Link 16 data link; the older aircraft get their targets by radio and tablet.",
    source: LINK16,
    post: { base: "UKR:air-command", what: "The Air Force Command joins the pictures of all radars and crews and gives each battery its targets. Without it every battery fights on its own radar. In reality regional commands would take over part of this.", ifCut: "alone", source: UAF, estimate: true },
    estimate: true,
  },
  lowFlight: {
    how: "Its jets fly very low from take-off to landing, because Russian S-400s reach far over Ukraine. Ground radars see them only from about 40 km off. The game leaves out what this costs: more fuel, and a shorter reach for missiles let go from low down.",
    source: "https://www.forcesnews.com/ukraine/news/watch-ukrainian-jets-defy-death-bid-go-undetected-russian-planes",
  },
  sinceThen: [
    "24 February 2022: Russia, which had held Crimea and, through forces it backed, part of the Donbas since 2014, invaded Ukraine from three sides. Ukraine drove it back from Kyiv, Kharkiv and Kherson that year.",
    "In 2025 and 2026 Russia took towns in the Donbas, such as Pokrovsk, slowly and at a very high cost in lives on both sides. Since February 2026 Ukraine has been on the attack in the south and took back several hundred square kilometres.",
    "Russia launches drones almost every night. In October 2026 it was more than 6,000 of the Shahed type, two thirds of them jets, and about 150 ballistic missiles. Ukraine stopped about three in four drones.",
    "Ukrainian Neptune missiles hit Su-34 bombers at Borisoglebsk and Marinovka in October 2026.",
    "22 to 23 December 2026: 36 ballistic missiles, 40 cruise missiles and 243 drones, just before a holiday truce.",
    "The first of three short holiday truces ended on the night of 25 to 26 December 2026. Russian ballistic missiles hit Kyiv within the hour.",
  ],
  sources: [
    { title: "Meduza, 26 Dec 2026: strikes on Kyiv as the first holiday truce ends", url: TRUCE, date: READ },
    { title: "Institute for the Study of War, 20 Dec 2026: the front and the strikes of both sides", url: ISW, date: READ },
    { title: "Defense Express: Ukraine in World Air Forces 2027", url: WAF27, date: READ },
    { title: "Ukrainian Air Force (Wikipedia): brigades and bases", url: UAF, date: READ },
    { title: "Equipment of the Armed Forces of Ukraine (Wikipedia)", url: ARMS, date: READ },
    { title: "United24: no US Patriot interceptors since September 2026", url: NO_PAC3, date: READ },
    { title: "The Defense Post, 21 Dec 2026: the twelfth IRIS-T system", url: IRIS, date: READ },
    { title: "Ukrainska Pravda, 2 Nov 2026: jet drones and ballistic missiles in October", url: JETS, date: READ },
    { title: "Euromaidan Press, 20 Oct 2026: US missile warnings are back", url: WARNING, date: READ },
    { title: "R-360 Neptune (Wikipedia)", url: NEPTUNE, date: READ },
    { title: "Defense Express: five Neptune strikes in 30 days", url: NEPTUNE_HITS, date: READ },
    { title: "UNN: what the Flamingo has done in its first year", url: FLAMINGO_HITS, date: READ },
    { title: "Fire Point FP-1 (Wikipedia)", url: FP1, date: READ },
  ],
  approved: null,
};
