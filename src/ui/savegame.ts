import { packText, unpackText, type GameInfo } from "../shared";
import { ENGINE_VERSION, beforeWar, warStartS, type World } from "../sim";
import { COUNTRY_BY_ID, type Side, type WarSetup } from "../data";
import { through } from "./share";
import { setupAfter, type Turns, type UiState, type War } from "./store";

/**
 * A saved game: the world as it stands, and of a war also its orders and the world at every hour, so that the truth
 * replay still works. Plans that were not launched yet are not kept.
 */
export interface SavedGame {
  v: 1;
  world: World;
  setup: WarSetup;
  intelView: Side;
  turns: Turns | null;
  speed: number;
  war: Omit<War, "phase" | "replayT" | "shared"> | null;
}

type Played = Pick<UiState, "game" | "world" | "setup" | "intelView" | "turns" | "speed" | "war" | "build">;

/** Whether there is a game to keep: a war that has begun, or free play with countries on both sides. Not somebody else's war from a link. */
export function worthSaving(s: Played): boolean {
  if (!s.game || s.build) return false;
  if (s.war) return s.war.phase !== "briefing" && !s.war.shared;
  return s.setup.A.countries.length > 0 && s.setup.B.countries.length > 0;
}

/** Whether something happened in the game itself, not only on the screen. The truth replay changes nothing. */
export function gameChanged(before: Played, s: Played): boolean {
  if (s.war?.phase === "replay" || before.war?.phase === "replay") return false;
  return s.world !== before.world || s.setup !== before.setup || s.turns !== before.turns || s.war?.orders !== before.war?.orders || s.war?.phase !== before.war?.phase;
}

export function savedFrom(s: Played): SavedGame {
  const { war } = s;
  if (!war) return { v: 1, world: s.world, setup: s.setup, intelView: s.intelView, turns: s.turns, speed: s.speed, war: null };
  const { phase, replayT: _t, shared: _s, ...rest } = war;
  // While the replay runs the screen shows another moment: a finished war is kept as it ended.
  const world = war.final ?? s.world;
  const setup = phase === "replay" ? setupAfter({ ...war.campaign.setup, control: s.setup.control }, world) : s.setup;
  return { v: 1, world, setup, intelView: s.intelView, turns: s.turns, speed: s.speed, war: rest };
}

/** A side of free play by its countries: "Coalition A" says nothing in a list. */
function sideName(s: WarSetup[Side]): string {
  const names = s.countries.map((id) => COUNTRY_BY_ID.get(id)?.name ?? id);
  return names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ");
}

/** What the list of saved games shows about it. */
export function infoOf(g: SavedGame): GameInfo {
  const w = g.war, c = g.setup.control;
  const side = w?.choice.turnHours !== undefined || g.turns ? "Two players, taking turns"
    : c.mode === "both" && !w ? "You play both sides"
    : `Your side: ${c.mode === "countries" ? "part of " : ""}${w ? w.campaign.setup[w.campaign.player].name : sideName(g.setup[c.mode === "B" ? "B" : c.mode === "countries" && g.setup.B.countries.some((id) => c.countries.includes(id)) ? "B" : "A"])}`;
  const over = !!w?.final;
  return {
    title: (w ? w.campaign.name : `Free play: ${sideName(g.setup.A)} against ${sideName(g.setup.B)}`).slice(0, 200), side: side.slice(0, 200), kind: w ? "war" : "free",
    phase: over ? "ended" : "playing", outcome: over && w.status.outcome !== "playing" && w.choice.turnHours === undefined ? w.status.outcome : null,
    score: w ? w.status.score : null, timeS: g.world.timeS - Math.floor(warStartS(g.world) / 86400) * 86400, leftS: w && !over ? w.status.leftS : null, engine: ENGINE_VERSION,
    ...(beforeWar(g.world) ? { before: true } : {}),
  };
}

const UNPACKED = 200_000_000;
/** Packed into bytes. The part that must happen at once is done before the first wait, so the game can go on meanwhile. */
export async function packGame(g: SavedGame): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new TextEncoder().encode(packText(g));
  return typeof CompressionStream === "undefined" ? bytes : through(bytes, new CompressionStream("gzip"), UNPACKED);
}

/** Reads a saved game. Throws when it is damaged. */
export async function readGame(bytes: Uint8Array<ArrayBuffer>): Promise<SavedGame> {
  const zipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const g = unpackText(new TextDecoder().decode(zipped ? await through(bytes, new DecompressionStream("gzip"), UNPACKED) : bytes)) as SavedGame;
  if (g?.v !== 1 || typeof g.world?.timeS !== "number" || !g.world.deployment || !g.setup) throw new Error("not a saved game");
  return g;
}
