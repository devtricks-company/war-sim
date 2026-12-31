import { z } from "zod";

/**
 * How the computer plays a country. Step 10.
 *
 * These are game settings, not measurements: they turn the country's doctrine (the sentences on its
 * capability sheet) into things the engine can do. The engine never names a country: it only reads this.
 */
export const PlaybookSchema = z.object({
  /** attack: strikes without waiting. answer: strikes after its coalition was struck. defend: never strikes by itself. */
  posture: z.enum(["attack", "answer", "defend"]),
  /** Its aircraft take part in strikes that a computer-run ally plans. */
  joins: z.boolean().default(false),
  /** Missile and drone waves from its launchers. */
  waves: z.object({
    /** Hours after its side is struck before it fires. */
    answerH: z.number().min(1),
    /** Shortest time between two of its waves, hours. */
    gapH: z.number().min(1),
    /** Share of each launcher unit that fires in one wave. */
    share: z.number().min(0).max(1),
    /** Most targets in one wave. */
    targets: z.number().int().min(1),
    /** Drones arrive this many minutes before the missiles, to use up ready interceptors. 0: all together. */
    dronesFirstMin: z.number().min(0),
    /** Share of its starting missiles it keeps back to the end. */
    reserve: z.number().min(0).max(1),
  }).optional(),
  /** Air strikes it plans itself, against what its side has found. With posture answer: only after its side was struck. */
  air: z.object({
    /** Shortest time between two strikes, hours. */
    gapH: z.number().min(1),
    /** Shortest time between strikes on fixed bases, hours. */
    baseGapH: z.number().min(1),
    /** Most launcher groups in one strike. */
    groups: z.number().int().min(1),
    /** It does not send a flight whose chance of being shot down (from what it knows) is higher than this. */
    maxRisk: z.number().min(0).max(1),
    /**
     * Strikes targets behind air defence its side knows of with joint attacks (decoys first, jamming
     * aircraft and Wild Weasels waiting, stealth aircraft bombing), with whatever of these it has.
     */
    joint: z.boolean().default(false),
    /**
     * Escorts and radar hunters stay at home when their chance of being shot down (from what it knows) is
     * higher than this. Left out: they always go along, which only suits an enemy with little long-range air defence.
     */
    supportRisk: z.number().min(0).max(1).optional(),
  }).optional(),
  /** Attacks on enemy ships with its fast boats, and with other ships that carry anti-ship missiles. */
  boats: z.object({
    /** Hours after its side is first struck before the first attack. */
    answerH: z.number().min(0),
    /** Shortest time between two attacks, hours. */
    gapH: z.number().min(1),
    /** Most flotillas in one attack. */
    flotillas: z.number().int().min(1),
  }).optional(),
  /** Its submarines: they hide near the enemy's ships and sink them (submarines.ts). */
  submarines: z.object({
    /** Hours after its side is first struck before they attack. 0: from the start. Not used with posture attack. */
    answerH: z.number().min(0),
    /** Shortest time between two submarines that leave port, hours. */
    gapH: z.number().min(1),
    /** Most submarines at sea at the same time. */
    most: z.number().int().min(1),
  }).optional(),
  /** Its army groups at the front, and the reserves behind them (opponent-land.ts). Left out: they hold their ground. */
  ground: z.object({
    /** It attacks in a sector where it believes its attack is this many times stronger than the defence, and stops a quarter below that. */
    from: z.number().min(0.5),
    /** Most sectors it attacks in at the same time. 0: it never attacks. */
    most: z.number().int().min(0),
    /** Hours after its side is first struck before it attacks. 0: from the start. Not used with posture attack. */
    answerH: z.number().min(0).default(6),
  }).optional(),
  /** Fighters it keeps on patrol all the time over the bases that need it most (cap.ts). Left out: its fighters wait on the ground. */
  patrols: z.object({
    /** Bases it keeps a patrol over at the same time, and fighters in each. */
    areas: z.number().int().min(1),
    fighters: z.union([z.literal(2), z.literal(4)]),
  }).optional(),
  /** Drones and spy planes it keeps out looking at the same time. */
  scouts: z.number().int().min(0),
  /** Keeps its launchers under cover between waves, and moves them after they fire. */
  hides: z.boolean(),
  /** Groups of dummy launchers it sets out. */
  decoys: z.number().int().min(0),
  /** Starts to save interceptors when less than this share of its starting stock is left (1: from the start). */
  saveBelow: z.number().min(0).max(1),
  /** How much it wants to hit each kind of enemy base, and ships at sea. A kind left out is never a target. */
  wants: z.partialRecord(z.enum(["air", "naval", "missile", "air-defence", "army", "command", "front", "ships"]), z.number().min(0)),
  /** Countries it wants to hit more (or less) than others, by ISO alpha-3. */
  against: z.record(z.string().length(3), z.number().min(0)).default({}),
  /** Bases it wants before all others, as "ISO:base": the goals of a made war (step 13). */
  focus: z.array(z.string()).optional(),
  /** Kinds of its own bases it protects first: the last interceptors are kept for these. */
  guards: z.array(z.enum(["air", "naval", "missile", "air-defence", "army", "command", "nuclear", "oil"])).default(["air", "naval", "command"]),
});
export type PlaybookInput = z.input<typeof PlaybookSchema>;
export type Playbook = z.output<typeof PlaybookSchema>;

/** Under which kind of base a playbook looks: artillery bases hold launchers, so a country wants them as much as missile bases. */
export const wantKind = (kind: string): keyof Playbook["wants"] => (kind === "artillery" ? "missile" : kind) as keyof Playbook["wants"];

const pct = (x: number) => `${Math.round(x * 100)}%`;
const KIND_WORDS: Record<string, string> = {
  air: "air bases", naval: "ports", missile: "missile bases", "air-defence": "air defence sites", army: "army bases", front: "army groups at the front",
  command: "command posts", ships: "ships at sea", nuclear: "nuclear sites", oil: "oil sites",
};

/** The playbook in plain sentences, for the capability sheet: exactly what the computer does with this country. */
export function playbookLines(book: PlaybookInput, nameOf: (iso: string) => string): string[] {
  const p = PlaybookSchema.parse(book);
  const out: string[] = [];
  const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
  if (p.posture === "defend") out.push(p.joins ? "Defends. Its aircraft join strikes that an ally run by the computer plans." : "Defends only. It does not strike.");
  if (p.air) out.push(`${p.posture === "answer" ? `Once its side is struck, it plans air strikes of its own after ${p.waves?.answerH ?? 1} h or more` : "Plans its own air strikes"}, at least ${p.air.gapH} h apart: up to ${p.air.groups} launcher groups its side has found, and a base about every ${p.air.baseGapH} h.`);
  if (p.air?.joint) out.push("Strikes targets behind air defence it knows of with joint attacks: decoys go in first, jamming aircraft and Wild Weasels wait outside the air defence's reach, and stealth aircraft bomb. Launchers get one only if it still arrives before they are likely to move; a joint attack takes longer to be ready.");
  if (p.air?.supportRisk !== undefined) out.push(`Leaves escorts and radar hunters at home when air defence it knows of would shoot down more than ${pct(p.air.supportRisk)} of them.`);
  if (p.waves) {
    out.push(`${p.posture === "answer" ? `Answers a strike on its side after ${p.waves.answerH} h or more` : "Fires"} with waves of missiles and drones, at least ${p.waves.gapH} h apart: about ${pct(p.waves.share)} of its launchers at up to ${p.waves.targets} target${p.waves.targets === 1 ? "" : "s"}.`);
    if (p.waves.dronesFirstMin) out.push(`Drones arrive ${p.waves.dronesFirstMin} minutes before the missiles, to use up interceptors.`);
    if (p.waves.reserve) out.push(`Keeps ${pct(p.waves.reserve)} of its missiles back.`);
  }
  if (p.boats) out.push(`Attacks enemy ships that come within reach with its fast boats, at least ${p.boats.gapH} h apart: up to ${p.boats.flotillas} flotillas, timed to arrive together. A warship with anti-ship missiles goes out on its own.`);
  if (p.submarines) out.push(`Sends its submarines to where enemy warships are, at least ${p.submarines.gapH} h apart, with up to ${p.submarines.most} at sea. They sink what comes near and go home when their torpedoes run out.`);
  if (p.ground) out.push(`${p.ground.most > 0 ? `On land it attacks in up to ${p.ground.most} sector${p.ground.most === 1 ? "" : "s"} of the front, where it believes its attack is at least ${p.ground.from} times as strong as the defence, and stops when that is no longer so` : "On land it holds its ground"}. Its reserves go to the sector that needs them most.`);
  if (p.posture !== "defend") {
    const kinds = Object.entries(p.wants).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => KIND_WORDS[k] ?? k);
    const who = Object.entries(p.against).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).map(([k]) => nameOf(k));
    out.push(`Picks targets by value: mostly ${list(kinds)}${who.length ? `, those of ${list(who)} before others` : ""}. Never cities, oil or nuclear sites.`);
  }
  if (p.patrols) out.push(`Keeps ${p.patrols.fighters} fighters on patrol over ${p.patrols.areas === 1 ? "the base that needs it most" : `each of the ${p.patrols.areas} bases that need it most`}, day and night. They go for enemy aircraft that attack within their reach.`);
  if (p.hides) out.push("Keeps its launchers under cover between waves and moves them after they fire.");
  if (p.decoys) out.push(`Sets out ${p.decoys} group${p.decoys === 1 ? "" : "s"} of dummy launchers.`);
  out.push(p.saveBelow >= 1 ? "Saves interceptors from the start." : p.saveBelow > 0 ? `Saves interceptors once less than ${pct(p.saveBelow)} of its stock is left.` : "Does not save interceptors.");
  out.push(`Keeps its last interceptors for ${list(p.guards.map((k) => KIND_WORDS[k] ?? k))}.`);
  if (p.scouts) out.push(`Keeps up to ${p.scouts} drone${p.scouts === 1 ? "" : "s"} or spy plane${p.scouts === 1 ? "" : "s"} out looking.`);
  return out;
}
