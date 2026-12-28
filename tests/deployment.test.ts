import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  advance, initialDeployment, orderBuildBase, orderGroupMove, orderMove, planMove, roomUsed, unitsAt,
  type Deployment, type SideOf,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const start = () => initialDeployment(FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => {
  if (!o.ok) throw new Error(o.reason);
  return o.value;
};
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);

describe("starting deployment", () => {
  it("puts every unit of every country file at its base", () => {
    const d = start();
    // Every ship is its own unit: a unit of three destroyers in a country file is three ships in the game. A flotilla of fast boats stays one unit.
    const units = (u: { equipment: string; count: { value: number } }) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "ship" && !e.boat ? Math.max(1, Math.round(u.count.value)) : 1; };
    const total = FORCES.reduce((n, c) => n + c.units.reduce((m, u) => m + units(u), 0), 0);
    expect(Object.keys(d.units).length).toBe(total);
    for (const u of Object.values(d.units)) expect(d.bases[u.base], u.id).toBeDefined();
  });
  it("starts with every base within its room", () => {
    const d = start();
    for (const b of Object.values(d.bases)) {
      const used = roomUsed(d, b.id);
      for (const k of ["aircraft", "launchers", "airDefence", "ships"] as const) {
        expect(used[k], `${b.id} ${k}`).toBeLessThanOrEqual(b.capacity[k]);
      }
    }
  });
  it("gives a carrier group room for its air wing", () => {
    const d = start();
    expect(d.bases["USA:roosevelt-csg"]!.capacity.aircraft).toBeGreaterThanOrEqual(55);
  });
});

describe("what is at a base", () => {
  /** What a base holds, found by walking through all units for it alone. */
  const walked = (d: Deployment, id: string) => {
    const all = Object.values(d.units);
    return { here: all.filter((u) => !u.move && u.base === id), inbound: all.filter((u) => u.move?.to === id) };
  };
  it("is the same as asking every unit, before and after a move", () => {
    const d0 = start(), d1 = ok(orderMove(d0, "USA:f15e-salti", "SAU:dhahran", sides)), d2 = advance(d1, 6 * 3600);
    for (const d of [d0, d1, d2]) for (const b of Object.values(d.bases)) {
      const is = walked(d, b.id);
      expect(unitsAt(d, b.id), b.id).toEqual(is);
      expect(roomUsed(d, b.id).aircraft, b.id).toBe([...is.here, ...is.inbound].reduce((n, u) => n + (u.cls === "aircraft" ? u.count : 0), 0));
    }
    expect(roomUsed(d1, "USA:muwaffaq-salti").aircraft).toBeLessThan(roomUsed(d0, "USA:muwaffaq-salti").aircraft);
  });
  it("walks through the units once for all bases (the map asks for every base in every step of the clock)", () => {
    const d0 = start();
    let walks = 0;
    const d: Deployment = { ...d0, units: new Proxy(d0.units, { ownKeys: (t) => { walks++; return Reflect.ownKeys(t); } }) };
    for (const b of Object.values(d.bases)) { unitsAt(d, b.id); roomUsed(d, b.id); }
    expect(walks).toBe(1);
  });
  it("hands out lists of its own, so a caller that sorts one changes nothing", () => {
    const d = start(), first = unitsAt(d, "SAU:dhahran").here;
    const ids = first.map((u) => u.id);
    first.length = 0; roomUsed(d, "SAU:dhahran").aircraft = -1;
    expect(unitsAt(d, "SAU:dhahran").here.map((u) => u.id)).toEqual(ids);
    expect(roomUsed(d, "SAU:dhahran").aircraft).toBeGreaterThanOrEqual(0);
  });
});

describe("moving units", () => {
  it("flies a squadron to an ally's base, taking hours, and lands it when the time comes", () => {
    let d: Deployment = start();
    const plan = ok(planMove(d, "USA:f15e-salti", "SAU:dhahran", sides));
    const hours = (plan.arriveS - plan.departS) / 3600;
    expect(hours).toBeGreaterThan(2);
    expect(hours).toBeLessThan(4);
    d = ok(orderMove(d, "USA:f15e-salti", "SAU:dhahran", sides));
    expect(unitsAt(d, "SAU:dhahran").inbound.map((u) => u.id)).toContain("USA:f15e-salti");
    d = advance(d, 3600);
    expect(d.units["USA:f15e-salti"]!.base).toBe("USA:muwaffaq-salti");
    d = advance(d, 4 * 3600);
    expect(d.units["USA:f15e-salti"]!.base).toBe("SAU:dhahran");
    expect(d.units["USA:f15e-salti"]!.move).toBeNull();
  });

  it("refuses a base on the other side, with a reason", () => {
    expect(refused(orderMove(start(), "USA:f16-psab", "IRN:isfahan", sides))).toMatch(/not on your side/);
  });

  it("refuses a base in a neutral country that is not the unit's own", () => {
    const neutralQatar: SideOf = (id) => (id === "634" ? undefined : sides(id));
    expect(refused(orderMove(start(), "USA:f16-psab", "QAT:al-udeid", neutralQatar))).toMatch(/not on your side/);
  });

  it("refuses aircraft at a place without a runway", () => {
    expect(refused(orderMove(start(), "ISR:f35i", "ISR:dimona", sides))).toMatch(/no runway/);
  });

  it("refuses land-based aircraft on a carrier, but takes carrier aircraft", () => {
    const d = start();
    expect(refused(orderMove(d, "USA:f16-psab", "USA:roosevelt-csg", sides))).toMatch(/cannot fly from a ship/);
    expect(refused(orderMove(d, "USA:cvw-bush-ea18", "USA:roosevelt-csg", sides))).toBe("");
  });

  it("refuses a full base, saying how full it is", () => {
    const d = start();
    // Israel's F-16 wing (124) does not fit next to the F-15Is at Hatzerim.
    expect(refused(orderMove(d, "ISR:f16-ramat", "ISR:hatzerim", sides))).toMatch(/has room for \d+ aircraft/);
  });

  it("refuses a second order while a unit is moving", () => {
    const d = ok(orderMove(start(), "USA:f15e-salti", "SAU:dhahran", sides));
    expect(refused(orderMove(d, "USA:f15e-salti", "SAU:taif", sides))).toMatch(/already on its way/);
  });

  it("moves ground units by road at home and by air abroad, and air is slower to arrange", () => {
    const d = start();
    const road = ok(planMove(d, "SAU:patriot-south", "SAU:taif", sides));
    const air = ok(planMove(d, "USA:patriot-jor", "ARE:abu-dhabi-ad", sides));
    expect((road.arriveS - road.departS) / 3600).toBeLessThan(20);
    expect((air.arriveS - air.departS) / 3600).toBeGreaterThan(30);
  });

  it("keeps forces without transport aircraft inside their own country", () => {
    expect(refused(orderMove(start(), "YEM:ballistic", "IRN:kermanshah", sides))).toMatch(/no transport aircraft/);
  });

  it("does not move satellites", () => {
    expect(refused(orderMove(start(), "USA:kh11", "USA:al-udeid", sides))).toMatch(/stay in orbit/);
  });

  it("gives the same answer every time (deterministic)", () => {
    const a = planMove(start(), "ISR:f35i", "ISR:ramon", sides);
    const b = planMove(start(), "ISR:f35i", "ISR:ramon", sides);
    expect(a).toEqual(b);
  });
});

describe("groups at sea", () => {
  it("sails a carrier group at sea and refuses a point on land", () => {
    let d = start();
    expect(refused(orderGroupMove(d, "USA:roosevelt-csg", { lat: 24.0, lon: 55.0 }, sides))).toMatch(/on land/);
    d = ok(orderGroupMove(d, "USA:roosevelt-csg", { lat: 25.5, lon: 57.2 }, sides)); // Gulf of Oman
    const m = d.bases["USA:roosevelt-csg"]!.move!;
    expect((m.arriveS - m.departS) / 3600).toBeGreaterThan(20);
    d = advance(d, m.arriveS - d.timeS);
    expect(d.bases["USA:roosevelt-csg"]!.lat).toBeCloseTo(25.5);
    // Its aircraft went with it.
    expect(d.units["USA:cvw-roosevelt-f18"]!.base).toBe("USA:roosevelt-csg");
  });
  it("refuses moving a carrier by itself", () => {
    expect(refused(orderMove(start(), "USA:cvn71", "USA:nsa-bahrain", sides))).toMatch(/leads its own group/);
  });
});

describe("building bases", () => {
  it("builds on own or allied land, takes three days, and then takes units", () => {
    let d = start();
    d = ok(orderBuildBase(d, "USA", { lat: 27.5, lon: 41.7 }, sides)); // northern Saudi Arabia
    const id = "USA:built-1";
    expect(d.bases[id]!.hostMapId).toBe("682");
    expect(refused(orderMove(d, "USA:f16-psab", id, sides))).toMatch(/still being built/);
    d = advance(d, 72 * 3600);
    expect(refused(orderMove(d, "USA:f15e-salti", id, sides))).toMatch(/has room for 24 aircraft/);
    expect(refused(orderMove(d, "USA:mq9", id, sides))).toBe("");
  });
  it("refuses the sea, the enemy, and spots next to another base", () => {
    const d = start();
    expect(refused(orderBuildBase(d, "USA", { lat: 26.5, lon: 52.0 }, sides))).toMatch(/at sea/);
    expect(refused(orderBuildBase(d, "USA", { lat: 33.0, lon: 53.0 }, sides))).toMatch(/not on your side/);
    expect(refused(orderBuildBase(d, "SAU", { lat: 26.3, lon: 50.2 }, sides))).toMatch(/Too close/);
  });
});

describe("forces outside the war area", () => {
  it("sends F-22s from Virginia to Al Udeid in hours", () => {
    const p = planMove(start(), "USA:f22-langley", "USA:al-udeid", sides);
    if (!p.ok) throw new Error(p.reason);
    const h = (p.value.arriveS - p.value.departS) / 3600;
    expect(h).toBeGreaterThan(4);
    expect(h).toBeLessThan(20);
  });
  it("sails the carrier group from Japan to the Arabian Sea in weeks, not hours", () => {
    const d = ok(orderGroupMove(advance(start(), 90 * 86400), "USA:washington-csg", { lat: 22, lon: 62 }, sides));
    const m = d.bases["USA:washington-csg"]!.move!;
    const days = (m.arriveS - m.departS) / 86400;
    expect(days).toBeGreaterThan(10);
    expect(days).toBeLessThan(30);
  });
  it("lets the THAAD battery in Korea be flown to Israel", () => {
    const p = planMove(start(), "USA:thaad-kor", "USA:israel-thaad", sides);
    expect(refused(p)).toBe("");
  });
});

describe("carriers in port or in repair", () => {
  it("cannot sail until ready, then can", () => {
    const d = start();
    const b = d.bases["USA:eisenhower-csg"]!;
    expect(b.readyAtS).toBe(30 * 86400);
    expect(refused(orderGroupMove(d, b.id, { lat: 30, lon: -40 }, sides))).toMatch(/cannot sail yet/);
    const later = advance(d, 30 * 86400);
    expect(refused(orderGroupMove(later, b.id, { lat: 30, lon: -40 }, sides))).toBe("");
  });
  it("has all 11 US carriers and the new Kennedy", () => {
    const n = Object.values(start().units).filter((u) => u.country === "USA" && ["nimitz", "ford"].includes(u.equipment)).length;
    expect(n).toBe(12);
  });
});

describe("amphibious forces", () => {
  it("lets F-35B jets fly to an amphibious group, but not F-16s", () => {
    const d = start();
    expect(refused(orderMove(d, "USA:f16-shaw", "USA:iwojima-arg", sides))).toMatch(/cannot fly from a ship/);
    expect(refused(planMove(d, "USA:f35b-cherry", "USA:iwojima-arg", sides))).toMatch(/room/);
  });
  it("sails the amphibious assault ship with its group, not on its own", () => {
    expect(refused(planMove(start(), "USA:lhd8", "USA:nsa-bahrain", sides))).toMatch(/leads its own group/);
    expect(refused(orderGroupMove(start(), "USA:makin-arg", { lat: 18, lon: 60 }, sides))).toBe("");
  });
});
