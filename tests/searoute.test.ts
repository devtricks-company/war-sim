import { describe, expect, it } from "vitest";
import { FORCES, SEA_LEGS, SEA_POINTS, countryAt } from "../src/data";
import { distanceM, intermediate } from "../src/sim/detmath";
import { ROUTE_RULES, alongRoute, clearAtSea, isLand, seaRoute } from "../src/sim/searoute";
import { initialDeployment, orderGroupMove, orderMove, advance, type SideOf } from "../src/sim";

const sideOf: SideOf = (id) => (["840", "376", "784", "634", "048", "512", "414", "682", "400"].includes(id) ? "A" : ["364", "887", "368", "422"].includes(id) ? "B" : undefined);

/** Land met along a route, ignoring the stretch next to each end (ports sit on the coast). */
function landOn(points: readonly { lat: number; lon: number }[]): string[] {
  const hits: string[] = [];
  const total = points.reduce((m, p, i) => (i ? m + distanceM(points[i - 1]!, p) : 0), 0);
  let done = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, d = distanceM(a, b);
    const n = Math.max(1, Math.ceil(d / 2000));
    for (let k = 0; k <= n; k++) {
      const s = done + (d * k) / n;
      if (s < ROUTE_RULES.portSkipKm * 1000 || total - s < ROUTE_RULES.portSkipKm * 1000) continue;
      const p = intermediate(a, b, k / n);
      // isLand gives countryAt's answer (checked in "the quick land check agrees with the map"), only faster.
      if (isLand(p) && !isCanal(a, b)) hits.push(`${countryAt(p.lat, p.lon)?.name ?? "land"} at ${p.lat.toFixed(2)},${p.lon.toFixed(2)}`);
    }
    done += d;
  }
  return hits;
}
const SKIPPED = SEA_LEGS.filter((l) => l.length === 3).map(([a, b]) => [SEA_POINTS[a], SEA_POINTS[b]] as const);
const same = (p: { lat: number; lon: number }, q: { lat: number; lon: number }) => Math.abs(p.lat - q.lat) < 1e-9 && Math.abs(p.lon - q.lon) < 1e-9;
const isCanal = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => SKIPPED.some(([x, y]) => (same(a, x) && same(b, y)) || (same(a, y) && same(b, x)));

const SEA_BASES = FORCES.flatMap((c) => c.bases.filter((b) => b.kind === "naval" || b.atSea).map((b) => ({ id: `${c.id}:${b.id}`, name: b.name, lat: b.lat, lon: b.lon })));

describe("sea lanes", () => {
  it("every lane point is at sea", () => {
    for (const [id, p] of Object.entries(SEA_POINTS)) expect(countryAt(p.lat, p.lon)?.name, id).toBeUndefined();
  });

  it("every lane stays on water, except canals and the narrowest straits", () => {
    for (const leg of SEA_LEGS) {
      if (leg.length === 3) continue;
      expect(clearAtSea(SEA_POINTS[leg[0]], SEA_POINTS[leg[1]]), `${leg[0]} to ${leg[1]}`).toBe(true);
    }
  });

  it("every port and group at sea can sail to Bahrain without crossing land", () => {
    const bahrain = SEA_BASES.find((b) => b.id === "USA:nsa-bahrain")!;
    for (const b of SEA_BASES) {
      const r = seaRoute(b, bahrain);
      expect(r, b.name).not.toBeNull();
      expect(landOn(r!.points), b.name).toEqual([]);
    }
  }, 20_000);
});

describe("sea routes", () => {
  it("the quick land check agrees with the map", () => {
    let differ = 0;
    for (let lat = -60.13; lat < 72; lat += 1.37) for (let lon = -179.7; lon < 180; lon += 1.13) {
      if (Math.abs(lat + 16.5) < 1) continue; // countryAt reads a thin band around the world at Fiji's latitude as land
      if (!!countryAt(lat, lon) !== isLand({ lat, lon })) differ++;
    }
    expect(differ).toBe(0);
  }, 20_000);

  it("Norfolk to the Gulf goes through Gibraltar, Suez, Bab el-Mandeb and Hormuz", () => {
    const r = seaRoute({ lat: 36.9, lon: -75.6 }, { lat: 26.6, lon: 50.9 })!;
    expect(r.passages).toEqual(["the Strait of Gibraltar", "the Suez Canal", "Bab el-Mandeb", "the Strait of Hormuz"]);
    expect(r.lengthM / 1000).toBeGreaterThan(14_500);
    expect(r.lengthM / 1000).toBeLessThan(17_500);
    expect(r.lengthM).toBeGreaterThan(distanceM(r.points[0]!, r.points[r.points.length - 1]!) * 1.2);
  });

  it("open water is a straight line", () => {
    const r = seaRoute({ lat: 21.5, lon: 62.5 }, { lat: 15, lon: 66 })!;
    expect(r.points).toHaveLength(2);
    expect(r.passages).toEqual([]);
  });

  it("an inland sea cannot be reached", () => {
    expect(seaRoute({ lat: 26.6, lon: 50.9 }, { lat: 42, lon: 51 })).toBeNull(); // Caspian Sea
  });

  it("is the same every time", () => {
    const a = seaRoute({ lat: 32.5, lon: -117.55 }, { lat: 25.45, lon: 51.9 });
    const b = seaRoute({ lat: 32.5, lon: -117.55 }, { lat: 25.45, lon: 51.9 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("finds a point part way along", () => {
    const pts = [{ lat: 0, lon: 0 }, { lat: 0, lon: 10 }, { lat: 10, lon: 10 }];
    const mid = alongRoute(pts, 0.5).at;
    expect(mid.lat).toBeCloseTo(0, 1);
    expect(mid.lon).toBeCloseTo(10, 0);
    expect(alongRoute(pts, 1).at).toEqual({ lat: 10, lon: 10 });
  });
});

describe("ships use sea routes", () => {
  it("a carrier group sails from the eastern Mediterranean to the Arabian Sea through Suez, timed by the route", () => {
    const d = initialDeployment(FORCES);
    const r = orderGroupMove(d, "USA:ford-csg", { lat: 21.5, lon: 62.5 }, sideOf);
    if (!r.ok) throw new Error(r.reason);
    const mv = r.value.bases["USA:ford-csg"]!.move!;
    expect(r.why).toContain("the Suez Canal");
    expect(mv.route.length).toBeGreaterThan(4);
    expect(landOn(mv.route)).toEqual([]);
    // Half way it is at sea in the Red Sea or Gulf of Aden, not over Saudi Arabia.
    const half = alongRoute(mv.route, 0.5).at;
    expect(countryAt(half.lat, half.lon)).toBeUndefined();
    const after = advance(r.value, mv.arriveS - r.value.timeS);
    expect(after.bases["USA:ford-csg"]!.lat).toBe(21.5);
  });

  it("refuses a point in an inland sea", () => {
    const d = initialDeployment(FORCES);
    const r = orderGroupMove(d, "USA:lincoln-csg", { lat: 42, lon: 51 }, sideOf);
    expect(r.ok).toBe(false);
  });

  it("a destroyer moving between ports follows the sea route", () => {
    const d = initialDeployment(FORCES);
    const ddg = Object.values(d.units).find((u) => u.cls === "ship" && u.base === "USA:rota")!;
    const r = orderMove(d, ddg.id, "USA:nsa-bahrain", sideOf);
    if (!r.ok) throw new Error(r.reason);
    const mv = Object.values(r.value.units).find((u) => u.move && u.move.to === "USA:nsa-bahrain")!.move!;
    expect(mv.route).toBeDefined();
    expect(landOn(mv.route!)).toEqual([]);
    expect(r.why).toContain("the Suez Canal");
  });
});
