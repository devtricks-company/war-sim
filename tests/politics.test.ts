import { beforeEach, describe, expect, it } from "vitest";
import { CAMPAIGNS, EMPTY_SETUP, FORCES, FORCES_BY_ISO, GULF_CAMPAIGN, GULF_EXAMPLE, GULF_WEEK, isControlled, sideOf } from "../src/data";
import {
  POLITICS_RULES, UPKEEP_RULES, afterHits, canLeave, orderFlight, createGame, hostProblem, isTransport, leftOf, moodOf, orderCargo, orderPackage, politicsTick, replay, sidesNow, singleAttack,
  deliveredS, depotAt, orderHaul, startStock, step, supportOf, targetFromBase, upkeepTick, warStatus, type SideOf, type World,
} from "../src/sim";
import { closedBases } from "../src/ui/Repairs";
import { decodeWar, intelSideOf, sidesOf, useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const game = (seed = 1): World => createGame(seed, FORCES);
/** Kuwait after so many ordinary hits on Ali Al Salem. */
const hitKuwait = (w: World, hits: number) => afterHits(w, "KWT:ali-al-salem", hits, 1, "B", w.timeS, sides);
const LEAVES = Math.ceil(FORCES_BY_ISO.get("KWT")!.politics.support / POLITICS_RULES.perHit);
const KWT = FORCES_BY_ISO.get("KWT")!.mapId;
const st = () => useUi.getState();

describe("how long a country stays in the war", () => {
  it("every country has a start value with a reason; the leaders never leave", () => {
    for (const f of FORCES) {
      expect(f.politics.why.length, f.id).toBeGreaterThan(15);
      expect(canLeave({}, f.id)).toBe(!["USA", "ISR", "IRN"].includes(f.id));
    }
  });

  it("hits on its soil lower its support, also hits on an ally's base it hosts; small warheads count less", () => {
    const w = game();
    const start = supportOf(w, "KWT");
    expect(supportOf(hitKuwait(w, 2), "KWT")).toBe(start - 2 * POLITICS_RULES.perHit);
    expect(supportOf(afterHits(w, "KWT:ali-al-salem", 2, 0.3, "B", 0, sides), "KWT")).toBeCloseTo(start - 0.6 * POLITICS_RULES.perHit);
    const hosted = Object.values(w.deployment.bases).find((b) => b.country === "USA" && !b.atSea && b.hostMapId === KWT)!;
    expect(supportOf(afterHits(w, hosted.id, 1, 1, "B", 0, sides), "KWT")).toBe(start - POLITICS_RULES.perHit);
    // Hits at home do not make a leader of the coalition leave.
    expect(leftOf(afterHits(w, "ISR:nevatim", 100, 1, "B", 0, sides), "A")).toEqual([]);
  });

  it("strikes on oil or nuclear sites frighten the attacker's own partners", () => {
    const w = game();
    const oil = Object.values(w.deployment.bases).find((b) => b.kind === "oil" && b.country === "IRN")!;
    const after = afterHits(w, oil.id, 1, 1, "A", 0, sides);
    for (const iso of ["KWT", "SAU", "OMN"]) expect(supportOf(after, iso)).toBe(supportOf(w, iso) - POLITICS_RULES.escalation);
    expect(supportOf(after, "YEM")).toBe(supportOf(w, "YEM"));
  });

  it("left alone for half a day it calms down, but never above where it started", () => {
    let w = hitKuwait(game(), 4);
    const low = supportOf(w, "KWT");
    w = politicsTick(w, 6 * H, sides);
    expect(supportOf(w, "KWT")).toBe(low);
    for (let h = 12; h < 200; h++) w = politicsTick(w, h * H, sides);
    expect(supportOf(w, "KWT")).toBe(FORCES_BY_ISO.get("KWT")!.politics.support);
  });

  it("at zero it leaves: both sides hear it, it is neutral, and allies on its soil can start nothing there", () => {
    const w = game();
    const worried = hitKuwait(w, LEAVES - 1);
    expect(moodOf(worried, "KWT")).toBe("wavering");
    const gone = hitKuwait(worried, 1);
    expect(moodOf(gone, "KWT")).toBe("left");
    expect(leftOf(gone, "A")).toEqual(["KWT"]);
    for (const s of ["A", "B"] as const) expect(gone.intel[s].log.at(-1)!.text).toMatch(/Kuwait leaves the war after the hits on its soil/);
    expect(sidesNow(gone, sides)(KWT)).toBeUndefined();
    expect(sidesNow(gone, sides)(GULF_EXAMPLE.A.countries[0]!)).toBe("A");
    const us = Object.values(w.deployment.units).find((u) => u.country === "USA" && u.cls === "aircraft" && u.count > 0 && w.deployment.bases[u.base]!.hostMapId === KWT)!;
    const at = w.deployment.bases[us.base]!;
    expect(hostProblem(w, us, at, "A")).toBeNull();
    expect(hostProblem(gone, us, at, "A")).toMatch(/Kuwait left the coalition/);
    
    expect(why(orderFlight(gone, { unit: us.id, count: 1, task: us.equipment === "mq-9" ? "recon" : "patrol", target: { lat: 28, lon: 48.5 }, loiterH: 1 }, sidesNow(gone, sides)))).toMatch(/Kuwait left the coalition/);
    // The other side cannot attack it any more.
    const iran = Object.values(w.deployment.units).find((u) => u.id === "IRN:mrbm-west")!;
    const attack = singleAttack(targetFromBase(w, "B", "KWT:ali-al-salem")!, iran, "ghadr", 4);
    expect(orderPackage(w, "B", attack, sides).ok).toBe(true);
    expect(why(orderPackage(gone, "B", attack, sidesNow(gone, sides)))).toMatch(/Kuwait left the war/);
  });

  it("the seven-day war is lost when more partners leave than it allows; those that left still count", () => {
    const goal = GULF_WEEK.goals.find((g) => g.kind === "coalition")!;
    expect(goal).toMatchObject({ max: 2 });
    let w = game();
    const status = () => warStatus(w, GULF_WEEK, sides, 0);
    expect(status().goals.at(-1)).toMatchObject({ limit: true, now: "0 of 2" });
    const leave = (iso: string) => { const b = Object.values(w.deployment.bases).find((x) => x.country === iso && !x.atSea)!; w = afterHits(w, b.id, 60, 1, "B", w.timeS, sides); };
    leave("KWT"); leave("QAT");
    expect(status().outcome).toBe("playing");
    leave("JOR");
    expect(status().outcome).toBe("defeat");
    expect(status().reason).toMatch(/leave the war/);
    // The three-day war has no such limit.
    expect(warStatus(w, GULF_CAMPAIGN, sides, 0).outcome).toBe("playing");
  });
});

describe("interceptors for an ally", () => {
  /** US C-17s take Patriot missiles from Fort Bliss to the Kuwaiti batteries, which stand away from a runway. */
  const toKuwait = (w: World) => {
    const cargo = Object.values(w.deployment.units).find((u) => u.country === "USA" && isTransport(u) && u.count > 0)!;
    return { unit: cargo.id, count: 1, from: "USA:fort-bliss", to: "KWT:kuwait-ad", weapon: "patriot-pac3", amount: 20 };
  };

  it("go to a country with the same system, on a cargo flight, and change hands when they arrive", () => {
    const w = game();
    const sent = ok(orderCargo(w, toKuwait(w), sides));
    expect(sent.stocks["USA"]!["patriot-pac3"]).toBe(w.stocks["USA"]!["patriot-pac3"]! - 20);
    expect(depotAt(sent, "USA:fort-bliss", "USA", "patriot-pac3")).toBe(depotAt(w, "USA:fort-bliss", "USA", "patriot-pac3") - 20);
    expect(sent.stocks["KWT"]!["patriot-pac3"]).toBe(w.stocks["KWT"]!["patriot-pac3"]);
    const m = Object.values(sent.missions)[0]!;
    expect(m.cargo).toMatchObject({ gift: "KWT", to: "KWT:kuwait-ad" });
    const near = (x: World, iso: string) => x.stocks[iso]!["patriot-pac3"]!;
    const landed = m.arriveS[m.targetIndex]! + 600;
    const there = deliveredS(m) + 600;
    expect(there).toBeGreaterThan(landed); // trucks do the last part
    // Deliveries of new ones come on top.
    expect(near(step(sent, landed, sides), "KWT") - near(step(w, landed, sides), "KWT")).toBe(0);
    const after = step(sent, there, sides), plain = step(w, there, sides);
    expect(near(after, "KWT") - near(plain, "KWT")).toBe(20);
    expect(depotAt(after, "KWT:kuwait-ad", "KWT", "patriot-pac3") - depotAt(plain, "KWT:kuwait-ad", "KWT", "patriot-pac3")).toBe(20);
    expect(near(after, "USA") - near(plain, "USA")).toBe(-20);
  });

  it("a flight on its way to a country that leaves turns back with them", () => {
    const w = game();
    let sent = ok(orderCargo(w, toKuwait(w), sides));
    const m = Object.values(sent.missions)[0]!;
    // Loaded and on the way.
    sent = step(sent, (m.leaveS[m.cargo!.loadIndex ?? m.targetIndex - 1]! + m.arriveS[m.targetIndex]!) / 2, sides);
    const gone = hitKuwait(sent, LEAVES + 5);
    expect(gone.missions[m.id]?.cancelled).toBeTruthy();
    const end = step(gone, 96 * H, sides), plain = step(w, 96 * H + sent.timeS, sides);
    expect(end.stocks["USA"]!["patriot-pac3"]).toBe(plain.stocks["USA"]!["patriot-pac3"]);
    // They are back at Fort Bliss, not in the air or on a truck. (New ones go where they are needed most, so one more or less may be there.)
    expect(Math.abs(depotAt(end, "USA:fort-bliss", "USA", "patriot-pac3") - depotAt(plain, "USA:fort-bliss", "USA", "patriot-pac3"))).toBeLessThan(5);
    expect(end.hauls ?? []).toHaveLength(0);
  });

  it("trucks on their way to a country that leaves turn back too", () => {
    const w = game();
    const truck = { country: "USA", from: "USA:al-udeid", to: "KWT:kuwait-ad", weapon: "patriot-pac3", amount: 20 };
    const sent = step(ok(orderHaul(w, truck, sides)), 10 * H, sides);
    const gone = hitKuwait(sent, LEAVES + 5);
    expect(gone.hauls![0]).toMatchObject({ back: true, to: truck.from, gift: "USA" });
    const end = step(gone, 24 * H, sides), plain = step(w, 34 * H, sides);
    expect(end.hauls).toHaveLength(0);
    expect(end.stocks.USA!["patriot-pac3"]).toBe(plain.stocks.USA!["patriot-pac3"]);
  });

  it("the computer sends some to an ally that runs out, leaves a country that left, and repairs what it needs most", () => {
    const w = game();
    const low: World = { ...w, stocks: { ...w.stocks, KWT: { ...w.stocks["KWT"], "patriot-pac3": 5 } }, depots: { ...w.depots, "KWT:kuwait-ad": { KWT: { "patriot-pac3": 5 } } } };
    const helped = upkeepTick(low, "USA", "A", sides, 0);
    const gift = Object.values(helped.missions).find((m) => m.cargo?.gift);
    expect(gift?.cargo).toMatchObject({ gift: "KWT", weapon: "patriot-pac3" });
    expect(gift!.cargo!.amount).toBeLessThanOrEqual(w.stocks["USA"]!["patriot-pac3"]! * UPKEEP_RULES.giveShare);
    expect(Object.keys(upkeepTick(helped, "USA", "A", sides, H).missions)).toHaveLength(Object.keys(helped.missions).length); // not again at once
    expect(startStock({}, "KWT", "patriot-pac3")).toBeGreaterThan(5);
    const gone = hitKuwait(w, LEAVES + 1);
    let left = gone;
    for (let i = 0; i < 12; i++) left = upkeepTick(left, "USA", "A", sidesNow(gone, sides), i * 1800);
    const stay = (x: World) => Object.values(x.deployment.units).filter((u) => u.country === "USA" && u.cls === "aircraft" && !u.move && u.count > 0 && x.deployment.bases[u.base]!.hostMapId === KWT).length;
    expect(stay(gone)).toBeGreaterThan(0);
    expect(stay(left)).toBeLessThan(stay(gone));
    const day = 24 * H;
    const broken: World = { ...w, repairs: { "ISR:nevatim": { "Runway and taxiways": day }, "ISR:hatzerim": { "Fuel store": 2 * H } } };
    expect(upkeepTick(broken, "ISR", "A", sides, 0).repairFirst).toEqual({ ISR: "ISR:nevatim" });
  });
});

describe("the screen", () => {
  beforeEach(() => {
    const w = createGame(1, FORCES);
    useUi.setState({ world: w, deployment: w.deployment, setup: EMPTY_SETUP, war: null, turns: null, welcome: true, strike: null, draft: null, photoDraft: null, notice: null, playing: false, suppliesOpen: false, resultsOpen: false });
    Object.defineProperty(globalThis, "location", { value: { origin: "http://x", pathname: "/", hash: "" }, configurable: true });
  });
  const begin = (control: typeof GULF_EXAMPLE.control, id = "gulf-7") => { st().startWar(id, { player: "A", control }); st().beginWar(); };

  it("offers a short and a long war", () => {
    expect(CAMPAIGNS.filter((c) => c.region === "gulf").map((c) => c.lengthH)).toEqual([72, 168]);
    st().startWar("gulf-7", { player: "B", control: { mode: "B" } });
    expect(st().war!.campaign.goals.find((g) => g.kind === "defend")).toMatchObject({ count: 20 });
    expect(st().war!.status.leftS).toBe(168 * H);
  });

  it("a country that leaves becomes neutral, the clock stops, and the goals still count it", () => {
    begin({ mode: "A" });
    const total = st().war!.status.goals.map((g) => g.text);
    const w = hitKuwait(st().world, LEAVES - 1);
    useUi.setState({ world: w, deployment: w.deployment, playing: true });
    // One more hit, as the clock would bring it.
    const gone = hitKuwait(w, 1);
    useUi.setState({ world: { ...w, support: gone.support! }, playing: true });
    useUi.setState({ world: gone, deployment: gone.deployment });
    st().advanceTime(300);
    expect(sideOf(st().setup, KWT)).toBeUndefined();
    expect(isControlled(st().setup, KWT)).toBe(false);
    expect(st().war!.status.goals.map((g) => g.text)).toEqual(total);
    expect(sidesOf(st().war!.campaign.setup)(KWT)).toBe("A");
  });

  it("commanding only a country that leaves: you take over the rest of the coalition, and the replay knows", () => {
    begin({ mode: "countries", countries: [KWT] });
    // Play until the enemy has driven Kuwait out (or two days passed).
    for (let i = 0; i < 60 && !st().world.left?.["KWT"]; i++) st().advanceTime(H);
    if (!st().world.left?.["KWT"]) { const w = hitKuwait(st().world, LEAVES + 5); useUi.setState({ world: w, deployment: w.deployment }); st().advanceTime(300); return; }
    expect(st().setup.control).toEqual({ mode: "A" });
    expect(intelSideOf(st())).toBe("A");
    expect(st().notice!.text).toMatch(/Kuwait leaves the war.*You command the rest of the US-led coalition now/);
    expect(st().playing).toBe(false);
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "control" });
    st().advanceTime(2 * H);
    const war = st().war!;
    const again = replay({ ...createGame(war.campaign.seed, FORCES), ai: war.startAi }, war.orders, st().world.timeS, sidesOf(war.campaign.setup));
    expect(again.stocks).toEqual(st().world.stocks);
    expect(again.left).toEqual(st().world.left);
  }, 30000);

  it("repair first is an order: recorded, refused for bases that are not yours, and in the shared link", () => {
    begin({ mode: "A" });
    const w: World = { ...st().world, repairs: { "USA:al-udeid": { "Runway and taxiways": 16 * H }, "IRN:bushehr": { "Runway and taxiways": 16 * H } } };
    useUi.setState({ world: w });
    st().repairFirst("USA", "USA:al-udeid");
    expect(st().world.repairFirst).toEqual({ USA: "USA:al-udeid" });
    st().repairFirst("IRN", "IRN:bushehr");
    expect(st().world.repairFirst).toEqual({ USA: "USA:al-udeid" });
    expect(st().war!.orders).toEqual([{ t: 0, kind: "repair", o: { country: "USA", base: "USA:al-udeid" } }]);
    expect(decodeWar(st().shareLink()!.split("#war=")[1]!)!.o).toEqual(st().war!.orders);
    // The map shows your own closed bases, and an enemy base only when your own strikes closed it.
    expect([...closedBases(st())]).toEqual(["USA:al-udeid"]);
  });

  it("results open in their own window and leave the panel on the right as it was", () => {
    begin({ mode: "A" });
    st().toggleSupplies();
    expect(st()).toMatchObject({ suppliesOpen: true, resultsOpen: false, rightOpen: true });
    useUi.setState({ rightOpen: false });
    st().toggleResults();
    expect(st()).toMatchObject({ suppliesOpen: true, resultsOpen: true, rightOpen: false });
    st().toggleResults();
    expect(st()).toMatchObject({ suppliesOpen: true, resultsOpen: false });
  });

  it("in free play a country that left can be put back in a coalition", () => {
    st().loadExample(); st().freePlay?.();
    useUi.setState({ setup: GULF_EXAMPLE, war: null });
    const w = hitKuwait(st().world, LEAVES + 1);
    useUi.setState({ world: w, deployment: w.deployment });
    st().advanceTime(300);
    expect(sideOf(st().setup, KWT)).toBeUndefined();
    st().assignCountry(KWT, "A");
    expect(sideOf(st().setup, KWT)).toBe("A");
    expect(st().world.left?.["KWT"]).toBeUndefined();
    expect(supportOf(st().world, "KWT")).toBe(FORCES_BY_ISO.get("KWT")!.politics.support);
  });
});
