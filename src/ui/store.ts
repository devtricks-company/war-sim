import { create } from "zustand";
import {
  assign, COUNTRY_BY_ID, EMPTY_SETUP, GULF_EXAMPLE, toggleControl,
  type Control, type Side, type WarSetup,
} from "../data";
import type { LatLon } from "../shared";
import type { MapStyle } from "../render";

/** Interface state. Battle state will live in the simulation and arrive as belief (step 5). */
export type Tool = "select" | "measure" | "ring";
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
  setTool: (tool) => set({ tool }),
  setRingRadiusKm: (km) => set({ ringRadiusKm: km }),
  removeRing: (i) => set((s) => ({ rings: s.rings.filter((_, j) => j !== i) })),
  clearMarks: () => set({ measure: null, rings: [] }),
  setMapStyle: (mapStyle) =>
    set((s) => ({ mapStyle, imagery: mapStyle === "satellite" && s.imagery.state === "idle" ? { state: "loading" } : s.imagery })),
  flyToPoint: (lat, lon, altitude) => set({ sheetId: null, flyTo: { target: { lat, lon }, altitude, n: Date.now() } }),
  openSheet: (sheetId) => set({ sheetId }),
  flyToCountry: (id) => {
    const c = COUNTRY_BY_ID.get(id);
    if (!c) return;
    const [w, s, e, n] = c.bbox;
    const span = Math.max(e - w, n - s);
    set({ flyTo: { target: { lat: c.labelAt[1], lon: c.labelAt[0] }, altitude: Math.min(1.5, Math.max(0.03, span / 45)), n: Date.now() } });
  },
}));
