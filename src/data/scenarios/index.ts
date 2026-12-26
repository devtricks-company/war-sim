import { ScenarioSchema, type Scenario } from "../scenario-file";
import { PICKED } from "./picked";

/**
 * Scenarios that come with the game (step 13), shown on the Scenarios page. They are ordinary scenarios, made in
 * the builder. When players start to share theirs, the best ones can be added here with their maker's name.
 */
export interface PickedScenario {
  id: string;
  /** One or two sentences for the list: what makes this war different. */
  about: string;
  scenario: Scenario;
}
export const PICKED_SCENARIOS: readonly PickedScenario[] = PICKED.map((p) => ({ ...p, scenario: ScenarioSchema.parse(p.scenario) }));
