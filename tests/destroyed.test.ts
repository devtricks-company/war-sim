import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf, type WarSetup } from "../src/data";
import {
  attackOptions, createGame, enemyTargets, knownDanger, knownEnemyBases, launch, orderPackage, planLaunch, singleAttack, step, stillThere,
  targetFromBase, type Contact, type SideOf, type World,
} from "../src/sim";
import { baseMarkers, mainUnit } from "../src/ui/deployView";
import { contactMarkers } from "../src/ui/intelView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const game = (seed: number): World => ({ ...createGame(seed, FORCES), ai: [] });
const KHORDAD = "grp:IRN:khordad#5";

/** A contact the side has found, exactly where the thing really is. */
function found(id: string, kind: Contact["kind"], pos: { lat: number; lon: number }, extra: Partial<Contact> = {}): Contact {
  return {
    id, kind, country: "IRN", name: "test", equipment: null, count: null, lat: pos.lat, lon: pos.lon, errorKm: 0.1,
    firstS: 0, seenS: 0, by: "test", level: "identified", contents: null, goneS: null, cls: null, struck: null, destroyedS: null, ...extra,
  };
}

function withContact(w: World, side: "A" | "B", c: Contact): World {
  return { ...w, intel: { ...w.intel, [side]: { ...w.intel[side], contacts: { ...w.intel[side].contacts, [c.id]: c } } } };
}

/** The map's markers for found enemy groups, as the player of side A sees them. */
const markersOf = (w: World) =>
  contactMarkers({ world: w, setup: GULF_EXAMPLE, intelView: "A", selectedContactId: null, war: null } as unknown as Parameters<typeof contactMarkers>[0]);

/** Tomahawks from a blockade destroyer, aimed at the found 3rd Khordad battery; runs the clock until they land. */
function strikeKhordad(seed: number, count: number): { before: World; after: World } {
  let w = game(seed);
  const site = enemyTargets(w, "A", sides, 0).find((x) => x.id === KHORDAD)!;
  w = withContact(w, "A", found(KHORDAD, "group", site.pos, { name: "3rd Khordad battery (1)", equipment: "khordad-3", count: site.count, cls: "air-defence" }));
  const m0 = ok(planLaunch(w, { unit: "USA:ddg-blockade.1", weapon: "tomahawk", count, target: site.pos }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: KHORDAD, name: "3rd Khordad battery", pos: site.pos, weapon: "tomahawk", weapons: count } };
  const before = launch(w, { missions: [m], warnings: [], why: "" });
  return { before, after: step(before, m.arriveS[m.targetIndex]! + 600 - before.timeS, sides) };
}

describe("destroyed equipment comes off the map", () => {
  it("a 3rd Khordad battery your strike destroys is marked destroyed and no longer drawn", () => {
    let destroyed = 0, survived = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { before, after } = strikeKhordad(seed, 12);
      expect(markersOf(before).some((x) => x.id === `contact:${KHORDAD}`)).toBe(true);
      const c = after.intel.A.contacts[KHORDAD]!;
      const gone = !enemyTargets(after, "A", sides, after.timeS).some((x) => x.id === KHORDAD);
      if (gone) {
        destroyed++;
        expect(c.destroyedS).not.toBeNull();
        expect(c.count).toBe(0);
        expect(stillThere(c, after.timeS)).toBe(0);
        expect(markersOf(after).some((x) => x.id === `contact:${KHORDAD}`)).toBe(false);
        // It no longer counts as a danger to flights, and later looks don't call it "moved".
        const later = step(after, 12 * H, sides);
        expect(later.intel.A.contacts[KHORDAD]!.goneS).toBeNull();
        expect(later.intel.A.log.some((l) => /3rd Khordad battery .* has moved/.test(l.text))).toBe(false);
      } else {
        survived++;
        expect(c.destroyedS).toBeNull();
        expect(markersOf(after).some((x) => x.id === `contact:${KHORDAD}`)).toBe(true);
      }
    }
    expect(destroyed).toBeGreaterThan(0);
    expect(destroyed + survived).toBe(8);
  });

  it("a destroyed battery is no danger to flights in the plan any more", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { after } = strikeKhordad(seed, 12);
      if (after.intel.A.contacts[KHORDAD]!.destroyedS === null) continue;
      const site = after.intel.A.contacts[KHORDAD]!;
      const m0 = ok(planLaunch(after, { unit: "USA:ddg-blockade.2", weapon: "tomahawk", count: 1, target: site }, sides)).missions[0]!;
      // A fake flight passing right over it: nothing known is left to shoot.
      const flight = { ...m0, kind: "flight" as const, equipment: "f-15e" };
      expect(knownDanger(after, "A", flight).threats).toHaveLength(0);
      return;
    }
    throw new Error("no seed destroyed the battery");
  });

  it("a launcher group partly destroyed shows how many are left", async () => {
    const { orderFlight, targetFromContact } = await import("../src/sim");
    let checked = 0;
    for (let seed = 1; seed <= 6 && checked < 2; seed++) {
      let w = ok(orderFlight(createGame(seed, FORCES), { unit: "USA:rq4", count: 1, task: "recon", target: { lat: 29.6, lon: 52.5 }, loiterH: 4 }, sides));
      w = step(w, 6 * H, sides);
      const c = Object.values(w.intel.A.contacts).find((x) => x.kind === "group" && x.cls === "launcher" && x.level === "identified" && x.errorKm < 1 && stillThere(x, w.timeS) > 0.8);
      if (!c) continue;
      const t = targetFromContact(c);
      const o = attackOptions(w, "A", sides, all, t).find((x) => x.kind === "aircraft")!;
      w = ok(orderPackage(w, "A", singleAttack(t, o.unit, o.weapon, 4), sides));
      w = step(w, 4 * H, sides);
      const r = Object.values(w.missions).find((x) => x.report && x.report.targetId === c.id)?.report;
      const killed = r?.destroyed.reduce((n, d) => n + d.count, 0) ?? 0;
      const after = w.intel.A.contacts[c.id]!;
      if (killed > 0 && killed < c.count!) {
        expect(after.count).toBe(c.count! - killed);
        expect(after.name).toMatch(new RegExp(`\\(${c.count! - killed}\\)$`));
        expect(after.destroyedS).toBeNull();
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("an enemy group of ships at sea whose last ship is put out of action leaves the map", () => {
    const asB: WarSetup = { ...GULF_EXAMPLE, control: { mode: "B" } };
    let sunk = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let w = game(seed);
      // Leave one destroyer in the group, so a few hits can sink the whole group.
      const units = { ...w.deployment.units };
      for (const u of Object.values(units)) if (u.base === "USA:blockade-ddg" && u.id !== "USA:ddg-blockade.1") units[u.id] = { ...u, count: 0 };
      w = { ...w, deployment: { ...w.deployment, units } };
      const b = w.deployment.bases["USA:blockade-ddg"]!;
      w = withContact(w, "B", found("base:USA:blockade-ddg", "base", b, { country: "USA", name: b.name }));
      expect(baseMarkers(w.deployment, asB, null, w.intel.B.contacts).some((x) => x.id === b.id)).toBe(true);
      const t = targetFromBase(w, "B", b.id)!;
      const o = attackOptions(w, "B", sides, all, t).find((x) => x.kind === "launcher" && x.stock >= 24)!;
      w = ok(orderPackage(w, "B", singleAttack(t, o.unit, o.weapon, 24), sides));
      const last = Math.max(...Object.values(w.missions).map((m) => m.arriveS[m.targetIndex]!));
      w = step(w, last + 600 - w.timeS, sides);
      const c = w.intel.B.contacts[`base:${b.id}`]!;
      const onMap = baseMarkers(w.deployment, asB, null, w.intel.B.contacts).some((x) => x.id === b.id);
      if (w.deployment.units["USA:ddg-blockade.1"]!.count === 0) {
        sunk++;
        expect(c.destroyedS).not.toBeNull();
        expect(onMap).toBe(false);
        expect(knownEnemyBases(w, "B", sides).some((x) => x.baseId === b.id)).toBe(false);
      } else {
        expect(c.destroyedS).toBeNull();
        expect(onMap).toBe(true);
      }
    }
    expect(sunk).toBeGreaterThan(0);
  });

  it("your own base is never drawn as a unit that was destroyed", () => {
    const w = game(1);
    const b = w.deployment.bases["USA:al-udeid"]!;
    const first = mainUnit(w.deployment, b)!;
    expect(first.count).toBeGreaterThan(0);
    const d = { ...w.deployment, units: { ...w.deployment.units, [first.id]: { ...first, count: 0 } } };
    const next = mainUnit(d, b);
    expect(next?.id).not.toBe(first.id);
    if (next) expect(next.count).toBeGreaterThan(0);
  });
});
