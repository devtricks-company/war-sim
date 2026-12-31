import { create } from "zustand";
import type { GameRow } from "../shared";
import { ServerError, ask, inBrowser, onServer, type GameStore } from "./gameStore";
import { infoOf, packGame, readGame, savedFrom, gameChanged, worthSaving } from "./savegame";
import { useUi, type UiState } from "./store";

/**
 * Who plays, their saved games, and saving by itself. Apart from the state of the game (store.ts): the panels and
 * the map have nothing to do with it.
 */
export interface AccountState {
  /** checking: the page just opened. off: this copy of the game has no account server. */
  status: "checking" | "off" | "out" | "in";
  /** Why accounts are off, when the server says so. */
  offWhy: string | null;
  name: string | null;
  /** Chose to play without an account. */
  guest: boolean;
  /** The form, opened over a game. On the start screen it shows by itself. */
  form: boolean;
  /** What the start screen shows once it is known who plays. */
  page: "games" | "new";
  games: GameRow[] | null;
  gamesError: string | null;
  /** The game that is being opened. */
  opening: string | null;
  saving: { state: "none" | "waiting" | "saving" | "saved" | "failed"; /** Real time of the last save. */ at: number; why: string };
}
export const useAccount = create<AccountState>()(() => ({
  status: "checking", offWhy: null, name: null, guest: false, form: false, page: "games", games: null, gamesError: null, opening: null, saving: { state: "none", at: 0, why: "" },
}));
const set = useAccount.setState, get = useAccount.getState;

const storeNow = (): GameStore => (get().status === "in" ? onServer : inBrowser);

/** Asks the server who is logged in. Without a server the game still works, and keeps its games in this browser. */
export async function whoPlays(): Promise<void> {
  try {
    const r = await ask("me", {}, 5000);
    const x = (await r.json()) as { game?: unknown; player?: { name: string } | null };
    if (x.game !== "war-sim") throw new Error("another page");
    set(x.player ? { status: "in", name: x.player.name } : { status: "out" });
  } catch (e) {
    set({ status: "off", offWhy: e instanceof ServerError && e.status === 503 ? e.message : null });
  }
  if (get().status !== "out") await listGames();
}

export async function listGames(): Promise<void> {
  try {
    const games = await storeNow().list();
    set({ games, gamesError: null });
  } catch (e) { lost(e); set({ games: get().games ?? [], gamesError: `Your games could not be read. ${(e as Error).message}` }); }
}

/** The login ran out, or was ended on the server. */
function lost(e: unknown): void {
  if (e instanceof ServerError && e.status === 401 && get().status === "in") set({ status: "out", guest: false });
}

/** Signs up or logs in. What went wrong comes back as text, null when it worked. */
export async function enter(how: "signup" | "login", name: string, password: string): Promise<string | null> {
  let player: string;
  try {
    const r = await ask(how, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, password }) });
    player = ((await r.json()) as { player: { name: string } }).player.name;
  } catch (e) { return (e as Error).message; }
  // Somebody else logged in after the last login ran out: the open game is not theirs.
  if (get().name && get().name !== player) { forget(); useUi.getState().toStart(); }
  set({ status: "in", name: player, guest: false, form: false, page: "games", games: null });
  // A game begun without an account goes on in the account.
  if (worthSaving(useUi.getState())) { open = useUi.getState(); await saveNow(); }
  await listGames();
  // Nothing to go on with yet: straight to the choice of a war.
  if (!get().games?.length) set({ page: "new" });
  return null;
}

export function playAsGuest(): void {
  set({ guest: true, name: null, form: false, page: "games", games: null });
  void listGames();
}

/** Logs out, after the last save. Null when it worked; `anyway` also when the game could not be saved. */
export async function logOut(anyway = false): Promise<string | null> {
  useUi.getState().setPlaying(false);
  if (!(await saveNow()) && !anyway) return get().saving.why;
  try { await ask("logout", { method: "POST" }); } catch (e) { return (e as Error).message; }
  forget();
  useUi.getState().toStart();
  set({ status: "out", name: null, guest: false, form: false, page: "games", games: null, saving: { state: "none", at: 0, why: "" } });
  return null;
}

/** Back to the start screen: the saved games, or a new one. */
export async function leaveGame(page: "games" | "new"): Promise<void> {
  void saveNow();
  useUi.getState().toStart();
  set({ page });
  await busy;
  await listGames();
}

export async function openGame(id: string): Promise<string | null> {
  if (get().opening) return null;
  set({ opening: id });
  try {
    await saveNow();
    const waits = left.get(id); // its last save did not work: go on from there, not from the older one
    const g = waits ? savedFrom(waits) : await readGame(await storeNow().load(id));
    if (!useUi.getState().resume(id, g)) return useUi.getState().notice?.text ?? "This game cannot go on.";
    set({ saving: { state: "saved", at: get().games?.find((x) => x.id === id)?.updated ?? Date.now(), why: "" } });
    return null;
  } catch (e) {
    lost(e);
    return e instanceof ServerError ? e.message : "This saved game could not be read.";
  } finally { set({ opening: null }); }
}

export async function deleteGame(id: string): Promise<void> {
  left.delete(id);
  try { await storeNow().drop(id); } catch (e) { lost(e); set({ gamesError: (e as Error).message }); return; }
  await listGames();
}

// ---- Saving by itself ----

export const SAVE = {
  /** After an order or a pause: this long after the last change, milliseconds. */
  calmMs: 1200,
  /** While the clock runs: at most this often. Longer when packing takes long, so that the war plays smoothly. */
  runningMs: 30_000, perWork: 400,
  /** After a save that failed. */
  againMs: 15_000,
} as const;

/** The newest state that is not saved yet; null when everything is. */
let open: UiState | null = null;
/** Games left behind that still wait for their last save, by id. */
const left = new Map<string, UiState>();
let timer: ReturnType<typeof setTimeout> | null = null, dueAt = Infinity, lastAt = 0, workMs = 0;
let busy: Promise<boolean> = Promise.resolve(true);

function forget(): void {
  open = null; left.clear();
  if (timer) clearTimeout(timer);
  timer = null; dueAt = Infinity;
}
function saveIn(ms: number): void {
  if (timer) clearTimeout(timer);
  dueAt = performance.now() + ms;
  timer = setTimeout(() => void saveNow(), ms);
}

/** Saves everything that waits. True when all of it is saved. */
export function saveNow(): Promise<boolean> {
  if (timer) clearTimeout(timer);
  timer = null; dueAt = Infinity;
  return (busy = busy.then(saveAll, saveAll));
}

async function saveAll(): Promise<boolean> {
  if (get().status === "checking") { if (open || left.size) saveIn(SAVE.calmMs); return false; }
  // What changes while this saves waits for the next time.
  const waiting = [...left.values(), ...(open ? [open] : [])];
  for (const s of waiting) if (!(await saveOne(s))) return false;
  return true;
}

async function saveOne(s: UiState): Promise<boolean> {
  const id = s.game!, here = () => useUi.getState().game === id;
  if (left.get(id) === s) left.delete(id);
  if (open === s) open = null;
  try {
    // The login ran out in the middle of a game: it waits for the player to log in again, and does not go to the browser.
    if (get().status === "out" && get().name) throw new ServerError(401, "");
    set({ saving: { ...get().saving, state: "saving" } });
    const t0 = (lastAt = performance.now());
    const g = savedFrom(s), packing = packGame(g);
    workMs = performance.now() - t0;
    await storeNow().save(id, infoOf(g), await packing);
    set({ saving: { state: here() ? "saved" : "none", at: Date.now(), why: "" } });
    if (!here()) void listGames(); // the list of games is on the screen, or comes next
    return true;
  } catch (e) {
    lost(e);
    // It stays waiting, unless a newer state of the same game waits already.
    if (here()) open ??= s; else if (!left.has(id)) left.set(id, s);
    const status = e instanceof ServerError ? e.status : 0;
    set({ saving: { ...get().saving, state: "failed", why: status === 401 ? "You are logged out. Log in again to save this game." : (e as Error).message } });
    // Trying again helps when the server was away, not when it said no.
    if (status === 0 || status >= 500) saveIn(SAVE.againMs);
    return false;
  }
}

/** Follows the game and saves it: soon after an order or a pause, now and then while the clock runs, and at the end. */
export function keepSaving(): () => void {
  const off = useUi.subscribe((s, before) => {
    if (s.game !== before.game) {
      if (open && open.game === before.game) { left.set(before.game!, open); open = null; void saveNow(); }
      set({ saving: { state: "none", at: 0, why: "" } });
      return;
    }
    if (gameChanged(before, s) && worthSaving(s)) {
      const fresh = !open;
      open = s;
      if (fresh && get().saving.state !== "failed") set({ saving: { ...get().saving, state: "waiting" } });
      if (!s.playing) saveIn(SAVE.calmMs);
      else if (dueAt === Infinity) saveIn(Math.max(SAVE.calmMs, lastAt + Math.max(SAVE.runningMs, workMs * SAVE.perWork) - performance.now()));
    } else if (open && before.playing && !s.playing) saveIn(SAVE.calmMs);
  });
  const hide = () => { if (document.visibilityState === "hidden" && open) void saveNow(); };
  document.addEventListener("visibilitychange", hide);
  return () => { off(); document.removeEventListener("visibilitychange", hide); };
}
