import { GULF_EXAMPLE, type Side, type WarSetup } from "./scenario";

/**
 * Playable wars: the setup, how long the war lasts, the briefing and the goals. Step 9.
 * Goals are game rules. The engine checks them in src/sim/campaign.ts.
 */
export type GoalDef =
  /** Destroy at least this many of the enemy's missile and drone launchers. */
  | { kind: "launchers"; count: number }
  /** Hit at least this share of the aim points at this many enemy bases of these kinds. */
  | { kind: "bases"; baseKinds: string[]; count: number; share: number }
  /** Limit: no more than this many of your bases hit this hard. Breaking it loses the war. */
  | { kind: "defend"; count: number; share: number }
  /** Limit: no more than this many of your aircraft lost. Breaking it loses the war. */
  | { kind: "aircraft"; max: number };

export interface Campaign {
  id: string;
  name: string;
  setup: WarSetup;
  /** The side the player commands. The computer plays the other. */
  player: Side;
  seed: number;
  /** Game hours from the start to the end of the war. */
  lengthH: number;
  /** Game seconds per real second when the clock runs. */
  speed: number;
  /** About how long a war takes to play, in real minutes. */
  playMin: string;
  briefing: string[];
  goals: GoalDef[];
}

export const GULF_CAMPAIGN: Campaign = {
  id: "gulf-1",
  name: "Gulf war game",
  setup: GULF_EXAMPLE,
  player: "A",
  seed: 1,
  lengthH: 72,
  speed: 600,
  playMin: "30 to 45",
  briefing: [
    "December 2026, ten months into the war. You command the US-led coalition: nine countries, their air forces, ships and air defence. US warships blockade Iran's ports, and two US carriers are in the Arabian Sea.",
    "Iran has lost about half its launchers, but the Iran-led coalition still has hundreds of missile and drone launchers. They hide around their bases and move every few hours. Every strike you make, the computer answers with a wave of its own at your bases and ships, and after ten months your interceptor stocks are low.",
    "You have three days. Find the launchers with drones, spy planes and satellites, then strike them and the bases they fire from. Protect your own bases and do not lose too many aircraft.",
    "The game is a simplified model with game rules. It is not a prediction of a real war.",
  ],
  goals: [
    // 80 of about 835 when the war began on 27 Feb 2026; 65 of about 680 keeps the same share for Dec 2026.
    { kind: "launchers", count: 65 },
    { kind: "bases", baseKinds: ["missile"], count: 3, share: 0.5 },
    { kind: "defend", count: 6, share: 0.5 },
    { kind: "aircraft", max: 25 },
  ],
};

export const CAMPAIGNS: readonly Campaign[] = [GULF_CAMPAIGN];
export const CAMPAIGN_BY_ID: ReadonlyMap<string, Campaign> = new Map(CAMPAIGNS.map((c) => [c.id, c]));
