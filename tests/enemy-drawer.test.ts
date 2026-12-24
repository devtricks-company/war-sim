import { beforeEach, describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import { airPicture, createGame, enemyTargets, launch, missionAt, planLaunch, step, type Contact, type SideOf, type World } from "../src/sim";
import { equipmentIcon, flightIcon } from "../src/render";
import { seenLeadShip } from "../src/ui/deployView";
import { contactMarkers, enemyTrackDots, knownType } from "../src/ui/intelView";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const KHORDAD = "grp:IRN:khordad#5";

function contact(extra: Partial<Contact> = {}): Contact {
  return {
    id: KHORDAD, kind: "group", country: "IRN", name: "3rd Khordad battery (1)", equipment: "khordad-3", count: 1, lat: 30, lon: 52, errorKm: 0.2,
    firstS: 0, seenS: 0, by: "test", level: "identified", contents: null, goneS: null, cls: "air-defence", struck: null, destroyedS: null, ...extra,
  };
}
function withContact(c: Contact): World {
  const w = createGame(1, FORCES);
  return { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { [c.id]: c } } } };
}
const show = (w: World) => useUi.setState({ world: w, deployment: w.deployment, setup: GULF_EXAMPLE, war: null, tool: "select" });
const markerOf = () => contactMarkers(useUi.getState()).find((m) => m.id === `contact:${KHORDAD}`)!;

beforeEach(() => {
  useUi.getState().closeSpec();
  useUi.setState({ reconOpen: false, selectedContactId: null, selectedBaseId: null, strike: null, draft: null, photoDraft: null });
});

describe("clicking enemy equipment on the map", () => {
  it("draws an identified group as its own silhouette and opens the drawer on it, without opening Find targets", () => {
    show(withContact(contact()));
    expect(markerOf().svg).toBe(equipmentIcon("khordad-3"));
    useUi.getState().selectBase(`contact:${KHORDAD}`);
    const s = useUi.getState();
    expect(s.specContact).toBe(KHORDAD);
    expect(s.reconOpen).toBe(false);
    expect(markerOf().leadSelected).toBe(true); // drawn yellow while the drawer shows it
    s.closeSpec();
    expect(useUi.getState().specContact).toBeNull();
    expect(markerOf().leadSelected).toBe(false);
    expect(markerOf().cls).not.toMatch(/\bselected\b/);
  });

  it("does not give away the type of a suspected group, even when a trace of it was identified before", () => {
    const c = contact({ level: "suspected", name: "Possible air defence site" });
    show(withContact(c));
    expect(knownType(c)).toBeNull();
    expect(markerOf().svg).toBeUndefined();
    expect(markerOf().icon).toBe("?");
    useUi.getState().selectBase(`contact:${KHORDAD}`);
    expect(useUi.getState().specContact).toBe(KHORDAD);
    expect(useUi.getState().specId).toBeNull();
  });

  it("shows one thing at a time: other equipment replaces the enemy group in the drawer", () => {
    show(withContact(contact()));
    useUi.getState().openContact(KHORDAD);
    useUi.getState().openSpec("f-22");
    expect(useUi.getState()).toMatchObject({ specId: "f-22", specContact: null, selectedContactId: null });
    useUi.getState().openContact(KHORDAD);
    expect(useUi.getState()).toMatchObject({ specId: null, specUnit: null, specMission: null, specContact: KHORDAD });
  });

  it("still picks the group as a target while a strike is being planned", () => {
    show(withContact(contact()));
    useUi.getState().openStrike();
    useUi.getState().selectBase(`contact:${KHORDAD}`);
    expect(useUi.getState().specContact).toBeNull();
    expect(useUi.getState().strike?.pkg.targets.map((t) => t.id)).toEqual([KHORDAD]);
    useUi.getState().cancelStrike();
  });

  it("opens the unit itself in the truth replay", () => {
    const w = createGame(1, FORCES);
    show(w);
    const g = enemyTargets(w, "A", sides, 0).find((x) => x.kind === "group")!;
    useUi.getState().selectBase(`truth:${g.id}`);
    expect(useUi.getState()).toMatchObject({ specId: g.equipment, specUnit: g.unitId });
  });
});

describe("enemy missiles and aircraft on your radars", () => {
  it("are drawn as their own silhouette, one per missile, pointing along their course, and can be clicked", () => {
    let w = createGame(1, FORCES);
    const u = Object.values(w.deployment.units).find((x) => x.country === "IRN" && x.equipment === "emad")!;
    w = launch(w, ok(planLaunch(w, { unit: u.id, weapon: "emad", count: 6, target: { lat: 25.12, lon: 51.31 } }, sides)));
    const m = Object.values(w.missions)[0]!;
    w = step(w, Math.round((m.leaveS[0]! + m.arriveS[m.targetIndex]!) / 2), sides);
    const track = airPicture(w, "A", sides, w.timeS).find((a) => a.id === m.id)!;
    expect(track).toMatchObject({ equipment: "emad", count: 6 });
    expect(track.next).toEqual(missionAt(m, w.timeS + 120).position);
    show(w);
    const dot = () => enemyTrackDots(useUi.getState(), w.timeS).find((d) => d.id === m.id)!;
    expect(dot()).toMatchObject({ side: "B", count: 6, svg: flightIcon("emad"), selected: false });
    useUi.getState().openSpec("emad", undefined, m.id);
    expect(dot()).toMatchObject({ selected: true, label: `Enemy: 6 × ${EQUIPMENT_BY_ID.get("emad")!.name}` });
  });
});

describe("an enemy group at sea", () => {
  it("is known by its main ship once looked at: the carrier first", () => {
    const seen = (contents: Contact["contents"]) => contact({ id: "base:x", kind: "base", cls: null, equipment: null, contents });
    expect(seenLeadShip(undefined)).toBeNull();
    expect(seenLeadShip(seen(null))).toBeNull();
    const ship = [...EQUIPMENT_BY_ID.values()].filter((e) => e.kind === "ship");
    const carrier = ship.find((e) => e.kind === "ship" && !!e.aircraft)!, escort = ship.find((e) => e.kind === "ship" && !e.aircraft)!;
    expect(seenLeadShip(seen([{ name: "a", equipment: escort.id, count: 1 }, { name: "b", equipment: carrier.id, count: 1 }]))).toBe(carrier.id);
  });
});
