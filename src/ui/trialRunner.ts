import { sideOf, type Scenario } from "../data";
import { campaignOf, scenarioStart, trial, type TrialRun } from "../sim";
import type { TrialJob, TrialNews } from "./trial.worker";

/**
 * Runs the wars of a trial: in the background on up to three processor cores, or, where the page may not start
 * background work (some embedded pages), here in small steps. Gives back a function that stops it.
 */
export function playTrial(scenario: Scenario, wars: number, told: (runs: TrialRun[], hours: number) => void): () => void {
  const runs: TrialRun[] = [];
  const hour = new Map<number, number>();
  let next = 1, over = false;
  const workers: Worker[] = [];
  const stop = () => { over = true; for (const w of workers) w.terminate(); };
  const news = (x: TrialNews) => {
    if ("run" in x) { runs.push(x.run); hour.delete(x.seed); } else hour.set(x.seed, x.hour);
    told([...runs].sort((a, b) => a.seed - b.seed), [...hour.values()].reduce((a, b) => a + b, 0));
    if (runs.length >= wars) stop();
  };

  const here = () => {
    const c = campaignOf(scenario), start = scenarioStart(scenario);
    const begin = (seed: number) => trial(start, c, seed, (id) => sideOf(c.setup, id));
    let seed = next++, war = begin(seed);
    const go = () => {
      // About a twentieth of a second at a time: the map and the buttons stay alive.
      const until = performance.now() + 50;
      while (!over && performance.now() < until) {
        const r = war.next();
        news(r.done ? { seed, run: r.value } : { seed, hour: r.value });
        if (r.done && !over) { seed = next++; war = begin(seed); }
      }
      if (!over) setTimeout(go, 0);
    };
    setTimeout(go, 0);
  };

  let works = false;
  const cores = Math.max(1, Math.min(3, wars, (typeof navigator === "undefined" ? 1 : navigator.hardwareConcurrency || 2) - 1));
  try {
    for (let i = 0; i < cores; i++) {
      const w = new Worker(new URL("./trial.worker.ts", import.meta.url), { type: "module" });
      workers.push(w);
      const give = () => { if (next <= wars) w.postMessage({ scenario, seed: next++ } satisfies TrialJob); };
      w.onmessage = (e: MessageEvent<TrialNews>) => { works = true; if (over) return; news(e.data); if ("run" in e.data && !over) give(); };
      w.onerror = (e) => {
        e.preventDefault();
        if (works || over) return;
        over = true; // the first one that cannot start: do it here, from the beginning
        for (const x of workers.splice(0)) x.terminate();
        over = false; next = 1;
        here();
      };
      give();
    }
  } catch {
    for (const x of workers.splice(0)) x.terminate();
    next = 1;
    here();
  }
  return stop;
}
