import type { Scenario } from "../data";
import { sideOf } from "../data";
import { campaignOf, scenarioStart, trial, type TrialRun } from "../sim";

/** Plays wars of the scenario builder's trial in the background (step 13), so that the map stays smooth. */
export interface TrialJob { scenario: Scenario; seed: number }
export type TrialNews = { seed: number; hour: number } | { seed: number; run: TrialRun };

const here = self as unknown as { onmessage: (e: MessageEvent<TrialJob>) => void; postMessage: (x: TrialNews) => void };
here.onmessage = ({ data: { scenario, seed } }) => {
  const c = campaignOf(scenario), war = trial(scenarioStart(scenario), c, seed, (id) => sideOf(c.setup, id));
  for (;;) {
    const r = war.next();
    if (r.done) { here.postMessage({ seed, run: r.value }); return; }
    here.postMessage({ seed, hour: r.value });
  }
};
