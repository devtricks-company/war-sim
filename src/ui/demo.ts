import { beforeWar, orderBegin, orderFlight, orderLaunch, type World } from "../sim";
import { sidesOf, useUi } from "./store";

/**
 * Test hook for automated checks: launches about 50 missions of the US-led coalition at once, so we
 * can check the map stays smooth. Not part of the game; call window.__warsimDemo() in a browser.
 */
export function launchDemoMissions(target = 50): number {
  const s = useUi.getState();
  const sides = sidesOf(s.setup);
  const war = beforeWar(s.world) ? orderBegin(s.world) : null; // half of them attack
  let w: World = war?.ok ? war.value : s.world;
  let n = 0;
  const flyers = ["USA:f35-dhafra", "USA:f15e-salti", "USA:f16-psab", "ISR:f35i", "ISR:f15i", "ISR:f16-ramon", "ISR:f16-ramat", "SAU:typhoon", "SAU:f15sa", "QAT:rafale", "QAT:f15qa", "ARE:f16", "ARE:mirage", "USA:cvw-roosevelt-f18", "KWT:hornet", "BHR:f16c", "JOR:f16", "USA:mq9"];
  const targets = [{ lat: 27.2, lon: 56.4 }, { lat: 35.7, lon: 51.3 }, { lat: 32.6, lon: 51.7 }, { lat: 29.6, lon: 52.5 }, { lat: 34.3, lon: 47.1 }, { lat: 33.5, lon: 48.4 }, { lat: 28.9, lon: 50.8 }, { lat: 15.4, lon: 44.2 }];
  for (let i = 0; n < target - 6 && i < 600; i++) {
    const r = orderFlight(w, { unit: flyers[i % flyers.length]!, count: 2, task: (["strike", "patrol", "recon"] as const)[i % 3]!, target: targets[i % targets.length]!, loiterH: 1 }, sides);
    if (r.ok) { w = r.value; n++; }
  }
  for (const [unit, t] of [["USA:ddg-roosevelt.1", targets[0]!], ["USA:ddg-ford.1", { lat: 33.9, lon: 35.5 }], ["USA:ddg-bahrain.1", targets[6]!]] as const) {
    for (let k = 0; k < 2; k++) {
      const r = orderLaunch(w, { unit, weapon: "tomahawk", count: 8, target: t }, sides);
      if (r.ok) { w = r.value; n++; }
    }
  }
  useUi.setState({ world: w, deployment: w.deployment, opsOpen: true });
  return n;
}
