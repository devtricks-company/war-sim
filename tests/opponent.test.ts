import { describe, expect, it } from "vitest";
import { FORCES, FORCES_BY_ISO, GULF_CAMPAIGN, GULF_EXAMPLE, PlaybookSchema, playbookLines, sideOf } from "../src/data";
import {
  COVER_RULES, OPPONENT_RULES, applyOrder, coverAt, createGame, decoysOf, defend, enemyTargets, fireWave, launch, launcherCount, orderFireMode, orderHide, orderPackage,
  planLaunch, step, suggestPackage, targetFromContact, wantedBases, warStatus,
  type Contact, type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const RED = ["IRN", "IRQ", "LBN", "YEM"];
const BLUE = FORCES.map((f) => f.id).filter((id) => !RED.includes(id)).sort();
const game = (seed = 1, ai: readonly string[] = []): World => ({ ...createGame(seed, FORCES), ai });
const book = (iso: string) => PlaybookSchema.parse(FORCES_BY_ISO.get(iso)!.playbook);
const launchersOf = (w: World, iso: string) => Object.values(w.deployment.units).filter((u) => u.country === iso && u.cls === "launcher" && !w.deployment.bases[u.base]!.atSea).map((u) => u.id);
const strikesOf = (w: World, iso: string) => Object.values(w.missions).filter((m) => m.country === iso && m.aim);
const baseOf = (w: World, m: Mission) => w.deployment.bases[m.aim!.targetId.replace("base:", "")];

describe("how each country fights (playbooks)", () => {
  it("every country has one, in plain sentences, and never wants cities, oil or nuclear sites", () => {
    for (const f of FORCES) {
      const p = PlaybookSchema.parse(f.playbook);
      expect(Object.keys(p.wants).filter((k) => k === "oil" || k === "nuclear")).toEqual([]);
      expect(p.posture === "answer" ? p.waves : true).toBeTruthy();
      expect(playbookLines(f.playbook, (x) => x).length).toBeGreaterThan(2);
    }
    expect(playbookLines(FORCES_BY_ISO.get("IRN")!.playbook, (x) => x).join(" ")).toMatch(/Never cities, oil or nuclear sites/);
  });

  it("the sheets are approved", () => {
    for (const f of FORCES) expect(f.approved, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("hiding launchers", () => {
  it("puts them in new places at once, and marks them as covered", () => {
    const w = game();
    const units = launchersOf(w, "IRN");
    const hidden = ok(orderHide(w, { units, hide: true }, sides));
    const at = (x: World) => enemyTargets(x, "A", sides, x.timeS).filter((g) => g.cls === "launcher" && g.unitId === "IRN:mrbm-west" && !g.decoy);
    expect(at(w).every((g) => !g.covered)).toBe(true);
    expect(at(hidden).every((g) => g.covered)).toBe(true);
    expect(at(hidden).some((g, i) => g.pos.lat !== at(w)[i]!.pos.lat)).toBe(true);
  });

  it("makes them come out for an hour before they fire, then hide again; ready launchers fire at once", () => {
    const w = game();
    const o = { unit: "IRN:mrbm-west", weapon: "ghadr", count: 4, target: { lat: 31.2, lon: 35 } };
    expect(ok(planLaunch(w, o, sides)).missions[0]!.leaveS[0]).toBe(0);
    let h = ok(orderHide(w, { units: [o.unit], hide: true }, sides));
    const m = ok(planLaunch(h, o, sides)).missions[0]!;
    expect(m.leaveS[0]).toBe(COVER_RULES.readyH * H);
    h = launch(h, { missions: [m], warnings: [], why: "" });
    expect(coverAt(h, 0.5 * H).get(o.unit)!.covered).toBe(false);
    expect(coverAt(h, 1.2 * H).get(o.unit)!.covered).toBe(false);
    expect(coverAt(h, 2 * H).get(o.unit)!.covered).toBe(true);
    // Those that fired went to new places; the rest stayed.
    expect(coverAt(h, 2 * H).get(o.unit)!.launches).toHaveLength(1);
  });

  it("is refused for units that cannot hide, and while the last order is being carried out", () => {
    const w = game();
    expect(orderHide(w, { units: ["USA:rq4"], hide: true }, sides).ok).toBe(false);
    const h = ok(orderHide(w, { units: ["IRN:mrbm-west"], hide: true }, sides));
    expect(orderHide(h, { units: ["IRN:mrbm-west"], hide: true }, sides)).toMatchObject({ ok: false, reason: expect.stringMatching(/already hides/) });
    expect(orderHide(h, { units: ["IRN:mrbm-west"], hide: false }, sides)).toMatchObject({ ok: false, reason: expect.stringMatching(/still carrying out/) });
    expect(orderHide({ ...h, timeS: 2 * H }, { units: ["IRN:mrbm-west"], hide: false }, sides).ok).toBe(true);
  });

  it("makes launchers harder to find", () => {
    let open = 0, covered = 0;
    for (let seed = 1; seed <= 6; seed++) {
      for (const hide of [false, true]) {
        let w = game(seed);
        if (hide) w = ok(orderHide(w, { units: launchersOf(w, "IRN"), hide: true }, sides));
        for (const p of [{ lat: 34.3, lon: 47.2 }, { lat: 33.5, lon: 48.4 }]) w = ok(applyOrder(w, { t: 0, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target: p, loiterH: 6 } }, sides));
        w = step(w, 9 * H, sides);
        const n = Object.values(w.intel.A.contacts).filter((c) => c.kind === "group" && c.cls === "launcher" && c.level !== "suspected" && !c.id.includes("#9")).length;
        if (hide) covered += n; else open += n;
      }
    }
    expect(open).toBeGreaterThan(5);
    expect(covered).toBeLessThan(open * 0.75);
  });
});

describe("dummy launchers", () => {
  const strikeAt = (w: World, id: string) => {
    const g = enemyTargets(w, "A", sides, w.timeS).find((x) => x.id === id)!;
    const c: Contact = {
      id, kind: "group", country: g.country, name: g.name, equipment: g.equipment, count: g.count, lat: g.pos.lat, lon: g.pos.lon, errorKm: 0.1,
      firstS: 0, seenS: 0, by: "test", level: "identified", contents: null, goneS: null, cls: "launcher", struck: null, destroyedS: null,
    };
    const seen = { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { [id]: c } } } };
    return ok(orderPackage(seen, "A", suggestPackage(seen, "A", sides, () => true, [targetFromContact(c)]), sides));
  };

  it("look like the real thing, but are no launchers", () => {
    const w = game();
    const all = enemyTargets(w, "A", sides, 0).filter((g) => g.cls === "launcher" && g.country === "IRN");
    const dummies = all.filter((g) => g.decoy);
    expect(dummies).toHaveLength(book("IRN").decoys);
    expect(decoysOf({}, "IRN")).toHaveLength(book("IRN").decoys);
    for (const d of dummies) expect(all.some((g) => !g.decoy && g.name === d.name)).toBe(true);
    const real = Object.values(w.deployment.units).filter((u) => u.cls === "launcher" && RED.includes(u.country)).reduce((n, u) => n + u.count, 0);
    expect(launcherCount(w, "B", sides).total).toBe(real);
  });

  it("a strike on them destroys nothing that counts, says so, and takes them off the map", () => {
    const w0 = game();
    const d = decoysOf({}, "IRN")[0]!;
    const id = `grp:${d.unit}#${d.g}`;
    let hit = false;
    for (let seed = 1; seed <= 8 && !hit; seed++) {
      const w = step(strikeAt({ ...w0, seed }, id), 5 * H, sides);
      if (!w.decoysHit?.[id]) continue;
      hit = true;
      expect(launcherCount(w, "B", sides).lost).toBe(0);
      expect(w.intel.A.contacts[id]!.decoy).toBe(true);
      expect(w.intel.A.contacts[id]!.name).toBe("Dummy launchers");
      expect(Object.values(w.missions).some((m) => /dumm/i.test(m.result ?? ""))).toBe(true);
      expect(enemyTargets(w, "A", sides, w.timeS).some((g) => g.id === id)).toBe(false);
    }
    expect(hit).toBe(true);
  });
});

describe("saving interceptors", () => {
  const salvo = (w: World, unit: string, weapon: string, count: number, baseId: string) => {
    const b = w.deployment.bases[baseId]!;
    const m0 = ok(planLaunch(w, { unit, weapon, count, target: { lat: b.lat, lon: b.lon } }, sides)).missions[0]!;
    const m = { ...m0, aim: { targetId: `base:${baseId}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, weapon, weapons: count } };
    return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
  };
  const spent = (w: World, r: World, iso: string, id: string) => (w.stocks[iso]?.[id] ?? 0) - (r.stocks[iso]?.[id] ?? 0);

  it("leaves drones to fighters and short-range systems, and says so", () => {
    const { w, m } = salvo(game(), "IRN:drones", "shahed-136", 12, "ISR:nevatim");
    const saving = ok(orderFireMode(w, { country: "ISR", mode: "save" }));
    const at = m.arriveS[m.targetIndex]!;
    const a = defend(w, m, at, sides, new Map()), s = defend(saving, m, at, sides, new Map());
    const long = ["davids-sling", "arrow-2", "arrow-3"].filter((id) => (w.stocks.ISR?.[id] ?? 0) > 0);
    const sum = (r: World) => long.reduce((n, id) => n + spent(w, r, "ISR", id), 0);
    expect(sum(s.world)).toBeLessThanOrEqual(sum(a.world));
    expect(s.lines.some((l) => /held fire to save interceptors/.test(l))).toBe(true);
    expect(a.lines.some((l) => /held fire/.test(l))).toBe(false);
  });

  it("still fires at ballistic missiles aimed at the bases it protects first", () => {
    const { w, m } = salvo(game(), "IRN:mrbm-west", "ghadr", 8, "ISR:nevatim");
    const saving = ok(orderFireMode(w, { country: "ISR", mode: "save" }));
    const r = defend(saving, m, m.arriveS[m.targetIndex]!, sides, new Map());
    expect(r.through).toBeLessThan(8);
  });
});

describe("what the computer aims at", () => {
  it("military bases and ships only, by value: aircraft seen and launches seen raise it, damage lowers it", () => {
    const w = game();
    const p = book("IRN");
    const list = wantedBases(w, "IRN", "B", p, sides, 0);
    expect(list.length).toBeGreaterThan(10);
    expect(list.every((x) => !["oil", "nuclear"].includes(x.base.kind))).toBe(true);
    const value = (x: World, id: string) => wantedBases(x, "IRN", "B", p, sides, 0).find((b) => b.base.id === id)!.value;
    const id = "USA:al-udeid";
    const before = value(w, id);
    expect(value({ ...w, damage: { [id]: 1 } }, id)).toBeLessThan(before);
    expect(value({ ...w, sources: { A: {}, B: { [id]: 0 } } }, id)).toBeCloseTo(before * OPPONENT_RULES.sourceValue);
  });

  it("ships at sea only while it knows where they are", () => {
    const w = game();
    const at = (x: World, t: number) => wantedBases(x, "IRN", "B", book("IRN"), sides, t).filter((b) => b.base.atSea).length;
    expect(at(w, 0)).toBe(0);
    const ship = Object.values(w.deployment.bases).find((b) => b.atSea && b.country === "USA")!;
    const c: Contact = {
      id: `base:${ship.id}`, kind: "base", country: "USA", name: ship.name, equipment: null, count: null, lat: ship.lat, lon: ship.lon, errorKm: 5,
      firstS: 0, seenS: 0, by: "test", level: "located", contents: null, goneS: null, cls: null, struck: null, destroyedS: null,
    };
    const seen = { ...w, intel: { ...w.intel, B: { ...w.intel.B, contacts: { [c.id]: c } } } };
    expect(at(seen, H)).toBe(1);
    expect(at(seen, (OPPONENT_RULES.shipFreshH + 1) * H)).toBe(0);
  });
});

describe("the computer on any side", () => {
  it("attacks by itself when it plays the attacking countries, inside its limits, and never at forbidden sites", () => {
    const w = step(game(2, BLUE), 24 * H, sides);
    const shots = [...strikesOf(w, "USA"), ...strikesOf(w, "ISR")];
    expect(shots.length).toBeGreaterThan(0);
    for (const m of shots) if (m.aim!.targetId.startsWith("base:")) expect(["oil", "nuclear"]).not.toContain(baseOf(w, m)?.kind);
    // It looks before it strikes: launcher groups come from its own reconnaissance.
    for (const m of shots) if (m.aim!.targetId.startsWith("grp:")) expect(w.intel.A.contacts[m.aim!.targetId]).toBeDefined();
    expect(Object.values(w.missions).some((m) => m.side === "A" && m.task === "recon")).toBe(true);
    // The countries that only defend send nothing of their own accord.
    for (const iso of ["QAT", "BHR", "KWT", "OMN"]) expect(strikesOf(w, iso)).toHaveLength(0);
  });

  it("hides its launchers and saves interceptors as its playbook says; a person's countries are left alone", () => {
    const w = step(game(1, ["IRN"]), 2 * H, sides);
    const iran = launchersOf(w, "IRN");
    expect(iran.every((id) => w.cover?.[id]?.on)).toBe(true);
    expect(launchersOf(w, "YEM").some((id) => w.cover?.[id])).toBe(false);
    expect(w.fireMode?.IRN).toBe("save");
    expect(w.fireMode?.YEM).toBeUndefined();
  });

  it("does nothing for countries nobody handed to it", () => {
    const w = step(game(1, []), 12 * H, sides);
    expect(Object.keys(w.missions)).toHaveLength(0);
  });

  it("plays both sides to an end, the same in one big step as in small ones", () => {
    const start = game(4, [...BLUE, ...RED]);
    const big = step(start, 14 * H, sides);
    let small = start;
    for (let i = 0; i < 28; i++) small = step(small, H / 2, sides);
    expect(small.stocks).toEqual(big.stocks);
    expect(small.damage).toEqual(big.damage);
    expect(Object.values(small.missions).map((m) => `${m.name}|${m.result}`)).toEqual(Object.values(big.missions).map((m) => `${m.name}|${m.result}`));
    expect(small.intel).toEqual(big.intel);
  });

  it("fires no wave once only its reserve is left", () => {
    const w0 = game(1, RED);
    const low = { ...w0, stocks: { ...w0.stocks, IRN: Object.fromEntries(Object.entries(w0.stocks.IRN!).map(([k, n]) => [k, Math.floor(n * book("IRN").waves!.reserve * 0.9)])) } };
    expect(Object.keys(fireWave(low, "IRN", sides, 0).missions)).toHaveLength(0);
    expect(Object.keys(fireWave(w0, "IRN", sides, 0).missions).length).toBeGreaterThan(0);
  });
});

describe("the war seen from the other side", () => {
  const damaged = (n: number, side: "A" | "B") => {
    const w = game();
    const ids = Object.values(w.deployment.bases).filter((b) => sides(w.deployment.countries[b.country]!.mapId) === side && (side === "A" || b.kind === "missile")).slice(0, n).map((b) => b.id);
    return { ...w, damage: Object.fromEntries(ids.map((id) => [id, 0.6])) };
  };
  it("one side's victory is the other's defeat", () => {
    const over = { ...game(), timeS: 72 * H };
    expect(warStatus(over, GULF_CAMPAIGN, sides, 0, "A").outcome).toBe("defeat");
    expect(warStatus(over, GULF_CAMPAIGN, sides, 0, "B").outcome).toBe("victory");
    const hit = damaged(7, "A");
    expect(warStatus(hit, GULF_CAMPAIGN, sides, 0, "A").outcome).toBe("defeat");
    const b = warStatus(hit, GULF_CAMPAIGN, sides, 0, "B");
    expect(b.outcome).toBe("victory");
    expect(b.reason).toMatch(/had to stop/);
    expect(b.score).toBe(100 - warStatus(hit, GULF_CAMPAIGN, sides, 0, "A").score);
  });
});

