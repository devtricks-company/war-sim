import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

const D = "2026-12-25";
/** The Navy's own page on the Arleigh Burke class: hangars for two MH-60 from Flight IIA on, none before. */
const DDG = "https://www.surfpac.navy.mil/Warships/By-Class/US-Navy-Destroyer-Ship-Class-DDG/";
const H60 = "https://en.wikipedia.org/wiki/Sikorsky_SH-60_Seahawk";
/** Seahawks with Hellfires in the Middle East, August 2026; a second launcher makes it eight. */
const H60_ARMED = "https://www.armyrecognition.com/news/navy-news/2026/u-s-navy-hellfire-armed-mh-60r-sea-hawk-strengthens-surface-warfare-posture-in-the-middle-east";
const H60_REACH = n(150, H60, { estimate: true, date: D, note: "Range about 830 km (450 nautical miles). The game counts 150 km out, to leave time to search, fire and get back" });
const IRGCN = "https://en.wikipedia.org/wiki/List_of_equipment_of_the_Navy_of_the_Islamic_Revolutionary_Guard_Corps";
const PEYKAAP3 = "https://en.wikipedia.org/wiki/Peykaap_III-class_missile_boat";
const PEYKAAP_GS = "https://www.globalsecurity.org/military/world/iran/peykaap.htm";
const BRIEFING = "https://admiraltytrilogy.com/scensupp/H002_OriginsHcon2021_IRGCN_Small_Boats_Briefing.pdf";
const MOSQUITO = "https://krdo.com/news/2026/05/08/irans-mosquito-fleet-means-its-battered-navy-still-has-bite/";
const CAVES = "https://www.israelhayom.com/2026/04/23/irans-shadow-fleet-survives-us-strikes-still-threatens-hormuz/";

/** Carriers and missile warships. Submarines are in submarines.ts, sonars and torpedoes of warships in asw.ts; land forces come later in step 14. Read 16 Dec 2026; helicopters and fast boats 25 Dec 2026. */
export const SHIPS: Equipment[] = [
  {
    id: "nimitz", kind: "ship", name: "Nimitz-class carrier", origin: "USA", role: "carrier",
    summary: "US nuclear aircraft carrier. With its escorts it forms a carrier strike group of about 60-70 aircraft.",
    sources: [W("Nimitz-class_aircraft_carrier")],
    maxSpeedKn: n(30, W("Nimitz-class_aircraft_carrier"), { note: "over 30 kn; exact figure classified" }),
    missileCells: n(16, W("Nimitz-class_aircraft_carrier"), { note: "2-3 Sea Sparrow / ESSM launchers of 8" }),
    aircraft: r(60, 90, W("Nimitz-class_aircraft_carrier"), { note: "85-90 possible; a normal air wing is about 60-70" }),
    airDefence: [],
    helicopters: { name: "MH-60S and MH-60R Seahawk", count: n(8, W("Carrier_air_wing"), { estimate: true, date: D, note: "One squadron of about 8 stays on the carrier; others are on its escorts" }), missiles: n(4, H60_ARMED, { date: D }), weapon: "Hellfire", reachKm: H60_REACH, source: H60 },
  },
  {
    id: "ford", kind: "ship", name: "Gerald R. Ford-class carrier", origin: "USA", role: "carrier",
    summary: "Newest US carrier, launches aircraft faster than the Nimitz class.",
    sources: [W("Gerald_R._Ford-class_aircraft_carrier")],
    maxSpeedKn: n(30, W("Gerald_R._Ford-class_aircraft_carrier"), { note: "over 30 kn" }),
    missileCells: n(16, W("Gerald_R._Ford-class_aircraft_carrier"), { estimate: true, note: "ESSM and RAM self-defence" }),
    aircraft: n(75, W("Gerald_R._Ford-class_aircraft_carrier"), { note: "75+" }),
    airDefence: [],
    helicopters: { name: "MH-60S and MH-60R Seahawk", count: n(8, W("Carrier_air_wing"), { estimate: true, date: D, note: "One squadron of about 8 stays on the carrier; others are on its escorts" }), missiles: n(4, H60_ARMED, { date: D }), weapon: "Hellfire", reachKm: H60_REACH, source: H60 },
  },
  {
    id: "america-lha", kind: "ship", name: "America-class amphibious assault ship", origin: "USA", role: "amphibious",
    summary: "Large-deck amphibious ship carrying a Marine Expeditionary Unit: about 1,700 Marines, helicopters, Ospreys and F-35B jets.",
    sources: [W("America-class_amphibious_assault_ship")],
    maxSpeedKn: n(22, W("America-class_amphibious_assault_ship"), { note: "over 22 kn" }),
    missileCells: n(58, W("America-class_amphibious_assault_ship"), { note: "2 RAM launchers of 21 and 2 Sea Sparrow / ESSM launchers of 8, for self-defence" }),
    aircraft: r(6, 20, W("America-class_amphibious_assault_ship"), { note: "jets only: usually 6 F-35B, up to about 20 as a 'Lightning carrier'; helicopters not counted" }),
    airDefence: [],
    helicopters: { name: "AH-1Z Viper", count: n(4, W("Marine_expeditionary_unit"), { estimate: true, date: D, note: "A Marine Expeditionary Unit's squadron usually brings about 4 attack helicopters" }), missiles: n(8, W("Bell_AH-1Z_Viper"), { estimate: true, date: D, note: "Up to 16; the game counts half, with rockets and fuel" }), weapon: "Hellfire", reachKm: n(150, W("Bell_AH-1Z_Viper"), { estimate: true, date: D, note: "Combat radius about 230 km; the game counts 150 km" }), source: W("Bell_AH-1Z_Viper") },
  },
  {
    id: "wasp-lhd", kind: "ship", name: "Wasp-class amphibious assault ship", origin: "USA", role: "amphibious",
    summary: "Large-deck amphibious ship with a well deck for landing craft. Carries a Marine Expeditionary Unit and a few jets.",
    sources: [W("Wasp-class_amphibious_assault_ship")],
    maxSpeedKn: n(22, W("Wasp-class_amphibious_assault_ship"), { note: "over 22 kn" }),
    missileCells: n(58, W("Wasp-class_amphibious_assault_ship"), { note: "2 RAM launchers of 21 and 2 Sea Sparrow / ESSM launchers of 8, for self-defence" }),
    aircraft: r(6, 20, W("Wasp-class_amphibious_assault_ship"), { note: "jets only: usually 6 Harriers or F-35B, up to about 20; helicopters not counted" }),
    airDefence: [],
    helicopters: { name: "AH-1Z Viper", count: n(4, W("Marine_expeditionary_unit"), { estimate: true, date: D, note: "A Marine Expeditionary Unit's squadron usually brings about 4 attack helicopters" }), missiles: n(8, W("Bell_AH-1Z_Viper"), { estimate: true, date: D, note: "Up to 16; the game counts half, with rockets and fuel" }), weapon: "Hellfire", reachKm: n(150, W("Bell_AH-1Z_Viper"), { estimate: true, date: D, note: "Combat radius about 230 km; the game counts 150 km" }), source: W("Bell_AH-1Z_Viper") },
  },
  {
    id: "san-antonio-lpd", kind: "ship", name: "San Antonio-class amphibious transport dock", origin: "USA", role: "amphibious",
    summary: "Carries about 700 Marines, their vehicles and landing craft. Sails with an amphibious assault ship.",
    sources: [W("San_Antonio-class_amphibious_transport_dock")],
    maxSpeedKn: n(22, W("San_Antonio-class_amphibious_transport_dock"), { note: "over 22 kn" }),
    missileCells: n(42, W("San_Antonio-class_amphibious_transport_dock"), { note: "2 RAM launchers of 21, for self-defence" }),
    airDefence: [],
  },
  {
    id: "arleigh-burke", kind: "ship", name: "Arleigh Burke-class destroyer", origin: "USA", role: "destroyer",
    summary: "US Aegis destroyer: escorts carriers, shoots down missiles and drones, fires Tomahawks.",
    sources: [W("Arleigh_Burke-class_destroyer")],
    maxSpeedKn: n(31, W("Arleigh_Burke-class_destroyer"), { note: "over 31 kn" }),
    missileCells: r(90, 96, W("Arleigh_Burke-class_destroyer"), { note: "Flight I 90 cells, Flight II/IIA 96" }),
    airDefence: ["sm-2", "sm-6", "sm-3"],
    helicopters: { name: "MH-60R Seahawk", count: r(0, 2, DDG, { estimate: true, date: D, note: "Hangars for two from Flight IIA on; older ships have only a landing deck. The game counts one per ship" }), missiles: n(4, H60_ARMED, { date: D, note: "Four on one launcher, as photographed in July 2026; eight with a second one" }), weapon: "Hellfire", reachKm: H60_REACH, source: H60 },
  },
  {
    id: "saar-6", kind: "ship", name: "Sa'ar 6-class corvette", origin: "ISR", role: "corvette",
    summary: "Israel's newest warship, guards the gas fields with Barak MX and the naval Iron Dome (C-Dome).",
    sources: [W("Sa'ar_6-class_corvette")],
    maxSpeedKn: n(26, W("Sa'ar_6-class_corvette"), { estimate: true, note: "not given on the page" }),
    missileCells: n(56, W("Sa'ar_6-class_corvette"), { note: "16 Barak MX cells, 40 C-Dome cells, plus 8 Gabriel V anti-ship missiles" }),
    airDefence: ["barak-8", "iron-dome"],
  },
  {
    id: "saar-5", kind: "ship", name: "Sa'ar 5-class corvette", origin: "ISR", role: "corvette",
    summary: "Israel's older missile corvette, with Barak air defence and Harpoon anti-ship missiles.",
    sources: [W("Sa'ar_5-class_corvette")],
    maxSpeedKn: n(33, W("Sa'ar_5-class_corvette"), { note: "gas turbine" }),
    missileCells: n(32, W("Sa'ar_5-class_corvette"), { note: "32 Barak cells plus 8 Harpoon" }),
    airDefence: ["barak-8"],
  },
  {
    id: "moudge", kind: "ship", name: "Moudge-class frigate", origin: "IRN", role: "frigate",
    summary: "Iran's largest home-built warships, armed with Noor anti-ship missiles.",
    sources: [W("Moudge-class_frigate")],
    maxSpeedKn: n(30, W("Moudge-class_frigate")),
    missileCells: n(8, W("Moudge-class_frigate"), { note: "4 short-range SAM, 4 Noor or Qader anti-ship" }),
    airDefence: [],
    antiShip: { weapon: "noor", perShip: n(4, W("Moudge-class_frigate"), { date: D, note: "4 Noor or Qader" }) },
  },
  // ---------------------------------------------------------------- Fast attack boats (Jay asked, 25 Dec 2026)
  {
    id: "peykaap", kind: "ship", name: "Peykaap II / Zolfaghar missile boat", origin: "IRN", role: "fast-attack",
    summary: "Small, very fast missile boat of the Revolutionary Guard Navy, from a North Korean design. Each carries two anti-ship missiles and hunts in groups.",
    sources: [PEYKAAP3, PEYKAAP_GS, BRIEFING, IRGCN],
    maxSpeedKn: n(52, PEYKAAP3, { date: D }),
    missileCells: n(2, PEYKAAP3, { date: D, note: "two single launchers" }),
    airDefence: [],
    antiShip: { weapon: "nasr-1", perShip: n(2, PEYKAAP3, { date: D, note: "Nasr-1 on the Zolfaghar; Kowsar or Zafar, of about the same reach, on the older Peykaap II (Bavar)" }) },
    boat: {
      short: "2 anti-ship missiles each",
      fireKm: n(24, BRIEFING, { estimate: true, date: D, note: "Its missiles reach 35 km, but from so low above the water its own radar sees a warship only about 25 km away" }),
      seesKm: n(25, BRIEFING, { estimate: true, date: D, note: "Horizon for an MVR-88 radar about 3 m above the water and a ship 20 m high" }),
      reachKm: n(270, PEYKAAP_GS, { estimate: true, date: D, note: "Range 320 nautical miles (about 590 km): less than half of it out, the rest to get home" }),
      crew: n(3, PEYKAAP3, { date: D }),
      lengthM: n(17.3, PEYKAAP3, { date: D }),
      weightT: n(13.75, PEYKAAP3, { date: D }),
      engines: "Two diesels, 2,400 hp together",
      kit: [
        { name: "Nasr-1 missile", does: "Two of them. It flies just above the waves for up to 35 km, with a 150 kg warhead.", source: "https://en.wikipedia.org/wiki/Nasr-1" },
        { name: "Heavy machine guns", does: "One or two 12.7 mm guns, against helicopters and small boats.", source: BRIEFING },
        { name: "Torpedoes", does: "The Peykaap II has two 324 mm tubes as well. The game does not count them.", source: "https://en.wikipedia.org/wiki/Peykaap_II-class_missile_boat" },
        { name: "MVR-88 radar", does: "A small sea search radar. From so low it sees a warship about 25 km away.", source: BRIEFING },
      ],
      tactics: [
        { name: "Low and small", does: "So little of it shows above the water that ships' radars pick it up late.", source: MOSQUITO },
        { name: "Hidden", does: "Between attacks the boats lie in caves and coves along the rocky coast.", source: CAVES },
      ],
    },
  },
  {
    id: "seraj", kind: "ship", name: "Seraj-1 rocket speedboat", origin: "IRN", role: "fast-attack",
    summary: "Armed racing boat, copied from the British Bladerunner. It must come very close to fire its rockets, but it comes in dozens and draws the fire away from the missile boats.",
    sources: [BRIEFING, "https://en.wikipedia.org/wiki/Seraj-class_speedboat", IRGCN],
    maxSpeedKn: r(46, 72, BRIEFING, { date: D, note: "46 kn in one source, 55 to 75 kn in others" }),
    missileCells: n(11, BRIEFING, { date: D, note: "rockets in one launcher; 12 tubes in other sources" }),
    airDefence: [],
    antiShip: { weapon: "rocket-107", perShip: n(11, BRIEFING, { date: D }) },
    boat: {
      short: "11 rockets each",
      fireKm: n(5, BRIEFING, { estimate: true, date: D, note: "The rockets reach about 8 km, but from a boat that jumps over the waves they hit nothing from that far" }),
      seesKm: n(15, BRIEFING, { estimate: true, date: D, note: "A small navigation radar and the crew's eyes" }),
      reachKm: n(220, BRIEFING, { estimate: true, date: D, note: "Not published: a game value for a boat of this size with full tanks" }),
      crew: n(3, BRIEFING, { estimate: true, date: D, note: "Not published" }),
      lengthM: n(10.7, BRIEFING, { estimate: true, date: D, note: "Bladerunner 35: 35 feet" }),
      weightT: n(2.5, BRIEFING, { date: D }),
      engines: "Two petrol or diesel engines",
      kit: [
        { name: "107 mm rockets", does: "One launcher with 11 or 12 unguided rockets. Each hit does little to a warship, but there are hundreds of them.", source: BRIEFING },
        { name: "Heavy machine gun", does: "One 12.7 mm gun.", source: BRIEFING },
      ],
      tactics: [
        { name: "Swarm", does: "Dozens go out together, more than one ship can stop at the same time.", source: CAVES },
        { name: "Low and small", does: "Radars see them late. Helicopters and drones find them best.", source: MOSQUITO },
      ],
    },
  },
];
