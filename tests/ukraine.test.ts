import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, GULF, UKRAINE, countryAt, heldAt, heldOutline, sideOf } from "../src/data";
import { applyOrder, createGame, enemyTargets, orderBuildBase, planLaunch, planMove, samReachKm, step, weaponsFor, type Mission } from "../src/sim";
import { hiddenAs } from "../src/sim/highflight";
import { startWorld } from "../src/ui/store";

const H = 3600;
const war = UKRAINE.campaigns[0]!;
const sides = (id: string) => sideOf(war.setup, id);
const held = UKRAINE.held!;
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const force = (id: string) => UKRAINE.forces.find((f) => f.id === id)!;

describe("the war between Russia and Ukraine (step 12)", () => {
  it("has no nuclear weapon in it", () => {
    const ids = new Set(UKRAINE.forces.flatMap((f) => [...f.units.map((u) => u.equipment), ...f.stocks.map((s) => s.equipment), ...f.supply.map((s) => s.equipment)]));
    for (const id of ids) expect(EQUIPMENT_BY_ID.get(id)?.name ?? id).not.toMatch(/b61|kh-102|kh-55\b|topol|yars|sarmat|bulava|burevestnik|poseidon torpedo|oreshnik/i);
  });

  it("says in every briefing that the war is real, who began it, and what the game leaves out", () => {
    for (const c of UKRAINE.campaigns) for (const side of ["A", "B"] as const) {
      const text = c.briefing[side].join(" ");
      expect(text).toMatch(/Russia invaded Ukraine on 24 February 2022/);
      expect(text).toMatch(/only military targets count/);
    }
  });

  it("has both sides strike with missiles, drones and aircraft within a day and a half", () => {
    const w = step(startWorld(war, ["UKR", "RUS"]), 36 * H, sides);
    const mine = (side: "A" | "B", ok: (m: Mission) => boolean) => Object.values(w.missions).filter((m) => m.side === side && ok(m)).length;
    for (const side of ["A", "B"] as const) {
      expect(mine(side, (m) => m.kind === "missile" && EQUIPMENT_BY_ID.get(m.equipment)?.kind === "missile"), `${side} missiles`).toBeGreaterThan(0);
      expect(mine(side, (m) => m.kind === "missile" && EQUIPMENT_BY_ID.get(m.equipment)?.kind === "drone"), `${side} drones`).toBeGreaterThan(0);
      expect(mine(side, (m) => m.kind === "flight" && m.role === "strike"), `${side} aircraft`).toBeGreaterThan(0);
    }
  });
});

describe("land held behind a front line", () => {
  const inside = (lat: number, lon: number) => heldAt(held, lat, lon) !== undefined;

  it("holds the towns that Russia holds, and none of those that Ukraine holds", () => {
    expect(inside(48.0, 37.8), "Donetsk").toBe(true);
    expect(inside(48.57, 39.3), "Luhansk").toBe(true);
    expect(inside(47.1, 37.55), "Mariupol").toBe(true);
    expect(inside(46.85, 35.37), "Melitopol").toBe(true);
    expect(inside(44.95, 34.1), "Simferopol").toBe(true);
    expect(inside(46.64, 32.62), "Kherson").toBe(false);
    expect(inside(47.84, 35.14), "Zaporizhzhia").toBe(false);
    expect(inside(48.74, 37.58), "Kramatorsk").toBe(false);
    expect(inside(49.99, 36.23), "Kharkiv").toBe(false);
    expect(inside(47.23, 39.7), "Rostov, in Russia").toBe(false);
  });

  it("closes the front line into one outline that lies in the country it belongs to", () => {
    for (const h of held) {
      const ring = heldOutline(h);
      expect(ring[0]).toEqual(ring[ring.length - 1]);
      expect(countryAt(h.inside.lat, h.inside.lon)?.id).toBe(h.of);
      for (const [lat, lon] of h.front.slice(1, -1)) expect(countryAt(lat, lon)?.id ?? h.of, `${lat}, ${lon}`).toBe(h.of);
    }
  });

  it("marks exactly the bases that stand on it as occupied", () => {
    for (const f of UKRAINE.forces) for (const b of f.bases) expect(inside(b.lat, b.lon), `${f.id}:${b.id}`).toBe(b.occupied === true);
  });

  it("hides no launcher or battery on the other side of the front", () => {
    for (const seed of [1, 2, 3]) {
      const w = createGame(seed, UKRAINE.forces, UKRAINE.id);
      for (const t of [0, 24 * H, 48 * H]) for (const side of ["A", "B"] as const) for (const x of enemyTargets(w, side, sides, t)) {
        if (x.kind !== "group" || countryAt(x.pos.lat, x.pos.lon)?.id !== "804") continue;
        expect(inside(x.pos.lat, x.pos.lon), `${x.name} at ${x.pos.lat.toFixed(2)}, ${x.pos.lon.toFixed(2)}`).toBe(x.country === "RUS");
      }
    }
  });

  it("lets only the side that holds it build a base there", () => {
    const w = startWorld(war);
    const near = { lat: 46.9, lon: 36.3 }; // north of Berdiansk
    expect(refused(orderBuildBase(w.deployment, "UKR", near, sides, held))).toMatch(/Russia holds this part of Ukraine/);
    const r = orderBuildBase(w.deployment, "RUS", near, sides, held);
    if (!r.ok) throw new Error(r.reason);
    expect(r.value.bases["RUS:built-1"]).toMatchObject({ occupied: true, hostMapId: "804", name: "Russia forward base 1 (occupied Ukraine)" });
    expect(refused(orderBuildBase(w.deployment, "RUS", { lat: 49.4, lon: 32.0 }, sides, held))).toMatch(/not on your side/); // Cherkasy
    expect(refused(orderBuildBase(w.deployment, "UKR", { lat: 49.4, lon: 32.0 }, sides, held))).toBe("");
    // The order goes the same way.
    expect(refused(applyOrder(w, { t: 0, kind: "build", side: "A", country: "UKR", at: near } as never, sides))).toMatch(/Russia holds this part/);
  });

  it("lets Russia's launchers drive into Crimea, and Ukraine's nowhere else", () => {
    const d = startWorld(war).deployment;
    const p = planMove(d, "RUS:iskander-krasnodar", "RUS:chauda", sides, true);
    if (!p.ok) throw new Error(p.reason);
    expect(refused(planMove(d, "UKR:neptune-long", "RUS:chauda", sides, true))).not.toBe("");
  });
});

describe("what this war adds to the rules", () => {
  it("launches each kind of drone only from its own crews, and older kinds as before", () => {
    const w = startWorld(war);
    const drones = (unit: string) => weaponsFor(w, unit).map((e) => e.id);
    expect(drones("UKR:fp1-north")).toEqual(["fp-1"]);
    expect(drones("UKR:liutyi-north")).toEqual(["liutyi"]);
    expect(drones("RUS:geran-rostov")).toEqual(["geran-2"]);
    expect(refused(planLaunch(w, { unit: "RUS:geran-rostov", weapon: "geran-5", count: 1, target: { lat: 48.4, lon: 34.45 } }, sides))).toMatch(/cannot fire/);
  });

  it("sees jets that fly low from 40 km, and small drones no farther off than attack drones", () => {
    const s400 = EQUIPMENT_BY_ID.get("s-400")!;
    if (s400.kind !== "air-defence") throw new Error("not air defence");
    const reach = (threat: string) => s400.envelopes.find((v) => v.threat === threat)!.rangeKm.value;
    const sam = { rangeKm: reach("aircraft"), maxAltKm: 30, pk: 0.7, name: s400.name, droneKm: reach("drone") };
    const w = { region: UKRAINE.id };
    expect(hiddenAs(w, "UKR", "su-27")).toBe("low");
    expect(hiddenAs(w, "RUS", "su-34")).toBe("low");
    expect(hiddenAs(w, "UKR", "raybird")).toBe("small");
    for (const id of ["bayraktar-tb2", "saab-340-aew", "an-26"]) expect(hiddenAs(w, "UKR", id), id).toBeNull();
    expect(samReachKm(sam, null, "low")).toBe(40);
    expect(samReachKm(sam, null, "small")).toBe(reach("drone"));
    expect(samReachKm(sam, null, null)).toBe(reach("aircraft"));
    // Both sides fly low here; no country in the Persian Gulf war says so.
    for (const f of UKRAINE.forces) expect(f.lowFlight, f.id).toBeDefined();
    for (const f of GULF.forces) expect(f.lowFlight, f.id).toBeUndefined();
  });

  it("says of both countries' files that they wait for approval, and where estimates come from", () => {
    for (const id of ["UKR", "RUS"]) for (const u of force(id).units) if (u.count.estimate) expect(u.count.note, `${id}:${u.id}`).toBeTruthy();
  });
});
