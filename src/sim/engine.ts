/**
 * The simulation engine. Step 4 adds deployment (deployment.ts); combat comes in steps 5-8.
 *
 * Rules (checked by tests/boundaries.test.ts):
 * - Never import three.js, React, Zustand, or anything from src/render or src/ui.
 * - Never touch window or document. The engine must run in a Web Worker, in tests and on a server.
 */

/** Stored in every save and shared link, so old battles replay on the engine that made them. */
export const ENGINE_VERSION = "0.20.0";

export interface WorldState {
  readonly engineVersion: string;
  /** Simulated seconds since the battle started. */
  readonly timeS: number;
  /** Seed for the deterministic random number generator (step 3). */
  readonly seed: number;
}

export function createWorld(seed: number): WorldState {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError(`seed must be an integer from 0 to 4294967295, got ${seed}`);
  }
  return { engineVersion: ENGINE_VERSION, timeS: 0, seed };
}
