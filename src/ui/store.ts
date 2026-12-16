import { create } from "zustand";
import {
  assign, COUNTRY_BY_ID, EMPTY_SETUP, FORCES, GULF_EXAMPLE, isControlled, sideOf, toggleControl,
  type Control, type Side, type WarSetup,
} from "../data";
import {
  advance, initialDeployment, orderBuildBase, orderGroupMove, orderMove,
  type Deployment, type Outcome, type SideOf,
} from "../sim";
import type { LatLon } from "../shared";
import type { MapStyle } from "../render";

/** Interface state. Battle state will live in the simulation and arrive as belief (step 5). */
export type Tool = "select" | "measure" | "ring" | "move" | "sail" | "build";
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
  /** Where every unit is (the truth). Panels show only what the player's side may know. */
  deployment: Deployment;
  selectedBaseId: string | null;
  /** Unit waiting for a destination while the Move tool is on. */
  movingUnitId: string | null;
  /** Group at sea waiting for a destination while the Sail tool is on. */
  sailingBaseId: string | null;
  /** Country (ISO3) that the Build base tool builds for. */
  builder: string | null;
  /** Result of the last order: why it was refused, or how long it takes. */
  notice: { kind: "ok" | "refused"; text: string; n: number } | null;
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
  resetDeployment(): void;
  dismissNotice(): void;
  setMapStyle(s: MapStyle): void;
}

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
  deployment: initialDeployment(FORCES),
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
      apply(set, orderGroupMove(s.deployment, s.sailingBaseId, point, sidesOf(s.setup)), { tool: "select", sailingBaseId: null });
    } else if (s.tool === "build" && s.builder) {
      const before = new Set(Object.keys(s.deployment.bases));
      const r = orderBuildBase(s.deployment, s.builder, point, sidesOf(s.setup));
      const newId = r.ok ? Object.keys(r.value.bases).find((id) => !before.has(id)) ?? null : null;
      apply(set, r, r.ok ? { tool: "select", selectedBaseId: newId } : {});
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
    apply(set, orderMove(s.deployment, unitId, baseId, sidesOf(s.setup)), { tool: "select", movingUnitId: null }, `${u.name} to ${s.deployment.bases[baseId]?.name}: `);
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
  advanceTime: (seconds) => set((s) => ({ deployment: advance(s.deployment, seconds) })),
  resetDeployment: () => set({ deployment: initialDeployment(FORCES), selectedBaseId: null, notice: null }),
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

/** Applies an order's result: the new deployment and a notice saying how long it takes, or why it was refused. */
function apply(
  set: (p: Partial<UiState>) => void,
  r: Outcome<Deployment>,
  onOk: Partial<UiState>,
  prefix = "",
) {
  if (r.ok) set({ ...onOk, deployment: r.value, notice: { kind: "ok", text: prefix + r.why, n: Date.now() } });
  // A refused move or sail order ends the tool, so the next click on the map does something ordinary.
  else set({ notice: { kind: "refused", text: r.reason, n: Date.now() }, ...(onOk.tool === "select" && !("selectedBaseId" in onOk) ? { tool: "select", movingUnitId: null, sailingBaseId: null } : {}) });
}
