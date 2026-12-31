import { describe, expect, it } from "vitest";
import { CARIBBEAN, CAMPAIGNS, CAMPAIGN_BY_ID, COUNTRY_BY_ID, EQUIPMENT_BY_ID, FORCES, GULF, ISO3_TO_NUMERIC, REGIONS, cloudChance, countryAt, forceOf, forceOnMap, inPlay, networkLines, playbookLines, regionOf, sideOf, type CheckedForces } from "../src/data";
import { USA } from "../src/data/countries/usa";
import { canLeave, createGame, isCloudy, postOf, sameNetwork, seaRoute, startStock, step, warStatus } from "../src/sim";
import { startWorld, useUi } from "../src/ui/store";

const H = 3600;

describe("regions (step 12): a war anywhere is only data", () => {
  it("has unique region and war ids, and every war names its region", () => {
    expect(new Set(REGIONS.map((r) => r.id)).size).toBe(REGIONS.length);
    expect(CAMPAIGN_BY_ID.size).toBe(CAMPAIGNS.length);
    for (const r of REGIONS) {
      expect(r.campaigns.length, r.id).toBeGreaterThan(0);
      for (const c of r.campaigns) expect(c.region, c.id).toBe(r.id);
    }
  });

  it("keeps the Persian Gulf war as it was: its 13 country files, clouds and daylight", () => {
    expect(GULF.forces).toBe(FORCES);
    expect(regionOf({}).id).toBe("gulf");
    expect(createGame(1, FORCES).region).toBe("gulf");
  });

  it("takes part of a country file for a region: some bases, their units, and changed fields", () => {
    const part = inPlay(USA, ["kadena"], { politics: { stays: false, support: 50, why: "A test." } });
    expect(part.bases.map((b) => b.id)).toEqual(["kadena"]);
    expect(part.units.length).toBeGreaterThan(0);
    expect(part.units.every((u) => u.base === "kadena")).toBe(true);
    expect(part.politics.stays).toBe(false);
    expect(() => inPlay(USA, ["atlantis"])).toThrow(/no base atlantis/);
  });

  // The Caribbean has no war yet: its countries are in free play only.
  for (const r of [...REGIONS, CARIBBEAN]) {
    describe(r.name, () => {
      it.skipIf(!r.campaigns.length)("has a country file for every country in its wars, and no others", () => {
        const used = new Set(r.campaigns.flatMap((c) => [...c.setup.A.countries, ...c.setup.B.countries]));
        expect([...used].sort()).toEqual(r.forces.map((f) => f.mapId).sort());
        for (const id of used) expect(forceOnMap({ region: r.id }, id)?.mapId).toBe(id);
      });

      it("has a sky, a map view and daylight that make sense", () => {
        expect(r.clouds[0]!.fromLat).toBe(-90);
        expect([...r.clouds].sort((a, b) => a.fromLat - b.fromLat)).toEqual([...r.clouds]);
        for (const f of r.forces) for (const b of f.bases) { const c = cloudChance(b.lat, r.clouds); expect(c).toBeGreaterThan(0); expect(c).toBeLessThan(1); }
        const [rise, set] = r.daylight ?? [6.9, 17.1];
        expect(rise).toBeLessThan(12);
        expect(set).toBeGreaterThan(12);
      });

      for (const c of r.forces) {
        describe(c.name, () => {
          const bases = new Set(c.bases.map((b) => b.id));
          it("uses catalogue equipment, at its own bases or with an ally's army, with unique ids", () => {
            for (const u of c.units) { expect(EQUIPMENT_BY_ID.has(u.equipment), `${u.id}: ${u.equipment}`).toBe(true); expect(bases.has(u.base) || (u.base.includes(":") && r.forces.some((f) => f.bases.some((b) => b.kind === "front" && `${f.id}:${b.id}` === u.base))), `${u.id} at ${u.base}`).toBe(true); }
            for (const s of [...c.stocks, ...c.supply]) expect(EQUIPMENT_BY_ID.has(s.equipment), s.equipment).toBe(true);
            expect(bases.size).toBe(c.bases.length);
            expect(new Set(c.units.map((u) => u.id)).size).toBe(c.units.length);
          });
          it("has its bases inside the country, or in the host country it names", () => {
            expect(ISO3_TO_NUMERIC[c.id]).toBe(c.mapId);
            for (const b of c.bases) {
              const at = countryAt(b.lat, b.lon)?.id;
              // Coastal bases can fall just outside the 1:50m coastline, and ships are at sea.
              if (at !== undefined && !b.atSea) expect(at, `${b.id} is in ${COUNTRY_BY_ID.get(at)?.name}`).toBe(b.host ? ISO3_TO_NUMERIC[b.host] : c.mapId);
            }
          });
          it("has a command post in this region, if it has one", () => {
            const post = c.network.post;
            if (!post) return;
            const [iso, id] = post.base.split(":");
            expect(r.forces.find((f) => f.id === iso)?.bases.some((b) => b.id === id), post.base).toBe(true);
            expect(postOf({ region: r.id }, post.base)?.countries).toContain(c.id);
          });
          it("only wants targets and rivals that exist here, and never cities, oil or nuclear sites", () => {
            for (const iso of Object.keys(c.playbook.against)) expect(r.forces.some((f) => f.id === iso), iso).toBe(true);
            expect(Object.keys(c.playbook.wants)).not.toContain("oil");
            expect(Object.keys(c.playbook.wants)).not.toContain("nuclear");
            expect(playbookLines(c.playbook, (x) => x).length + networkLines(c, r.forces).length).toBeGreaterThan(3);
          });
        });
      }

      it("reaches every port by sea from the first group at sea or port", () => {
        const ports = r.forces.flatMap((f) => f.bases.filter((b) => b.kind === "naval" && f.units.some((u) => u.base === b.id && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "ship")).map((b) => ({ iso: f.id, ...b })));
        const from = ports.find((p) => p.atSea) ?? ports[0];
        if (!from) return;
        for (const p of ports) if (p !== from) expect(seaRoute(from, p), `${from.iso} ${from.id} to ${p.iso} ${p.id}`).toBeTruthy();
      });

      for (const c of r.campaigns) {
        it(`${c.id}: has goals that can be reached, and the computer can play both sides`, () => {
          const sides = (id: string) => sideOf(c.setup, id);
          const w0 = startWorld(c, r.forces.map((f) => f.id).sort());
          expect(w0.region).toBe(r.id);
          expect(Object.keys(w0.deployment.countries).sort()).toEqual(r.forces.map((f) => f.id).sort());
          const st = warStatus(w0, c, sides, 0);
          const foe = c.attacker === "A" ? "B" : "A";
          for (const g of c.goals) {
            if (g.kind === "launchers") expect(Number(/enemy's (\d+)/.exec(st.goals.find((x) => x.kind === "launchers")!.text)![1])).toBeGreaterThan(g.count);
            if (g.kind === "bases") expect(r.forces.filter((f) => sides(f.mapId) === foe).flatMap((f) => f.bases).filter((b) => g.baseKinds.includes(b.kind)).length).toBeGreaterThanOrEqual(g.count);
          }
          const w = step(w0, 6 * H, sides);
          expect(warStatus(w, c, sides, 0).leftS).toBe((c.lengthH - 6) * H);
          expect(Object.keys(w.missions).length).toBeGreaterThan(0);
        });
      }
    });
  }
});

describe("the engine reads the country files of the world's own region", () => {
  const w = { region: "gulf" };
  it("for networks, stocks and politics", () => {
    const f = forceOf(w, "KWT") as CheckedForces;
    expect(f.name).toBe("Kuwait");
    expect(startStock(w, "KWT", "patriot-pac3")).toBe(Math.round(f.stocks.find((s) => s.equipment === "patriot-pac3")!.count.value));
    expect(sameNetwork(w, "USA", "KWT")).toBe(true);
    expect(canLeave(w, "KWT")).toBe(true);
    expect(forceOf(w, "XXX")).toBeUndefined();
    expect(() => regionOf({ region: "mars" })).toThrow(/unknown region/);
  });
  it("and its own weather", () => {
    let cloudy = 0, n = 0;
    for (let t = 0; t < 40 * H; t += 6 * H) for (let lon = 45; lon < 60; lon++) { n++; if (isCloudy({ seed: 3, region: "gulf" }, 36.5, lon + 0.5, t)) cloudy++; }
    expect(cloudy / n).toBeGreaterThan(0.2);
    expect(cloudy / n).toBeLessThan(0.7);
  });
});

describe("choosing a region", () => {
  it("starts a war there, and free play with the forces of every country, seen from there", () => {
    for (const r of REGIONS) {
      const c = r.campaigns[0]!;
      useUi.getState().startWar(c.id);
      expect(useUi.getState().world.region).toBe(r.id);
      expect(useUi.getState().flyTo!.target.lat).toBe(r.view.lat);
      useUi.getState().freePlay(r.id);
      expect(useUi.getState().world.region).toBe("world");
      expect(useUi.getState().flyTo!.target.lat).toBe(r.view.lat);
      expect(useUi.getState().setup.A.countries).toEqual([]);
      useUi.getState().loadExample(r.id);
      expect(useUi.getState().setup).toEqual(c.setup);
      useUi.getState().resetDeployment();
      expect(useUi.getState().world.region).toBe("world");
    }
  });
});
