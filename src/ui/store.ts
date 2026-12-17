import { create } from "zustand";
import {
  assign, COUNTRY_BY_ID, EMPTY_SETUP, FORCES, GULF_EXAMPLE, isControlled, sideOf, toggleControl,
  type Control, type Side, type WarSetup,
} from "../data";
import {
  createGame, orderBuildBase, weaponsFor, orderFlight, orderLaunch, orderSail, orderUnitMove, planFlight, planLaunch, requestPhoto, sensorOf, step,
  type Deployment, type Outcome, type Plan, type SideOf, type Task, type World,
} from "../sim";
import { EQUIPMENT_BY_ID } from "../data";
import type { LatLon } from "../shared";
import type { MapStyle } from "../render";

/** Interface state. Battle state will live in the simulation and arrive as belief (step 5). */
export type Tool = "select" | "measure" | "ring" | "move" | "sail" | "build" | "target" | "photo";

/** A satellite photo being asked for: which satellite fleet, and where. */
export interface PhotoDraft {
  unit: string;
  point: LatLon | null;
  resume: boolean;
}

/** A mission being planned in the panel: what flies or fires, and where, before it is launched. */
export interface Draft {
  unit: string;
  mode: "flight" | "launch";
  task: Task;
  weapon: string | null;
  count: number;
  loiterH: number;
  target: { lat: number; lon: number } | null;
  /** The plan for the current choices, or why it is not possible. */
  plan: Outcome<Plan> | null;
  /** Whether the clock was running before planning paused it. */
  resume: boolean;
}

/** Clock speeds: game seconds per real second. */
export const SPEEDS = [1, 10, 60, 600, 3600] as const;
/** What a click on a country does in the select tool. */
export type Brush = "inspect" | Side | "neutral";

interface UiState {
  leftOpen: boolean;
  rightOpen: boolean;
  setup: WarSetup;
  brush: Brush;
  tool: Tool;
  ringRadiusKm: number;
  measure: { a: LatLon; b?: LatLon | undefined } | null;
  rings: { center: LatLon; radiusM: number }[];
  hover: { point: LatLon | null; countryId: string | null };
  selectedId: string | null;
  mapStyle: MapStyle;
  /** Satellite imagery: loading, loaded with its credit line, or failed. */
  imagery: { state: "idle" | "loading" } | { state: "ready"; credit: string } | { state: "error"; message: string };
  /** Credit line for the street map while it is on screen. */
  streetsCredit: string | null;
  /** Close-up satellite photos: credit line while on screen, and whether the key works. */
  photos: { credit: string | null; status: "off" | "ok" | "bad-key" | "unreachable" };
  /** Increments to ask the globe to fly somewhere. */
  flyTo: { target: LatLon; altitude: number; n: number } | null;
  /** The simulation: deployment, missions, stocks, clock. The truth; panels show what the player's side may know. */
  world: World;
  /** Same as world.deployment, kept for the panels that only need bases and units. */
  deployment: Deployment;
  playing: boolean;
  /** Game seconds per real second. */
  speed: number;
  /** performance.now() when the world was last stepped, so the map can move smoothly between steps. */
  steppedAt: number;
  draft: Draft | null;
  selectedMissionId: string | null;
  opsOpen: boolean;
  /** Reconnaissance panel (step 6). */
  reconOpen: boolean;
  /** Contact picked in the reconnaissance panel or on the map. */
  selectedContactId: string | null;
  photoDraft: PhotoDraft | null;
  /** With both coalitions under your control: whose intelligence to show. */
  intelView: Side;
  /** Clouds drawn on the map. */
  showClouds: boolean;
  selectedBaseId: string | null;
  /** Unit waiting for a destination while the Move tool is on. */
  movingUnitId: string | null;
  /** Group at sea waiting for a destination while the Sail tool is on. */
  sailingBaseId: string | null;
  /** Country (ISO3) that the Build base tool builds for. */
  builder: string | null;
  /** Result of the last order: why it was refused, or how long it takes. */
  notice: { kind: "ok" | "refused" | "alert"; text: string; n: number } | null;
  /** Map id of the country whose capability sheet is open, or null. */
  sheetId: string | null;

  toggleLeft(): void;
  toggleRight(): void;
  clickEarth(point: LatLon, countryId: string | null): void;
  hoverEarth(point: LatLon | null, countryId: string | null): void;
  select(id: string | null): void;
  assignCountry(id: string, side: Side | "neutral"): void;
  toggleCountryControl(id: string): void;
  setControl(c: Control): void;
  renameCoalition(side: Side, name: string): void;
  loadExample(): void;
  clearSetup(): void;
  setBrush(b: Brush): void;
  setTool(t: Tool): void;
  setRingRadiusKm(km: number): void;
  removeRing(i: number): void;
  clearMarks(): void;
  flyToCountry(id: string): void;
  flyToPoint(lat: number, lon: number, altitude: number): void;
  openSheet(id: string | null): void;
  selectBase(id: string | null): void;
  startMove(unitId: string): void;
  moveUnitTo(unitId: string, baseId: string): void;
  startSail(baseId: string): void;
  startBuild(country: string | null): void;
  advanceTime(seconds: number): void;
  setPlaying(p: boolean): void;
  setSpeed(x: number): void;
  /** Called by the clock loop with real seconds passed. */
  tick(realS: number): void;
  startDraft(unit: string, mode: "flight" | "launch"): void;
  editDraft(p: Partial<Pick<Draft, "task" | "weapon" | "count" | "loiterH">>): void;
  editDraftTarget(t: { lat: number; lon: number }): void;
  launchDraft(): void;
  cancelDraft(): void;
  selectMission(id: string | null): void;
  toggleOps(): void;
  toggleRecon(): void;
  selectContact(id: string | null): void;
  startPhoto(unit: string): void;
  setPhotoPoint(p: LatLon): void;
  sendPhoto(): void;
  cancelPhoto(): void;
  setIntelView(s: Side): void;
  toggleClouds(): void;
  resetDeployment(): void;
  dismissNotice(): void;
  setMapStyle(s: MapStyle): void;
}

const START = createGame(1, FORCES);
let carry = 0;

export const useUi = create<UiState>()((set, get) => ({
  leftOpen: true,
  rightOpen: true,
  setup: EMPTY_SETUP,
  brush: "inspect",
  tool: "select",
  ringRadiusKm: 1000,
  measure: null,
  rings: [],
  hover: { point: null, countryId: null },
  selectedId: null,
  flyTo: null,
  sheetId: null,
  world: START,
  deployment: START.deployment,
  playing: false,
  speed: 60,
  steppedAt: 0,
  draft: null,
  selectedMissionId: null,
  opsOpen: true,
  reconOpen: false,
  selectedContactId: null,
  photoDraft: null,
  intelView: "A",
  showClouds: true,
  selectedBaseId: null,
  movingUnitId: null,
  sailingBaseId: null,
  builder: null,
  notice: null,
  mapStyle: "map",
  imagery: { state: "idle" },
  streetsCredit: null,
  photos: { credit: null, status: "off" },

  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),

  clickEarth: (point, countryId) => {
    const s = get();
    if (s.tool === "measure") {
      set({ measure: !s.measure || s.measure.b ? { a: point } : { a: s.measure.a, b: point } });
    } else if (s.tool === "ring") {
      set({ rings: [...s.rings, { center: point, radiusM: s.ringRadiusKm * 1000 }] });
    } else if (s.tool === "sail" && s.sailingBaseId) {
      apply(set, orderSail(s.world, s.sailingBaseId, point, sidesOf(s.setup)), { tool: "select", sailingBaseId: null });
    } else if (s.tool === "photo" && s.photoDraft) {
      get().setPhotoPoint(point);
    } else if (s.tool === "target" && s.draft) {
      set({ tool: "select" });
      get().editDraftTarget(point);
    } else if (s.tool === "build" && s.builder) {
      const before = new Set(Object.keys(s.deployment.bases));
      const r = orderBuildBase({ ...s.deployment, timeS: s.world.timeS }, s.builder, point, sidesOf(s.setup));
      const newId = r.ok ? Object.keys(r.value.bases).find((id) => !before.has(id)) ?? null : null;
      apply(set, r.ok ? { ok: true, why: r.why, value: { ...s.world, deployment: r.value } } : r, r.ok ? { tool: "select", selectedBaseId: newId } : {});
    } else if (s.tool === "move") {
      set({ notice: { kind: "refused", text: "Click a base marker to send the unit there, or press Esc to cancel.", n: Date.now() } });
    } else {
      set({ selectedId: countryId });
      if (countryId && s.brush !== "inspect") set({ setup: assign(s.setup, countryId, s.brush) });
    }
  },
  hoverEarth: (point, countryId) => set({ hover: { point, countryId } }),
  select: (id) => set({ selectedId: id }),
  assignCountry: (id, side) => set((s) => ({ setup: assign(s.setup, id, side) })),
  toggleCountryControl: (id) => set((s) => ({ setup: toggleControl(s.setup, id) })),
  setControl: (control) => set((s) => ({ setup: { ...s.setup, control } })),
  renameCoalition: (side, name) => set((s) => ({ setup: { ...s.setup, [side]: { ...s.setup[side], name } } })),
  loadExample: () =>
    set({ setup: GULF_EXAMPLE, selectedId: null, flyTo: { target: { lat: 27, lon: 46 }, altitude: 1.15, n: Date.now() } }),
  clearSetup: () => set({ setup: EMPTY_SETUP, selectedId: null }),
  setBrush: (brush) => set({ brush, tool: "select" }),
  setTool: (tool) => set(tool === "select" || tool === "measure" || tool === "ring" ? { tool, movingUnitId: null, sailingBaseId: null } : { tool }),
  setRingRadiusKm: (km) => set({ ringRadiusKm: km }),
  removeRing: (i) => set((s) => ({ rings: s.rings.filter((_, j) => j !== i) })),
  clearMarks: () => set({ measure: null, rings: [] }),
  setMapStyle: (mapStyle) =>
    set((s) => ({ mapStyle, imagery: mapStyle === "satellite" && s.imagery.state === "idle" ? { state: "loading" } : s.imagery })),
  flyToPoint: (lat, lon, altitude) => set({ sheetId: null, flyTo: { target: { lat, lon }, altitude, n: Date.now() } }),
  openSheet: (sheetId) => set({ sheetId }),
  selectBase: (id) => {
    const s = get();
    if (id?.startsWith("contact:")) {
      const c = id.slice(8);
      const side = intelSideOf(s);
      const ct = s.world.intel[side].contacts[c];
      if (s.tool === "target" && s.draft && ct) { set({ tool: "select" }); get().editDraftTarget({ lat: ct.lat, lon: ct.lon }); return; }
      if (s.tool === "photo" && s.photoDraft && ct) { get().setPhotoPoint({ lat: ct.lat, lon: ct.lon }); return; }
      set({ selectedContactId: c, reconOpen: true, rightOpen: true });
      return;
    }
    if (id && s.tool === "photo" && s.photoDraft) {
      const b = s.deployment.bases[id];
      if (b) get().setPhotoPoint({ lat: b.lat, lon: b.lon });
      return;
    }
    if (id && s.tool === "target" && s.draft) {
      const b = s.deployment.bases[id];
      if (b) { set({ tool: "select" }); get().editDraftTarget({ lat: b.lat, lon: b.lon }); }
      return;
    }
    if (id && s.tool === "move" && s.movingUnitId) return get().moveUnitTo(s.movingUnitId, id);
    set({ selectedBaseId: id });
  },
  startMove: (unitId) => {
    const s = get();
    const u = s.deployment.units[unitId];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    set({ tool: "move", movingUnitId: unitId, notice: { kind: "ok", text: `Click the base to send ${u.name} to. Esc cancels.`, n: Date.now() } });
  },
  moveUnitTo: (unitId, baseId) => {
    const s = get();
    const u = s.deployment.units[unitId];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    apply(set, orderUnitMove(s.world, unitId, baseId, sidesOf(s.setup)), { tool: "select", movingUnitId: null }, `${u.name} to ${s.deployment.bases[baseId]?.name}: `);
  },
  startSail: (baseId) => {
    const b = get().deployment.bases[baseId];
    if (!b) return;
    set({ tool: "sail", sailingBaseId: baseId, notice: { kind: "ok", text: `Click a point at sea to sail ${b.name} there. Esc cancels.`, n: Date.now() } });
  },
  startBuild: (country) =>
    set(country
      ? { tool: "build", builder: country, notice: { kind: "ok", text: "Click on land in your own or an allied country to build a forward air base there. Esc cancels.", n: Date.now() } }
      : { tool: "select", builder: null }),
  advanceTime: (seconds) => set((s) => { const next = step(s.world, seconds, sidesOf(s.setup)); return { ...withWorld(next), ...lossNotice(s, next) }; }),
  resetDeployment: () => set({ ...withWorld(createGame(1, FORCES)), selectedBaseId: null, notice: null, draft: null, selectedMissionId: null, playing: false }),
  setPlaying: (playing) => set({ playing, steppedAt: performance.now() }),
  setSpeed: (speed) => set({ speed, steppedAt: performance.now() }),
  tick: (realS) => {
    const s = get();
    if (!s.playing) return;
    carry += realS * s.speed;
    const whole = Math.floor(carry);
    if (whole < 1) return;
    carry -= whole;
    const next = step(s.world, whole, sidesOf(s.setup));
    set({ ...withWorld(next), steppedAt: performance.now(), ...lossNotice(s, next) });
  },
  startDraft: (unit, mode) => {
    const s = get();
    const u = s.deployment.units[unit];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    // Planning pauses the clock; it starts again when the mission is launched or cancelled.
    const resume = s.draft ? s.draft.resume : s.playing;
    const weapons = mode === "launch" ? weaponsFor(s.world, unit) : [];
    // Reconnaissance aircraft and drones default to a single aircraft watching a point.
    const scout = mode === "flight" && !!sensorOf(EQUIPMENT_BY_ID.get(u.equipment));
    set({
      playing: false, tool: "target", photoDraft: null,
      draft: { unit, mode, task: scout ? "recon" : "strike", weapon: weapons[0]?.id ?? null, count: scout ? 1 : Math.min(4, Math.max(1, u.count)), loiterH: scout ? 4 : 2, target: null, plan: null, resume },
      notice: { kind: "ok", text: "Planning: the clock is paused. Click the target on the map.", n: Date.now() },
    });
  },
  editDraft: (p) => {
    const d = get().draft;
    if (!d) return;
    set({ draft: replan({ ...d, ...p }) });
  },
  editDraftTarget: (target) => {
    const d = get().draft;
    if (!d) return;
    set({ draft: replan({ ...d, target }) });
  },
  launchDraft: () => {
    const s = get();
    const d = s.draft;
    if (!d || !d.target) return;
    const r = d.mode === "flight"
      ? orderFlight(s.world, { unit: d.unit, count: d.count, task: d.task, target: d.target, loiterH: d.loiterH }, sidesOf(s.setup))
      : orderLaunch(s.world, { unit: d.unit, weapon: d.weapon ?? "", count: d.count, target: d.target }, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    const newest = Object.keys(r.value.missions).find((id) => !s.world.missions[id]) ?? null;
    set({ ...withWorld(r.value), draft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), selectedMissionId: newest, opsOpen: true,
      notice: { kind: "ok", text: `Launched. ${r.why}`, n: Date.now() } });
  },
  cancelDraft: () => {
    const d = get().draft;
    set({ draft: null, tool: "select", playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  selectMission: (selectedMissionId) => set({ selectedMissionId }),
  toggleOps: () => set((s) => ({ opsOpen: !s.opsOpen })),
  toggleRecon: () => set((s) => ({ reconOpen: !s.reconOpen, rightOpen: true })),
  selectContact: (selectedContactId) => set({ selectedContactId }),
  setIntelView: (intelView) => set({ intelView, selectedContactId: null }),
  toggleClouds: () => set((s) => ({ showClouds: !s.showClouds })),
  startPhoto: (unit) => {
    const s = get();
    const u = s.deployment.units[unit];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    const resume = s.photoDraft ? s.photoDraft.resume : s.draft ? s.draft.resume : s.playing;
    set({ playing: false, draft: null, tool: "photo", photoDraft: { unit, point: null, resume }, reconOpen: true, rightOpen: true,
      notice: { kind: "ok", text: "Click the point to photograph. The clock stays paused while you choose.", n: Date.now() } });
  },
  setPhotoPoint: (point) => set((s) => (s.photoDraft ? { photoDraft: { ...s.photoDraft, point } } : {})),
  sendPhoto: () => {
    const s = get();
    const d = s.photoDraft;
    if (!d?.point) return;
    const r = requestPhoto(s.world, d.unit, d.point, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    set({ ...withWorld(r.value), photoDraft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), notice: { kind: "ok", text: `Photo requested. ${r.why}`, n: Date.now() } });
  },
  cancelPhoto: () => {
    const d = get().photoDraft;
    set({ photoDraft: null, tool: "select", playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  dismissNotice: () => set({ notice: null }),
  flyToCountry: (id) => {
    const c = COUNTRY_BY_ID.get(id);
    if (!c) return;
    const [w, s, e, n] = c.bbox;
    const span = Math.max(e - w, n - s);
    set({ flyTo: { target: { lat: c.labelAt[1], lon: c.labelAt[0] }, altitude: Math.min(1.5, Math.max(0.03, span / 45)), n: Date.now() } });
  },
}));

/** Which coalition a country is in, for the simulation. */
export const sidesOf = (setup: WarSetup): SideOf => (id) => sideOf(setup, id);


/** The side whose intelligence the screen shows: the one you control (or the one you picked, if you control both). */
export function intelSideOf(s: Pick<UiState, "setup" | "intelView">): Side {
  const c = s.setup.control;
  if (c.mode === "A" || c.mode === "B") return c.mode;
  if (c.mode === "both") return s.intelView;
  for (const id of c.countries) { const side = sideOf(s.setup, id); if (side) return side; }
  return s.intelView;
}

/** A notice when one of your reconnaissance flights was shot down during the step. */
function lossNotice(s: UiState, next: World): Partial<UiState> {
  const side = intelSideOf(s);
  for (const m of Object.values(next.missions)) {
    if (m.side === side && m.lost && !s.world.missions[m.id]?.lost) {
      return { notice: { kind: "alert", text: `${m.name} was shot down. ${m.lost.why}`, n: Date.now() } };
    }
  }
  return {};
}

function withWorld(world: World): Pick<UiState, "world" | "deployment"> {
  return { world, deployment: world.deployment };
}

/** Works out the plan for a draft's current choices, without launching it. */
function replan(d: Draft): Draft {
  if (!d.target) return { ...d, plan: null };
  const s = useUi.getState();
  const plan = d.mode === "flight"
    ? planFlight(s.world, { unit: d.unit, count: d.count, task: d.task, target: d.target, loiterH: d.loiterH }, sidesOf(s.setup))
    : planLaunch(s.world, { unit: d.unit, weapon: d.weapon ?? "", count: d.count, target: d.target }, sidesOf(s.setup));
  return { ...d, plan };
}

/** Applies an order's result: the new world and a notice saying how long it takes, or why it was refused. */
function apply(
  set: (p: Partial<UiState>) => void,
  r: Outcome<World>,
  onOk: Partial<UiState>,
  prefix = "",
) {
  if (r.ok) set({ ...onOk, ...withWorld(r.value), notice: { kind: "ok", text: prefix + r.why, n: Date.now() } });
  // A refused move or sail order ends the tool, so the next click on the map does something ordinary.
  else set({ notice: { kind: "refused", text: r.reason, n: Date.now() }, ...(onOk.tool === "select" && !("selectedBaseId" in onOk) ? { tool: "select", movingUnitId: null, sailingBaseId: null } : {}) });
}
