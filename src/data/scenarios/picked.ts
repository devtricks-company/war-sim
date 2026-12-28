import type { Scenario } from "../scenario-file";

/** Every picked scenario starts from real forces; where something was changed, `changes` says what, as in any made war. */
const BASE = { v: 1, by: "", stance: { A: "usual", B: "usual" }, changes: {} } as const;

export const PICKED: readonly { id: string; about: string; scenario: Scenario }[] = [
  {
    id: "hormuz-one-day",
    about: "A short one to begin with: one day, and only three ports to hit.",
    scenario: {
      ...BASE, name: "One day for Hormuz", region: "gulf", attacker: "A", player: "A", days: 1,
      A: { name: "Strait coalition", countries: ["840", "784", "512"] }, B: { name: "Iran", countries: ["364"] },
      story: {
        A: "Iran has closed the Strait of Hormuz to shipping. You have one day to put the three ports its boats sail from out of action.",
        B: "You have closed the Strait of Hormuz. Keep your ports working for one day, and make the other side pay for every attack.",
      },
      goals: [{ kind: "named", bases: ["IRN:bandar-abbas", "IRN:jask", "IRN:bandar-lengeh"], share: 0.5 }, { kind: "aircraft", max: 12 }],
    },
  },
  {
    id: "israel-iran",
    about: "Two countries, about 1,000 kilometres apart, with nobody to help them. Tankers and long-range missiles decide it.",
    scenario: {
      ...BASE, name: "Israel and Iran, alone", region: "gulf", attacker: "A", player: "A", days: 3, stance: { A: "attack", B: "usual" },
      A: { name: "Israel", countries: ["376"] }, B: { name: "Iran", countries: ["364"] },
      story: {
        A: "No ally flies with you this time. Your fighters need tankers to reach Iran, and you have only a few. Choose your targets with care.",
        B: "Israel comes alone. Its aircraft have a long way to fly, and yours is the larger missile force. Hide it, and strike back at its air bases.",
      },
      goals: [{ kind: "launchers", count: 20 }, { kind: "bases", baseKinds: ["missile"], count: 2, share: 0.5 }, { kind: "defend", count: 4, share: 0.5 }, { kind: "aircraft", max: 25 }],
    },
  },
  {
    id: "gulf-states-alone",
    about: "You defend. Iran attacks the Arab states of the Persian Gulf, and the United States stays out of it.",
    scenario: {
      ...BASE, name: "The Persian Gulf states hold out", region: "gulf", attacker: "B", player: "A", days: 3, stance: { A: "usual", B: "attack" },
      A: { name: "Persian Gulf states", countries: ["682", "784", "414", "048", "634", "512"] }, B: { name: "Iran and partners", countries: ["364", "887", "368"] },
      story: {
        A: "The American forces have gone home. Iran wants to show that it now rules the Persian Gulf. Keep your air bases open for three days, and hit its launchers when you find them.",
        B: "The Americans are gone. Close the air bases of the Persian Gulf states before anybody comes to help them.",
      },
      goals: [{ kind: "bases", baseKinds: ["air"], count: 10, share: 0.5 }, { kind: "defend", count: 5, share: 0.5 }],
    },
  },
  {
    id: "taiwan-alone",
    about: "The same strait as in the ready war, but no American, Japanese or Australian help comes.",
    scenario: {
      ...BASE, name: "Taiwan stands alone", region: "taiwan", attacker: "A", player: "B", days: 3, stance: { A: "attack", B: "usual" },
      A: { name: "China", countries: ["156"] }, B: { name: "Taiwan", countries: ["158"] },
      story: {
        A: "Nobody will come to help Taiwan. Close its ports and air bases quickly, before that changes.",
        B: "Help is weeks away. Hide your launchers, keep your fighters in the mountain shelters at Hualien, and make every attack costly.",
      },
      goals: [{ kind: "bases", baseKinds: ["air"], count: 5, share: 0.5 }, { kind: "aircraft", max: 40 }],
    },
  },
  {
    id: "poland-joins",
    about: "Poland and Lithuania enter the war in Ukraine, and Belarus fights on the side of Russia.",
    scenario: {
      ...BASE, name: "Poland joins in", region: "world", attacker: "A", player: "A", days: 3, stance: { A: "attack", B: "usual" },
      A: { name: "Ukraine and friends", countries: ["804", "616", "440"] }, B: { name: "Russia and Belarus", countries: ["643", "112"] },
      story: {
        A: "Poland and Lithuania now fight beside Ukraine. Their fighters and rocket launchers are fresh. Use them, while Kaliningrad and Belarus are close to your own bases.",
        B: "Two more countries have entered the war against you, but Belarus is with you now. Their air bases are in easy reach from Kaliningrad and Belarus.",
      },
      goals: [{ kind: "launchers", count: 17 }, { kind: "bases", baseKinds: ["air"], count: 4, share: 0.5 }, { kind: "defend", count: 9, share: 0.5 }, { kind: "aircraft", max: 50 }],
    },
  },
];
