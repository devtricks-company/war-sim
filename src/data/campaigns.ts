import { GULF_EXAMPLE, isControlled, type Control, type Side, type WarSetup } from "./scenario";
import type { Scenario } from "./scenario-file";

/**
 * Playable wars: the setup, how long the war lasts, the briefing and the goals. Step 9.
 * Goals are game rules. The engine checks them in src/sim/campaign.ts.
 */
export type GoalDef =
  /** Destroy at least this many of the enemy's missile and drone launchers. */
  | { kind: "launchers"; count: number }
  /** Hit at least this share of the aim points at this many enemy bases of these kinds. */
  | { kind: "bases"; baseKinds: string[]; count: number; share: number }
  /**
   * Limit: no more than this many of your bases hit this hard. Breaking it loses the war. A person
   * commanding the other side fires far more than the computer does, so then the limit is `countVsPerson`.
   */
  | { kind: "defend"; count: number; countVsPerson: number; share: number }
  /** Limit: no more than this many of your aircraft lost. Breaking it loses the war. */
  | { kind: "aircraft"; max: number }
  /** Limit: no more than this many countries of your coalition leave the war. Breaking it loses the war (step 11). */
  | { kind: "coalition"; max: number }
  /** Hit at least this share of the aim points at every one of these bases ("ISO:base"). For made wars, as are the next two (step 13). */
  | { kind: "named"; bases: string[]; share: number }
  /** Destroy at least this many enemy aircraft or warships, or have this many of its air defence batteries out of action at once. */
  | { kind: "destroy"; what: "aircraft" | "air-defence" | "ship"; count: number }
  /** Limit: none of these bases of yours hit this hard. */
  | { kind: "protect"; bases: string[]; share: number }
  /** Push the front at least this many km forward in this many sectors (step 14, land.ts). */
  | { kind: "push"; km: number; count: number }
  /** Limit: in no sector of the front pushed back more than this many km. Breaking it loses the war. */
  | { kind: "line"; km: number };

export interface Campaign {
  id: string;
  /** The region it is fought in (regions/index.ts). */
  region: string;
  name: string;
  /** How long it is and what it is like, for the choice at the start. */
  length: string;
  about: string;
  setup: WarSetup;
  /** The side the goals are written for: it must reach them in time. The other side wins by stopping it. */
  attacker: Side;
  /** The side the player commands (with two players: the first to plan). The computer plays every country nobody commands. */
  player: Side;
  seed: number;
  /** Game hours from the start to the end of the war. */
  lengthH: number;
  /** Game seconds per real second when the clock runs. */
  speed: number;
  /** About how long a war takes to play, in real minutes. */
  playMin: string;
  /** What each side is told at the start. */
  briefing: Record<Side, string[]>;
  goals: GoalDef[];
  /** Made in the scenario builder (step 13): the scenario it was built from. Its forces come from there, not from the region alone. */
  made?: Scenario;
}

export const GULF_CAMPAIGN: Campaign = {
  id: "gulf-1",
  region: "gulf",
  name: "Persian Gulf war game",
  length: "3 days",
  about: "Strike hard and fast.",
  setup: GULF_EXAMPLE,
  attacker: "A",
  player: "A",
  seed: 1,
  lengthH: 72,
  speed: 600,
  playMin: "30 to 45",
  briefing: {
    A: [
      "December 2026, ten months into the war. You command the US-led coalition: nine countries, their air forces, ships and air defence. US warships blockade Iran's ports, and two US carriers are in the Arabian Sea.",
      "Iran has lost about half its launchers, but the Iran-led coalition still has hundreds of missile and drone launchers. They hide under cover between launches, move after they fire, and Iran sets out dummies. When you strike, the other side answers with missiles and drones at your bases and ships, and after ten months your interceptor stocks are low.",
      "You have three days. Find the launchers with drones, spy planes and satellites, then strike them and the bases they fire from. Protect your own bases and do not lose too many aircraft.",
      "The game is a simplified model with game rules. It is not a prediction of a real war.",
    ],
    B: [
      "December 2026, ten months into the war. You command the Iran-led coalition: Iran, the Houthis in Yemen, the militias in Iraq and Hezbollah in Lebanon. You have no air force to match theirs, but hundreds of missile and drone launchers and well over a thousand missiles.",
      "US and Israeli drones, spy planes and satellites search for your launchers all the time. A launcher that stays in one place, in the open, is found and struck. Hide them between launches, and let your air defence protect your missile bases.",
      "You have three days. Hold out until the time runs out, or force the other side to stop: hit so many of their bases, or destroy so many aircraft, that they can no longer go on. Their interceptors are few: many missiles at once on one base get through.",
      "The game is a simplified model with game rules. It is not a prediction of a real war.",
    ],
  },
  goals: [
    // 80 of about 835 when the war began on 27 Feb 2026; 65 of about 680 kept the same share for Dec 2026.
    // 75 since launches are seen from space and moving launchers are followed (engine 0.29.0): as hard as before.
    // 60 since fighters on patrol meet strikes (engine 0.43.0, cap.ts), and 35 aircraft instead of 25: as hard as before.
    { kind: "launchers", count: 60 },
    { kind: "bases", baseKinds: ["missile"], count: 3, share: 0.5 },
    { kind: "defend", count: 6, countVsPerson: 12, share: 0.5 },
    { kind: "aircraft", max: 35 },
  ],
};

/** The same war over seven days: what is damaged gets repaired, stocks run down, and countries can have enough. Step 11. */
export const GULF_WEEK: Campaign = {
  ...GULF_CAMPAIGN,
  id: "gulf-7",
  name: "Persian Gulf war game, seven days",
  length: "7 days",
  about: "Bases are repaired, stocks run down and countries can leave: plan ahead.",
  lengthH: 168,
  playMin: "60 to 90",
  briefing: {
    A: [
      GULF_CAMPAIGN.briefing.A[0]!,
      GULF_CAMPAIGN.briefing.A[1]!,
      "You have seven days, and the first strikes will not decide it. Bases you hit are repaired within a day or two and fire again. Your crews need rest, your ships must go to port to reload, and what you fire is hardly replaced in a week.",
      "Look after your partners. Each hit on their soil makes them doubt, and a country that has had enough leaves the war and takes its bases with it.",
      GULF_CAMPAIGN.briefing.A[3]!,
    ],
    B: [
      GULF_CAMPAIGN.briefing.B[0]!,
      GULF_CAMPAIGN.briefing.B[1]!,
      "You have seven days. Your missiles must last: little new comes in. Tunnels and roads to your launchers can be dug open again, but only a few at a time, so choose which base to repair first.",
      "The other coalition is held together by countries that did not all want this war. Hit bases on their soil often enough and they leave, and the US loses the airfields it flies from.",
      GULF_CAMPAIGN.briefing.B[3]!,
    ],
  },
  goals: [
    { kind: "launchers", count: 130 }, // 165 before fighters on patrol met strikes (engine 0.43.0)
    { kind: "bases", baseKinds: ["missile"], count: 6, share: 0.5 },
    { kind: "defend", count: 12, countVsPerson: 20, share: 0.5 },
    { kind: "aircraft", max: 60 }, // 40 before that
    { kind: "coalition", max: 2 },
  ],
};

/** The same war with other people in command: who the player is, who controls what, and the limits that go with it. */
export function campaignFor(c: Campaign, player: Side, control: Control, twoPlayers = false): Campaign {
  const setup: WarSetup = { ...c.setup, control };
  const defender = c.attacker === "A" ? "B" : "A";
  const person = twoPlayers || setup[defender].countries.some((id) => isControlled(setup, id));
  return { ...c, setup, player, goals: c.goals.map((g) => (g.kind === "defend" && person ? { ...g, count: g.countVsPerson } : g)) };
}
