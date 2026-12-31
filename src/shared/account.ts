/** What the page and the account server agree on: names, passwords, and what a list of saved games shows. */

export const ACCOUNT_RULES = {
  nameMin: 3, nameMax: 20, passwordMin: 8, passwordMax: 200,
  /** Saved games per player, and the most bytes one may take (packed). */
  games: 100, gameBytes: 12_000_000,
} as const;

/** One saved game in a list, without the game itself. */
export interface GameInfo {
  title: string;
  /** Who the player commands, in words. */
  side: string;
  kind: "war" | "free";
  phase: "playing" | "ended";
  /** How a finished war ended for the player; null while it goes on. */
  outcome: "victory" | "defeat" | null;
  score: number | null;
  /** Game time on the clock (of a war: counted from the midnight before it began), and how much is left of a war, in seconds. */
  timeS: number;
  leftS: number | null;
  /** The war has not begun: its player still gets ready. */
  before?: boolean | undefined;
  /** The engine it was last played with. */
  engine: string;
}
export interface GameRow { id: string; info: GameInfo; /** Real time, in milliseconds. */ created: number; updated: number }

/** How a name is kept, and how two names are compared: "Jay" and "jay" are the same player. */
export const tidyName = (name: string): string => name.normalize("NFKC").trim().replace(/\s+/g, " ");
export const nameKey = (name: string): string => tidyName(name).toLowerCase();

/** What is wrong with a new name, or null. */
export function nameProblem(raw: string): string | null {
  const name = tidyName(raw), n = [...name].length;
  if (n < ACCOUNT_RULES.nameMin) return `The name needs at least ${ACCOUNT_RULES.nameMin} letters.`;
  if (n > ACCOUNT_RULES.nameMax) return `The name can have at most ${ACCOUNT_RULES.nameMax} letters.`;
  if (!/^[\p{L}\p{M}\p{N} ._-]+$/u.test(name)) return "Use only letters, numbers, spaces, dots and dashes in the name.";
  return null;
}

/** What is wrong with a new password, or null. */
export function passwordProblem(password: string, name: string): string | null {
  if (password.length < ACCOUNT_RULES.passwordMin) return `The password needs at least ${ACCOUNT_RULES.passwordMin} characters.`;
  if (password.length > ACCOUNT_RULES.passwordMax) return `The password can have at most ${ACCOUNT_RULES.passwordMax} characters.`;
  if (nameKey(password) === nameKey(name)) return "The password cannot be the same as the name.";
  if (new Set(password).size < 4) return "This password is too easy to guess.";
  return null;
}
