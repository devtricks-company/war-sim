import { ScenarioSchema, type Scenario } from "../data";

/**
 * Your own scenarios, kept in this browser (step 13). They are a few kilobytes each, so the browser's simple
 * storage is enough. Where it is switched off (a private window, an embedded page) they last until the page closes.
 */
export interface Saved { id: string; at: number; scenario: Scenario }

const KEY = "warsim.scenarios";
/** The most to keep: the oldest go first. */
const MOST = 50;
let memory: Saved[] = [];
let works = true;

/** Whether this browser keeps them after the page is closed. */
export const keeps = (): boolean => works;

/** Your scenarios, the last changed first. */
export function savedScenarios(): Saved[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    memory = (Array.isArray(raw) ? raw : []).flatMap((x: { id?: unknown; at?: unknown; scenario?: unknown }) => {
      const r = ScenarioSchema.safeParse(x?.scenario);
      return r.success && typeof x.id === "string" && typeof x.at === "number" ? [{ id: x.id, at: x.at, scenario: r.data }] : [];
    });
  } catch { works = false; }
  return [...memory].sort((a, b) => b.at - a.at);
}

function write(all: Saved[]): void {
  memory = all;
  try { localStorage.setItem(KEY, JSON.stringify(all)); works = true; } catch { works = false; }
}

/** Keeps a scenario under its id, in place of the one that was there. */
export function saveScenario(id: string, scenario: Scenario, at: number): void {
  write([{ id, at, scenario }, ...savedScenarios().filter((x) => x.id !== id)].slice(0, MOST));
}
export function deleteScenario(id: string): void {
  write(savedScenarios().filter((x) => x.id !== id));
}
