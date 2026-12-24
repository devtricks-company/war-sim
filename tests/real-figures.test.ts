import { describe, expect, it } from "vitest";
import { EQUIPMENT, EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  DEFENCE_RULES, STRIKE_RULES, createGame, defend, enemyTargets, launch, planLaunch, weaponEffect,
  type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });

/** Tomahawks from a blockade destroyer at a hidden group. */
function tomahawks(w: World, aimId: string, pos: { lat: number; lon: number }, count: number): { w: World; m: Mission } {
  const m0 = ok(planLaunch(w, { unit: "USA:ddg-blockade.1", weapon: "tomahawk", count, target: pos }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: aimId, name: "test target", pos, weapon: "tomahawk", weapons: count } };
  return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
}

describe("weapons hit by their own accuracy and warhead", () => {
  it("leaves the Iran-led side's missiles and drones on the game values", () => {
    for (const e of EQUIPMENT) {
      if (e.kind !== "missile" && e.kind !== "drone") continue;
      for (const country of STRIKE_RULES.gameValueCountries) {
        const x = weaponEffect(e.id, country, false);
        expect(x.points).toBe(1);
        expect(x.p).toBe(e.kind === "missile" && e.target === "radar" ? STRIKE_RULES.pHitAntiRadar : STRIKE_RULES.pHit);
      }
    }
    expect(STRIKE_RULES.gameValueCountries).toEqual(["IRN", "YEM", "IRQ", "LBN"]);
  });

  it("gives everyone else's weapons a chance from their accuracy and warhead, and says how", () => {
    const tomahawk = weaponEffect("tomahawk", "USA", false);
    const jassm = weaponEffect("jassm-er", "USA", false);
    const prsm = weaponEffect("prsm", "USA", false);
    // Same accuracy, smaller warhead: fewer land close enough.
    expect(prsm.p).toBeLessThan(tomahawk.p);
    // More accurate with a bigger warhead: nearly every one.
    expect(jassm.p).toBeGreaterThan(tomahawk.p);
    expect(tomahawk.p).toBeGreaterThan(0.85);
    expect(tomahawk.p).toBeLessThan(1);
    expect(tomahawk.why).toMatch(/a 310 kg warhead destroys what is within about 20 m, and with half of them landing within 10 m, 94% land that close/);
    // The chance follows the published circular error: half land within the CEP.
    const lora = EQUIPMENT_BY_ID.get("lora");
    if (lora?.kind !== "missile") throw new Error("no LORA");
    const lethal = STRIKE_RULES.lethalK * Math.cbrt(lora.warheadKg!.value);
    expect(weaponEffect("lora", "ISR", false).p).toBeCloseTo(1 - 0.5 ** ((lethal / lora.cepM!.value) ** 2), 10);
  });

  it("counts a hit by the area its warhead destroys, and a guided bomb also has to work", () => {
    const gbu31 = weaponEffect("gbu-31", "USA", true);
    const gbu57 = weaponEffect("gbu-57", "USA", true);
    const jassm = weaponEffect("jassm-er", "USA", false);
    expect(jassm.points).toBe(1);
    expect(gbu31.points).toBeCloseTo(1.64, 2);
    expect(gbu57.points).toBeGreaterThan(gbu31.points);
    expect(weaponEffect("prsm", "USA", false).points).toBeLessThan(0.5);
    expect(gbu31.p).toBeCloseTo(STRIKE_RULES.bombWorks, 2);
    expect(gbu31.why).toMatch(/95% of guided bombs work/);
  });

  it("keeps the game chance for weapons with no published accuracy and for anti-radar missiles", () => {
    expect(weaponEffect("harpoon", "USA", false).p).toBe(STRIKE_RULES.pHit);
    expect(weaponEffect("agm-88", "USA", false).p).toBe(STRIKE_RULES.pHitAntiRadar);
  });
});

describe("air defence fires with each system's own figures", () => {
  it("uses the catalogue chance per interceptor for systems outside the 90% rule", () => {
    const base = game(3);
    const site = enemyTargets(base, "A", sides, 0).find((x) => x.id === "grp:IRN:khordad#5")!;
    const { w, m } = tomahawks(base, site.id, site.pos, 8);
    const r = defend(w, m, m.arriveS[m.targetIndex]!, sides, new Map());
    const khordad = EQUIPMENT_BY_ID.get("khordad-3");
    if (khordad?.kind !== "air-defence") throw new Error("no 3rd Khordad");
    const pk = khordad.envelopes.find((x) => x.threat === "cruise")!.pk.value;
    expect(r.lines.some((l) => new RegExp(`${Math.round(pk * 100)}% chance per shot, its own figure`).test(l))).toBe(true);
    // Only fighters still use one game chance; no ground system does.
    expect(r.lines.filter((l) => !/^\d+ × .* from /.test(l)).join(" ")).not.toMatch(/game chance per shot/);
  });

  it("engages as many threats at once as each system is published to", () => {
    const at = (id: string) => { const e = EQUIPMENT_BY_ID.get(id); return e?.kind === "air-defence" ? e.targetsAtOnce : undefined; };
    expect(at("s-300pmu2")?.value).toBe(6);
    expect(at("khordad-3")?.value).toBe(4);
    expect(at("tor-m1")?.value).toBe(2);
    expect(at("hawk")?.value).toBe(2);
    expect(at("pantsir-s1")?.value).toBe(4);
    expect(at("nasams")?.value).toBe(72);
    for (const id of ["s-300pmu2", "bavar-373", "khordad-3", "tor-m1", "hawk", "pantsir-s1", "nasams"]) expect(at(id)?.source).toMatch(/^https:\/\//);
    // No published figure: the game's 6 per battery or ship.
    expect(at("patriot-pac3")).toBeUndefined();
    expect(DEFENCE_RULES.channelsPerBattery).toBe(6);
  });

  it("lets more of a big salvo past a system that can engage only a few at once", () => {
    // A Tor battery engages 2 at once, so of 8 arriving together most are not engaged by it at all.
    let limited = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const base = game(seed);
      const site = enemyTargets(base, "A", sides, 0).find((x) => x.id === "grp:IRN:khordad#5")!;
      const { w, m } = tomahawks(base, site.id, site.pos, 12);
      const r = defend(w, m, m.arriveS[m.targetIndex]!, sides, new Map());
      if (r.lines.some((l) => /each system's own limit per battery or ship/.test(l))) limited++;
    }
    expect(limited).toBeGreaterThan(0);
  });
});
