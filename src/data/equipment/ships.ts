import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/** Carriers and missile warships. Submarines and land forces come in step 14. Read 16 Dec 2026. */
export const SHIPS: Equipment[] = [
  {
    id: "nimitz", kind: "ship", name: "Nimitz-class carrier", origin: "USA", role: "carrier",
    summary: "US nuclear aircraft carrier. With its escorts it forms a carrier strike group of about 60-70 aircraft.",
    sources: [W("Nimitz-class_aircraft_carrier")],
    maxSpeedKn: n(30, W("Nimitz-class_aircraft_carrier"), { note: "over 30 kn; exact figure classified" }),
    missileCells: n(16, W("Nimitz-class_aircraft_carrier"), { note: "2-3 Sea Sparrow / ESSM launchers of 8" }),
    aircraft: r(60, 90, W("Nimitz-class_aircraft_carrier"), { note: "85-90 possible; a normal air wing is about 60-70" }),
    airDefence: [],
  },
  {
    id: "ford", kind: "ship", name: "Gerald R. Ford-class carrier", origin: "USA", role: "carrier",
    summary: "Newest US carrier, launches aircraft faster than the Nimitz class.",
    sources: [W("Gerald_R._Ford-class_aircraft_carrier")],
    maxSpeedKn: n(30, W("Gerald_R._Ford-class_aircraft_carrier"), { note: "over 30 kn" }),
    missileCells: n(16, W("Gerald_R._Ford-class_aircraft_carrier"), { estimate: true, note: "ESSM and RAM self-defence" }),
    aircraft: n(75, W("Gerald_R._Ford-class_aircraft_carrier"), { note: "75+" }),
    airDefence: [],
  },
  {
    id: "america-lha", kind: "ship", name: "America-class amphibious assault ship", origin: "USA", role: "amphibious",
    summary: "Large-deck amphibious ship carrying a Marine Expeditionary Unit: about 1,700 Marines, helicopters, Ospreys and F-35B jets.",
    sources: [W("America-class_amphibious_assault_ship")],
    maxSpeedKn: n(22, W("America-class_amphibious_assault_ship"), { note: "over 22 kn" }),
    missileCells: n(58, W("America-class_amphibious_assault_ship"), { note: "2 RAM launchers of 21 and 2 Sea Sparrow / ESSM launchers of 8, for self-defence" }),
    aircraft: r(6, 20, W("America-class_amphibious_assault_ship"), { note: "jets only: usually 6 F-35B, up to about 20 as a 'Lightning carrier'; helicopters not counted" }),
    airDefence: [],
  },
  {
    id: "wasp-lhd", kind: "ship", name: "Wasp-class amphibious assault ship", origin: "USA", role: "amphibious",
    summary: "Large-deck amphibious ship with a well deck for landing craft. Carries a Marine Expeditionary Unit and a few jets.",
    sources: [W("Wasp-class_amphibious_assault_ship")],
    maxSpeedKn: n(22, W("Wasp-class_amphibious_assault_ship"), { note: "over 22 kn" }),
    missileCells: n(58, W("Wasp-class_amphibious_assault_ship"), { note: "2 RAM launchers of 21 and 2 Sea Sparrow / ESSM launchers of 8, for self-defence" }),
    aircraft: r(6, 20, W("Wasp-class_amphibious_assault_ship"), { note: "jets only: usually 6 Harriers or F-35B, up to about 20; helicopters not counted" }),
    airDefence: [],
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
  },
];
