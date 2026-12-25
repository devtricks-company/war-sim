import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, loadsFor, sideOf } from "../src/data";
import {
  EW_RULES, WEASEL_RULES, createGame, enemyTargets, harmsLeft, jamFactor, knownDanger, missionAt, orderFlight, orderPackage, planFlight, singleAttack, step,
  targetFromContact, weaponStock, type Contact, type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const WEASELS = "USA:f16cj-psab";
/** Off Bushehr, within reach of the 3rd Khordad batteries around it. */
const OFF_BUSHEHR = { lat: 28.45, lon: 50.55 };
const SITE = "grp:IRN:khordad#5";

/** A Wild Weasel flight hunting radars over a point. */
function hunt(w: World, count: number, target = OFF_BUSHEHR, loiterH = 1): { w: World; m: Mission } {
  const w2 = ok(orderFlight(w, { unit: WEASELS, count, task: "recon", target, loiterH }, sides));
  return { w: w2, m: Object.values(w2.missions).find((x) => x.unit === WEASELS)! };
}

/** The side knows a battery this far off its true place. */
function knownAt(w: World, id: string, offKm: number): { w: World; c: Contact } {
  const tg = enemyTargets(w, "A", sides, w.timeS).find((x) => x.id === id)!;
  const c: Contact = {
    id, kind: "group", country: tg.country, name: "3rd Khordad radar", equipment: tg.equipment, count: null,
    lat: tg.pos.lat + offKm / 111.2, lon: tg.pos.lon, errorKm: offKm + 0.5, firstS: 0, seenS: w.timeS, by: "test", level: "located",
    contents: null, goneS: null, cls: "air-defence", struck: null, destroyedS: null,
  };
  return { w: { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { ...w.intel.A.contacts, [id]: c } } } }, c };
}

const weaselFixes = (w: World) => Object.values(w.intel.A.contacts).filter((c) => c.cls === "air-defence" && c.by.startsWith("F-16CM"));

describe("the F-16CM Wild Weasel", () => {
  it("carries its kit in the catalogue, with HARMs, the new bombs and a source for each figure", () => {
    const e = EQUIPMENT_BY_ID.get("f-16cj");
    expect(e?.kind).toBe("aircraft");
    if (e?.kind !== "aircraft") return;
    const k = e.wildWeasel!;
    expect(k.teamFixKm.value).toBeLessThan(k.soloFixKm.value);
    expect(k.teamFixKm.value).toBeLessThanOrEqual(WEASEL_RULES.weaponGradeKm);
    for (const name of [/ASQ-213 HTS/, /AGM-88 HARM/, /Litening.*Sniper/, /ALQ-184.*ALQ-131/, /GBU-38.*GBU-39/, /AIM-120.*AIM-9X/]) expect(k.kit.some((x) => name.test(x.name))).toBe(true);
    for (const x of k.kit) { expect(x.does.length).toBeGreaterThan(10); expect(x.where.length).toBeGreaterThan(5); }
    const loads = loadsFor("f-16cj").map((l) => l.weapon);
    for (const id of ["agm-88", "gbu-38", "gbu-39"]) expect(loads).toContain(id);
    expect(EQUIPMENT_BY_ID.get("gbu-38")?.kind).toBe("missile");
    expect(EQUIPMENT_BY_ID.get("gbu-39")?.kind).toBe("missile");
  });

  it("only the Wild Weasel F-16s carry HARMs; the 480th flies from Prince Sultan", () => {
    expect(loadsFor("f-16").some((l) => l.weapon === "agm-88")).toBe(false);
    const w = game();
    const u = w.deployment.units[WEASELS]!;
    expect(u.equipment).toBe("f-16cj");
    expect(u.base).toBe("USA:prince-sultan");
    expect(weaponStock(w, u, "agm-88")).toBeGreaterThan(0);
    expect(weaponStock(w, u, "gbu-38")).toBeGreaterThan(0);
  });

  it("one aircraft alone gets a rough first fix, which gets closer with every new bearing", () => {
    let shrunk = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const g = hunt(game(seed), 1);
      const first = step(g.w, g.m.arriveS[g.m.targetIndex]! - g.w.timeS, sides);
      const later = step(first, H, sides);
      const fixes0 = weaselFixes(first);
      expect(fixes0.length).toBeGreaterThan(0);
      for (const c of fixes0) expect(c.errorKm).toBeGreaterThan(WEASEL_RULES.weaponGradeKm);
      expect(first.intel.A.log.some((l) => /F-16CM .* heard a .* radar .* One aircraft alone: first fix within 8 km/.test(l.text))).toBe(true);
      for (const c of weaselFixes(later)) {
        const before = fixes0.find((x) => x.id === c.id);
        if (before && c.errorKm < before.errorKm) shrunk++;
        expect(c.errorKm).toBeGreaterThanOrEqual(WEASEL_RULES.soloBestFactor * 0.1 - 1e-9);
      }
      expect(later.intel.A.log.some((l) => /took more bearings .* fix now within (1 km|\d+ m)/.test(l.text))).toBe(true);
    }
    expect(shrunk).toBeGreaterThan(4);
  });

  it("two aircraft share bearings over Link 16 and fix a radar to weapon grade at once", () => {
    const g = hunt(game(1), 2);
    const w = step(g.w, g.m.arriveS[g.m.targetIndex]! - g.w.timeS, sides);
    const fixes = weaselFixes(w);
    expect(fixes.length).toBeGreaterThan(0);
    for (const c of fixes) {
      expect(c.errorKm).toBeLessThanOrEqual(0.1);
      expect(c.level).not.toBe("suspected");
      expect(c.byCountry).toBe("USA");
    }
    expect(w.intel.A.log.some((l) => /the 2 aircraft shared bearings over Link 16 and fixed it within 100 m/.test(l.text))).toBe(true);
  });

  it("two single Wild Weasel flights of linked countries team up as well", () => {
    const g1 = hunt(game(2), 1);
    const w2 = ok(orderFlight(g1.w, { unit: "USA:f16cj-psab", count: 1, task: "recon", target: { lat: 28.6, lon: 50.7 }, loiterH: 1 }, sides));
    const m2 = Object.values(w2.missions).find((x) => x.unit === WEASELS && x.id !== g1.m.id)!;
    const w = step(w2, Math.max(g1.m.arriveS[g1.m.targetIndex]!, m2.arriveS[m2.targetIndex]!) + 1200 - w2.timeS, sides);
    expect(w.intel.A.log.some((l) => /shared bearings over Link 16 and fixed it within 100 m/.test(l.text))).toBe(true);
  });

  it("baits a battery and fires HARMs first: the radar goes quiet and does not shoot that half hour", () => {
    let preEmpted = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = hunt(game(seed), 2);
      expect(harmsLeft(g.w, g.m)).toBe(4);
      const stock0 = g.w.stocks.USA!["agm-88"]!;
      const w = step(g.w, g.m.arriveS[g.m.targetIndex]! + H - g.w.timeS, sides);
      const harms = Object.values(w.missions).filter((x) => x.firedBy === g.m.id);
      if (!harms.length) continue;
      preEmpted++;
      for (const h of harms) {
        expect(h.equipment).toBe(EW_RULES.harm);
        expect(h.count).toBe(EW_RULES.harmPair);
        expect(h.role).toBe("sead");
        const at = h.leaveS[0]!;
        expect(w.quiet?.[h.aim!.targetId]).toBe(at + EW_RULES.quietH * H);
        // The HARMs fly to the fix, not to the truth.
        const c = w.intel.A.contacts[h.aim!.targetId]!;
        expect(h.aim!.pos.lat).toBeCloseTo(c.lat, 6);
        // That battery did not shoot at that time.
        expect(Object.values(w.missions).some((x) => x.lost && x.lost.s === at && x.lost.why.includes(h.aim!.name.replace(/ radar near .*/, "")) && x.lost.why.includes(h.aim!.name.replace(/^.* near /, "")))).toBe(false);
      }
      expect(w.stocks.USA!["agm-88"]).toBe(stock0 - harms.reduce((s, h) => s + h.count, 0));
      expect(w.intel.A.log.some((l) => /F-16CM .* fired 2 × AGM-88 HARM \/ AARGM first at the .* radar near .* as it switched on to track it.* It went quiet before it could fire/.test(l.text))).toBe(true);
      expect(w.intel.B.log.some((l) => /switched its radar off for 1 hour before it could fire/.test(l.text))).toBe(true);
    }
    expect(preEmpted).toBeGreaterThan(3);
  });

  it("HARMs aimed at a weapon-grade fix hit the quiet radar; at a rough fix they mostly miss", () => {
    let goodHits = 0, roughHits = 0;
    for (let seed = 1; seed <= 6; seed++) {
      for (const pair of [true, false]) {
        const g = hunt(game(seed), pair ? 2 : 1);
        const w = step(g.w, g.m.arriveS[g.m.targetIndex]! + 40 * 60 - g.w.timeS, sides);
        for (const h of Object.values(w.missions).filter((x) => x.firedBy === g.m.id && x.result)) {
          const hit = /: [1-9]\d* hits?/.test(h.result!);
          const grade = /Its fix: within (\d+ m|1 km)/.test(w.intel.A.log.find((l) => l.s === h.leaveS[0] && l.text.includes(`(${g.m.id}) fired`))?.text ?? "");
          if (grade && hit) goodHits++;
          if (!grade && hit) roughHits++;
        }
      }
    }
    expect(goodHits).toBeGreaterThan(roughHits);
    expect(goodHits).toBeGreaterThan(2);
  });

  it("bombs a site: its targeting pod finds a battery a few km from the fix; without the pod the bombs miss", () => {
    const base = game(1);
    const { w, c } = knownAt(base, SITE, 2.5);
    const u = w.deployment.units[WEASELS]!;
    const after = step(ok(orderPackage(w, "A", singleAttack(targetFromContact(c), u, "gbu-38", 4), sides)), 6 * H, sides);
    const strike = Object.values(after.missions).find((x) => x.unit === WEASELS && x.aim?.weapon === "gbu-38")!;
    expect(strike.result).toMatch(/Its targeting pod found the battery 2\.5 km from the fix and the bombs were guided onto it/);
    expect(strike.result).toMatch(/batteries destroyed/);
    // A Strike Eagle with the same fix and 2,000 lb JDAMs has no pod rule.
    const f15 = Object.values(w.deployment.units).find((x) => x.equipment === "f-15e" && x.country === "USA" && weaponStock(w, x, "gbu-31") >= 8 && x.base === "USA:prince-sultan")
      ?? Object.values(w.deployment.units).find((x) => x.equipment === "f-15e" && x.country === "USA" && weaponStock(w, x, "gbu-31") >= 8)!;
    const a2 = step(ok(orderPackage(w, "A", singleAttack(targetFromContact(c), f15, "gbu-31", 2), sides)), 12 * H, sides);
    const s2 = Object.values(a2.missions).find((x) => x.unit === f15.id && x.aim?.weapon === "gbu-31")!;
    expect(s2.result).toMatch(/2\.5 km from the aim point/);
    expect(s2.result).not.toMatch(/targeting pod/);
  });

  it("Small Diameter Bombs are let go far off, so they depend on the fix", () => {
    const close = knownAt(game(1), SITE, 0.5);
    const rough = knownAt(game(1), SITE, 2.5);
    const run = (x: { w: World; c: Contact }) => {
      const a = step(ok(orderPackage(x.w, "A", singleAttack(targetFromContact(x.c), x.w.deployment.units[WEASELS]!, "gbu-39", 4), sides)), 6 * H, sides);
      return Object.values(a.missions).find((m) => m.kind === "missile" && m.equipment === "gbu-39")!.result!;
    };
    expect(run(close)).not.toMatch(/targeting pod/);
    expect(run(rough)).toMatch(/2\.5 km from the aim point/);
  });

  it("its own jamming pod lowers the enemy's chance against it", () => {
    const g = hunt(game(1), 2);
    const t = g.m.arriveS[g.m.targetIndex]! + 600;
    expect(jamFactor(g.w, g.m, missionAt(g.m, t).position, t)).toBe(WEASEL_RULES.selfJam);
    const plain = ok(planFlight(game(1), { unit: "USA:f16-psab", count: 2, task: "patrol", target: OFF_BUSHEHR, loiterH: 1 }, sides)).missions[0]!;
    expect(jamFactor(g.w, plain, missionAt(g.m, t).position, t)).toBe(1);
    // The side's planner counts it too.
    const { w } = knownAt(g.w, SITE, 0.1);
    const weaselRisk = knownDanger(w, "A", g.m).risk;
    const plainRisk = knownDanger(w, "A", { ...g.m, equipment: "f-16" }).risk;
    expect(weaselRisk).toBeGreaterThan(0);
    expect(weaselRisk).toBeLessThan(plainRisk);
  });

  it("gives the same war in one big step as in many small ones", () => {
    const g = hunt(game(3), 1);
    const end = g.m.arriveS[g.m.targetIndex]! + 2 * H;
    const big = step(g.w, end - g.w.timeS, sides);
    let small = g.w;
    while (small.timeS < end) small = step(small, Math.min(1500, end - small.timeS), sides);
    expect(Object.keys(small.missions)).toEqual(Object.keys(big.missions));
    expect(small.quiet).toEqual(big.quiet);
    expect(small.intel.A.contacts).toEqual(big.intel.A.contacts);
  });

  it("plans as a hunting pair by default name: Wild Weasel", () => {
    const p = ok(planFlight(game(), { unit: WEASELS, count: 2, task: "recon", target: OFF_BUSHEHR, loiterH: 1 }, sides));
    expect(p.missions[0]!.name).toMatch(/^Wild Weasel M\d+: 2 × F-16CM Wild Weasel/);
  });
});
