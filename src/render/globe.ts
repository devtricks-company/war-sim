import * as THREE from "three";
import { LineKeeper, moveTo, sameMarkers, setClass, setText, show, type KeptLine } from "./keep";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CITIES, COUNTRIES, countryAt, type Country } from "../data";
import { direct, inverse, rangeRing, type LatLon } from "../shared";
import { formationIcon } from "./icons";
import { loadImagery, type Imagery } from "./imagery";
import { PHOTOS_CREDIT, PhotoLayer, type PhotoStatus } from "./photos";
import { STREETS_CREDIT, StreetLayer, TileSource, zoomForHeight } from "./streets";

/**
 * Draws the Earth: country fills as triangles, borders as lines, names as HTML labels, and
 * planning overlays (distance line, range rings).
 *
 * Scene units: 1 unit = 1 Earth radius. The Earth does not move; the camera orbits it.
 */

export interface GlobeOptions {
  /** ArcGIS Location Platform key for close-up satellite photos. Without one, photos stay off. */
  readonly esriKey?: string | undefined;
}

export interface GlobeHandlers {
  /** Close-up photos appeared or went away (credit line), or the key failed. */
  onPhotos?(state: { credit: string | null; status: PhotoStatus }): void;
  /** Street map tiles appeared on screen or went away (to show their credit line). */
  onStreets?(credit: string | null): void;
  /** Satellite imagery finished loading (credit line to show), or failed (error message). */
  onImagery?(result: { credit: string } | { error: string }): void;
  /** The pointer moved over a point of the Earth (or off it). */
  onHover(point: LatLon | null, country: Country | null): void;
  /** A click (not a drag) on the Earth. */
  onClick(point: LatLon, country: Country | null): void;
  /** A click on a base marker. */
  onBaseClick?(id: string): void;
  /** A ship in a group at sea was clicked: the group and that ship. */
  onShipClick?(baseId: string, unitId: string): void;
  /** A unit on the move was clicked (its silhouette on the map). */
  onUnitClick?(id: string): void;
  /** A flight or missile in the air was clicked (its silhouette on the map). */
  onMissionClick?(id: string): void;
  /** Something was dragged from the panels and dropped on a base marker (the drag's text data). */
  onBaseDrop?(id: string, data: string): void;
  /** The map is as close as it goes and the wheel asks for closer: how far it was turned, in the wheel's own units. */
  onCloser?(at: LatLon, turned: number): void;
  /** Called every frame before drawing, to move things that move (missions). */
  onFrame?(): void;
}

/** A mission's route, drawn as a thin line. */
export interface RouteLine {
  readonly id: string;
  readonly points: readonly LatLon[];
  readonly side: "A" | "B";
  readonly kind: "flight" | "tanker" | "missile" | "draft";
  readonly selected: boolean;
}

/** Where a mission is now. */
export interface MissionDot {
  readonly lat: number;
  readonly lon: number;
  readonly side: "A" | "B";
  readonly kind: "flight" | "tanker" | "missile";
  readonly selected: boolean;
  /** Shown next to the dot (only for the selected mission, to keep the map clean). */
  readonly label?: string;
  /** Mission id, so a click on its silhouette can select it. */
  readonly id?: string;
  /** Silhouette drawn on top of the dot (SVG markup), turned to point along `next`. */
  readonly svg?: string;
  /** Where it will be a little later, to point the silhouette along its course. */
  readonly next?: LatLon;
  /** How many aircraft, missiles or drones fly together: one silhouette each, in formation. */
  readonly count?: number;
  /** An interceptor missile fired by air defence. */
  readonly interceptor?: true;
  /** Dashed rings centred on it: how far the weapons and equipment it carries reach. They move with it. */
  readonly rings?: readonly FlightRing[];
}

/** The trail behind an interceptor missile, from its launcher to where it is now. */
export interface Trail {
  readonly points: readonly LatLon[];
  readonly side: "A" | "B";
  /** 1 while it flies, then down to 0 as the trail disappears. */
  readonly fade: number;
}

/** A flash on the map: a missile shot down, an interceptor that missed, or a missile that landed. */
export interface Burst {
  readonly lat: number;
  readonly lon: number;
  readonly kind: "hit" | "miss" | "impact";
  /** 0 when it goes off, 1 when it is gone. */
  readonly age: number;
  /** Moved this far on screen, in pixels, so flashes at one place do not cover each other. */
  readonly dx: number;
  readonly dy: number;
}

/** The name of an air defence system that is firing, at its place. */
export interface LaunchLabel { readonly lat: number; readonly lon: number; readonly side: "A" | "B"; readonly text: string }

export interface InterceptDrawing {
  readonly trails: readonly Trail[];
  readonly bursts: readonly Burst[];
  readonly labels: readonly LaunchLabel[];
}

/** How far one thing an aircraft carries reaches: a weapon, its jamming, or its sensors. */
export interface FlightRing {
  readonly radiusM: number;
  readonly kind: "weapon" | "jam" | "sensor";
  /** Written on the ring, such as "JASSM-ER 926 km". */
  readonly label: string;
}

/** A base drawn on the map. */
export interface BaseMarker {
  readonly id: string;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  /** One or two letters shown in the marker: A for air base, N naval, M missiles, D air defence... */
  readonly icon: string;
  /** CSS class: side-a / side-b, plus "selected", "building", "sea". */
  readonly cls: string;
  /** Short text beside the marker, such as the number of aircraft. Empty for none. */
  readonly badge: string;
  /** Silhouette of the main equipment there (SVG markup); replaces the letter when given. */
  readonly svg?: string;
  /** Shown before smaller bases when they would overlap. */
  readonly priority: number;
  /** Groups at sea: the ship drawn as the main icon (a click on it opens its drawer). */
  readonly lead?: string;
  /** The main ship is the one in the drawer: drawn in the selected colour. */
  readonly leadSelected?: boolean;
  /** Groups at sea: the other ships, each with its own icon around the main one. */
  readonly ships?: readonly ShipIcon[];
}

/** One ship of a group at sea, drawn around the group's main icon. */
export interface ShipIcon {
  readonly unit: string;
  readonly name: string;
  readonly svg: string;
  readonly selected: boolean;
}

/** Something on its way: a line from where it left to where it goes, and a dot where it is now. */
export interface MovementMarker {
  readonly id: string;
  readonly from: LatLon;
  readonly to: LatLon;
  /** Share of the trip done, 0 to 1. */
  readonly progress: number;
  readonly label: string;
  readonly side: "A" | "B";
  /** Silhouette of what is moving (SVG markup), drawn pointing along the route. */
  readonly svg?: string;
  /** Shown in the equipment drawer: drawn in the selected colour. */
  readonly selected?: boolean;
  /** Turning points from start to end (ships follow sea lanes); without it the move is a straight line. */
  readonly path?: readonly LatLon[];
  /** How many are moving together: one silhouette each, in formation. */
  readonly count?: number;
}

export interface CountryPaint {
  /** CSS colour for every country that is not the default. */
  readonly fills: ReadonlyMap<string, string>;
  readonly hoveredId: string | null;
  readonly selectedId: string | null;
  /** Countries whose names are always shown, with a CSS class for the label. */
  readonly labelClasses: ReadonlyMap<string, string>;
}

export interface Overlays {
  /** Distance tool: first point, and second point once chosen. */
  readonly measure: { readonly a: LatLon; readonly b?: LatLon | undefined } | null;
  readonly rings: readonly { readonly center: LatLon; readonly radiusM: number }[];
}

/** A circle drawn for reconnaissance: enemy air defence reach, how far off a fix may be, what a sensor sees, a queued photo. */
export interface IntelRing {
  readonly center: LatLon;
  readonly radiusM: number;
  readonly kind: "danger" | "error" | "sensor" | "frame" | "target" | "jam" | "watch" | "cap";
}

/** Which squares of a box your sensors saw: 0 not lately, 1 to 3 from longest ago to now. Rows from south to north, columns from west to east. */
export interface Coverage {
  readonly box: { readonly s: number; readonly n: number; readonly w: number; readonly e: number };
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;
}

/** Land that one side holds in another country: shaded, with the front line dashed along its edge. */
export interface HeldArea {
  /** Closed outline, [lon, lat], and the part of it that is the front line. */
  readonly outline: readonly (readonly [number, number])[];
  readonly front: readonly LatLon[];
  /** Colour of the side that holds it. */
  readonly color: string;
  readonly label: string;
  readonly labelAt: LatLon;
}

/** One stretch of a front on land, as it is now (step 14): its line, the land that changed hands and who attacks. */
export interface FrontArea {
  readonly line: readonly LatLon[];
  /** Outline [lon, lat] of the land taken, in the colour of the side that took it. Null while the line has not moved. */
  readonly taken: readonly (readonly [number, number])[] | null;
  readonly color: string;
  /** One for every attack: where its middle stands, the compass direction it points in, and its length in metres. */
  readonly arrows: readonly { readonly at: LatLon; readonly bearing: number; readonly lengthM: number; readonly color: string }[];
  readonly label: string;
  readonly labelAt: LatLon;
}

export type MapStyle = "map" | "satellite";

export interface GlobeView {
  paint(p: CountryPaint): void;
  /** Plain map colours, or satellite imagery with coalition colours laid over it. */
  setStyle(style: MapStyle): void;
  setOverlays(o: Overlays): void;
  /** Land held on the other side of a front line. Empty when the war has none. */
  setHeld(areas: readonly HeldArea[]): void;
  /** The front on land, sector by sector, when the sides of the war face each other there. */
  setFront(areas: readonly FrontArea[]): void;
  /** Smoothly moves the camera above a point. Altitude in Earth radii. */
  flyTo(target: LatLon, altitude: number): void;
  setCursor(cursor: string): void;
  setBases(bases: readonly BaseMarker[]): void;
  setMovements(moves: readonly MovementMarker[]): void;
  setRoutes(routes: readonly RouteLine[]): void;
  /** Cheap: call every frame. */
  setMissionDots(dots: readonly MissionDot[]): void;
  setIntelRings(rings: readonly IntelRing[]): void;
  /** Kilometres of ground in one pixel, in the middle of the map. */
  kmPerPixel(): number;
  /** The point under the middle of the map, and how high above it the map looks from, km. */
  middle(): LatLon & { km: number };
  /** Stops drawing while something else covers the map. */
  rest(on: boolean): void;
  /** Air defence firing now. Called every frame. */
  setIntercepts(d: InterceptDrawing): void;
  /** Cloudy squares of the given size in degrees, centred on each point. Empty hides the clouds. */
  setClouds(cells: readonly LatLon[], sizeDeg: number): void;
  /** Colours the areas your sensors saw. Null takes the colours off. */
  setCoverage(c: Coverage | null): void;
  dispose(): void;
}

const WHITE = new THREE.Color(0xffffff);
const LAND_COLOR = new THREE.Color("#34444f");
/** Longest triangle edge, in degrees, so big countries follow the curve of the Earth. */
const MAX_EDGE_DEG = 1.5;
const OCEAN = "#081521";
const MAX_CITY_LABELS = 80;
/** City positions on the globe, and the order to try them: capitals first, then by population. */
const CITY_VECS = CITIES.map((c) => latLonToVec(c.lat, c.lon, 1));
const CITY_ORDER = CITIES.map((_, i) => i).sort(
  (a, b) => CITIES[b]!.capital - CITIES[a]!.capital || CITIES[b]!.population - CITIES[a]!.population,
);
const LAND = "#34444f";
/** How strongly held land is shaded: on the plain map, on satellite pictures, and over the street map of a city. */
const HELD_SHADE = { map: 0.78, satellite: 0.42, streets: 0.12 } as const;
/** The label of held land is left out from higher up than this, in Earth radii: it would cover the country. */
const HELD_LABEL_ALT = 0.9;
/** The names of the sectors of a front show from lower than this, in Earth radii. */
const FRONT_LABEL_ALT = 0.11;
const MIN_ALT = 0.00003; // about 190 m above the ground, close enough to see houses on photos
const MAX_ALT = 5;
export const START_VIEW = { target: { lat: 27, lon: 46 }, altitude: 1.15 } as const;

export function mountGlobe(container: HTMLElement, handlers: GlobeHandlers, options: GlobeOptions = {}): GlobeView {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);
  const labelLayer = document.createElement("div");
  labelLayer.className = "globe-labels";
  container.appendChild(labelLayer);
  // What moves every frame (flights, missiles, explosions and their labels) has a layer of its own,
  // so the browser does not paint all bases and names again for each of them.
  const flyLayer = document.createElement("div");
  flyLayer.className = "globe-labels flying";
  container.appendChild(flyLayer);
  /** The size of the map. Kept, because asking the page for it each frame makes the browser lay everything out first. */
  let width = container.clientWidth, height = container.clientHeight;
  /** Whole pixels of the screen: something that moved less than one is not painted again. */
  const px = (v: number): string => `${Math.round(v * renderer.getPixelRatio()) / renderer.getPixelRatio()}px`;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.001, 20);
  camera.position.copy(latLonToVec(START_VIEW.target.lat, START_VIEW.target.lon, 1 + START_VIEW.altitude));
  camera.lookAt(0, 0, 0);

  // Ocean, then country fills as real shapes (sharp at every zoom), then borders.
  const oceanMat = new THREE.MeshBasicMaterial({ color: OCEAN });
  scene.add(new THREE.Mesh(buildSphere(256, 128), oceanMat));
  const fills = buildFills();
  scene.add(fills.mesh);
  const fillMat = fills.mesh.material as THREE.MeshBasicMaterial;
  const bordersMat = new THREE.LineBasicMaterial({ color: 0x8fb4c8, transparent: true, opacity: 0.55 });
  let style: MapStyle = "map";
  let lastPaint: CountryPaint | null = null;
  let imagery: Imagery | null = null;
  let imageryLoading = false;
  let disposed = false;
  const patchGroup = new THREE.Group();
  scene.add(patchGroup);
  const streets = new StreetLayer(new TileSource("./streets/"), latLonToVec, renderer.capabilities.getMaxAnisotropy(), () => {});
  scene.add(streets.group);
  let streetsShowing = false;
  const photos = new PhotoLayer(options.esriKey, latLonToVec, renderer.capabilities.getMaxAnisotropy(), () => (photosChanged = true));
  scene.add(photos.group);
  let photosChanged = true;
  let photosShowing = false;

  const applyStyle = () => {
    const sat = style === "satellite" && imagery !== null;
    oceanMat.map = sat ? imagery!.global : null;
    oceanMat.color.set(sat ? 0xffffff : OCEAN);
    oceanMat.needsUpdate = true;
    patchGroup.visible = sat;
    fillMat.transparent = sat;
    fillMat.depthWrite = !sat;
    fillMat.needsUpdate = true;
    bordersMat.color.set(sat ? 0xffffff : 0x8fb4c8);
    bordersMat.opacity = streetsShowing ? 0.12 : sat ? 0.6 : 0.55;
    streets.setStyle(photosShowing ? "photos" : sat ? "satellite" : "map");
    photos.setEnabled(style === "satellite");
    if (lastPaint) drawCountries(lastPaint);
    shadeHeld();
  };
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff }));
  scene.add(outline);
  let outlinedId: string | null = null;

  const borders = new THREE.LineSegments(ringSegments(COUNTRIES, 1.0004), bordersMat);
  scene.add(borders);
  const heldGroup = new THREE.Group();
  scene.add(heldGroup);
  const frontGroup = new THREE.Group();
  scene.add(frontGroup);
  const heldLabels: { el: HTMLSpanElement; at: THREE.Vector3 }[] = [];
  const frontLabels: { el: HTMLSpanElement; at: THREE.Vector3 }[] = [];
  const shadeHeld = () => {
    for (const child of [...heldGroup.children, ...frontGroup.children]) {
      const mat = (child as THREE.Mesh).material;
      if (mat instanceof THREE.MeshBasicMaterial) mat.opacity = streetsShowing || photosShowing ? HELD_SHADE.streets : style === "satellite" && imagery ? HELD_SHADE.satellite : HELD_SHADE.map;
    }
  };
  const grid = buildGrid();
  scene.add(grid);
  scene.add(buildAtmosphere());
  const overlayGroup = new THREE.Group();
  scene.add(overlayGroup);
  const moveGroup = new THREE.Group();
  overlayGroup.add(moveGroup);
  const routeGroup = new THREE.Group();
  overlayGroup.add(routeGroup);
  const intelGroup = new THREE.Group();
  overlayGroup.add(intelGroup);
  const moveLines = new LineKeeper(moveGroup), routeLines = new LineKeeper(routeGroup), ringLines = new LineKeeper(intelGroup);
  /** Reach rings around flights in the air. Kept from frame to frame and turned to follow each flight. */
  const reachGroup = new THREE.Group();
  overlayGroup.add(reachGroup);
  const reachLines: THREE.Line[] = [];
  /** One ring shape per radius, drawn around the north pole and turned into place. */
  const reachShapes = new Map<number, THREE.BufferGeometry>();
  let reachLabels: { at: THREE.Vector3; center: THREE.Vector3; text: string; cls: string }[] = [];
  const reachLabelEls: HTMLSpanElement[] = [];
  /** Trails of interceptor missiles: one buffer, filled again every frame while any fly. */
  const trailPos = new Float32Array(MAX_TRAIL_POINTS * 3), trailCol = new Float32Array(MAX_TRAIL_POINTS * 4);
  const trailGeom = new THREE.BufferGeometry();
  trailGeom.setAttribute("position", new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeom.setAttribute("color", new THREE.BufferAttribute(trailCol, 4).setUsage(THREE.DynamicDrawUsage));
  trailGeom.setDrawRange(0, 0);
  const trailLines = new THREE.LineSegments(trailGeom, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  trailLines.frustumCulled = false;
  overlayGroup.add(trailLines);
  let bursts: { at: THREE.Vector3; b: Burst }[] = [];
  let launchLabels: { at: THREE.Vector3; l: LaunchLabel }[] = [];
  const burstEls: HTMLSpanElement[] = [], launchEls: HTMLSpanElement[] = [];
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);
  const seenGroup = new THREE.Group();
  scene.add(seenGroup);
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const MAX_DOTS = 2000;
  const dotPos = new Float32Array(MAX_DOTS * 3);
  const dotCol = new Float32Array(MAX_DOTS * 3);
  const dotGeom = new THREE.BufferGeometry();
  dotGeom.setAttribute("position", new THREE.BufferAttribute(dotPos, 3));
  dotGeom.setAttribute("color", new THREE.BufferAttribute(dotCol, 3));
  dotGeom.setDrawRange(0, 0);
  const dots = new THREE.Points(dotGeom, new THREE.PointsMaterial({
    size: 9, sizeAttenuation: false, vertexColors: true, map: dotTexture(), transparent: true, alphaTest: 0.3, depthWrite: false,
  }));
  dots.frustumCulled = false;
  scene.add(dots);
  const dotLabel = document.createElement("span");
  dotLabel.className = "mission-label";
  dotLabel.style.display = "none";
  flyLayer.appendChild(dotLabel);
  let dotLabelAt: THREE.Vector3 | null = null;
  /** Silhouettes of flights and missiles in the air, placed every frame. */
  const MAX_FLIGHT_ICONS = 300;
  const flightEls: HTMLSpanElement[] = [];
  /** The markup each flight element shows now, so it is only rebuilt when the flight or its size changes. */
  const flightMarkup: string[] = [];
  let flights: { at: THREE.Vector3; ahead: THREE.Vector3 | null; svg: string; cls: string; id: string }[] = [];

  // Layers sit a little above the ground so they draw in order. Near the ground those gaps
  // (up to 4 km) would put the camera under them, so they shrink with the camera's height.
  const raised: [THREE.Object3D, number][] = [
    [patchGroup, 1.00005], [photos.group, 1.0001], [fills.mesh, 1.0002], [grid, 1.0003],
    [streets.group, 1.00025], [heldGroup, 1.00035], [frontGroup, 1.00038], [borders, 1.0004], [outline, 1.0006], [cloudGroup, 1.001], [overlayGroup, 1.0015],
  ];
  const FULL_GAPS_ABOVE = 0.003; // about 19 km
  const placeLayers = (alt: number) => {
    const k = Math.min(1, alt / FULL_GAPS_ABOVE);
    for (const [obj, r] of raised) obj.scale.setScalar((1 + (r - 1) * k) / r);
  };

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false; // our own zoom below, by altitude, so it is smooth near the ground
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 1 + MIN_ALT;
  controls.maxDistance = 1 + MAX_ALT;

  let dirty = true;
  /** Only units under way moved. */
  let moved = false;
  controls.addEventListener("change", () => (dirty = true));

  // ----- zoom -----
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    tween = null;
    const alt = camera.position.length() - 1;
    const next = THREE.MathUtils.clamp(alt * Math.pow(1.0015, e.deltaY), MIN_ALT, MAX_ALT);
    if (e.deltaY < 0 && alt <= MIN_ALT * 1.001) handlers.onCloser?.(vecToLatLon(camera.position), -e.deltaY);
    camera.position.setLength(1 + next);
    dirty = true;
  };
  renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
  // Icons and labels sit in an HTML layer above the canvas, so the wheel over them never reaches it.
  // Listen there too, so the map zooms wherever the mouse is.
  for (const l of [labelLayer, flyLayer]) l.addEventListener("wheel", onWheel, { passive: false });

  // ----- fly to -----
  let tween: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;

  // ----- picking -----
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (clientX: number, clientY: number): LatLon | null => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raySphere(raycaster.ray, 1);
    return hit ? vecToLatLon(hit) : null;
  };
  let down: { x: number; y: number } | null = null;
  let lastHover = "";
  const onPointerDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
    tween = null;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
      const p = pick(e.clientX, e.clientY);
      if (p) handlers.onClick(p, findCountry(p));
    }
    down = null;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.buttons !== 0) return;
    const p = pick(e.clientX, e.clientY);
    const c = p ? findCountry(p) : null;
    const key = p ? `${p.lat.toFixed(3)},${p.lon.toFixed(3)}` : "";
    if (key === lastHover) return;
    lastHover = key;
    handlers.onHover(p, c);
  };
  const onPointerLeave = () => {
    lastHover = "";
    handlers.onHover(null, null);
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerLeave);

  // ----- labels -----
  let labelClasses: ReadonlyMap<string, string> = new Map();
  let hoveredId: string | null = null;
  const labelEls = new Map<string, HTMLSpanElement>();
  const cityEls = new Map<number, HTMLSpanElement>();
  const overlayLabels: { el: HTMLSpanElement; at: THREE.Vector3 }[] = [];
  let baseMarkers: readonly BaseMarker[] = [];
  const baseEls = new Map<string, HTMLDivElement>();
  const moveLabels: { el: HTMLSpanElement; at: THREE.Vector3; ahead: THREE.Vector3 | null }[] = [];
  /** One element per moving unit, kept from tick to tick: rebuilding them while the clock runs would swallow clicks. */
  const moveEls = new Map<string, HTMLSpanElement>();
  /** Angle on screen, in degrees clockwise from up, from one point on the globe towards another. */
  const screenHeading = (a: THREE.Vector3, b: THREE.Vector3, w: number, h: number): number => {
    projected.copy(a).project(camera);
    const ax = projected.x * w, ay = projected.y * h;
    projected.copy(b).project(camera);
    return (Math.atan2(projected.x * w - ax, projected.y * h - ay) * 180) / Math.PI;
  };
  const projected = new THREE.Vector3();

  const placeLabels = () => {
    const w = width, h = height;
    const cam = camera.position;
    const alt = cam.length() - 1;
    const minArea = 30 * alt * alt;
    const placed: [number, number, number, number][] = [];
    const candidates = COUNTRIES.filter(
      (c) => labelClasses.has(c.id) || c.id === hoveredId || c.labelArea > minArea,
    ).sort((a, b) => rank(b) - rank(a));

    const shown = new Set<string>();
    for (const c of candidates) {
      const p = latLonToVec(c.labelAt[1], c.labelAt[0], 1);
      if (p.dot(cam) < 1.02) continue; // behind the horizon
      projected.copy(p).project(camera);
      const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
      const important = labelClasses.has(c.id);
      const bw = c.name.length * (important ? 7.2 : 6.4) + 8, bh = important ? 18 : 15;
      const box: [number, number, number, number] = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
      if (box[2] < 0 || box[0] > w || box[3] < 0 || box[1] > h) continue;
      if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
      placed.push(box);
      shown.add(c.id);
      let el = labelEls.get(c.id);
      if (!el) {
        el = document.createElement("span");
        el.textContent = c.name;
        labelLayer.appendChild(el);
        labelEls.set(c.id, el);
      }
      setClass(el, "country-label " + (labelClasses.get(c.id) ?? "") + (c.id === hoveredId ? " hovered" : ""));
      moveTo(el, `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`);
      show(el, true);
    }
    for (const [id, el] of labelEls) if (!shown.has(id)) show(el, false);

    // Cities: bigger and capital cities first, more appear as you zoom in. Hidden once the
    // street map is on screen, because it has its own place names.
    const shownCities = new Set<number>();
    if (!streetsShowing) {
      const here = vecToLatLon(cam);
      const webZoom = zoomForHeight(alt * 6_371_000, here.lat, camera.fov, h || 800) + 1;
      for (const i of CITY_ORDER) {
        if (shownCities.size >= MAX_CITY_LABELS) break;
        const c = CITIES[i]!;
        if (c.minZoom > webZoom + 1 + (c.capital === 2 ? 1 : 0)) continue;
        const p = CITY_VECS[i]!;
        if (p.dot(cam) < 1.02) continue;
        projected.copy(p).project(camera);
        const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
        const big = c.capital === 2;
        const bw = c.name.length * (big ? 6.6 : 6) + 14, bh = big ? 16 : 14;
        const box: [number, number, number, number] = [x - 5, y - bh / 2, x + bw, y + bh / 2];
        if (box[2] < 0 || box[0] > w || box[3] < 0 || box[1] > h) continue;
        if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        placed.push(box);
        shownCities.add(i);
        let el = cityEls.get(i);
        if (!el) {
          el = document.createElement("span");
          el.textContent = c.name;
          el.className = "city-label" + (big ? " capital" : "");
          labelLayer.appendChild(el);
          cityEls.set(i, el);
        }
        moveTo(el, `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-4px, -50%)`);
        show(el, true);
      }
    }
    for (const [i, el] of cityEls) if (!shownCities.has(i)) show(el, false);

    // Bases: drawn above city names; the most important first when they would overlap.
    const shownBases = new Set<string>();
    const basePlaced: [number, number, number, number][] = [];
    for (const b of [...baseMarkers].sort((a, c) => c.priority - a.priority)) {
      const p = latLonToVec(b.lat, b.lon, 1);
      if (p.dot(cam) < 1.0) continue;
      projected.copy(p).project(camera);
      const x0 = ((projected.x + 1) / 2) * w, y0 = ((1 - projected.y) / 2) * h;
      if (x0 < -20 || x0 > w + 20 || y0 < -20 || y0 > h + 20) continue;
      // Bases at the same place (a US unit at a Saudi base) sit side by side instead of hiding each other.
      // Ships of your own (b.lead) get more places to go, so every carrier keeps its own icon.
      const escorts = Math.min(b.ships?.length ?? 0, ESCORT_SLOTS.length);
      const r = escorts ? FORMATION_HALF : 11;
      const step = escorts ? 2 * FORMATION_HALF + 4 : 25;
      let x = x0, y = y0, free = false;
      for (const [dx, dy] of b.lead ? SHIP_NUDGES : BASE_NUDGES) {
        x = x0 + dx * step; y = y0 + dy * step;
        const bx: [number, number, number, number] = [x - r, y - r, x + r, y + r];
        if (!basePlaced.some((q) => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) { free = true; break; }
      }
      if (!free) continue;
      basePlaced.push([x - r, y - r, x + r, y + r]);
      shownBases.add(b.id);
      let el = baseEls.get(b.id);
      if (!el) {
        el = document.createElement("div");
        el.dataset["id"] = b.id;
        el.innerHTML = `<span class="icon"></span><span class="badge"></span><span class="escorts"></span>`;
        // A ship's icon opens its drawer on press, so it works while the clock runs and icons move.
        let shipDown = false;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          if (shipDown) { shipDown = false; return; }
          handlers.onBaseClick?.(b.id);
        });
        el.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          const unit = e.button === 0 ? (e.target as Element | null)?.closest?.("[data-unit]")?.getAttribute("data-unit") : null;
          shipDown = !!unit;
          if (unit) handlers.onShipClick?.(b.id, unit);
        });
        el.addEventListener("dragover", (e) => { e.preventDefault(); el!.classList.add("drop"); });
        el.addEventListener("dragleave", () => el!.classList.remove("drop"));
        el.addEventListener("drop", (e) => {
          e.preventDefault();
          el!.classList.remove("drop");
          const data = e.dataTransfer?.getData("text/plain");
          if (data) handlers.onBaseDrop?.(b.id, data);
        });
        labelLayer.appendChild(el);
        baseEls.set(b.id, el);
      }
      setClass(el, "base-marker " + b.cls + (escorts ? " fleet" : "") + (b.leadSelected ? " lead-selected" : "") + (b.svg ? " has-svg" : ""));
      if (el.title !== b.name) el.title = b.name;
      const iconEl = el.firstElementChild as HTMLElement;
      const want = b.svg ?? b.icon;
      if (iconEl.dataset["k"] !== want) {
        if (b.svg) iconEl.innerHTML = b.svg; else iconEl.textContent = b.icon;
        iconEl.dataset["k"] = want;
      }
      if (iconEl.dataset["unit"] !== b.lead) { if (b.lead) iconEl.dataset["unit"] = b.lead; else delete iconEl.dataset["unit"]; }
      if (b.lead && iconEl.title !== b.name) iconEl.title = b.name;
      setText(el.querySelector(".badge") as HTMLElement, b.badge + ((b.ships?.length ?? 0) > escorts ? ` +${b.ships!.length - escorts} ships` : ""));
      const escortEl = el.querySelector(".escorts") as HTMLElement;
      const escortKey = (b.ships ?? []).slice(0, escorts).map((sh) => `${sh.unit}${sh.selected ? "*" : ""}`).join(",");
      if (escortEl.dataset["k"] !== escortKey) {
        escortEl.innerHTML = (b.ships ?? []).slice(0, escorts).map((sh, i) => {
          const [dx, dy] = ESCORT_SLOTS[i]!;
          return `<span class="escort${sh.selected ? " selected" : ""}" data-unit="${attr(sh.unit)}" title="${attr(sh.name)}" style="left:${dx - ESCORT_HALF}px;top:${dy - ESCORT_HALF}px">${sh.svg}</span>`;
        }).join("");
        escortEl.dataset["k"] = escortKey;
      }
      moveTo(el, `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`);
      show(el, true);
    }
    for (const [id, el] of baseEls) if (!shownBases.has(id)) show(el, false);

    const altitude = camera.position.length() - 1;
    for (const o of [...heldLabels, ...frontLabels, ...overlayLabels]) {
      const high = (altitude > HELD_LABEL_ALT && heldLabels.includes(o)) || (altitude > FRONT_LABEL_ALT && frontLabels.includes(o));
      if (o.at.dot(cam) < 1.0 || high) { show(o.el, false); continue; }
      projected.copy(o.at).project(camera);
      show(o.el, true);
      moveTo(o.el, `translate(${(((projected.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - projected.y) / 2) * h).toFixed(1)}px) translate(-50%, -130%)`);
    }
  };
  /** Units under way. Apart from the rest, because they move while the clock runs and the map stands still. */
  const placeMoves = () => {
    const w = width, h = height, cam = camera.position;
    for (const o of moveLabels) {
      if (o.at.dot(cam) < 1.0) { show(o.el, false); continue; }
      const turn = o.ahead ? screenHeading(o.at, o.ahead, w, h) : 0;
      projected.copy(o.at).project(camera);
      show(o.el, true);
      moveTo(o.el, `translate(${px(((projected.x + 1) / 2) * w)}, ${px(((1 - projected.y) / 2) * h)}) translate(-50%, -50%)`);
      const icon = o.ahead ? (o.el.firstElementChild as HTMLElement | null) : null;
      if (icon) moveTo(icon, `rotate(${turn.toFixed(0)}deg)`);
    }
  };
  const rank = (c: Country) => (labelClasses.has(c.id) ? 1e6 : 0) + (c.id === hoveredId ? 2e6 : 0) + c.labelArea;

  // ----- resize and loop -----
  const resize = (): void => {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const draw = (): void => {
    if (tween) {
      tween.t = Math.min(1, tween.t + 1 / 45);
      const k = tween.t * tween.t * (3 - 2 * tween.t);
      const len = THREE.MathUtils.lerp(tween.from.length(), tween.to.length(), k);
      camera.position.copy(tween.from).normalize().lerp(tween.to.clone().normalize(), k).setLength(len);
      camera.lookAt(0, 0, 0);
      dirty = true;
      if (tween.t >= 1) tween = null;
    }
    const alt = camera.position.length() - 1;
    // Turning speed follows height, so dragging feels the same from space and near the ground.
    controls.rotateSpeed = THREE.MathUtils.clamp(alt * 0.9, 0.00005, 1);
    controls.update();
    camera.near = Math.max(alt * 0.1, 0.000002);
    placeLayers(alt);
    camera.far = alt + 3;
    camera.updateProjectionMatrix();
    if (imagery && patchGroup.visible) { const at = vecToLatLon(camera.position); imagery.near(at.lat, at.lon); }
    streets.update(camera, height || 800, vecToLatLon(camera.position));
    if (streets.showing !== streetsShowing) {
      streetsShowing = streets.showing;
      // The world map's coastlines are too coarse for a city view, so they fade.
      bordersMat.opacity = streetsShowing ? 0.12 : fillMat.transparent ? 0.6 : 0.55;
      if (lastPaint) drawCountries(lastPaint);
      shadeHeld();
      handlers.onStreets?.(streetsShowing ? STREETS_CREDIT : null);
    }
    photos.update(camera, height || 800, vecToLatLon(camera.position));
    if (photosChanged || photos.showing !== photosShowing) {
      photosChanged = false;
      photosShowing = photos.showing;
      handlers.onPhotos?.({ credit: photosShowing ? PHOTOS_CREDIT : null, status: photos.status });
      applyStyle();
    }
    handlers.onFrame?.();
    {
      const cam = camera.position;
      const w = width, h = height;
      flights.forEach((f, i) => {
        let el = flightEls[i];
        if (!el) {
          el = document.createElement("span");
          const me = el;
          // Opens on press, not on release: while the clock runs the flight moves (and this element may show another
          // flight next frame), so the release can land somewhere else and the click would be lost.
          me.addEventListener("pointerdown", (e) => {
            const id = me.dataset["id"];
            if (!id) return;
            e.stopPropagation();
            if (e.button === 0) handlers.onMissionClick?.(id);
          });
          me.addEventListener("click", (e) => { if (me.dataset["id"]) e.stopPropagation(); });
          flyLayer.appendChild(el);
          flightEls.push(el);
        }
        if (el.dataset["id"] !== f.id) el.dataset["id"] = f.id;
        if (f.at.dot(cam) < 1.0) { show(el, false); return; }
        if (flightMarkup[i] !== f.svg) { el.innerHTML = f.svg; flightMarkup[i] = f.svg; }
        setClass(el, f.cls);
        const turn = f.ahead ? screenHeading(f.at, f.ahead, w, h) : 0;
        projected.copy(f.at).project(camera);
        show(el, true);
        moveTo(el, `translate(${px(((projected.x + 1) / 2) * w)}, ${px(((1 - projected.y) / 2) * h)}) translate(-50%, -50%) rotate(${turn.toFixed(0)}deg)`);
      });
      for (let i = flights.length; i < flightEls.length; i++) show(flightEls[i]!, false);

      // Reach ring labels, on top of each ring. Skipped where the ring is too small to read on
      // screen, behind the Earth, or where another ring's label already is.
      const placed: [number, number, number, number][] = [];
      let shown = 0;
      for (const r of reachLabels) {
        if (r.at.dot(cam) < 1.0 || r.center.dot(cam) < 1.0) continue;
        projected.copy(r.center).project(camera);
        const cx = ((projected.x + 1) / 2) * w, cy = ((1 - projected.y) / 2) * h;
        projected.copy(r.at).project(camera);
        const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
        if (Math.hypot(x - cx, y - cy) < 40) continue;
        const bw = r.text.length * 6.2 + 10, bh = 15;
        const box: [number, number, number, number] = [x - bw / 2, y - bh - 2, x + bw / 2, y - 2];
        if (box[2] < 0 || box[0] > w || box[3] < 0 || box[1] > h) continue;
        if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        placed.push(box);
        let el = reachLabelEls[shown];
        if (!el) {
          el = document.createElement("span");
          flyLayer.appendChild(el);
          reachLabelEls.push(el);
        }
        setText(el, r.text);
        setClass(el, r.cls);
        show(el, true);
        moveTo(el, `translate(${px(x)}, ${px(y)}) translate(-50%, -100%)`);
        shown++;
      }
      for (let i = shown; i < reachLabelEls.length; i++) show(reachLabelEls[i]!, false);

      // Air defence: flashes, and the name of each system that is firing (skipped where another name already is).
      const spot = (els: HTMLSpanElement[], i: number) => {
        let el = els[i];
        if (!el) { el = document.createElement("span"); flyLayer.appendChild(el); els.push(el); }
        show(el, true);
        return el;
      };
      let nb = 0, nl = 0;
      for (const { at, b } of bursts) {
        if (at.dot(cam) < 1.0) continue;
        projected.copy(at).project(camera);
        const x = ((projected.x + 1) / 2) * w + b.dx, y = ((1 - projected.y) / 2) * h + b.dy;
        if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
        const el = spot(burstEls, nb++);
        setClass(el, `burst ${b.kind}`);
        const grow = 0.45 + 0.75 * Math.sqrt(b.age);
        moveTo(el, `translate(${px(x)}, ${px(y)}) translate(-50%, -50%) scale(${grow.toFixed(2)})`);
        el.style.opacity = Math.max(0, 1 - b.age * b.age).toFixed(2);
      }
      for (let i = nb; i < burstEls.length; i++) show(burstEls[i]!, false);
      const named: [number, number, number, number][] = [];
      for (const { at, l } of launchLabels) {
        if (at.dot(cam) < 1.0) continue;
        projected.copy(at).project(camera);
        const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
        const bw = l.text.length * 6.4 + 12, bh = 16;
        // Below the launcher, or lower still when that place is taken.
        const box = (row: number): [number, number, number, number] => [x - bw / 2, y + 14 + row * bh, x + bw / 2, y + 14 + (row + 1) * bh];
        const row = [0, 1, 2, 3].find((r) => { const q = box(r); return !named.some((p) => q[0] < p[2] && q[2] > p[0] && q[1] < p[3] && q[3] > p[1]); });
        if (row === undefined || x < 0 || x > w || y < 0 || y > h) continue;
        named.push(box(row));
        const el = spot(launchEls, nl++);
        setText(el, l.text);
        setClass(el, `launch-label side-${l.side.toLowerCase()}`);
        moveTo(el, `translate(${px(x)}, ${px(y + 14 + row * bh)}) translate(-50%, 0)`);
      }
      for (let i = nl; i < launchEls.length; i++) show(launchEls[i]!, false);
    }
    if (dotLabelAt) {
      const cam = camera.position;
      if (dotLabelAt.dot(cam) < 1.0) show(dotLabel, false);
      else {
        projected.copy(dotLabelAt).project(camera);
        const w = width, h = height;
        show(dotLabel, true);
        moveTo(dotLabel, `translate(${px(((projected.x + 1) / 2) * w + 8)}, ${px(((1 - projected.y) / 2) * h)}) translate(0, -50%)`);
      }
    }
    renderer.render(scene, camera);
    if (dirty) placeLabels();
    if (dirty || moved) placeMoves();
    dirty = moved = false;
  };
  renderer.setAnimationLoop(draw);

  function drawCountries(p: CountryPaint) {
    const tmp = new THREE.Color();
    const colors = fills.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    for (const c of COUNTRIES) {
      const range = fills.ranges.get(c.id);
      if (!range) continue;
      const own = p.fills.get(c.id);
      tmp.set(own ?? LAND);
      // Zoomed into a city: coalition colours step back so the street map is readable.
      if (streetsShowing && !fillMat.transparent) tmp.lerp(LAND_COLOR, 0.8);
      if (c.id === p.selectedId) tmp.lerp(WHITE, 0.22);
      else if (c.id === p.hoveredId) tmp.lerp(WHITE, 0.15);
      // On satellite imagery only coalition countries are tinted, so the ground stays visible.
      const sat = fillMat.transparent;
      const alpha = !sat ? 1 : streetsShowing ? (own ? 0.1 : 0) : own ? 0.38 : c.id === p.selectedId ? 0.3 : c.id === p.hoveredId ? 0.18 : 0;
      for (let i = range[0]; i < range[1]; i++) colors.setXYZW(i, tmp.r, tmp.g, tmp.b, alpha);
    }
    colors.needsUpdate = true;
    if (p.selectedId !== outlinedId) {
      outlinedId = p.selectedId;
      outline.geometry.dispose();
      const c = p.selectedId ? COUNTRIES.find((x) => x.id === p.selectedId) : undefined;
      outline.geometry = c ? ringSegments([c], 1.0006) : new THREE.BufferGeometry();
    }
  }

  return {
    setStyle(next) {
      style = next;
      if (next === "satellite" && !imagery && !imageryLoading) {
        imageryLoading = true;
        loadImagery("./imagery/", latLonToVec, renderer.capabilities.getMaxAnisotropy(), (m) => { patchGroup.add(m); dirty = true; })
          .then((im) => {
            if (disposed) return im.dispose();
            imagery = im;
            handlers.onImagery?.({ credit: im.credit });
            applyStyle();
          })
          .catch((err: unknown) => handlers.onImagery?.({ error: String(err) }))
          .finally(() => (imageryLoading = false));
      }
      applyStyle();
    },
    paint(p) {
      lastPaint = p;
      drawCountries(p);
      labelClasses = p.labelClasses;
      hoveredId = p.hoveredId;
      dirty = true;
    },
    setHeld(areas) {
      for (const child of [...heldGroup.children]) {
        heldGroup.remove(child);
        (child as THREE.Mesh).geometry.dispose();
        if (child instanceof THREE.Mesh) (child.material as THREE.Material).dispose();
      }
      for (const l of heldLabels) l.el.remove();
      heldLabels.length = 0;
      for (const a of areas) {
        heldGroup.add(shadedLand(a.outline, a.color, 1.00035));
        const front = line(a.front, FRONT_MAT, 1.00055);
        front.computeLineDistances();
        heldGroup.add(front);
        const el = document.createElement("span");
        el.className = "overlay-label held";
        el.textContent = a.label;
        labelLayer.appendChild(el);
        heldLabels.push({ el, at: latLonToVec(a.labelAt.lat, a.labelAt.lon, 1) });
      }
      shadeHeld();
      dirty = true;
    },
    setFront(areas) {
      for (const child of [...frontGroup.children]) {
        frontGroup.remove(child);
        (child as THREE.Mesh).geometry.dispose();
        if (child instanceof THREE.Mesh) (child.material as THREE.Material).dispose();
      }
      for (const l of frontLabels) l.el.remove();
      frontLabels.length = 0;
      for (const a of areas) {
        if (a.taken) frontGroup.add(shadedLand(a.taken, a.color, 1.00038));
        frontGroup.add(line(a.line, a.taken ? FRONT_NOW_MAT : FRONT_MAT, 1.0006).computeLineDistances());
        for (const w of a.arrows) {
          // Points along the arrow (-0.5 to 0.5 of its length) and to its right.
          const p = (along: number, right: number): readonly [number, number] => {
            const q = direct(w.at, w.bearing, along * w.lengthM), r = direct(q, w.bearing + 90, right * w.lengthM);
            return [r.lon, r.lat];
          };
          const ring = [p(-0.5, -0.09), p(0.08, -0.07), p(0.08, -0.22), p(0.5, 0), p(0.08, 0.22), p(0.08, 0.07), p(-0.5, 0.09), p(-0.5, -0.09)];
          const mesh = shadedLand(ring, w.color, 1.0008);
          mesh.renderOrder = 1;
          frontGroup.add(mesh, line(ring.map(([lon, lat]) => ({ lat, lon })), ARROW_EDGE_MAT, 1.00082));
        }
        const el = document.createElement("span");
        el.className = "overlay-label front";
        el.textContent = a.label;
        labelLayer.appendChild(el);
        frontLabels.push({ el, at: latLonToVec(a.labelAt.lat, a.labelAt.lon, 1) });
      }
      shadeHeld();
      dirty = true;
    },
    setOverlays(o) {
      for (const child of [...overlayGroup.children]) {
        if (child === moveGroup || child === routeGroup || child === intelGroup || child === reachGroup || child === trailLines) continue;
        overlayGroup.remove(child);
        (child as THREE.Line).geometry.dispose();
      }
      for (const l of overlayLabels) l.el.remove();
      overlayLabels.length = 0;

      for (const r of o.rings) {
        overlayGroup.add(line(rangeRing(r.center, r.radiusM), RING_MAT));
        overlayGroup.add(marker(r.center, RING_MAT));
        addOverlayLabel(`${formatKm(r.radiusM)}`, direct(r.center, 0, r.radiusM), "ring");
      }
      if (o.measure) {
        overlayGroup.add(marker(o.measure.a, MEASURE_MAT));
        if (o.measure.b) {
          const inv = inverse(o.measure.a, o.measure.b);
          const n = Math.max(8, Math.ceil(inv.distanceM / 20_000));
          const pts: LatLon[] = [];
          for (let i = 0; i <= n; i++) pts.push(direct(o.measure.a, inv.initialBearingDeg, (inv.distanceM * i) / n));
          overlayGroup.add(line(pts, MEASURE_MAT));
          overlayGroup.add(marker(o.measure.b, MEASURE_MAT));
          const mid = direct(o.measure.a, inv.initialBearingDeg, inv.distanceM / 2);
          addOverlayLabel(`${formatKm(inv.distanceM)} · ${formatNm(inv.distanceM)} · ${inv.initialBearingDeg.toFixed(0).padStart(3, "0")}°`, mid, "measure");
        }
      }
      dirty = true;
    },
    flyTo(target, altitude) {
      tween = { from: camera.position.clone(), to: latLonToVec(target.lat, target.lon, 1 + altitude), t: 0 };
    },
    setCursor(cursor) {
      renderer.domElement.style.cursor = cursor;
    },
    setBases(bases) {
      if (sameMarkers(baseMarkers, bases)) return;
      baseMarkers = bases;
      const keep = new Set(bases.map((b) => b.id));
      for (const [id, el] of baseEls) if (!keep.has(id)) { el.remove(); baseEls.delete(id); }
      dirty = true;
    },
    setRoutes(routes) {
      routeLines.show(routes.map((r) => {
        const mat = r.kind === "draft" ? DRAFT_MAT : r.kind === "missile" ? (r.side === "A" ? MISSILE_A_MAT : MISSILE_B_MAT)
          : r.kind === "tanker" ? TANKER_MAT : r.selected ? SELECTED_ROUTE_MAT : r.side === "A" ? ROUTE_A_MAT : ROUTE_B_MAT;
        return { key: r.id, from: [r.points, mat], make: () => {
          const pts: LatLon[] = [];
          for (let i = 0; i + 1 < r.points.length; i++) {
            const a = r.points[i]!, b = r.points[i + 1]!;
            const inv = inverse(a, b);
            const n = Math.max(4, Math.ceil(inv.distanceM / 25_000));
            for (let k = 0; k < n; k++) pts.push(direct(a, inv.initialBearingDeg, (inv.distanceM * k) / n));
          }
          pts.push(r.points[r.points.length - 1]!);
          const ln = line(pts, mat);
          if (mat instanceof THREE.LineDashedMaterial) ln.computeLineDistances();
          return ln;
        } };
      }));
    },
    setMissionDots(list) {
      let n = 0;
      let label: MissionDot | null = null;
      for (const d of list) {
        if (n >= MAX_DOTS) break;
        if (d.interceptor) continue; // its trail shows where it is; a dot would hide the small silhouette
        const i = n++;
        const v = latLonToVec(d.lat, d.lon, 1.0025);
        dotPos[i * 3] = v.x; dotPos[i * 3 + 1] = v.y; dotPos[i * 3 + 2] = v.z;
        const c = d.selected ? DOT_SELECTED : d.kind === "missile" ? (d.side === "A" ? DOT_MISSILE_A : DOT_MISSILE_B) : d.kind === "tanker" ? DOT_TANKER : d.side === "A" ? DOT_A : DOT_B;
        dotCol[i * 3] = c.r; dotCol[i * 3 + 1] = c.g; dotCol[i * 3 + 2] = c.b;
        if (d.label) label = d;
      }
      dotGeom.setDrawRange(0, n);
      dotGeom.attributes["position"]!.needsUpdate = true;
      dotGeom.attributes["color"]!.needsUpdate = true;
      dotGeom.computeBoundingSphere();
      flights = [];
      for (const d of list) {
        if (!d.svg || flights.length >= MAX_FLIGHT_ICONS) continue;
        flights.push({
          at: latLonToVec(d.lat, d.lon, 1.0025),
          ahead: d.next ? latLonToVec(d.next.lat, d.next.lon, 1.0025) : null,
          svg: formationIcon(d.svg, d.count ?? 1, d.kind === "missile" ? "missile" : "aircraft"),
          cls: `flight-icon side-${d.side.toLowerCase()}${d.kind === "missile" ? " missile" : ""}${d.interceptor ? " interceptor" : ""}${d.selected ? " selected" : ""}${d.id ? " clickable" : ""}`,
          id: d.id ?? "",
        });
      }
      // Reach rings: the shape for each radius is made once, then turned so its centre sits on the flight.
      let used = 0;
      reachLabels = [];
      for (const d of list) {
        if (!d.rings?.length || d.kind === "missile") continue;
        const at = latLonToVec(d.lat, d.lon, 1);
        for (const r of d.rings) {
          if (used >= MAX_REACH_RINGS) break;
          let ln = reachLines[used];
          if (!ln) {
            ln = new THREE.Line(undefined, REACH_MATS.sensor);
            ln.frustumCulled = false;
            reachGroup.add(ln);
            reachLines.push(ln);
          }
          const km = Math.max(1, Math.round(r.radiusM / 1000));
          let shape = reachShapes.get(km);
          if (!shape) reachShapes.set(km, (shape = reachShape(km)));
          ln.geometry = shape;
          ln.material = d.selected ? REACH_SELECTED_MATS[r.kind === "weapon" ? d.side : r.kind] : REACH_MATS[r.kind === "weapon" ? d.side : r.kind];
          ln.quaternion.setFromUnitVectors(UP, at);
          ln.visible = true;
          used++;
          // The label sits on the ring's northern edge.
          reachLabels.push({
            at: latLonToVec(Math.min(89.9, d.lat + (km / EARTH_KM) * (180 / Math.PI)), d.lon, 1),
            center: at,
            text: r.label,
            cls: `reach-label ${r.kind === "weapon" ? `side-${d.side.toLowerCase()}` : r.kind}${d.selected ? " selected" : ""}`,
          });
        }
      }
      for (let i = used; i < reachLines.length; i++) reachLines[i]!.visible = false;
      // The selected flight's labels win when labels would overlap.
      reachLabels.sort((a, b) => Number(b.cls.endsWith("selected")) - Number(a.cls.endsWith("selected")));
      if (label) {
        setText(dotLabel, label.label!);
        dotLabelAt = latLonToVec(label.lat, label.lon, 1);
      } else {
        dotLabelAt = null;
        show(dotLabel, false);
      }
    },
    kmPerPixel() {
      return ((camera.position.length() - 1) * 2 * Math.tan((camera.fov * Math.PI) / 360) * EARTH_KM) / Math.max(1, height);
    },
    middle: () => ({ ...vecToLatLon(camera.position), km: (camera.position.length() - 1) * EARTH_KM }),
    rest(on) { if (on) renderer.setAnimationLoop(null); else { dirty = true; renderer.setAnimationLoop(draw); } },
    setIntercepts(d) {
      let n = 0;
      for (const tr of d.trails) {
        const last = tr.points.length - 1;
        if (last < 1 || n + last * 2 > MAX_TRAIL_POINTS) continue;
        const c = TRAIL_COLORS[tr.side];
        let a = latLonToVec(tr.points[0]!.lat, tr.points[0]!.lon, 1.0015);
        for (let i = 1; i <= last; i++) {
          const b = latLonToVec(tr.points[i]!.lat, tr.points[i]!.lon, 1.0015);
          // Faint at the launcher, bright behind the missile.
          for (const [v, k] of [[a, i - 1], [b, i]] as const) {
            trailPos.set([v.x, v.y, v.z], n * 3);
            trailCol.set([c.r, c.g, c.b, tr.fade * (0.25 + 0.75 * (k / last))], n * 4);
            n++;
          }
          a = b;
        }
      }
      if (n > 0 || trailGeom.drawRange.count > 0) {
        trailGeom.setDrawRange(0, n);
        trailGeom.attributes["position"]!.needsUpdate = true;
        trailGeom.attributes["color"]!.needsUpdate = true;
      }
      bursts = d.bursts.map((b) => ({ at: latLonToVec(b.lat, b.lon, 1.0025), b }));
      launchLabels = d.labels.map((l) => ({ at: latLonToVec(l.lat, l.lon, 1.0025), l }));
    },
    setIntelRings(rings) {
      ringLines.show(rings.map((r) => ({
        key: `${r.kind} ${r.center.lat} ${r.center.lon} ${r.radiusM}`, from: [], make: () => {
          const mat = r.kind === "danger" ? DANGER_MAT : r.kind === "error" ? ERROR_MAT : r.kind === "frame" ? FRAME_MAT : r.kind === "target" ? TARGET_MAT : r.kind === "jam" ? JAM_MAT : r.kind === "watch" ? WATCH_MAT : r.kind === "cap" ? CAP_MAT : SENSOR_MAT;
          const ln = line(rangeRing(r.center, r.radiusM, r.radiusM > 50_000 ? 180 : 72), mat);
          if (mat instanceof THREE.LineDashedMaterial) ln.computeLineDistances();
          return ln;
        },
      })));
    },
    setClouds(cells, sizeDeg) {
      for (const child of [...cloudGroup.children]) {
        cloudGroup.remove(child);
        (child as THREE.Mesh).geometry.dispose();
      }
      if (cells.length) {
        const h = sizeDeg * 1.1;
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        for (const c of cells) {
          const base = pos.length / 3;
          // A 3 x 3 grid per square, so the patch follows the curve of the Earth.
          for (let i = 0; i <= 2; i++) {
            for (let j = 0; j <= 2; j++) {
              const v = latLonToVec(c.lat - h + i * h, c.lon - h + j * h, 1.001);
              pos.push(v.x, v.y, v.z);
              uv.push(j / 2, i / 2);
            }
          }
          for (let i = 0; i < 2; i++) {
            for (let j = 0; j < 2; j++) {
              const a = base + i * 3 + j;
              idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
            }
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        const mesh = new THREE.Mesh(g, cloudMat);
        mesh.renderOrder = 2;
        cloudGroup.add(mesh);
      }
    },
    setCoverage(c) {
      for (const child of [...seenGroup.children]) {
        seenGroup.remove(child);
        const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
      if (c) {
        const mesh = new THREE.Mesh(boxPatch(c.box), new THREE.MeshBasicMaterial({ map: coverageTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        mesh.renderOrder = 1;
        seenGroup.add(mesh);
      }
    },
    setMovements(moves) {
      const before = moveLabels.length;
      moveLabels.length = 0;
      const lines: KeptLine[] = [];
      const keep = new Set<string>();
      for (const m of moves) {
        // The route, leg by leg (one leg for a straight move), drawn along the curve of the Earth.
        const path = m.path && m.path.length >= 2 ? m.path : [m.from, m.to];
        lines.push({ key: `${m.svg ? "unit" : "group"} ${m.id}`, from: [m.path && m.path.length >= 2 ? m.path : null, m.from, m.to, m.side], make: () => {
          const pts: LatLon[] = [];
          for (let k = 1; k < path.length; k++) {
            const inv = inverse(path[k - 1]!, path[k]!);
            const n = Math.max(2, Math.ceil(inv.distanceM / 20_000));
            for (let i = k === 1 ? 0 : 1; i <= n; i++) pts.push(direct(path[k - 1]!, inv.initialBearingDeg, (inv.distanceM * i) / n));
          }
          return line(pts, m.side === "A" ? MOVE_A_MAT : MOVE_B_MAT).computeLineDistances();
        } });
        const legs: { from: LatLon; inv: ReturnType<typeof inverse>; start: number }[] = [];
        let total = 0;
        for (let k = 1; k < path.length; k++) {
          const inv = inverse(path[k - 1]!, path[k]!);
          legs.push({ from: path[k - 1]!, inv, start: total });
          total += inv.distanceM;
        }
        if (!m.label) continue; // groups at sea: their own marker moves, so no extra label
        const done = total * m.progress;
        let leg = legs[0]!;
        for (const l of legs) if (l.start <= done) leg = l;
        const into = Math.min(leg.inv.distanceM, done - leg.start);
        const at = direct(leg.from, leg.inv.initialBearingDeg, into);
        const key = `${m.svg ? "icon" : "dot"}:${m.id}`;
        keep.add(key);
        let el = moveEls.get(key);
        if (!el) {
          el = document.createElement("span");
          el.dataset["id"] = m.id;
          if (m.svg) {
            // Opens on press, not on release: the icon moves while the clock runs and could slip away before the release.
            el.addEventListener("pointerdown", (e) => {
              e.stopPropagation();
              if (e.button === 0) handlers.onUnitClick?.(m.id);
            });
            el.addEventListener("click", (e) => e.stopPropagation());
          }
          labelLayer.appendChild(el);
          moveEls.set(key, el);
        }
        if (el.title !== m.label) el.title = m.label;
        let ahead: THREE.Vector3 | null = null;
        if (m.svg) {
          const cls = `move-icon side-${m.side.toLowerCase()}${m.selected ? " selected" : ""}`;
          if (el.className !== cls) el.className = cls;
          const html = formationIcon(m.svg, m.count ?? 1, "aircraft");
          if (el.dataset["svg"] !== html) { el.innerHTML = html; el.dataset["svg"] = html; }
          const nx = direct(leg.from, leg.inv.initialBearingDeg, Math.min(leg.inv.distanceM, into + 50_000));
          ahead = latLonToVec(nx.lat, nx.lon, 1);
        } else {
          const cls = `move-dot side-${m.side.toLowerCase()}`;
          if (el.className !== cls) el.className = cls;
          if (el.textContent !== m.label) el.textContent = m.label;
        }
        moveLabels.push({ el, at: latLonToVec(at.lat, at.lon, 1), ahead });
      }
      for (const [key, el] of moveEls) if (!keep.has(key)) { el.remove(); moveEls.delete(key); }
      moveLines.show(lines);
      if (before || moveLabels.length) moved = true;
    },
    dispose(): void {
      disposed = true;
      imagery?.dispose();
      streets.dispose();
      photos.dispose();
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("wheel", onWheel);
      for (const l of [labelLayer, flyLayer]) l.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      scene.traverse((obj) => {
        const mesh = obj as Partial<THREE.Mesh>;
        mesh.geometry?.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      labelLayer.remove();
      flyLayer.remove();
    },
  };

  function addOverlayLabel(text: string, at: LatLon, cls: string) {
    const el = document.createElement("span");
    el.className = "overlay-label " + cls;
    el.textContent = text;
    labelLayer.appendChild(el);
    overlayLabels.push({ el, at: latLonToVec(at.lat, at.lon, 1) });
  }
}

const FRONT_MAT = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.0022, gapSize: 0.0014 });
const FRONT_NOW_MAT = new THREE.LineBasicMaterial({ color: 0xfff2b0 });
const ARROW_EDGE_MAT = new THREE.LineBasicMaterial({ color: 0x0b1622 });
const ROUTE_A_MAT = new THREE.LineBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.55 });
const ROUTE_B_MAT = new THREE.LineBasicMaterial({ color: 0xff8a75, transparent: true, opacity: 0.55 });
const SELECTED_ROUTE_MAT = new THREE.LineBasicMaterial({ color: 0xffe08a });
const TANKER_MAT = new THREE.LineDashedMaterial({ color: 0x9be7c4, dashSize: 0.003, gapSize: 0.003, transparent: true, opacity: 0.7 });
const MISSILE_A_MAT = new THREE.LineDashedMaterial({ color: 0x9fd0ff, dashSize: 0.002, gapSize: 0.002 });
const MISSILE_B_MAT = new THREE.LineDashedMaterial({ color: 0xff6b4a, dashSize: 0.002, gapSize: 0.002 });
const DRAFT_MAT = new THREE.LineDashedMaterial({ color: 0xffe08a, dashSize: 0.005, gapSize: 0.003 });
const DOT_A = new THREE.Color(0x8fc1ff), DOT_B = new THREE.Color(0xff9a88), DOT_TANKER = new THREE.Color(0x9be7c4);
const DOT_MISSILE_A = new THREE.Color(0xd8ecff), DOT_MISSILE_B = new THREE.Color(0xffc04a), DOT_SELECTED = new THREE.Color(0xffe08a);

/** Reach rings: weapons in the side's icon colour, jamming green, sensors cyan; the selected flight's brighter, its weapon ring yellow. */
const MAX_REACH_RINGS = 400;
const MAX_TRAIL_POINTS = 24_000;
/** Interceptors: brighter than anything else a side has in the air. */
const TRAIL_COLORS = { A: new THREE.Color(0x7ff6ff), B: new THREE.Color(0xffe14d) } as const;
const EARTH_KM = 6371;
const OVERLAY_R = 1.0015;
const UP = new THREE.Vector3(0, 1, 0);
const reachMat = (color: number, opacity: number) =>
  new THREE.LineDashedMaterial({ color, dashSize: 1, gapSize: 0.8, transparent: true, opacity, depthWrite: false });
// Weapon rings take the colour of the aircraft icons, which stands out on both coalitions' fills.
const REACH_COLORS = { A: 0xd6e8ff, B: 0xffc4b8, jam: 0x6fe3a0, sensor: 0x9ef0ff } as const;
type ReachKey = keyof typeof REACH_COLORS;
const REACH_MATS = Object.fromEntries(
  Object.entries(REACH_COLORS).map(([k, c]) => [k, reachMat(c, 0.85)]),
) as Record<ReachKey, THREE.LineDashedMaterial>;
const REACH_SELECTED_MATS = {
  ...(Object.fromEntries(Object.entries(REACH_COLORS).map(([k, c]) => [k, reachMat(c, 1)])) as Record<ReachKey, THREE.LineDashedMaterial>),
  A: reachMat(0xffe08a, 1),
  B: reachMat(0xffe08a, 1),
};

/**
 * A circle of the given radius around the north pole of a unit sphere, as a closed line with dash
 * distances. Bigger rings get more dashes, but never fewer than 24 or more than 96, so a small bomb
 * ring and a long-range missile ring both read as dashed at any zoom.
 */
function reachShape(radiusKm: number): THREE.BufferGeometry {
  const a = Math.min(Math.PI * 0.999, radiusKm / EARTH_KM);
  const n = 128;
  const dashes = Math.max(24, Math.min(96, Math.round(radiusKm / 6)));
  const pos = new Float32Array((n + 1) * 3);
  const dist = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * Math.PI * 2;
    // At the overlay layer's height (as line() draws), so the country fills don't hide it.
    pos[i * 3] = OVERLAY_R * Math.sin(a) * Math.cos(f);
    pos[i * 3 + 1] = OVERLAY_R * Math.cos(a);
    pos[i * 3 + 2] = OVERLAY_R * Math.sin(a) * Math.sin(f);
    dist[i] = (i / n) * dashes * 1.8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("lineDistance", new THREE.BufferAttribute(dist, 1));
  g.computeBoundingSphere();
  return g;
}

/** A soft round dot, so mission markers are circles rather than squares. */
function dotTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fff";
  g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** What the coverage map looks like, by class: not seen, last eight hours, last two hours, now. Also in styles.css (.seen-legend). */
const SEEN_COLORS = [[0, 0, 0, 0], [120, 130, 255, 62], [64, 170, 255, 92], [70, 240, 190, 120]] as const;

/** The coverage squares as a picture, one pixel each. */
function coverageTexture(c: Coverage): THREE.Texture {
  const px = new Uint8Array(c.cols * c.rows * 4);
  c.cells.forEach((k, i) => px.set(SEEN_COLORS[k] ?? SEEN_COLORS[0], i * 4));
  const t = new THREE.DataTexture(px, c.cols, c.rows, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A patch of the Earth between two latitudes and two longitudes, just above the ground, that follows its curve. */
function boxPatch(b: Coverage["box"]): THREE.BufferGeometry {
  const n = 40;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const v = latLonToVec(b.s + ((b.n - b.s) * i) / n, b.w + ((b.e - b.w) * j) / n, 1.0008);
      pos.push(v.x, v.y, v.z);
      uv.push(j / n, i / n);
      if (i < n && j < n) {
        const a = i * (n + 1) + j;
        idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const WATCH_MAT = new THREE.LineBasicMaterial({ color: 0x46f0be, transparent: true, opacity: 0.95 });
/** How far the missiles of a standing air patrol reach from its place. */
const CAP_MAT = new THREE.LineDashedMaterial({ color: 0x7fb8ff, dashSize: 0.0022, gapSize: 0.0012 });
const DANGER_MAT = new THREE.LineBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.75 });
const ERROR_MAT = new THREE.LineDashedMaterial({ color: 0xffb0a0, dashSize: 0.0015, gapSize: 0.0015 });
const SENSOR_MAT = new THREE.LineDashedMaterial({ color: 0x9ef0ff, dashSize: 0.002, gapSize: 0.0015 });
const TARGET_MAT = new THREE.LineBasicMaterial({ color: 0xffe08a });
const FRAME_MAT = new THREE.LineDashedMaterial({ color: 0xd9b8ff, dashSize: 0.002, gapSize: 0.0015 });
/** How far a jamming aircraft's jamming reaches. */
const JAM_MAT = new THREE.LineBasicMaterial({ color: 0x6fe3a0, transparent: true, opacity: 0.8 });

/** A soft white blob for cloud patches. */
function cloudTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.5, "rgba(240,244,250,0.45)");
  grad.addColorStop(1, "rgba(240,244,250,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Where a base goes when its own place is taken, in steps of about its own size. */
const BASE_NUDGES: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]];
/** Ships of your own may go further, so two carriers in one port still show as two icons. */
const SHIP_NUDGES: readonly (readonly [number, number])[] = [
  ...BASE_NUDGES, [1, -1], [-1, 1],
  [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [2, -1], [-2, 1], [1, 2], [-1, -2], [1, -2], [-1, 2], [2, 2], [-2, -2], [2, -2], [-2, 2],
];
/** Escort icons around a group's main icon (pixels from its centre): a screen in front and to the sides. */
const ESCORT_SLOTS: readonly (readonly [number, number])[] = [[-25, 15], [25, 15], [0, -28], [-28, -12], [28, -12], [0, 29]];
const ESCORT_HALF = 10;
/** Half the size of a group with escorts, for keeping markers apart. */
const FORMATION_HALF = 40;
const attr = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const RING_MAT = new THREE.LineBasicMaterial({ color: 0xffc857 });
const MEASURE_MAT = new THREE.LineBasicMaterial({ color: 0x9ef0ff });
const MOVE_A_MAT = new THREE.LineDashedMaterial({ color: 0x8fc1ff, dashSize: 0.004, gapSize: 0.003 });
const MOVE_B_MAT = new THREE.LineDashedMaterial({ color: 0xff9a88, dashSize: 0.004, gapSize: 0.003 });

/** Land laid over the map in one colour, from a closed outline [lon, lat]. */
function shadedLand(outline: readonly (readonly [number, number])[], color: string, radius: number): THREE.Mesh {
  const pos: number[] = [];
  const pts = outline.slice(0, -1).map(([lon, lat]) => new THREE.Vector2(lon, lat));
  for (const tri of THREE.ShapeUtils.triangulateShape(pts, [])) subdivide(pts[tri[0]!]!, pts[tri[1]!]!, pts[tri[2]!]!, pos, 0, radius);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
}

function line(points: readonly LatLon[], mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial, radius = 1.0015): THREE.Line {
  const v = points.map((p) => latLonToVec(p.lat, p.lon, radius));
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), mat);
}

/** A small cross at a point, sized in kilometres so it stays visible but not huge. */
function marker(p: LatLon, mat: THREE.LineBasicMaterial): THREE.LineSegments {
  const s = 15_000;
  const pts = [direct(p, 0, s), direct(p, 180, s), direct(p, 90, s), direct(p, 270, s)];
  const v = pts.map((q) => latLonToVec(q.lat, q.lon, 1.0015));
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(v), mat);
}

export function formatKm(m: number): string {
  return m >= 100_000 ? `${Math.round(m / 1000).toLocaleString("en-US")} km` : `${(m / 1000).toFixed(1)} km`;
}
export function formatNm(m: number): string {
  return `${Math.round(m / 1852).toLocaleString("en-US")} nm`;
}

function findCountry(p: LatLon): Country | null {
  return countryAt(p.lat, p.lon) ?? null;
}

/** Every country as triangles on the sphere, with one colour per vertex so painting is cheap. */
function buildFills(): { mesh: THREE.Mesh; ranges: Map<string, [number, number]> } {
  const pos: number[] = [];
  const ranges = new Map<string, [number, number]>();
  for (const c of COUNTRIES) {
    const start = pos.length / 3;
    for (const poly of c.polygons) {
      const [outer, ...holes] = poly.map((ring) => {
        const pts = ring.map(([lon, lat]) => new THREE.Vector2(lon, lat));
        if (pts.length > 1 && pts[0]!.equals(pts[pts.length - 1]!)) pts.pop();
        return pts;
      });
      if (!outer || outer.length < 3) continue;
      const all = [outer, ...holes].flat();
      for (const tri of THREE.ShapeUtils.triangulateShape(outer, holes)) {
        subdivide(all[tri[0]!]!, all[tri[1]!]!, all[tri[2]!]!, pos);
      }
    }
    ranges.set(c.id, [start, pos.length / 3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 4), 4));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  return { mesh, ranges };
}

/**
 * Splits a longitude/latitude triangle until its edges are short, then puts it on the sphere.
 * Whether an edge is split depends only on that edge, so two triangles that share an edge always
 * split it the same way. That leaves no cracks between them.
 */
function subdivide(a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, out: number[], depth = 0, radius = 1.0002): void {
  const long = (p: THREE.Vector2, q: THREE.Vector2) => depth < 12 && p.distanceTo(q) > MAX_EDGE_DEG;
  const mid = (p: THREE.Vector2, q: THREE.Vector2) => p.clone().add(q).multiplyScalar(0.5);
  const lab = long(a, b), lbc = long(b, c), lca = long(c, a);
  const n = Number(lab) + Number(lbc) + Number(lca);
  const d = depth + 1;
  if (n === 0) {
    for (const p of [a, b, c]) {
      const v = latLonToVec(p.y, p.x, radius);
      out.push(v.x, v.y, v.z);
    }
  } else if (n === 3) {
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    subdivide(a, ab, ca, out, d, radius); subdivide(ab, b, bc, out, d, radius);
    subdivide(ca, bc, c, out, d, radius); subdivide(ab, bc, ca, out, d, radius);
  } else if (n === 1) {
    // Rotate so the long edge is (p, q).
    const [p, q, r] = lab ? [a, b, c] : lbc ? [b, c, a] : [c, a, b];
    const m = mid(p, q);
    subdivide(p, m, r, out, d, radius); subdivide(m, q, r, out, d, radius);
  } else {
    // Two long edges: rotate so they are (p, q) and (q, r); (r, p) stays whole.
    const [p, q, r] = !lca ? [a, b, c] : !lab ? [b, c, a] : [c, a, b];
    const pq = mid(p, q), qr = mid(q, r);
    subdivide(pq, q, qr, out, d, radius); subdivide(p, pq, qr, out, d, radius); subdivide(p, qr, r, out, d, radius);
  }
}

function ringSegments(countries: readonly Country[], radius: number): THREE.BufferGeometry {
  const v: number[] = [];
  for (const c of countries) {
    for (const poly of c.polygons) {
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++) {
          const a = latLonToVec(ring[i - 1]![1], ring[i - 1]![0], radius);
          const b = latLonToVec(ring[i]![1], ring[i]![0], radius);
          v.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return g;
}

/** A sphere built from latitude/longitude rows, matching latLonToVec. */
function buildSphere(lonSegments: number, latSegments: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= latSegments; j++) {
    const lat = 90 - (180 * j) / latSegments;
    for (let i = 0; i <= lonSegments; i++) {
      const lon = -180 + (360 * i) / lonSegments;
      const v = latLonToVec(lat, lon, 1);
      pos.push(v.x, v.y, v.z);
      uv.push(i / lonSegments, (lat + 90) / 180);
    }
  }
  const row = lonSegments + 1;
  for (let j = 0; j < latSegments; j++) {
    for (let i = 0; i < lonSegments; i++) {
      const a = j * row + i, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildGrid(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x3d6b85, transparent: true, opacity: 0.22 });
  for (let lat = -75; lat <= 75; lat += 15) {
    const pts: THREE.Vector3[] = [];
    for (let lon = -180; lon <= 180; lon += 1) pts.push(latLonToVec(lat, lon, 1.0003));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }
  for (let lon = -180; lon < 180; lon += 15) {
    const pts: THREE.Vector3[] = [];
    for (let lat = -90; lat <= 90; lat += 1) pts.push(latLonToVec(lat, lon, 1.0003));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }
  return group;
}

function buildAtmosphere(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { color: { value: new THREE.Color(0x4fa8d8) } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = 1.0 - abs(dot(vNormal, vView));
        gl_FragColor = vec4(color, pow(rim, 4.0) * 0.7);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1.035, 64, 48), material);
}

function raySphere(ray: THREE.Ray, radius: number): THREE.Vector3 | null {
  const o = ray.origin, d = ray.direction;
  const b = o.dot(d);
  const c = o.dot(o) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t < 0 ? null : o.clone().addScaledVector(d, t);
}

/** Display-only conversion. Longitude 0 faces +Z, 90°E faces +X, north is +Y. */
export function latLonToVec(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.sin(lon),
    radius * Math.sin(lat),
    radius * Math.cos(lat) * Math.cos(lon),
  );
}

export function vecToLatLon(v: THREE.Vector3): LatLon {
  const n = v.clone().normalize();
  return { lat: THREE.MathUtils.radToDeg(Math.asin(n.y)), lon: THREE.MathUtils.radToDeg(Math.atan2(n.x, n.z)) };
}
