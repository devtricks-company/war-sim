import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, FORCES_BY_ISO, GULF_EXAMPLE, PlaybookSchema, loadsFor, playbookLines, sideOf } from "../src/data";
import {
  DECOY_RULES, JOINT_RULES, airTick, createGame, decoysUp, distanceM, enemyTargets, fliesLow, knownSamsCovering, launch, missionAt, orderFlight, planPackage,
  singleAttack, step, suggestPackage, targetFromBase, weaponStock, type Contact, type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const OFF_BUSHEHR = { lat: 28.45, lon: 50.55 };
const all = () => true;

/** Decoys of side A flying to a point and circling over it: released at t0, there at t0 + inS, out of fuel at t0 + endS. */
function decoys(w: World, pos: { lat: number; lon: number }, t0: number, inS: number, endS: number, n = 8): World {
  const id = `M${w.nextId}`;
  const m: Mission = {
    id, kind: "missile", task: "launch", side: "A", country: "USA", unit: "USA:f16-salem", count: n, equipment: "mald", name: "Test decoys",
    waypoints: [{ lat: pos.lat - 2, lon: pos.lon }, pos, pos], arriveS: [t0, t0 + inS, t0 + endS], leaveS: [t0, t0 + endS, t0 + endS],
    labels: ["Released", "Over the target", "Out of fuel"], targetIndex: 1, orderedS: t0, freeS: t0, minFuel: null, fuel: null, busyUnits: 0,
    refuelAt: [], tanker: null, oneWay: true, why: "", lost: null, op: null, role: "decoy",
    aim: { targetId: "point:test", name: "the test point", pos, weapon: "mald", weapons: n }, result: null, parent: null, defence: null,
  };
  return { ...w, missions: { ...w.missions, [id]: m }, nextId: w.nextId + 1 };
}

const shotAt = (m: Mission | undefined) => m?.intercepts?.groups.reduce((k, g) => k + g.shots.reduce((x, s) => x + s.fired, 0), 0) ?? 0;

describe("MALD decoys", () => {
  it("are in the catalogue as decoys, carried by F-16s (4) and B-52s (16), with a US stock", () => {
    const e = EQUIPMENT_BY_ID.get("mald");
    expect(e?.kind).toBe("missile");
    if (e?.kind !== "missile") return;
    expect(e.decoy?.looksLike).toBe("aircraft");
    expect(e.decoy?.enduranceMin.value).toBe(45);
    expect(e.launch).toBe("air");
    expect(loadsFor("f-16").find((l) => l.weapon === "mald")?.perAircraft.value).toBe(4);
    expect(loadsFor("b-52h").find((l) => l.weapon === "mald")?.perAircraft.value).toBe(16);
    expect(loadsFor("f-16cj").some((l) => l.weapon === "mald")).toBe(false);
    const w = game();
    expect(w.stocks.USA!.mald).toBeGreaterThanOrEqual(1000);
    expect(weaponStock(w, w.deployment.units["USA:f16-salem"]!, "mald")).toBeGreaterThan(0);
    // They fly high, like the aircraft they pretend to be.
    expect(fliesLow("mald")).toBe(false);
  });

  it("draw fire as aircraft: the batteries shoot at them, and nothing is hit", () => {
    let shots = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w0 = game(seed);
      const w = step(decoys(w0, OFF_BUSHEHR, w0.timeS, 600, 2400), 900, sides);
      const d = Object.values(w.missions).find((m) => m.equipment === "mald")!;
      expect(d.result).toMatch(/^8 × ADM-160 MALD-J decoy over the test point at .*: \d+ interceptors? fired at them/);
      expect(d.defence?.some((l) => /Decoys look like fighters on radar/.test(l))).toBe(true);
      expect(d.report).toBeUndefined();
      shots += shotAt(d);
      if (/still flying/.test(d.result!) && !/0 still flying/.test(d.result!)) expect(decoysUp(w, "A", w.timeS).length).toBe(1);
    }
    expect(shots).toBeGreaterThan(8);
  });

  it("take shots and engagements that would have gone to Tomahawks arriving just after them", () => {
    const run = (withDecoys: boolean) => {
      let through = 0;
      for (let seed = 1; seed <= 8; seed++) {
        let w = game(seed);
        const t = targetFromBase(w, "A", "IRN:bushehr")!;
        const p = ok(planPackage(w, "A", singleAttack(t, w.deployment.units["USA:ddg-roosevelt.1"]!, "tomahawk", 6), sides));
        const tom = p.missions[0]!;
        w = launch(w, { missions: p.missions, warnings: [], why: "" });
        if (withDecoys) w = decoys(w, t.pos, w.timeS, tom.arriveS[1]! - DECOY_RULES.aheadS - w.timeS, tom.arriveS[1]! - w.timeS + 1800);
        w = step(w, tom.arriveS[1]! + 600 - w.timeS, sides);
        through += w.missions[tom.id]!.report?.arrived ?? 0;
      }
      return through;
    };
    expect(run(true)).toBeGreaterThan(run(false));
  });

  it("make the batteries less dangerous to aircraft while they fly within reach", () => {
    const run = (withDecoys: boolean) => {
      let lost = 0, said = 0;
      for (let seed = 1; seed <= 8; seed++) {
        let w = ok(orderFlight(game(seed), { unit: "USA:f16-salem", count: 4, task: "recon", target: OFF_BUSHEHR, loiterH: 2 }, sides));
        const m = Object.values(w.missions).find((x) => x.unit === "USA:f16-salem")!;
        const a = m.arriveS[m.targetIndex]!;
        if (withDecoys) w = decoys(w, OFF_BUSHEHR, a - 1800, 1500, 1800 + 2 * H + 600);
        w = step(w, m.arriveS.at(-1)! - w.timeS, sides);
        const f = w.missions[m.id]!;
        const down = [...(f.downed ?? []), ...(f.lost ? [f.lost] : [])];
        lost += (f.downed?.length ?? 0) + (f.lost ? f.count : 0);
        said += down.filter((d) => /× 50% for the decoys it was also tracking/.test(d.why)).length;
      }
      return { lost, said };
    };
    const alone = run(false), lured = run(true);
    expect(lured.lost).toBeLessThan(alone.lost);
    expect(alone.said).toBe(0);
    if (lured.lost > 0) expect(lured.said).toBeGreaterThan(0);
  });

  it("bait radars that switch on to track them: Wild Weasels outside the batteries' reach fire HARMs at them", () => {
    let fired = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w0 = game(seed);
      const bats = enemyTargets(w0, "A", sides, w0.timeS).filter((x) => x.sam && distanceM(x.pos, OFF_BUSHEHR) < 150_000);
      const site = bats.sort((a, b) => distanceM(a.pos, OFF_BUSHEHR) - distanceM(b.pos, OFF_BUSHEHR))[0]!;
      // A point within HARM range of the battery, outside every battery's reach.
      let hold: { lat: number; lon: number } | null = null;
      for (let k = 0; k < 36 && !hold; k++) {
        const b = (k * 10 * Math.PI) / 180;
        const p = { lat: site.pos.lat + (95 / 111.2) * Math.cos(b), lon: site.pos.lon + (95 / (111.2 * Math.cos((site.pos.lat * Math.PI) / 180))) * Math.sin(b) };
        if (enemyTargets(w0, "A", sides, w0.timeS).every((x) => !x.sam || distanceM(x.pos, p) > (x.sam.rangeKm + 5) * 1000)) hold = p;
      }
      if (!hold) continue;
      const run = (withDecoys: boolean) => {
        let w = ok(orderFlight(w0, { unit: "USA:f16cj-psab", count: 2, task: "recon", target: hold!, loiterH: 1.5 }, sides));
        const m = Object.values(w.missions).find((x) => x.unit === "USA:f16cj-psab")!;
        const a = m.arriveS[m.targetIndex]!;
        if (withDecoys) w = decoys(w, site.pos, a, 1200, 1200 + 40 * 60);
        w = step(w, a + 75 * 60 - w.timeS, sides);
        return { harms: Object.values(w.missions).filter((x) => x.firedBy === m.id) };
      };
      // Without decoys, nothing near the battery for it to track (it may still shoot at the Weasels on their way).
      expect(run(false).harms.some((h) => /decoys/.test(h.why))).toBe(false);
      const baited = run(true).harms.filter((h) => /switched on to track your decoys \(M\d+\), taking them for aircraft/.test(h.why));
      fired += baited.length;
    }
    expect(fired).toBeGreaterThan(0);
  });
});

describe("the joint attack", () => {
  const bushehr = (w: World) => targetFromBase(w, "A", "IRN:bushehr")!;

  it("adds decoys, a Growler pair and a Wild Weasel pair, and sends stealth aircraft to bomb; the usual package does not", () => {
    const w = game();
    const usual = suggestPackage(w, "A", sides, all, [bushehr(w)]);
    const joint = suggestPackage(w, "A", sides, all, [bushehr(w)], "joint");
    for (const r of ["decoy", "jam", "hunt"]) expect(usual.elements.some((e) => e.role === r)).toBe(false);
    expect(joint.elements.slice(0, 3).map((e) => e.role)).toEqual(["decoy", "jam", "hunt"]);
    expect(joint.elements.map((e) => e.id)).toEqual(joint.elements.map((_, i) => `E${i + 1}`));
    const dec = joint.elements.find((e) => e.role === "decoy")!;
    expect(dec.weapon).toBe("mald");
    expect(dec.count * 4).toBeGreaterThanOrEqual(JOINT_RULES.decoysPerSite);
    const eq = (id: string) => EQUIPMENT_BY_ID.get(w.deployment.units[id]!.equipment);
    expect(eq(joint.elements.find((e) => e.role === "jam")!.unit)).toMatchObject({ id: "ea-18g" });
    expect(eq(joint.elements.find((e) => e.role === "hunt")!.unit)).toMatchObject({ id: "f-16cj" });
    const strike = joint.elements.filter((e) => e.role === "strike");
    expect(strike.length).toBeGreaterThan(0);
    expect(eq(strike[0]!.unit)).toMatchObject({ signature: "stealth" });
  });

  it("times everything to one time on target: decoys just ahead, jamming and Weasels in place before and after", () => {
    const w = game();
    const t = bushehr(w);
    const p = ok(planPackage(w, "A", suggestPackage(w, "A", sides, all, [t], "joint"), sides));
    const tot = p.tot;
    const d = p.missions.find((m) => m.kind === "missile" && m.equipment === "mald")!;
    expect(d.arriveS[d.targetIndex]).toBeGreaterThanOrEqual(tot - DECOY_RULES.aheadS - 2);
    expect(d.arriveS[d.targetIndex]).toBeLessThan(tot);
    expect(d.arriveS.at(-1)! - d.leaveS[0]!).toBe(45 * 60);
    expect(missionAt(d, tot + 600).status).toBe("holding");
    expect(distanceM(d.waypoints[0]!, t.pos) / 1000).toBeCloseTo(DECOY_RULES.releaseKm, -1);
    const plane = p.missions.find((m) => m.id === d.parent)!;
    expect(plane.role).toBe("decoy");
    expect(plane.aim?.released).toBe(true);
    for (const role of ["jam", "hunt"] as const) {
      const m = p.missions.find((x) => x.kind === "flight" && x.role === role)!;
      const i = m.targetIndex;
      expect(m.arriveS[i]).toBeLessThanOrEqual(tot - JOINT_RULES.leadMin * 60 + 2);
      expect(m.leaveS[i]).toBeGreaterThanOrEqual(tot + JOINT_RULES.stayMin * 60 - 2);
      expect(m.aim).toBeNull();
      const km = distanceM(m.waypoints[i]!, t.pos) / 1000;
      expect(km).toBeLessThan(role === "jam" ? 150 : 115);
      expect(km).toBeGreaterThan(role === "jam" ? 100 : 60);
    }
    // The decoys come out of the base's store and the country's stock.
    const u = w.deployment.units[plane.unit]!;
    const after = launch(w, { missions: p.missions, warnings: [], why: "" });
    expect(weaponStock(after, u, "mald")).toBe(weaponStock(w, u, "mald") - d.count);
    expect(after.stocks.USA!.mald).toBe(w.stocks.USA!.mald! - d.count);
  });

  it("loses fewer aircraft per sortie than the usual package and gets more weapons through", () => {
    const run = (style: "usual" | "joint") => {
      let aircraft = 0, lost = 0, sent = 0, arrived = 0, drawn = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const w0 = game(seed);
        const p = ok(planPackage(w0, "A", suggestPackage(w0, "A", sides, all, [bushehr(w0)], style), sides));
        const ids = new Set(p.missions.map((m) => m.id));
        const w = step(launch(w0, { missions: p.missions, warnings: [], why: "" }), 10 * H, sides);
        for (const m0 of p.missions) {
          const m = w.missions[m0.id]!;
          if (m.kind === "flight" && m.role) { aircraft += m0.count; lost += (m.downed?.length ?? 0) + (m.lost ? m.count : 0); }
          if (m.kind === "missile" && m.equipment === "mald") drawn += shotAt(m);
          else if (m.report && m.aim && (m.kind === "missile" || !m.aim.released)) { sent += m.aim.weapons; arrived += m.report.arrived; }
        }
        expect(Object.values(w.missions).every((m) => !m.firedBy || ids.has(m.firedBy) || !ids.has(m.id))).toBe(true);
      }
      return { aircraft, lost, sent, arrived, drawn };
    };
    const usual = run("usual"), joint = run("joint");
    expect(joint.lost / joint.aircraft).toBeLessThan(usual.lost / usual.aircraft);
    expect(joint.arrived / joint.sent).toBeGreaterThanOrEqual(usual.arrived / usual.sent);
    expect(joint.drawn).toBeGreaterThan(0);
    expect(usual.drawn).toBe(0);
  });

  it("a single flight given decoys as its weapon becomes a decoy flight", () => {
    const w = game();
    const pkg = singleAttack(bushehr(w), w.deployment.units["USA:f16-salem"]!, "mald", 2);
    expect(pkg.elements[0]!.role).toBe("decoy");
    const p = ok(planPackage(w, "A", pkg, sides));
    expect(p.missions.some((m) => m.kind === "missile" && m.equipment === "mald" && m.role === "decoy")).toBe(true);
  });

  it("is the same every time for the same seed", () => {
    const once = () => {
      const w0 = game(3);
      const p = ok(planPackage(w0, "A", suggestPackage(w0, "A", sides, all, [bushehr(w0)], "joint"), sides));
      const w = step(launch(w0, { missions: p.missions, warnings: [], why: "" }), 6 * H, sides);
      return JSON.stringify([w.missions, w.intel.A.log, w.intel.B.log]);
    };
    expect(once()).toBe(once());
  });
});

describe("the computer's joint attacks", () => {
  const BLUE = ["ARE", "BHR", "ISR", "JOR", "KWT", "OMN", "QAT", "SAU", "USA"];
  /** The coalition knows where Bushehr's air defence is, and has seen launches from the base: the base it wants most. */
  function seen(seed = 1): World {
    const w0: World = { ...createGame(seed, FORCES), ai: BLUE };
    const contacts: Record<string, Contact> = {};
    for (const g of enemyTargets(w0, "A", sides, 0).filter((x) => x.kind === "group" && x.cls === "air-defence" && !x.decoy && distanceM(x.pos, bushehrPos) < 60_000)) {
      contacts[g.id] = { id: g.id, kind: "group", country: g.country, name: g.name, equipment: g.equipment, count: g.count, lat: g.pos.lat, lon: g.pos.lon, errorKm: 0.2,
        firstS: 0, seenS: 0, by: "RQ-4B Global Hawk", byCountry: "USA", level: "identified", contents: null, goneS: null, cls: "air-defence", struck: null, destroyedS: null };
    }
    return { ...w0, intel: { ...w0.intel, A: { ...w0.intel.A, contacts } }, sources: { A: { "IRN:bushehr": 0 }, B: {} } };
  }
  const bushehrPos = { lat: 28.945, lon: 50.835 };
  const book = (iso: string, joint?: boolean) => {
    const p = PlaybookSchema.parse(FORCES_BY_ISO.get(iso)!.playbook);
    // Only air bases wanted, so the test is about Bushehr alone.
    return { ...p, wants: { air: 1.5 }, air: p.air && { ...p.air, joint: joint ?? p.air.joint } };
  };
  const ordered = (w0: World, w: World) => Object.values(w.missions).filter((m) => !w0.missions[m.id]);

  it("the United States sends one at a base behind air defence it knows of, and says so", () => {
    const w0 = seen();
    expect(knownSamsCovering(w0, "A", targetFromBase(w0, "A", "IRN:bushehr")!.pos).length).toBeGreaterThan(0);
    const w = airTick(w0, "USA", "A", book("USA"), sides, 0);
    const added = ordered(w0, w);
    for (const r of ["decoy", "jam", "hunt"]) expect(added.some((m) => m.role === r)).toBe(true);
    expect(added.some((m) => m.aim?.targetId === "base:IRN:bushehr" && !m.aim.released)).toBe(true);
    const note = w.intel.A.log.at(-1)!.text;
    expect(note).toMatch(/ordered by United States/);
    expect(note).toMatch(/a joint attack on Bushehr 6th Tactical Air Base: decoys first, jamming aircraft and Wild Weasels waiting/);
  });

  it("sends its usual strike where it knows of no air defence, and when its playbook has no joint attacks", () => {
    const blind: World = { ...seen(), intel: { ...seen().intel, A: { ...seen().intel.A, contacts: {} } } };
    for (const [w0, p] of [[blind, book("USA")], [seen(), book("USA", false)]] as const) {
      const added = ordered(w0, airTick(w0, "USA", "A", p, sides, 0));
      expect(added.some((m) => m.aim?.targetId === "base:IRN:bushehr")).toBe(true);
      expect(added.some((m) => m.role === "decoy" || m.role === "jam" || m.role === "hunt")).toBe(false);
    }
  });

  it("only the United States plays them, and its sheet says when", () => {
    expect(PlaybookSchema.parse(FORCES_BY_ISO.get("USA")!.playbook).air?.joint).toBe(true);
    for (const f of FORCES.filter((x) => x.id !== "USA")) expect(PlaybookSchema.parse(f.playbook).air?.joint ?? false).toBe(false);
    expect(playbookLines(FORCES_BY_ISO.get("USA")!.playbook, (x) => x).join(" ")).toMatch(/joint attacks: decoys go in first/);
  });
});
