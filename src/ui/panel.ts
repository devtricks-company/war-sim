import { useRef, useSyncExternalStore } from "react";
import { createStore, useStore } from "zustand";
import { useUi, type UiState } from "./store";

/**
 * Keeps the screen light while the war plays. The clock makes a new world ten times a second, and drawing every
 * panel and every icon again for each of them made the game stutter. So the panels and the map follow the clock
 * at a calmer pace here. Anything the player does, and any message, still shows at once.
 * Only the drawing waits: orders and the simulation always use the newest state (useUi.getState()).
 */

/** How often the panels follow a running clock, in milliseconds. */
export const PANEL_MS = 500;
/** How often the bases, routes and circles on the map follow a running clock. Flights in the air move every frame. */
export const MAP_MS = 200;

/** What a step of the clock changes by itself. */
const CLOCK_KEYS: ReadonlySet<string> = new Set(["world", "deployment", "war", "steppedAt"]);

/** True when only the clock moved on: nothing the player did, no message, and the war did not end. Pure. */
export function onlyClock(before: UiState, now: UiState): boolean {
  if (!now.playing || !before.playing || now.world.timeS <= before.world.timeS || now.war?.phase !== before.war?.phase) return false;
  for (const k of Object.keys(now) as (keyof UiState)[]) if (now[k] !== before[k] && !CLOCK_KEYS.has(k)) return false;
  return true;
}

/** Calls `show` with the state at once after every change, except steps of the clock: those come at most once every `ms`, the newest one. */
export function followState(ms: number, show: (s: UiState) => void): () => void {
  let shownAt = -Infinity, timer: ReturnType<typeof setTimeout> | null = null;
  const now = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    shownAt = performance.now();
    show(useUi.getState());
  };
  const off = useUi.subscribe((s, before) => {
    const wait = onlyClock(before, s) ? shownAt + ms - performance.now() : 0;
    if (wait <= 0) now();
    else timer ??= setTimeout(now, wait);
  });
  return () => { off(); if (timer) clearTimeout(timer); };
}

/** The state as the panels show it. One moment for all of them, so two panels never disagree. */
const shown = createStore<UiState>()(() => useUi.getState());
followState(PANEL_MS, (s) => shown.setState(s, true));

/** The state for a panel. The panel is drawn again only when something that it read last time has changed. */
export function usePanel(): UiState {
  const ref = useRef<{ state: UiState; read: Set<PropertyKey>; n: number } | null>(null);
  useSyncExternalStore(shown.subscribe, () => {
    const at = ref.current, now = shown.getState();
    if (!at) return 0;
    if (at.state !== now) {
      for (const k of at.read) if (!Object.is(at.state[k as keyof UiState], now[k as keyof UiState])) { at.n++; break; }
      at.state = now;
    }
    return at.n;
  });
  const at = (ref.current ??= { state: shown.getState(), read: new Set(), n: 0 });
  const read = (at.read = new Set<PropertyKey>());
  return new Proxy(shown.getState(), { get: (s, k) => { read.add(k); return s[k as keyof UiState]; } });
}

/** One thing out of the state, at the pace of the panels. */
export const usePick = <T,>(pick: (s: UiState) => T): T => useStore(shown, pick);
