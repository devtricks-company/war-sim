import { create } from "zustand";
import { isPodMissile,
  airAsw, assign, CAMPAIGN_BY_ID, campaignFor, COUNTRY_BY_ID, EMPTY_SETUP, forceOnMap, GULF, ISO3_TO_NUMERIC, isControlled, regionOf, REGION_BY_ID, sideOf, toggleControl, WORLD,
  forcesOf, EMPTY_SCENARIO, ScenarioSchema, type BuildKind, type Campaign, type Control, type Region, type Scenario, type Side, type SwapSensorId, type WarSetup,
} from "../data";
import {
  applyOrder, BUILD_NAME, createGame, widen, orderBuildBase, weaponsFor, orderFlight, orderLaunch, orderPackage, orderSail, orderShipSail, orderUnitMove, orderCargo, orderHaul, orderHaulBack, orderMoveBack, bringWay, storeName, quickestWay, lowMagazines, moveRoomWarning, planUnitMoves, planFlight, planLaunch, planPackage, bestSensor, fittedSensor,
  orderCancel, planRetarget, retargetable, requestPhoto, seaPatrolOf, sensorOf, singleAttack, weaponChoices, step, suggestPackage, targetFromBase, targetFromContact, targetFromPoint,
  type Deployment, type DUnit, type Element, type Outcome, type Package, type PackagePlan, type PackageStyle, type Plan, type SideOf, type StrikeRole,
  type StrikeTarget, type Task, type World, type FlightOrder, type CancelOrder, type CargoOrder, type HaulOrder, type RaidPlan,
  ENGINE_VERSION, NOT_YET, airPicture, beforeWar, clockText, depotAt, orderControl, orderFireMode, orderHide, orderRepair, orderWatch, orderUnwatch, orderCap, orderUncap, capOf, CAP_RULES, CAP_TARGETS, engageList, gearChoices, missionAt, planPatrolStrike, strikeLeft, strikeLoad, type CapOrder, type CapTarget, type PatrolStrikeOrder, type PatrolStrikePlan, orderChecks, orderRaid, orderRaidHome, planRaid, raidArms, raidProblem, raidTargets, isFlotilla, bestLooker, distanceM, replay, warStatus, closedFor, type FireMode, type Mission, type Order, type WarStatus,
  busyCount, orderShips, orderSub, seaState, type ShipsOrder, type SubOrder, orderCoast, orderFront, type CoastOrder, type FrontOrder,
  campaignOf, madeId, scenarioFiles, scenarioFrom, scenarioPreview, scenarioProblems, scenarioStart, type TrialRun,
} from "../sim";
import { EQUIPMENT_BY_ID } from "../data";
import type { LatLon } from "../shared";
import type { MapStyle } from "../render";
import { baseSide, formatDuration, seenLeadShip, visibleSides } from "./deployView";
import type { BringGroup } from "./bringView";
import type { SavedGame } from "./savegame";
import { isFriendlyBase } from "./baseView";
import { saveScenario } from "./saved";
import { codeIn, fromBase64Url, readScenario, tidied, toBase64Url } from "./share";
import { playTrial } from "./trialRunner";
import { isoOf, withBase, withCountry, withPlace, withUnit } from "./scenarioEdit";

/** Interface state. Battle state will live in the simulation and arrive as belief (step 5). */
export type Tool = "select" | "measure" | "ring" | "move" | "sail" | "build" | "target" | "photo" | "strike" | "watch" | "cap" | "squadron";

/** The three parts of Find targets: what you know, areas you keep in sight, and looking once. */
export type ReconTab = "intelligence" | "surveillance" | "reconnaissance";

/** A whole squadron about to be sent on patrol: the region (its middle, and the base or ships there, if any), how large, which squadron, and how it flies. */
export interface SquadDraft {
  at: LatLon | null; base: string | null; name: string; radiusKm: number;
  /** One flight after the other, instead of all together. */
  turns: boolean;
  /** The squadron the player picked; null: the one suggested first. */
  unit: string | null;
  resume: boolean;
}

/** What the fighters of a patrol take and go for: an air-to-air missile (null: the usual one of their type), and the kinds of target. */
export interface PatrolGear { weapon: string | null; engage: CapTarget[] }

/** The same as part of an order: nothing is written where it is the usual. A missile that this aircraft type does not carry is left out. */
export function gearOrder(g: PatrolGear, equipment?: string): { weapon?: string; engage?: CapTarget[] } {
  const engage = engageList(g.engage);
  const carried = !!g.weapon && (!equipment || gearChoices(equipment).some((x) => x.id === g.weapon));
  return { ...(carried && g.weapon ? { weapon: g.weapon } : {}), ...(engage ? { engage } : {}) };
}

/** A strike package being put together (step 7). */
/** The two kinds of missiles that a base keeps for its ground units: for air defence batteries, and for rocket launchers (HIMARS, M270). */
export type StoreKind = "air-defence" | "rockets";
/** The open list to send missiles away from a base. */
export interface MissilePlan { base: string; kind: StoreKind }
/** What a player sends to a base in one order: units of one type from several bases, or one type of missiles or bombs. */
export type BringPick = { unit: string; count: number } | { country: string; from: string; weapon: string; amount: number };
/** The window to bring equipment to a base: what it shows first, whether the clock ran before, and what the last order said. */
export interface BringTo { base: string; group: BringGroup | "all" | "coming"; pick: string | null; resume: boolean; said: { ok: boolean; text: string } | null }

export interface StrikeDraft {
  pkg: Package;
  plan: Outcome<PackagePlan> | null;
  resume: boolean;
  /** How the game suggests the package: the usual way, or as a joint attack (decoys, jamming, Wild Weasels, stealth bombers). */
  style?: PackageStyle;
}

/** An attack on ships being planned: which flotillas or ships go out, and after which enemy ships (a contact id). */
export interface RaidDraft {
  units: string[];
  target: string | null;
  resume: boolean;
}

/** A satellite photo being asked for: which satellite fleet, and where. */
export interface PhotoDraft {
  unit: string;
  point: LatLon | null;
  resume: boolean;
}

/**
 * A mission being planned in the panel: what flies or fires, and where, before it is launched.
 * Mode "retarget" is new orders for a flight already out (`mission`): only the point and the hours change.
 * Mode "attack" sends a patrol in the air (`mission`) to hit a target with the strike weapon it carries.
 */
export interface Draft {
  unit: string;
  mode: "flight" | "launch" | "retarget" | "attack";
  /** The flight given new orders (modes "retarget" and "attack"). */
  mission?: string;
  task: Task;
  weapon: string | null;
  count: number;
  loiterH: number;
  /** The sensor the player picked, for aircraft that swap sensors; without it the game picks one that fits the weather. */
  sensor?: SwapSensorId;
  /** Go down over the point for a close look, for drones that patrol the sea. */
  low?: boolean;
  /** For a fighter patrol: its air-to-air missile (null: the usual one), and what it goes for. */
  airWeapon?: string | null;
  engage?: CapTarget[];
  /** For a patrol: a bomb or missile it carries besides, for a target you give it later. */
  carry?: string | null;
  /** Mode "attack": how many of its weapons it uses, and what the attack looks like. */
  weapons?: number;
  attack?: Outcome<PatrolStrikePlan> | null;
  target: { lat: number; lon: number } | null;
  /** What is attacked there (an enemy base, a target found, or a point), for a strike or a missile launch. */
  strikeTarget?: StrikeTarget | null;
  /** The plan for the current choices, or why it is not possible. */
  plan: Outcome<Plan> | null;
  /** Whether the clock was running before planning paused it. */
  resume: boolean;
}

/** Who commands what in a war (step 10): your side, the countries you run yourself, or two players taking turns. */
export interface WarChoice {
  player: Side;
  control: Control;
  /** Two players on this computer: game hours that pass after both have planned. */
  turnHours?: number;
}

/** How long a turn may be with two players, in game hours. */
export const TURN_HOURS = [1, 3, 6, 12] as const;

/** Two players on one computer, taking turns (step 10). */
export interface Turns {
  who: Side;
  /** cover: the screen is hidden while the computer changes hands. report: what happened since the last turn. plan: orders. */
  phase: "cover" | "report" | "plan";
  /** Game hours that pass after both have planned. */
  hours: number;
  /** Countries people command (map ids). The computer plays the rest. */
  people: string[];
  /** When the last stretch of time started: the report tells what happened since. */
  sinceS: number;
  round: number;
  /** Before the war: the side that wants it to start. It starts when the time of this turn has passed. */
  begin?: Side;
}

/** A war being played against goals (step 9). */
export interface War {
  campaign: Campaign;
  /** Who commands what, to play the same war again. */
  choice: WarChoice;
  /** Countries the computer played at the start (ISO3): with the orders, all a replay needs. */
  startAi: readonly string[];
  /** When the war began: its days and the replay count from here. */
  startS: number;
  /** Every order given, for the replay and the share link. */
  orders: Order[];
  phase: "briefing" | "playing" | "ended" | "replay";
  status: WarStatus;
  /** The world when the war began and then about every game hour, for the replay's time slider. */
  snaps: World[];
  /** The world when the war ended. */
  final: World | null;
  replayT: number;
  /** Opened from someone's share link. */
  shared: boolean;
  /** Started from the scenario builder: the place of the scenario in "Your scenarios", to go back to it. */
  draftId?: string;
  /** The older engine this war was begun with, when it was saved and goes on with a newer one. */
  engine?: string;
}

/** The close 3D view: whose place it is ("base:..." or "grp:...", or "point"), and the strike or attack it plays. */
export interface View3d { target: string; mission: string | null; /** Counts up, so that the same attack can be asked for again. */ n: number }

/** The scenario builder (step 13): the war being made, and what its panel shows. */
export interface Building {
  scenario: Scenario;
  /** Its place in "Your scenarios": every change is kept there at once. */
  id: string;
  tab: BuildTab;
  /** The country whose forces are open, by ISO3. */
  country: string | null;
  /** The goal whose bases are picked on the map, by its place in the list. */
  picking: number | null;
  /** Wars the computer played against itself to try out the goals; `key` says for which version of the scenario. */
  trial: Trial | null;
}
export type BuildTab = "sides" | "forces" | "goals" | "share";
/** `hours`: game hours played so far in the wars that are not over yet. */
export interface Trial { key: string; of: number; runs: TrialRun[]; hours: number; running: boolean }
/** How many wars a trial plays. */
export const TRIAL_WARS = 6;

/** Clock speeds: game seconds per real second. */
export const SPEEDS = [1, 10, 60, 600, 3600] as const;
/** What a click on a country does in the select tool. */
export type Brush = "inspect" | Side | "neutral";

/** What the player can call off: a strike, a mission, the move of a unit, or trucks with missiles. */
export type AskOrder = CancelOrder | { unit: string } | { haul: string };
/** Where the question is shown: on a card of the panel on the right, in the Operations list, or in the drawer on the left. */
export type AskWhere = "card" | "ops" | "drawer";

export interface UiState {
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
  /** While the clock runs: a long jump goes on as fast as the computer can, up to this game time. */
  skipTo: number | null;
  /** Game seconds per real second. */
  speed: number;
  /** performance.now() when the world was last stepped, so the map can move smoothly between steps. */
  steppedAt: number;
  draft: Draft | null;
  selectedMissionId: string | null;
  /** The Operations list at the bottom: shown or hidden. Only the Show/Hide button changes it, so the choice sticks. */
  opsOpen: boolean;
  /** Reconnaissance panel (step 6). */
  reconOpen: boolean;
  reconTab: ReconTab;
  /** Areas your sensors saw lately, coloured on the map. */
  showSeen: boolean;
  /** The standing air patrol whose mark on the map was clicked last. */
  capFocus: string | null;
  /** The war being played, if any (step 9). Free play has none. */
  war: War | null;
  /** Two players taking turns, in a war or in free play; null with one player. */
  turns: Turns | null;
  /** The place of this game among the saved games; null while none is played. */
  game: string | null;
  /** The start screen, shown until the player picks the war or free play. */
  welcome: boolean;
  /** The scenario builder, when it is open (step 13). The map shows the start of the war being made. */
  build: Building | null;
  /** The page with scenarios: yours and the picked ones. */
  scenariosOpen: boolean;
  /** A made war about to be played: who you command is asked first. From a link, a list or the builder. */
  card: { scenario: Scenario; id?: string } | null;
  /** Results window over the map: strikes, enemy waves and losses, each with "Why?" (step 8). */
  resultsOpen: boolean;
  /** The close 3D view of a base (step 16), if it is open. */
  view3d: View3d | null;
  /** The open drawer's aircraft, weapon, vehicle or ship is shown in 3D beside it. Stays on for the next item until the drawer closes. */
  model3d: boolean;
  /** The whole war in 3D instead of on the map: what goes on, and every engagement as it happens. */
  war3d: boolean;
  /** Engagements that just happened are shown by themselves in the 3D views, while the clock waits. */
  auto3d: boolean;
  /** The base in the middle of a map that is zoomed in on it: the map offers its 3D view. */
  near3d: string | null;
  /** Supplies and repairs: damaged bases, stocks and deliveries, and how firm each partner is (step 11). */
  suppliesOpen: boolean;
  /** Contact picked in the reconnaissance panel or on the map. */
  selectedContactId: string | null;
  /** A strike the player asked to cancel, waiting for "Yes, cancel it" (the clock is paused meanwhile). */
  cancelAsk: { order: AskOrder; resume: boolean; where: AskWhere } | null;
  photoDraft: PhotoDraft | null;
  /** An attack by fast boats, or by a warship, on enemy ships. */
  raidDraft: RaidDraft | null;
  /** A squadron about to be sent on patrol over a region. */
  squadDraft: SquadDraft | null;
  /** The missile and the targets of the next air patrol or squadron you order. */
  patrolGear: PatrolGear;
  setPatrolGear(p: Partial<PatrolGear>): void;
  /** With both coalitions under your control: whose intelligence to show. */
  intelView: Side;
  /** Clouds drawn on the map. */
  showClouds: boolean;
  strike: StrikeDraft | null;
  selectedBaseId: string | null;
  /** Unit waiting for a destination while the Move tool is on. */
  movingUnitId: string | null;
  /** How many of the moving unit to send (null: all of it). */
  moveCount: number | null;
  specId: string | null;
  specUnit: string | null;
  /** The flight or missile the drawer was opened from, if any. */
  specMission: string | null;
  /** Something of the enemy's your side has found, shown in the drawer: its type is read from what is known now. */
  specContact: string | null;
  /** The friendly base shown in the drawer, or behind the equipment opened from it ("Back" returns to it). */
  specBase: string | null;
  /** Group at sea waiting for a destination while the Sail tool is on. */
  sailingBaseId: string | null;
  /** One ship waiting for a destination while the Sail tool is on: it sails on its own. */
  sailingUnitId: string | null;
  /** Country (ISO3) that the Build base tool builds for. */
  builder: string | null;
  /** The kind of base it builds; null until one is chosen. */
  buildKind: BuildKind | null;
  /** Result of the last order: why it was refused, or how long it takes. */
  notice: { kind: "ok" | "refused" | "alert"; text: string; n: number } | null;
  /** A move that would put a base over its room, waiting for the player to confirm. */
  roomConfirm: { moves: { unit: string; count?: number }[]; baseId: string; text: string } | null;
  /** The window to bring equipment to a base, if it is open. */
  bringTo: BringTo | null;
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
  /** The sides of the first war of a region (left out: of the region you are in). */
  loadExample(region?: string): void;
  clearSetup(): void;
  setBrush(b: Brush): void;
  setTool(t: Tool): void;
  setRingRadiusKm(km: number): void;
  removeRing(i: number): void;
  clearMarks(): void;
  flyToCountry(id: string): void;
  flyToPoint(lat: number, lon: number, altitude: number): void;
  openSheet(id: string | null): void;
  /** Opens the specification card of an equipment type (and, when given, the unit it was opened from). */
  openSpec(equipmentId: string, unitId?: string, missionId?: string): void;
  /** Opens the drawer on an enemy group your side has found: its photo and figures once the type is known. */
  openContact(id: string): void;
  closeSpec(): void;
  /** Opens the drawer with everything at one of your side's bases. */
  openBase(id: string): void;
  /** From equipment opened out of the base drawer, back to the base. */
  backToBase(): void;
  selectBase(id: string | null): void;
  /** A ship clicked on the map: its group is selected and the drawer shows the ship. */
  selectShip(baseId: string, unitId: string): void;
  startMove(unitId: string, count?: number): void;
  moveUnitTo(unitId: string, baseId: string, count?: number, overRoom?: boolean): void;
  confirmRoomMove(): void;
  cancelRoomMove(): void;
  /** Opens the window to bring equipment to a base: all of it, one group, or one type (its key in bringItems). The clock waits. */
  openBring(baseId: string, show?: { group?: BringGroup; pick?: string }): void;
  closeBring(): void;
  /** Sends what was picked in that window. All of it goes, or none. */
  bring(baseId: string, picks: readonly BringPick[], overRoom?: boolean): void;
  /** Orders a cargo flight of bombs or missiles between two bases. */
  sendCargo(o: CargoOrder): boolean;
  /** Sending air defence or rocket launcher missiles away: the list that is open in the base's panel. */
  missilePlan: MissilePlan | null;
  planMissiles(p: MissilePlan | null): void;
  /** Sends air defence missiles to another base, the quickest way: by truck or with cargo aircraft. */
  sendMissiles(o: HaulOrder): boolean;
  startSail(baseId: string): void;
  /** Sails one ship on its own: the next click at sea is where it goes. */
  startSailShip(unitId: string): void;
  startBuild(country: string | null, kind?: BuildKind | null): void;
  /** Gives up a base that is still being built. */
  stopBuild(baseId: string): void;
  advanceTime(seconds: number): void;
  setPlaying(p: boolean): void;
  setSpeed(x: number): void;
  /** Called by the clock loop with real seconds passed. */
  tick(realS: number): void;
  startDraft(unit: string, mode: "flight" | "launch"): void;
  /** New orders for a flight in the air: pick a new point on the map. */
  startRetarget(missionId: string): void;
  editDraft(p: Partial<Pick<Draft, "task" | "weapon" | "count" | "loiterH" | "sensor" | "low" | "airWeapon" | "engage" | "carry" | "weapons">>): void;
  /** Sends a patrol in the air to attack a target with the strike weapon it carries: pick the target on the map. */
  startAttack(missionId: string): void;
  editDraftTarget(t: { lat: number; lon: number }, ref?: StrikeTarget): void;
  launchDraft(): void;
  cancelDraft(): void;
  selectMission(id: string | null): void;
  toggleOps(): void;
  toggleRecon(): void;
  /** Opens Find targets at one of its three parts. */
  openRecon(tab: ReconTab): void;
  toggleSeen(): void;
  /** Keeps an area in sight: drones and spy planes take turns there (isr.ts). */
  addWatch(at: LatLon, name: string): void;
  /** Picks the place for a watch with a click on the map. */
  startWatch(): void;
  stopWatch(id: string): void;
  /** Keeps fighters in the air over a base, ships or a point (cap.ts), or changes how many. */
  addCap(o: CapOrder): void;
  /** Picks the place for an air patrol with a click on the map. */
  startCap(): void;
  stopCap(id: string): void;
  /** Plans a patrol of a whole squadron over a region: with this unit, if one is given. */
  startSquad(unit?: string): void;
  editSquad(p: Partial<Pick<SquadDraft, "radiusKm" | "turns" | "unit">>): void;
  /** The middle of the region: a point, or a base or ships of the own side. */
  placeSquad(at: LatLon, base?: string): void;
  sendSquad(unit: string): void;
  cancelSquad(): void;
  /** Whether satellites photograph what your strikes on bases did, on their own. */
  setChecks(on: boolean): void;
  /** Plans a flight to look at something found: the aircraft that can be there soonest, ready to launch. */
  lookAt(contactId: string): void;
  toggleResults(): void;
  /** Opens the 3D view of a base, or of what a strike or attack hit, and plays that attack. */
  open3d(what: { base: string } | { mission: string }): void;
  close3d(): void;
  /** Shows what is in the open drawer in 3D, and goes back to the map. */
  open3dModel(): void;
  close3dModel(): void;
  /** The whole war in 3D, in place of the map. */
  open3dWar(): void;
  close3dWar(): void;
  setAuto3d(on: boolean): void;
  toggleSupplies(): void;
  /** Names the base a country repairs first (null: none). */
  repairFirst(country: string, base: string | null): void;
  /** Starts one of the game's wars by its id, or a made one. */
  startWar(war: string | Campaign, choice?: WarChoice, draftId?: string): void;
  /** After the briefing: with `prepare` both sides first get ready, on a clock of its own (sim/prewar.ts). */
  beginWar(prepare?: boolean): void;
  /** Ends the time to get ready: the days of the war count from now. With two players it starts after this turn. */
  declareWar(): void;
  /** Free play: set up your own war with the forces of every country, seen from this region. Left out: go on from the war you leave. */
  freePlay(region?: string): void;
  /** Back to the start screen, from any game. */
  toStart(): void;
  /** Goes on with a saved game. False, with a message, when this version of the game cannot. */
  resume(id: string, g: SavedGame): boolean;
  /** Opens the scenario builder: with a new war, one of the game's wars, or a scenario (`id`: one of yours, changed in its place). */
  openBuilder(from?: { campaign: string } | { scenario: Scenario; id?: string }): void;
  /** Leaves the builder for the start screen. The scenario stays in "Your scenarios". */
  closeBuilder(): void;
  /** One change to the scenario, or the reason it is refused. `why` is told to the player. */
  changeScenario(change: (s: Scenario) => Scenario | Outcome<Scenario>): boolean;
  setBuild(x: Partial<Pick<Building, "tab" | "country" | "picking">>): void;
  /** Lets the computer play the war against itself a few times, or stops doing so. */
  runTrial(): void;
  stopTrial(): void;
  openScenarios(open: boolean): void;
  /** `id`: the scenario's place in "Your scenarios", when it is one of yours. */
  openCard(s: Scenario | null, id?: string): void;
  /** Opens a link or a code somebody shared: a scenario or a war. */
  openShared(text: string): Promise<boolean>;
  /** Turns the map to a region, while the start screen is open. */
  showRegion(id: string): void;
  openReplay(): void;
  setReplayT(t: number): void;
  closeReplay(): void;
  shareLink(): string | null;
  loadShared(code: string): void;
  selectContact(id: string | null): void;
  /** Plans an attack on enemy ships: from a flotilla or ship in port, or from the ships that were clicked. */
  startRaid(from: { unit: string } | { target: string }): void;
  editRaid(p: Partial<Pick<RaidDraft, "units" | "target">>): void;
  sendRaid(): void;
  cancelRaid(): void;
  /** Calls everything of one attack back to port. */
  callRaidHome(op: string): void;
  /** Orders to one of your submarines (step 14); sailing goes through startSailShip and a click at sea. */
  orderSubmarine(o: SubOrder): void;
  /** Orders to a group of warships at sea: stop, hold fire, fire, or go after enemy ships. */
  orderGroup(o: ShipsOrder): void;
  /** Tells one of your army groups at the front to attack or to hold its ground. */
  orderArmy(o: FrontOrder): void;
  /** Tells your coastal batteries to hold their fire, or to fire at enemy warships by themselves. */
  orderBatteries(units: string[], act: CoastOrder["act"]): void;
  /** Plans an armed patrol over the place where a submarine was heard: the nearest aircraft that can hunt it, ready to launch. */
  sendSubHunter(contactId: string): void;
  startPhoto(unit: string): void;
  setPhotoPoint(p: LatLon): void;
  sendPhoto(): void;
  cancelPhoto(): void;
  setIntelView(s: Side): void;
  toggleClouds(): void;
  openStrike(): void;
  addStrikeTarget(t: StrikeTarget): void;
  /** Adds a known enemy base or a found contact by its id ("base:..." / "grp:..."). */
  addStrikeTargetById(id: string): void;
  removeStrikeTarget(i: number): void;
  editElement(id: string, patch: Partial<Pick<Element, "unit" | "count" | "weapon">>): void;
  removeElement(id: string): void;
  addElement(target: number, role: StrikeRole, unit: DUnit, weapon: string | null, count: number): void;
  /** Throw away the player's changes and suggest again, the usual way or as a joint attack. */
  resuggest(style: PackageStyle): void;
  setTot(tot: number | null): void;
  launchStrike(): void;
  cancelStrike(): void;
  /** Asks to call off a package's strike on one target: shows what would happen and pauses the clock. */
  askCancel(order: AskOrder, where?: AskWhere): void;
  /** Calls it off (after askCancel), or keeps it. */
  confirmCancel(): void;
  keepMission(): void;
  resetDeployment(): void;
  /** Standing orders: hide launchers between launches or keep them out, and how air defence uses its interceptors. */
  hideLaunchers(units: string[], hide: boolean): void;
  setFireMode(countries: string[], mode: FireMode): void;
  /** Free play: two players take turns on this computer. In a war this is chosen at the start. */
  startTurns(hours: number): void;
  stopTurns(): void;
  setTurnHours(hours: number): void;
  /** From the cover to the report, and from the report to planning. */
  turnReady(): void;
  /** Hands over to the other player; after both have planned, the clock runs. */
  endTurn(): void;
  dismissNotice(): void;
  setMapStyle(s: MapStyle): void;
}

/** A region before anything has happened: every unit at its base. */
const freshWorld = (r: Region): World => createGame(1, r.forces, r.id);
const flyToRegion = (r: Region) => ({ target: { lat: r.view.lat, lon: r.view.lon }, altitude: r.view.altitude, n: Date.now() });

/** A name for a new game that no other game has. */
const newGame = (): string => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const START = freshWorld(GULF);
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
  skipTo: null,
  speed: 60,
  steppedAt: 0,
  draft: null,
  selectedMissionId: null,
  opsOpen: true,
  reconOpen: false,
  reconTab: "surveillance",
  showSeen: false,
  capFocus: null,
  war: null,
  turns: null,
  game: null,
  welcome: true,
  build: null,
  scenariosOpen: false,
  card: null,
  resultsOpen: false,
  view3d: null,
  model3d: false,
  war3d: false,
  auto3d: true,
  near3d: null,
  suppliesOpen: false,
  selectedContactId: null,
  cancelAsk: null,
  photoDraft: null,
  raidDraft: null, squadDraft: null,
  patrolGear: { weapon: null, engage: [...CAP_TARGETS] },
  setPatrolGear: (p) => set((s) => ({ patrolGear: { ...s.patrolGear, ...p } })),
  intelView: "A",
  showClouds: true,
  strike: null,
  selectedBaseId: null,
  movingUnitId: null,
  moveCount: null,
  specId: null,
  specUnit: null,
  specMission: null,
  specContact: null,
  specBase: null,
  sailingBaseId: null,
  sailingUnitId: null,
  builder: null,
  buildKind: null,
  notice: null,
  roomConfirm: null,
  bringTo: null,
  mapStyle: "map",
  imagery: { state: "idle" },
  streetsCredit: null,
  photos: { credit: null, status: "off" },

  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),

  clickEarth: (point, countryId) => {
    const s = get();
    if (s.build && buildClick(s, s.build, point, countryId)) return;
    if (s.tool === "measure") {
      set({ measure: !s.measure || s.measure.b ? { a: point } : { a: s.measure.a, b: point } });
    } else if (s.tool === "ring") {
      set({ rings: [...s.rings, { center: point, radiusM: s.ringRadiusKm * 1000 }] });
    } else if (s.tool === "sail" && s.sailingUnitId) {
      const unit = s.sailingUnitId;
      const r = orderShipSail(s.world, unit, point, sidesOf(s.setup));
      apply(set, r, { tool: "select", sailingUnitId: null }, `${s.deployment.units[unit]?.name}: `);
      if (r.ok) record({ t: s.world.timeS, kind: "sailShip", unit, to: point });
    } else if (s.tool === "sail" && s.sailingBaseId) {
      const r = orderSail(s.world, s.sailingBaseId, point, sidesOf(s.setup));
      apply(set, r, { tool: "select", sailingBaseId: null });
      if (r.ok) record({ t: s.world.timeS, kind: "sail", base: s.sailingBaseId, to: point });
    } else if (s.tool === "photo" && s.photoDraft) {
      get().setPhotoPoint(point);
    } else if (s.tool === "watch") {
      get().addWatch(point, placeName(s.world, s.setup, intelSideOf(s), point));
    } else if (s.tool === "cap") {
      get().addCap({ at: point, name: capPlace(s, point), fighters: 2, ...gearOrder(s.patrolGear) });
    } else if (s.tool === "squadron") {
      get().placeSquad(point);
    } else if (s.tool === "strike" && s.strike) {
      get().addStrikeTarget(targetFromPoint(point));
    } else if (s.tool === "target" && s.draft) {
      set({ tool: "select" });
      get().editDraftTarget(point);
    } else if (s.tool === "build" && s.builder) {
      if (!s.buildKind) { set({ notice: { kind: "refused", text: "Choose the kind of base first, in the list at the top right of the map.", n: Date.now() } }); return; }
      const before = new Set(Object.keys(s.deployment.bases));
      const r = orderBuildBase({ ...s.deployment, timeS: s.world.timeS }, s.builder, point, sidesOf(s.setup), regionOf(s.world).held, s.buildKind);
      const newId = r.ok ? Object.keys(r.value.bases).find((id) => !before.has(id)) ?? null : null;
      apply(set, r.ok ? { ok: true, why: r.why, value: { ...s.world, deployment: r.value } } : r, r.ok ? { tool: "select", builder: null, buildKind: null, selectedBaseId: newId, ...(s.specBase ? { specBase: newId } : {}) } : {});
      if (r.ok) record({ t: s.world.timeS, kind: "build", country: s.builder, at: point, base: s.buildKind });
    } else if (s.tool === "move") {
      set({ notice: { kind: "refused", text: "Click a base marker to send the unit there, or press Esc to cancel.", n: Date.now() } });
    } else {
      set({ selectedId: countryId });
      if (countryId && s.brush !== "inspect") get().assignCountry(countryId, s.brush);
    }
  },
  hoverEarth: (point, countryId) => set({ hover: { point, countryId } }),
  select: (id) => set({ selectedId: id }),
  assignCountry: (id, side) => {
    if (get().build) {
      const iso = forceOnMap(WORLD_FILES, id)?.id ?? null;
      if (get().changeScenario((x) => withCountry(x, id, side)) && side !== "neutral") get().setBuild({ country: iso });
      return;
    }
    // Its bases come on the map now. Of a country without forces nothing would, so say why.
    const none = side !== "neutral" && !forceOnMap(get().world, id);
    set((s) => (s.war || s.turns
    ? { notice: { kind: "refused", text: "The sides are fixed while a war is being played.", n: Date.now() } }
    : { setup: assign(s.setup, id, side), ...rejoin(s.world, id), ...(none ? { notice: { kind: "ok", text: `${COUNTRY_BY_ID.get(id)?.name ?? id} has no forces in the game yet, so no bases appear.`, n: Date.now() } } : {}) }));
  },
  toggleCountryControl: (id) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = sideOf(s.setup, id);
    if (!side) return;
    const setup = toggleControl(s.setup, id);
    if (s.war || s.turns) {
      // In a war you command countries of your own side, and always at least one.
      const no = (text: string) => set({ notice: { kind: "refused", text, n: Date.now() } });
      if (side !== intelSideOf(s)) { no("That country is on the other side."); return; }
      if (!setup[side].countries.some((x) => isControlled(setup, x))) { no("Keep at least one country yourself."); return; }
    }
    const people = s.turns ? (isControlled(setup, id) ? [...s.turns.people, id] : s.turns.people.filter((x) => x !== id)) : null;
    const next = { ...s, setup, turns: s.turns && people ? { ...s.turns, people } : s.turns };
    const o = { ai: aiCountriesOf(next) };
    const r = orderControl(s.world, o, sidesOf(setup));
    if (!r.ok) return;
    record({ t: s.world.timeS, kind: "control", o });
    const name = COUNTRY_BY_ID.get(id)?.name ?? id;
    set({ setup, turns: next.turns, ...withWorld(r.value), ...(s.war || s.turns ? { notice: { kind: "ok", text: isControlled(setup, id) ? `You command ${name} now.` : `The computer plays ${name} now.`, n: Date.now() } } : {}) });
  },
  setControl: (control) => set((s) => (s.war ? {} : { setup: { ...s.setup, control }, turns: null })),
  renameCoalition: (side, name) => set((s) => ({ setup: { ...s.setup, [side]: { ...s.setup[side], name } } })),
  loadExample: (region) =>
    set((s) => {
      const here = REGION_BY_ID.get(region ?? "") ?? regionOf(s.world);
      const r = here.campaigns.length > 0 ? here : GULF;
      return { turns: null, setup: r.campaigns[0]!.setup, selectedId: null, flyTo: flyToRegion(r) };
    }),
  clearSetup: () => set({ turns: null, setup: EMPTY_SETUP, selectedId: null }),
  setBrush: (brush) => set({ brush, tool: "select" }),
  setTool: (tool) => set(tool === "select" || tool === "measure" || tool === "ring" ? { tool, movingUnitId: null, sailingBaseId: null, sailingUnitId: null } : { tool }),
  setRingRadiusKm: (km) => set({ ringRadiusKm: km }),
  removeRing: (i) => set((s) => ({ rings: s.rings.filter((_, j) => j !== i) })),
  clearMarks: () => set({ measure: null, rings: [] }),
  setMapStyle: (mapStyle) =>
    set((s) => ({ mapStyle, imagery: mapStyle === "satellite" && s.imagery.state === "idle" ? { state: "loading" } : s.imagery })),
  flyToPoint: (lat, lon, altitude) => set({ sheetId: null, flyTo: { target: { lat, lon }, altitude, n: Date.now() } }),
  openSheet: (sheetId) => set({ sheetId }),
  // What the drawer shows is the selected thing: its icon turns yellow on the map and in every list.
  // A found enemy group stays picked only while Find targets shows its card too.
  openSpec: (specId, unitId, missionId) => set((s) => ({
    specId, specUnit: unitId ?? null, specMission: missionId ?? null, specContact: null, selectedMissionId: missionId ?? null,
    selectedContactId: s.reconOpen ? s.selectedContactId : null,
    // Equipment of the selected base keeps the way back to that base; a flight on the map has none.
    specBase: !missionId && s.specBase === s.selectedBaseId ? s.specBase : null,
  })),
  openContact: (id) => set({ specId: null, specUnit: null, specMission: null, specContact: id, selectedContactId: id, selectedMissionId: null, specBase: null }),
  openBase: (id) => set((s) => ({
    specId: null, specUnit: null, specMission: null, specContact: null, specBase: id, selectedMissionId: null,
    selectedContactId: s.reconOpen ? s.selectedContactId : null,
  })),
  backToBase: () => { const b = get().specBase; if (b) get().openBase(b); },
  closeSpec: () => set((s) => ({
    specId: null, specUnit: null, specMission: null, specContact: null, specBase: null, model3d: false,
    selectedContactId: s.specContact && !s.reconOpen ? null : s.selectedContactId,
    selectedMissionId: s.specMission && s.selectedMissionId === s.specMission ? null : s.selectedMissionId,
  })),
  selectBase: (id) => {
    const s = get();
    if (s.build) { if (id) buildPick(s, s.build, id); else set({ selectedBaseId: null }); return; }
    if (id?.startsWith("watch:")) {
      const x = s.world.isr?.watches[id.slice(6)];
      if (x && s.tool === "watch") get().addWatch(x.at, x.name);
      else get().openRecon("surveillance");
      return;
    }
    if (id?.startsWith("cap:")) {
      set({ leftOpen: true, capFocus: id.slice(4) });
      return;
    }
    if (id && s.tool === "cap") {
      const b = s.deployment.bases[id], c = id.startsWith("contact:") ? s.world.intel[intelSideOf(s)].contacts[id.slice(8)] : undefined;
      const own = b && sideOf(s.setup, s.deployment.countries[b.country]?.mapId ?? "") === intelSideOf(s);
      const at = b ?? c;
      if (own) get().addCap({ base: b.id, name: b.name.replace(/ \(.*\)$/, ""), fighters: 2, ...gearOrder(s.patrolGear) });
      else if (at) get().addCap({ at: { lat: at.lat, lon: at.lon }, name: capPlace(s, at), fighters: 2, ...gearOrder(s.patrolGear) });
      return;
    }
    if (id && s.tool === "squadron") {
      const b = s.deployment.bases[id], at = b ?? (id.startsWith("contact:") ? s.world.intel[intelSideOf(s)].contacts[id.slice(8)] : undefined);
      const own = b && sideOf(s.setup, s.deployment.countries[b.country]?.mapId ?? "") === intelSideOf(s);
      if (at) get().placeSquad({ lat: at.lat, lon: at.lon }, own ? b.id : undefined);
      return;
    }
    if (id && s.tool === "watch") {
      const at = id.startsWith("contact:") ? s.world.intel[intelSideOf(s)].contacts[id.slice(8)] : s.deployment.bases[id];
      if (at) get().addWatch({ lat: at.lat, lon: at.lon }, id.startsWith("contact:") ? placeName(s.world, s.setup, intelSideOf(s), at) : at.name.replace(/ \(.*\)$/, ""));
      return;
    }
    if (id?.startsWith("contact:sub:")) {
      // Something under water: a flight can be sent there, but no strike or photo finds it.
      const c = seaState(s.world).contacts[intelSideOf(s)][id.slice(8)];
      if (s.tool === "target" && s.draft && c) { set({ tool: "select" }); get().editDraftTarget({ lat: c.lat, lon: c.lon }); return; }
      if (s.tool === "strike" || s.tool === "photo") { set({ notice: { kind: "refused", text: "Bombs, missiles and photos do not reach a submarine under water. Send a patrol aircraft: click the mark.", n: Date.now() } }); return; }
      get().openContact(id.slice(8));
      return;
    }
    if (id?.startsWith("contact:")) {
      const c = id.slice(8);
      const side = intelSideOf(s);
      const ct = s.world.intel[side].contacts[c];
      if (s.tool === "target" && s.draft && ct) { set({ tool: "select" }); get().editDraftTarget({ lat: ct.lat, lon: ct.lon }, draftTargetOf(s, { contact: c }) ?? undefined); return; }
      if (s.tool === "photo" && s.photoDraft && ct) { get().setPhotoPoint({ lat: ct.lat, lon: ct.lon }); return; }
      if (s.tool === "strike" && s.strike && ct) { get().addStrikeTargetById(c); return; }
      get().openContact(c);
      return;
    }
    if (id?.startsWith("truth:")) {
      // The truth replay after a war: everything is known, so the drawer shows the unit itself.
      const u = s.deployment.units[id.replace(/^truth:grp:/, "").replace(/#\d+$/, "")];
      if (u) get().openSpec(u.equipment, u.id);
      return;
    }
    if (id && s.tool === "strike" && s.strike) {
      const b = s.deployment.bases[id];
      const side = b ? sideOf(s.setup, s.deployment.countries[b.country]?.mapId ?? "") : undefined;
      if (b && side && side !== intelSideOf(s)) get().addStrikeTargetById(`base:${id}`);
      else set({ notice: { kind: "refused", text: "Pick an enemy base, a target you have found, or a point on the map.", n: Date.now() } });
      return;
    }
    if (id && s.raidDraft && raidTargets(s.world, intelSideOf(s)).some((c) => c.id === `base:${id}`)) { get().editRaid({ target: `base:${id}` }); return; }
    if (id && s.tool === "photo" && s.photoDraft) {
      const b = s.deployment.bases[id];
      if (b) get().setPhotoPoint({ lat: b.lat, lon: b.lon });
      return;
    }
    if (id && s.tool === "target" && s.draft) {
      const b = s.deployment.bases[id];
      if (b) { set({ tool: "select" }); get().editDraftTarget({ lat: b.lat, lon: b.lon }, draftTargetOf(s, { base: id }) ?? undefined); }
      return;
    }
    if (id && s.tool === "move" && s.movingUnitId) return get().moveUnitTo(s.movingUnitId, id);
    set({ selectedBaseId: id });
    // One of your side's bases: the drawer shows everything there. Closing the base closes its drawer.
    if (id && isFriendlyBase(s.world, s.setup, id)) { get().openBase(id); return; }
    if (s.specBase) get().closeSpec();
    // An enemy group at sea your side has looked at is drawn as its main ship: that ship's drawer opens too.
    const at = id ? s.deployment.bases[id] : undefined;
    if (at?.atSea && !visibleSides(s.setup).has(baseSide(s.deployment, s.setup, at) ?? intelSideOf(s))) {
      const ship = seenLeadShip(s.world.intel[intelSideOf(s)].contacts[`base:${id}`]);
      if (ship) get().openSpec(ship);
    }
  },
  selectShip: (baseId, unitId) => {
    const s = get();
    if (s.build) return get().selectBase(baseId);
    // While a tool is waiting for a base (a move, a target), the ship stands for its group.
    if (s.tool !== "select") return get().selectBase(baseId);
    const u = s.deployment.units[unitId];
    // The ship's own drawer, with "Whole group" to go to everything in its group.
    set({ selectedBaseId: baseId, rightOpen: true, specBase: baseId });
    if (u) get().openSpec(u.equipment, unitId);
  },
  startMove: (unitId, count) => {
    const s = get();
    if (s.build) { set({ tool: "move", movingUnitId: unitId, moveCount: null, notice: { kind: "ok", text: "Click the base where it starts. Esc cancels.", n: Date.now() } }); return; }
    if (warLocked(s)) { set(lockedNotice()); return; }
    const u = s.deployment.units[unitId];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    const part = count && count < u.count ? `${count} of ${u.name}` : u.name;
    set({ tool: "move", movingUnitId: unitId, moveCount: count && count < u.count ? count : null, notice: { kind: "ok", text: `Click the base to send ${part} to. Esc cancels.`, n: Date.now() } });
  },
  moveUnitTo: (unitId, baseId, count, overRoom = false) => {
    const s = get();
    if (s.build) { startAt(unitId, baseId); return; }
    if (warLocked(s)) { set(lockedNotice()); return; }
    const u = s.deployment.units[unitId];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    const n = count ?? (s.movingUnitId === unitId ? s.moveCount ?? undefined : undefined);
    if (!overRoom) {
      // Over the base's room: ask first, and send them anyway if the player confirms.
      const warn = moveRoomWarning(s.world, unitId, baseId, sidesOf(s.setup), n);
      if (warn) {
        set({ tool: "select", movingUnitId: null, moveCount: null, roomConfirm: { moves: [{ unit: unitId, ...(n !== undefined ? { count: n } : {}) }], baseId, text: warn } });
        return;
      }
    }
    const r = orderUnitMove(s.world, unitId, baseId, sidesOf(s.setup), n, overRoom);
    apply(set, r, { tool: "select", movingUnitId: null, moveCount: null, roomConfirm: null }, `${n && n < u.count ? `${n} of ` : ""}${u.name} to ${s.deployment.bases[baseId]?.name}: `);
    if (r.ok) record({ t: s.world.timeS, kind: "move", unit: unitId, base: baseId, ...(n && n < u.count ? { count: n } : {}), ...(overRoom ? { overRoom: true } : {}) });
  },
  confirmRoomMove: () => {
    const c = get().roomConfirm;
    if (!c) return;
    set({ roomConfirm: null });
    if (get().bringTo) get().bring(c.baseId, c.moves.map((m) => ({ unit: m.unit, count: m.count ?? get().deployment.units[m.unit]?.count ?? 1 })), true);
    else for (const m of c.moves) get().moveUnitTo(m.unit, c.baseId, m.count, true);
  },
  cancelRoomMove: () => set({ roomConfirm: null }),
  openBring: (base, show) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    if (!s.deployment.bases[base]) return;
    const resume = plannedFrom(s);
    set({
      bringTo: { base, group: show?.group ?? "all", pick: show?.pick ?? null, resume, said: null }, playing: false, skipTo: null, tool: "select", movingUnitId: null, moveCount: null,
      draft: null, strike: null, photoDraft: null, raidDraft: null, squadDraft: null, resultsOpen: false, cancelAsk: null,
    });
  },
  closeBring: () => {
    const s = get(), b = s.bringTo;
    if (b) set({ bringTo: null, roomConfirm: null, cancelAsk: null, playing: s.playing || b.resume, steppedAt: performance.now() });
  },
  bring: (baseId, picks, overRoom = false) => {
    const s = get(), sides = sidesOf(s.setup);
    const say = (ok: boolean, text: string, more: Partial<UiState> = {}) => set({ ...more, bringTo: get().bringTo && { ...get().bringTo!, said: { ok, text } } });
    if (warLocked(s)) { set(lockedNotice()); return; }
    const own = (iso: string | undefined) => isControlled(s.setup, s.deployment.countries[iso ?? ""]?.mapId ?? "");
    if (picks.some((p) => !own("unit" in p ? s.deployment.units[p.unit]?.country : p.country))) { say(false, "You do not control all of these; the computer does."); return; }
    const there = (atS: number) => `there in ${formatDuration(atS - s.world.timeS)} (${clockText(atS, s.world)}).`;
    const moves = picks.flatMap((p) => ("unit" in p ? [p] : []));
    if (moves.length) {
      const r = planUnitMoves(s.world, moves, baseId, sides);
      if (!r.ok) { say(false, r.reason); return; }
      if (r.value.overRoom && !overRoom) { set({ roomConfirm: { moves: moves.map((m) => ({ ...m })), baseId, text: r.value.overRoom } }); return; }
      const what = EQUIPMENT_BY_ID.get(s.deployment.units[moves[0]!.unit]!.equipment)?.name ?? "";
      say(true, `${moves.reduce((n, m) => n + m.count, 0)} × ${what} ${moves.length > 1 ? "from several bases are on their way, the last ones" : "on the way,"} ${there(r.value.arriveS)}`, withWorld(r.value.world));
      for (const m of moves) record({ t: s.world.timeS, kind: "move", unit: m.unit, base: baseId, ...(m.count < s.deployment.units[m.unit]!.count ? { count: m.count } : {}), ...(overRoom ? { overRoom: true } : {}) });
      return;
    }
    // Missiles and bombs: by truck or cargo aircraft, whatever is there first.
    let world = s.world, last = 0;
    const orders: Order[] = [];
    for (const p of picks) {
      if ("unit" in p) continue;
      const way = bringWay(world, p, baseId, sides);
      if (!way.ok) { say(false, way.reason); return; }
      const v = way.value, r = v.by === "truck" ? orderHaul(world, v.order, sides) : orderCargo(world, v.order, sides);
      if (!r.ok) { say(false, r.reason); return; }
      world = r.value; last = Math.max(last, v.arriveS);
      orders.push(v.by === "truck" ? { t: s.world.timeS, kind: "haul", o: v.order } : { t: s.world.timeS, kind: "cargo", o: v.order });
    }
    const first = picks[0];
    if (!orders.length || !first || "unit" in first) return;
    say(true, `${picks.reduce((n, p) => n + ("unit" in p ? 0 : p.amount), 0).toLocaleString("en-GB")} × ${storeName(first.weapon).replace(/interceptors$/, "missiles")} ${orders.length > 1 ? "from several bases are on their way, the last ones" : "on the way,"} ${there(last)}`, withWorld(world));
    for (const o of orders) record(o);
  },
  sendCargo: (o) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return false; }
    const u = s.deployment.units[o.unit];
    if (!u) return false;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return false;
    }
    const r = orderCargo(s.world, o, sidesOf(s.setup));
    apply(set, r, {}, "Cargo flight: ");
    if (r.ok) record({ t: s.world.timeS, kind: "cargo", o });
    return r.ok;
  },
  missilePlan: null,
  planMissiles: (missilePlan) => set({ missilePlan }),
  sendMissiles: (o) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return false; }
    const c = s.deployment.countries[o.country];
    if (!c || !isControlled(s.setup, c.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${c?.name ?? o.country}; the computer does.`, n: Date.now() } });
      return false;
    }
    const way = quickestWay(s.world, o, sidesOf(s.setup));
    if (!way.ok) { set({ notice: { kind: "refused", text: way.reason, n: Date.now() } }); return false; }
    if (way.value.by === "air") return get().sendCargo(way.value.order);
    const r = orderHaul(s.world, o, sidesOf(s.setup));
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "haul", o });
    return r.ok;
  },
  startSail: (baseId) => {
    if (!get().build && warLocked(get())) { set(lockedNotice()); return; }
    const b = get().deployment.bases[baseId];
    if (!b) return;
    set({ tool: "sail", sailingBaseId: baseId, sailingUnitId: null, notice: { kind: "ok", text: get().build ? `Click the point at sea where ${b.name} starts the war. Esc cancels.` : `Click a point at sea to sail ${b.name} there. Esc cancels.`, n: Date.now() } });
  },
  startSailShip: (unitId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const u = s.deployment.units[unitId];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    set({ tool: "sail", sailingUnitId: unitId, sailingBaseId: null, notice: { kind: "ok", text: `Click a point at sea to sail ${u.name} there on its own. Esc cancels.`, n: Date.now() } });
  },
  startBuild: (country, kind = null) => {
    if (country && !get().build && warLocked(get())) { set(lockedNotice()); return; }
    set(country
      ? { tool: "build", builder: country, buildKind: kind, movingUnitId: null, sailingBaseId: null, sailingUnitId: null, ...(kind ? { notice: { kind: "ok" as const, text: `Click on ${kind === "naval" ? "a coast" : "land"} in your own or an allied country to build the ${BUILD_NAME[kind]} there. Esc cancels.`, n: Date.now() } } : {}) }
      : { tool: "select", builder: null, buildKind: null });
  },
  stopBuild: (baseId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const o = { t: s.world.timeS, kind: "stopBuild" as const, base: baseId };
    const r = applyOrder(s.world, o, sidesOf(s.setup));
    apply(set, r, r.ok ? { selectedBaseId: null, ...(s.specBase === baseId ? { specBase: null } : {}) } : {});
    if (r.ok) record(o);
  },
  advanceTime: (seconds) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    if (s.turns) { set({ notice: { kind: "refused", text: "With two players the clock runs when both have ended their turn.", n: Date.now() } }); return; }
    // Before the war a jump can be weeks long: the clock then runs there in small steps, so that the screen stays alive.
    if (beforeWar(s.world) && seconds > 86400) { set({ playing: true, skipTo: s.world.timeS + seconds, steppedAt: performance.now() }); return; }
    set(moveOn(s, step(withAi(s), warCap(s, seconds), sidesOf(s.setup))));
  },
  resetDeployment: () => {
    const w = get().war;
    if (w) { get().startWar(w.campaign.id); return; } // in a war, "reset" starts it again
    set({ ...withWorld(getReady(freshWorld(regionOf(get().world)))), turns: null, selectedBaseId: null, specBase: null, notice: null, draft: null, raidDraft: null, squadDraft: null, selectedMissionId: null, cancelAsk: null, bringTo: null, playing: false });
  },
  setPlaying: (playing) => { if (!get().turns && !get().build) set({ playing, skipTo: null, steppedAt: performance.now() }); },
  setSpeed: (speed) => set({ speed, steppedAt: performance.now() }),
  tick: (realS) => {
    const s = get();
    if (!s.playing) { if (s.skipTo !== null) set({ skipTo: null }); return; }
    if (s.skipTo !== null) { set(skipOn(s, s.skipTo)); return; }
    carry += realS * s.speed;
    const whole = Math.floor(carry);
    if (whole < 1) return;
    carry -= whole;
    const next = step(withAi(s), warCap(s, whole), sidesOf(s.setup));
    set({ ...moveOn(s, next), steppedAt: performance.now() });
  },
  startDraft: (unit, mode) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const u = s.deployment.units[unit];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    if (mode === "launch" && refusedEarly(s)) return;
    // Planning pauses the clock; it starts again when the mission is launched or cancelled.
    const resume = plannedFrom(s);
    // Weapons it can use against an ordinary target on land, best first (the target picked later may change this).
    const b = s.deployment.bases[u.base];
    const weapons = b ? weaponChoices(s.world, u, targetFromPoint({ lat: b.lat, lon: b.lon })) : [];
    const fallback = mode === "launch" ? weaponsFor(s.world, unit)[0]?.id ?? null : null;
    // Reconnaissance aircraft and drones default to a single aircraft watching a point; aircraft with no bombs to patrol.
    const eq = EQUIPMENT_BY_ID.get(u.equipment);
    const scout = mode === "flight" && !!sensorOf(eq);
    // Jamming aircraft fly in pairs and hold for an hour: close to enemy radars, fuel goes fast.
    // Wild Weasels too: two aircraft share bearings and fix a radar at once.
    const jammer = scout && eq?.kind === "aircraft" && (!!eq.electronicWarfare || !!eq.wildWeasel);
    const task: Task = scout ? "recon" : mode === "flight" && (weapons.length === 0 || beforeWar(s.world)) ? "patrol" : "strike";
    set({
      playing: false, tool: "target", photoDraft: null, raidDraft: null, squadDraft: null, strike: null,
      draft: { unit, mode, task, weapon: weapons[0]?.id ?? fallback, count: jammer ? Math.min(2, Math.max(1, u.count)) : scout ? 1 : Math.min(4, Math.max(1, u.count)), loiterH: jammer ? 1 : scout ? (seaPatrolOf(u.equipment) ? 8 : 4) : 2, target: null, strikeTarget: null, plan: null, resume },
      notice: { kind: "ok", text: "Planning: the clock is paused. Click the target on the map.", n: Date.now() },
    });
  },
  startRetarget: (missionId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const m = s.world.missions[missionId];
    const u = m ? s.deployment.units[m.unit] : undefined;
    if (!m || !u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    const r = retargetable(s.world, missionId);
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    const resume = plannedFrom(s);
    const oldH = (m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!) / 3600;
    set({
      playing: false, tool: "target", photoDraft: null, raidDraft: null, squadDraft: null, strike: null, selectedMissionId: missionId,
      draft: { unit: m.unit, mode: "retarget", mission: missionId, task: m.task as Task, weapon: null, count: m.count, loiterH: Math.max(0.25, Math.round((oldH || 2) * 4) / 4), target: null, plan: null, resume },
      notice: { kind: "ok", text: `New orders for ${m.name}: the clock is paused. Click the new point on the map.`, n: Date.now() },
    });
  },
  startAttack: (missionId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const m = s.world.missions[missionId];
    const u = m ? s.deployment.units[m.unit] : undefined;
    if (!m || !u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    if (refusedEarly(s)) return;
    // Only a patrol that is in the air, on its way out or over its point, as the rules say (sim/armed.ts).
    const now = missionAt(m, s.world.timeS).status;
    if (m.cancelled || (now !== "outbound" && now !== "holding")) {
      set({ notice: { kind: "refused", text: now === "preparing" ? `${m.name} has not taken off yet. Give it a target when it is in the air.` : `${m.name} is no longer on patrol.`, n: Date.now() } });
      return;
    }
    const load = strikeLoad(m), left = strikeLeft(s.world, m);
    if (!load || left < 1) { set({ notice: { kind: "refused", text: load ? `${m.name} has no ${load.name} left.` : `${m.name} carries no bombs or missiles for targets on the ground.`, n: Date.now() } }); return; }
    const resume = plannedFrom(s);
    set({
      playing: false, tool: "target", photoDraft: null, raidDraft: null, squadDraft: null, strike: null, selectedMissionId: missionId,
      draft: { unit: m.unit, mode: "attack", mission: missionId, task: "patrol", weapon: load.weapon, count: m.count, loiterH: 0.25, weapons: left, target: null, strikeTarget: null, plan: null, attack: null, resume },
      notice: { kind: "ok", text: `Attack by ${m.name}: the clock is paused. Click the target on the map.`, n: Date.now() },
    });
  },
  editDraft: (p) => {
    const d = get().draft;
    if (!d) return;
    set({ draft: replan({ ...d, ...p }) });
  },
  editDraftTarget: (target, ref) => {
    const d = get().draft;
    if (!d) return;
    set({ draft: replan({ ...d, target, strikeTarget: ref ?? targetFromPoint(target) }) });
  },
  launchDraft: () => {
    const s = get();
    const d = s.draft;
    if (!d || !d.target) return;
    if (d.mode === "retarget") {
      const o = { mission: d.mission ?? "", target: d.target, loiterH: d.loiterH, fit: true, ...(d.low ? { low: true } : {}) };
      // As a replay does it: the flight also leaves the standing watch or patrol it flew for.
      const rt = applyOrder(s.world, { t: s.world.timeS, kind: "retarget", o }, sidesOf(s.setup));
      if (!rt.ok) { set({ notice: { kind: "refused", text: rt.reason, n: Date.now() } }); return; }
      record({ t: s.world.timeS, kind: "retarget", o });
      set({ ...withWorld(rt.value), draft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), selectedMissionId: o.mission,
        notice: { kind: "ok", text: rt.why, n: Date.now() } });
      return;
    }
    if (d.mode === "attack") {
      const o = attackOrder(d);
      if (!o) return;
      const ra = applyOrder(s.world, { t: s.world.timeS, kind: "patrolStrike", o }, sidesOf(s.setup));
      if (!ra.ok) { set({ notice: { kind: "refused", text: ra.reason, n: Date.now() } }); return; }
      record({ t: s.world.timeS, kind: "patrolStrike", o });
      set({ ...withWorld(ra.value), draft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), selectedMissionId: o.mission,
        notice: { kind: "ok", text: ra.why, n: Date.now() } });
      return;
    }
    if (isAttack(d)) {
      const u = s.world.deployment.units[d.unit];
      if (!u || !d.weapon) return;
      const pkg = singleAttack(d.strikeTarget ?? targetFromPoint(d.target), u, d.weapon, d.count);
      const side = intelSideOf(s);
      const ra = orderPackage(s.world, side, pkg, sidesOf(s.setup));
      if (!ra.ok) { set({ notice: { kind: "refused", text: ra.reason, n: Date.now() } }); return; }
      record({ t: s.world.timeS, kind: "package", side, pkg });
      const first = Object.keys(ra.value.missions).find((id) => !s.world.missions[id]) ?? null;
      set({ ...withWorld(ra.value), draft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), selectedMissionId: first,
        notice: { kind: "ok", text: `Launched. ${ra.why}`, n: Date.now() } });
      return;
    }
    // The sensor of the plan on screen goes along, also when the game picked it.
    const sensor = d.plan?.ok ? d.plan.value.missions[0]?.sensor : undefined;
    const flight = { unit: d.unit, count: d.count, task: d.task, target: d.target, loiterH: d.loiterH, ...(sensor ? { sensor } : {}), ...(d.low && d.task === "recon" ? { low: true } : {}), ...patrolKit(d) };
    const r = d.mode === "flight"
      ? orderFlight(s.world, flight, sidesOf(s.setup))
      : orderLaunch(s.world, { unit: d.unit, weapon: d.weapon ?? "", count: d.count, target: d.target }, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    record(d.mode === "flight"
      ? { t: s.world.timeS, kind: "flight", o: flight }
      : { t: s.world.timeS, kind: "launch", o: { unit: d.unit, weapon: d.weapon ?? "", count: d.count, target: d.target } });
    const newest = Object.keys(r.value.missions).find((id) => !s.world.missions[id]) ?? null;
    set({ ...withWorld(r.value), draft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), selectedMissionId: newest,
      notice: { kind: "ok", text: `Launched. ${r.why}`, n: Date.now() } });
  },
  cancelDraft: () => {
    const d = get().draft;
    set({ draft: null, tool: "select", playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  selectMission: (selectedMissionId) => set({ selectedMissionId }),
  askCancel: (order, where = "card") => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const haul = "haul" in order ? s.world.hauls?.find((x) => x.id === order.haul) : undefined;
    const m = "mission" in order ? s.world.missions[order.mission] : "op" in order ? Object.values(s.world.missions).find((x) => x.op === order.op) : undefined;
    const whose = "unit" in order ? s.deployment.units[order.unit]?.mapId : haul ? s.deployment.countries[haul.country]?.mapId : m && s.deployment.units[m.unit]?.mapId;
    if (!whose || !isControlled(s.setup, whose)) {
      set({ notice: { kind: "refused", text: "unit" in order || "haul" in order ? "Only the moves of your own forces can be cancelled." : "Only your own missions can be cancelled.", n: Date.now() } });
      return;
    }
    set({ cancelAsk: { order, where, resume: s.cancelAsk ? s.cancelAsk.resume : s.playing }, playing: false, steppedAt: performance.now(), ...(where === "ops" ? { opsOpen: true } : {}) });
  },
  confirmCancel: () => {
    const s = get();
    const a = s.cancelAsk;
    if (!a) return;
    const o = a.order;
    const r = "unit" in o ? orderMoveBack(s.world, o.unit, sidesOf(s.setup)) : "haul" in o ? orderHaulBack(s.world, o.haul) : orderCancel(s.world, o);
    if (!r.ok) {
      set({ cancelAsk: null, playing: a.resume, steppedAt: performance.now(), notice: { kind: "refused", text: r.reason, n: Date.now() } });
      return;
    }
    const t = s.world.timeS;
    record("unit" in o ? { t, kind: "moveBack", unit: o.unit } : "haul" in o ? { t, kind: "haulBack", id: o.haul } : { t, kind: "cancel", o });
    set({ ...withWorld(r.value), cancelAsk: null, playing: a.resume, steppedAt: performance.now(), notice: { kind: "ok", text: r.why, n: Date.now() } });
  },
  keepMission: () => {
    const a = get().cancelAsk;
    set({ cancelAsk: null, playing: a ? a.resume : get().playing, steppedAt: performance.now() });
  },
  toggleOps: () => set((s) => ({ opsOpen: !s.opsOpen })),
  toggleRecon: () => set((s) => ({ reconOpen: !s.reconOpen, rightOpen: true })),
  openRecon: (reconTab) => set({ reconOpen: true, reconTab, rightOpen: true }),
  toggleSeen: () => set((s) => ({ showSeen: !s.showSeen })),
  addWatch: (at, name) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const o = { at: { lat: at.lat, lon: at.lon }, name };
    const r = orderWatch(withAi(s), side, o, sidesOf(s.setup));
    apply(set, r, { tool: "select" });
    if (r.ok) { record({ t: s.world.timeS, kind: "watch", side, o }); set({ reconOpen: true, reconTab: "surveillance" }); }
  },
  startWatch: () => {
    if (warLocked(get())) { set(lockedNotice()); return; }
    set({ tool: "watch", notice: { kind: "ok", text: "Click the middle of the area to watch: a base, something found, or any place. Esc cancels.", n: Date.now() } });
  },
  stopWatch: (id) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const r = orderUnwatch(s.world, id);
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "unwatch", id });
  },
  addCap: (o) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const r = orderCap(withAi(s), side, o, sidesOf(s.setup));
    apply(set, r, { tool: "select" });
    if (r.ok) record({ t: s.world.timeS, kind: "cap", side, o });
  },
  startCap: () => {
    if (warLocked(get())) { set(lockedNotice()); return; }
    set({ tool: "cap", notice: { kind: "ok", text: "Click the place your fighters stay over: a base or ships of your side, or any point. Esc cancels.", n: Date.now() } });
  },
  stopCap: (id) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const r = orderUncap(s.world, id);
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "uncap", id });
  },
  startSquad: (unit) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const from = s.draft?.target ?? null, resume = plannedFrom(s);
    set({
      playing: false, draft: null, photoDraft: null, strike: null, raidDraft: null, tool: "squadron", rightOpen: true,
      squadDraft: { at: null, base: null, name: "", radiusKm: CAP_RULES.regionKm[0]!, turns: false, unit: unit ?? null, resume },
      notice: { kind: "ok", text: "Click the middle of the region on the map. The clock is paused.", n: Date.now() },
    });
    if (from) get().placeSquad(from);
  },
  editSquad: (p) => set((s) => (s.squadDraft ? { squadDraft: { ...s.squadDraft, ...p } } : {})),
  placeSquad: (at, base) => set((s) => {
    const b = base ? s.deployment.bases[base] : undefined;
    return s.squadDraft ? { squadDraft: { ...s.squadDraft, at: { lat: at.lat, lon: at.lon }, base: base ?? null, name: b ? b.name.replace(/ \(.*\)$/, "") : capPlace(s, at) }, notice: null } : {};
  }),
  sendSquad: (unit) => {
    const s = get(), d = s.squadDraft, u = s.deployment.units[unit];
    if (!d?.at || !u) return;
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const o: CapOrder = {
      ...(d.base ? { base: d.base } : { at: d.at }), name: d.name, fighters: Math.min(CAP_RULES.squadron, u.count),
      squadron: { unit, radiusKm: d.radiusKm, ...(d.turns ? { turns: true } : {}) },
      ...gearOrder(s.patrolGear, u.equipment),
    };
    const r = orderCap(withAi(s), side, o, sidesOf(s.setup));
    apply(set, r, { squadDraft: null, tool: "select", playing: d.resume, leftOpen: true, capFocus: `C${s.world.nextId}`, steppedAt: performance.now() });
    if (r.ok) record({ t: s.world.timeS, kind: "cap", side, o });
  },
  cancelSquad: () => {
    const d = get().squadDraft;
    set({ squadDraft: null, tool: get().tool === "squadron" ? "select" : get().tool, playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  setChecks: (on) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const r = orderChecks(s.world, side, on);
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "checks", side, on });
  },
  lookAt: (contactId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const c = s.world.intel[side].contacts[contactId];
    if (!c) return;
    const pick = bestLooker(withAi(s), side, c, sidesOf(s.setup));
    if (typeof pick === "string") { set({ notice: { kind: "refused", text: pick, n: Date.now() } }); return; }
    get().startDraft(pick.unit, "flight");
    set({ tool: "select" });
    // The spot was chosen for the reach of its radar, which also follows launchers that drive.
    const sensor = fittedSensor(s.world.deployment.units[pick.unit]?.equipment ?? "")?.id;
    get().editDraft({ loiterH: pick.loiterH, ...(sensor ? { sensor } : {}) });
    get().editDraftTarget(pick.target);
    set({ notice: { kind: "ok", text: "The aircraft that can look soonest is ready. Press Launch on the right, or change the plan.", n: Date.now() } });
  },
  toggleResults: () => { get().closeBring(); set((s) => ({ resultsOpen: !s.resultsOpen })); },
  open3d: (what) => set((s) => {
    const n = (s.view3d?.n ?? 0) + 1;
    if ("base" in what) return s.deployment.bases[what.base] ? { view3d: { target: `base:${what.base}`, mission: null, n }, resultsOpen: false } : {};
    const m = s.world.missions[what.mission];
    return m?.aim ? { view3d: { target: m.aim.targetId, mission: m.id, n }, resultsOpen: false } : {};
  }),
  close3d: () => set({ view3d: null }),
  open3dModel: () => set({ model3d: true }),
  close3dModel: () => set({ model3d: false }),
  open3dWar: () => set({ war3d: true, model3d: false, view3d: null, resultsOpen: false }),
  close3dWar: () => set({ war3d: false }),
  setAuto3d: (auto3d) => set({ auto3d }),
  toggleSupplies: () => set((s) => ({ suppliesOpen: !s.suppliesOpen, resultsOpen: false, rightOpen: true })),
  repairFirst: (country, base) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    if (!isControlled(s.setup, s.deployment.countries[country]?.mapId ?? "")) return;
    const o = { country, base };
    const r = orderRepair(s.world, o);
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "repair", o });
  },
  startWar: (which, picked, draftId = which === madeId ? get().war?.draftId : undefined) => {
    // "Start again" in a made war goes back to the scenario it was made from.
    const again = get().war?.campaign.made;
    const base = typeof which !== "string" ? which : which === madeId ? (again ? campaignOf(again) : undefined) : CAMPAIGN_BY_ID.get(which);
    if (!base) return;
    get().stopTrial();
    // "Start again" and "Play again" keep who commands what.
    const choice: WarChoice = picked ?? get().war?.choice ?? { player: base.player, control: { mode: base.player } };
    const two = choice.turnHours !== undefined;
    const c = campaignFor(base, choice.player, choice.control, two);
    const people = [...c.setup.A.countries, ...c.setup.B.countries];
    const turns: Turns | null = two ? { who: choice.player, phase: "cover", hours: choice.turnHours!, people, sinceS: 0, round: 1 } : null;
    const start = startWorld(c, aiCountriesOf({ setup: c.setup, turns, world: c }));
    const sides = (m: string) => sideOf(c.setup, m);
    set({
      game: newGame(), ...withWorld(start), setup: c.setup, turns, intelView: choice.player, welcome: false, build: null, scenariosOpen: false, card: null, rightOpen: true, brush: "inspect", playing: false, speed: c.speed, draft: null, strike: null, photoDraft: null, raidDraft: null, squadDraft: null,
      selectedId: null, selectedBaseId: null, selectedMissionId: null, selectedContactId: null, specId: null, specContact: null, specBase: null, cancelAsk: null, bringTo: null, resultsOpen: false, view3d: null, model3d: false, war3d: false, suppliesOpen: false, reconOpen: false, notice: null, tool: "select",
      war: { campaign: c, choice, startAi: start.ai, startS: start.timeS, orders: [], phase: "briefing", status: warStatus(start, c, sides, start.timeS), snaps: [start], final: null, replayT: start.timeS, shared: false, ...(draftId ? { draftId } : {}) },
      flyTo: c.made ? flyToWar(c.setup, start) : flyToRegion(regionOf(c)),
    });
  },
  openBuilder: (from) => {
    const c = from && "campaign" in from ? CAMPAIGN_BY_ID.get(from.campaign) : undefined;
    const scenario = c ? scenarioFrom(c) : from && "scenario" in from ? (from.id ? from.scenario : { ...from.scenario, by: "" }) : EMPTY_SCENARIO; // a changed copy is no longer its maker's
    const id = (from && "scenario" in from ? from.id : undefined) ?? `s${Date.now().toString(36)}`;
    get().stopTrial();
    const world = scenarioPreview(scenario);
    const setup = setupOf(scenario);
    set({
      ...clean(), ...withWorld(world), setup, turns: null, war: null, game: null, welcome: false, scenariosOpen: false, card: null, brush: scenario.A.countries.length ? "inspect" : "A", intelView: "A",
      leftOpen: true, rightOpen: false, opsOpen: false,
      build: { scenario, id, tab: "sides", country: forceOnMap(world, scenario[scenario.player].countries[0] ?? "")?.id ?? null, picking: null, trial: null },
      flyTo: scenario.A.countries.length ? flyToWar(setup, world) : flyToRegion(WORLD),
    });
  },
  closeBuilder: () => get().toStart(),
  toStart: () => {
    get().stopTrial();
    set({ ...clean(), ...withWorld(START), setup: EMPTY_SETUP, build: null, war: null, turns: null, game: null, scenariosOpen: false, card: null, welcome: true, leftOpen: true, rightOpen: true, opsOpen: true, brush: "inspect", intelView: "A", flyTo: flyToRegion(GULF) });
  },
  resume: (id, g) => {
    const old = g.world.engineVersion !== ENGINE_VERSION || !!g.war?.engine;
    const newer = g.world.engineVersion !== ENGINE_VERSION && !g.war?.final;
    if (newer) {
      // Saved with another version: try an hour of it first, so that a game that cannot go on does not break the screen.
      try { step(g.world, 3600, sidesOf(g.setup)); } catch {
        set({ notice: { kind: "refused", text: "This game was saved with an older version of War Sim and cannot go on with this one. You can play the same war again as a new game.", n: Date.now() } });
        return false;
      }
    }
    get().stopTrial();
    const w = g.war;
    const made = !w || w.campaign.made;
    set({
      ...clean(), ...withWorld(g.world), setup: g.setup, speed: g.speed, intelView: g.intelView, game: id, build: null, scenariosOpen: false, card: null, welcome: false, leftOpen: true, rightOpen: true, brush: "inspect",
      // With two players the screen is covered first: whoever opens the game may not be the one whose turn it is.
      turns: g.turns && { ...g.turns, phase: "cover" },
      war: w && { ...w, phase: w.final ? "ended" : "playing", replayT: w.startS, shared: false, ...(old ? { engine: w.engine ?? g.world.engineVersion } : {}) },
      flyTo: made ? flyToWar(g.setup, g.world) : flyToRegion(regionOf(w.campaign)),
      notice: w?.final || g.turns ? null : { kind: "ok", text: `Welcome back. The clock stands at ${clockText(g.world.timeS, g.world)} and is paused.${newer ? " War Sim has changed since you saved this game: it goes on with today's rules." : ""}`, n: Date.now() },
    });
    return true;
  },
  changeScenario: (change) => {
    const b = get().build;
    if (!b) return false;
    const r = change(b.scenario);
    if ("ok" in r && !r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return false; }
    const scenario = "ok" in r ? r.value : r;
    if (scenario === b.scenario) return true;
    const forces = (["A", "B", "region", "changes", "stance", "goals", "attacker"] as const).some((k) => scenario[k] !== b.scenario[k]);
    // Another country that started the war, other forces: what the computer tried out before says nothing about it.
    const old = b.trial && b.trial.key !== trialKey(scenario);
    if (old) get().stopTrial();
    set({
      build: { ...b, scenario, trial: old ? null : get().build?.trial ?? null }, setup: setupOf(scenario),
      ...(forces ? withWorld(scenarioPreview(scenario)) : {}), ...("ok" in r && r.why ? { notice: { kind: "ok", text: r.why, n: Date.now() } } : {}),
    });
    const kept = ScenarioSchema.safeParse(tidied(scenario));
    if (kept.success) saveScenario(b.id, kept.data, Date.now());
    return true;
  },
  setBuild: (x) => set((s) => {
    if (!s.build) return {};
    const tab = x.tab ?? s.build.tab;
    // Picking sides by clicking belongs to the first tab only; elsewhere a click opens what is there.
    return { build: { ...s.build, ...x, picking: x.picking !== undefined ? x.picking : x.tab ? null : s.build.picking }, ...(x.tab ? { tool: "select" as const, movingUnitId: null, sailingBaseId: null } : {}), ...(tab !== "sides" && s.brush !== "inspect" ? { brush: "inspect" as const } : {}) };
  }),
  runTrial: () => {
    const b = get().build;
    if (!b || b.trial?.running || scenarioProblems(b.scenario).stop.length) return;
    get().stopTrial();
    set({ build: { ...b, trial: { key: trialKey(b.scenario), of: TRIAL_WARS, runs: [], hours: 0, running: true } } });
    haltTrial = playTrial(b.scenario, TRIAL_WARS, (runs, hours) => set((s) => (s.build?.trial ? { build: { ...s.build, trial: { ...s.build.trial, runs, hours, running: runs.length < TRIAL_WARS } } } : {})));
  },
  stopTrial: () => {
    haltTrial?.();
    haltTrial = null;
    set((s) => (s.build?.trial?.running ? { build: { ...s.build, trial: s.build.trial.runs.length ? { ...s.build.trial, running: false } : null } } : {}));
  },
  openScenarios: (scenariosOpen) => set({ scenariosOpen, card: null }),
  openCard: (scenario, id) => set({ card: scenario && { scenario, ...(id ? { id } : {}) } }),
  openShared: async (text) => {
    const x = codeIn(text);
    const no = (t: string) => { set({ notice: { kind: "refused", text: t, n: Date.now() } }); return false; };
    if (!x) return no("This is not a link of this game.");
    if (x.kind === "war") { get().loadShared(x.code); return !!get().war; }
    const scenario = await readScenario(x.code);
    if (!scenario) return no("This scenario link could not be read. Part of it may be missing.");
    set({ card: { scenario } });
    return true;
  },
  beginWar: (prepare = false) => set((s) => {
    if (!s.war) return {};
    const say = (text: string) => (s.turns ? {} : { notice: { kind: "ok" as const, text, n: Date.now() } });
    if (!prepare) return { war: { ...s.war, phase: "playing" }, ...say("The war has begun. The clock is paused: plan your first moves, then press ▶.") };
    const world = getReady(s.world);
    return { ...withWorld(world), war: { ...s.war, phase: "playing", snaps: [world] }, ...say("Get ready: move your forces and look around for as long as you like. The days of the war start when you press Start the war.") };
  }),
  declareWar: () => {
    const s = get();
    if (warLocked(s) || !beforeWar(s.world) || !s.setup.A.countries.length || !s.setup.B.countries.length) return;
    if (s.turns) {
      // Both have to be able to plan the first moment of the war: it starts when this turn is over.
      const { begin, ...turns } = s.turns;
      if (begin !== undefined && begin !== s.turns.who) return;
      set({ turns: begin === undefined ? { ...turns, begin: s.turns.who } : turns });
      return;
    }
    set({ ...clean(), ...begun(s, s.world), notice: { kind: "ok", text: "The war has begun: this is Day 1. The clock is paused: plan your first moves, then press ▶.", n: Date.now() } });
  },
  showRegion: (id) => { const r = REGION_BY_ID.get(id); if (r) set({ flyTo: flyToRegion(r) }); },
  freePlay: (id) => {
    const r = id !== undefined ? REGION_BY_ID.get(id) : undefined;
    // From the start screen it begins afresh, before any war. Leaving a war keeps its world and adds the countries that were not in it.
    const left = get().war?.phase === "briefing" ? getReady(get().world) : get().world;
    set({
      welcome: false, war: null, turns: null, game: newGame(),
      ...(r ? { ...withWorld(getReady(freshWorld(WORLD))), setup: EMPTY_SETUP, flyTo: flyToRegion(r) } : withWorld(widen(left, WORLD.forces, WORLD.id))),
    });
  },
  openReplay: () => {
    const w = get().war;
    if (!w?.final) return;
    set({ war: { ...w, phase: "replay", replayT: w.startS }, ...withWorld(worldAt(w, w.startS)), setup: setupIn(w, get().setup, worldAt(w, w.startS)), playing: false, resultsOpen: false, rightOpen: true, notice: null });
  },
  setReplayT: (t) => {
    const w = get().war;
    if (!w?.final || w.phase !== "replay") return;
    const T = Math.max(w.startS, Math.min(w.final.timeS, Math.round(t)));
    const at = worldAt(w, T);
    set({ war: { ...w, replayT: T }, ...withWorld(at), setup: setupIn(w, get().setup, at), steppedAt: performance.now() });
  },
  closeReplay: () => {
    const w = get().war;
    if (!w?.final) return;
    set({ war: { ...w, phase: "ended" }, ...withWorld(w.final), setup: setupIn(w, get().setup, w.final) });
  },
  shareLink: () => {
    const w = get().war;
    if (!w) return null;
    const ch = w.choice;
    const code = encodeWar({
      v: 1, e: w.engine ?? ENGINE_VERSION, c: w.campaign.id, o: w.orders, end: w.final ? w.final.timeS : null, ai: [...w.startAi],
      ...(w.campaign.made ? { s: tidied(w.campaign.made) } : {}), ...(ch.player !== "A" ? { as: ch.player } : {}), ...(ch.turnHours !== undefined ? { two: ch.turnHours } : {}),
    });
    return `${location.origin}${location.pathname}#war=${code}`;
  },
  loadShared: (code) => {
    const data = decodeWar(code);
    const c = data?.s ? campaignOf(data.s) : data ? CAMPAIGN_BY_ID.get(data.c) : undefined;
    if (!data || !c) { set({ notice: { kind: "refused", text: "This war link could not be read.", n: Date.now() } }); return; }
    if (c.made && scenarioProblems(c.made).stop.length) { set({ notice: { kind: "refused", text: "This war was made with another version of the game and cannot be shown.", n: Date.now() } }); return; }
    get().startWar(c, sharedChoice(data, c));
    if (typeof data.end !== "number") return; // an invitation: play it from the briefing
    const war = get().war!;
    const start = get().world;
    const sides = (m: string) => sideOf(c.setup, m);
    // A time before the war is played first; the replay then goes from the beginning of the war.
    const i = data.o.findIndex((o) => o.kind === "begin");
    let from = start;
    const snaps: World[] = [];
    let final: World;
    try {
      if (i >= 0) {
        const t = data.o[i]!.t;
        if (!(t <= LONGEST_PREP_S)) { set({ notice: { kind: "refused", text: "In this war so much time passed before it began that it cannot be played again from a link.", n: Date.now() } }); return; }
        from = replay(getReady(start), data.o.slice(0, i + 1), t, sides);
      }
      snaps.push(from);
      // Links come from anybody: never longer than the war itself, and orders that make no sense stop here.
      final = replay(from, data.o.slice(i + 1), Math.min(data.end, from.timeS + c.lengthH * 3600), sides, (w) => snaps.push(w));
    } catch {
      set({ notice: { kind: "refused", text: "How this war was played could not be read. You can play it yourself.", n: Date.now() } });
      return;
    }
    const status = warStatus(final, war.campaign, sides, from.timeS);
    const old = data.e !== ENGINE_VERSION ? ` It was played with engine ${data.e}; this is ${ENGINE_VERSION}, so results may differ.` : "";
    set({
      ...withWorld(final), welcome: false,
      turns: null, setup: setupAfter(war.choice.turnHours !== undefined ? { ...c.setup, control: { mode: "both" as const } } : war.campaign.setup, final),
      war: { ...war, startS: from.timeS, orders: data.o, phase: "ended", status, snaps, final, shared: true },
      notice: { kind: "ok", text: `A shared war: ${status.outcome === "victory" ? "won" : "lost"}, score ${status.score}.${old}`, n: Date.now() },
    });
  },
  selectContact: (selectedContactId) => set({ selectedContactId }),
  setIntelView: (intelView) => set({ intelView, selectedContactId: null, specContact: null }),
  toggleClouds: () => set((s) => ({ showClouds: !s.showClouds })),
  startPhoto: (unit) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const u = s.deployment.units[unit];
    if (!u) return;
    if (!isControlled(s.setup, u.mapId)) {
      set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } });
      return;
    }
    const resume = plannedFrom(s);
    set({ playing: false, draft: null, strike: null, raidDraft: null, squadDraft: null, tool: "photo", photoDraft: { unit, point: null, resume }, reconOpen: true, rightOpen: true,
      notice: { kind: "ok", text: "Click the point to photograph. The clock stays paused while you choose.", n: Date.now() } });
  },
  openStrike: () => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    if (refusedEarly(s)) return;
    const resume = plannedFrom(s);
    set({ playing: false, draft: null, photoDraft: null, raidDraft: null, squadDraft: null, tool: "strike", rightOpen: true,
      strike: s.strike ?? { pkg: { targets: [], elements: [], tot: null }, plan: null, resume },
      notice: { kind: "ok", text: "Strike: click enemy bases, targets you found, or points on the map. The clock is paused.", n: Date.now() } });
  },
  addStrikeTarget: (t) => {
    const s = get();
    if (!s.strike) get().openStrike();
    const st = get().strike;
    if (!st) return;
    if (st.pkg.targets.some((x) => x.id === t.id)) return;
    set({ strike: suggestFor({ ...st, pkg: { ...st.pkg, targets: [...st.pkg.targets, t] } }) });
  },
  addStrikeTargetById: (id) => {
    const s = get();
    const side = intelSideOf(s);
    const c = s.world.intel[side].contacts[id];
    const baseId = id.startsWith("base:") ? id.slice(5) : null;
    if (c && c.destroyedS !== null) return; // nothing left to hit
    const t = baseId ? targetFromBase(s.world, side, baseId) : c ? targetFromContact(c) : null;
    if (t) get().addStrikeTarget(t);
  },
  removeStrikeTarget: (i) => {
    const st = get().strike;
    if (!st) return;
    set({ strike: suggestFor({ ...st, pkg: { ...st.pkg, targets: st.pkg.targets.filter((_, j) => j !== i) } }) });
  },
  editElement: (id, patch) => {
    const st = get().strike;
    if (!st) return;
    set({ strike: replanStrike({ ...st, pkg: { ...st.pkg, elements: st.pkg.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) } }) });
  },
  removeElement: (id) => {
    const st = get().strike;
    if (!st) return;
    set({ strike: replanStrike({ ...st, pkg: { ...st.pkg, elements: st.pkg.elements.filter((e) => e.id !== id) } }) });
  },
  addElement: (target, role, unit, weapon, count) => {
    const st = get().strike;
    if (!st) return;
    const n = Math.max(0, ...st.pkg.elements.map((e) => Number(e.id.slice(1)) || 0)) + 1;
    const el: Element = { id: `E${n}`, target, role, unit: unit.id, count, weapon, site: null };
    set({ strike: replanStrike({ ...st, pkg: { ...st.pkg, elements: [...st.pkg.elements, el] } }) });
  },
  resuggest: (style) => { const st = get().strike; if (st) set({ strike: suggestFor({ ...st, style }) }); },
  setTot: (tot) => { const st = get().strike; if (st) set({ strike: replanStrike({ ...st, pkg: { ...st.pkg, tot } }) }); },
  launchStrike: () => {
    const s = get();
    const st = s.strike;
    if (!st) return;
    const r = orderPackage(s.world, intelSideOf(s), st.pkg, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    record({ t: s.world.timeS, kind: "package", side: intelSideOf(s), pkg: st.pkg });
    set({ ...withWorld(r.value), strike: null, tool: "select", playing: st.resume, steppedAt: performance.now(),
      notice: { kind: "ok", text: `Launched. ${r.why}`, n: Date.now() } });
  },
  cancelStrike: () => {
    const st = get().strike;
    set({ strike: null, tool: get().tool === "strike" ? "select" : get().tool, playing: st?.resume ?? get().playing, steppedAt: performance.now() });
  },
  startRaid: (from) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    if (refusedEarly(s)) return;
    const u = "unit" in from ? s.deployment.units[from.unit] : undefined;
    if (u && !isControlled(s.setup, u.mapId)) { set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(u.mapId)?.name ?? u.country}; the computer does.`, n: Date.now() } }); return; }
    // The other half is filled in: the ships seen last, or the flotillas that can go now.
    const side = intelSideOf(s);
    const target = "target" in from ? from.target : raidTargets(s.world, side)[0]?.id ?? null;
    const units = u ? [u.id] : target ? raidUnits(s, target).filter((x) => x.why === null && isFlotilla(x.unit)).map((x) => x.unit.id) : [];
    set({ playing: false, draft: null, photoDraft: null, strike: null, squadDraft: null, tool: "select", rightOpen: true, raidDraft: { units, target, resume: plannedFrom(s) },
      notice: { kind: "ok", text: "Choose the ships to attack and which boats go. The clock is paused.", n: Date.now() } });
  },
  editRaid: (p) => set((s) => (s.raidDraft ? { raidDraft: { ...s.raidDraft, ...p } } : {})),
  sendRaid: () => {
    const s = get();
    const d = s.raidDraft;
    if (!d?.target) return;
    const side = intelSideOf(s);
    const o = { units: [...d.units], target: d.target };
    const r = orderRaid(s.world, side, o, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    record({ t: s.world.timeS, kind: "raid", side, o });
    set({ ...withWorld(r.value), raidDraft: null, squadDraft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), notice: { kind: "ok", text: r.why, n: Date.now() } });
  },
  cancelRaid: () => {
    const d = get().raidDraft;
    set({ raidDraft: null, squadDraft: null, playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  callRaidHome: (op) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const side = intelSideOf(s);
    const r = orderRaidHome(s.world, side, { op });
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "raidHome", side, o: { op } });
  },
  orderSubmarine: (o) => {
    const s = get();
    const u = s.deployment.units[o.unit];
    if (!u || refuseOrder(set, s, u.mapId)) return;
    const r = orderSub(s.world, o, sidesOf(s.setup));
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "sub", o });
  },
  orderGroup: (o) => {
    const s = get();
    const b = s.deployment.bases[o.base];
    if (!b || refuseOrder(set, s, s.deployment.countries[b.country]?.mapId ?? "")) return;
    const r = orderShips(s.world, o, sidesOf(s.setup));
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "ships", o });
  },
  orderArmy: (o) => {
    const s = get();
    const b = s.deployment.bases[o.base];
    if (!b || refuseOrder(set, s, s.deployment.countries[b.country]?.mapId ?? "")) return;
    const r = orderFront(s.world, o, sidesOf(s.setup));
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "front", o });
  },
  orderBatteries: (units, act) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const mine = units.filter((id) => { const u = s.deployment.units[id]; return !!u && isControlled(s.setup, u.mapId); });
    let world = s.world, why = "";
    for (const unit of mine) {
      const r = orderCoast(world, { unit, act }, sidesOf(s.setup));
      if (!r.ok) continue;
      world = r.value;
      why = mine.length === 1 ? r.why : act === "hold" ? "Your coastal batteries hold their fire: they do not attack ships by themselves." : "Your coastal batteries fire at enemy warships that come within reach of their missiles.";
      record({ t: s.world.timeS, kind: "coast", o: { unit, act } });
    }
    if (world !== s.world) set({ ...withWorld(world), notice: { kind: "ok", text: why, n: Date.now() } });
  },
  sendSubHunter: (contactId) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const c = seaState(s.world).contacts[intelSideOf(s)][contactId];
    if (!c) return;
    const refuse = (text: string) => set({ notice: { kind: "refused", text, n: Date.now() } });
    const all = Object.values(s.deployment.units).filter((u) => u.cls === "aircraft" && !!airAsw(u.equipment) && u.count > 0 && isControlled(s.setup, u.mapId));
    if (!all.length) { refuse("You command no aircraft that hunts submarines."); return; }
    const free = all.filter((u) => !u.move && u.count - busyCount(s.world, u.id) > 0)
      .map((u) => ({ u, m: distanceM(s.deployment.bases[u.base] ?? c, c) })).sort((a, b) => a.m - b.m || a.u.id.localeCompare(b.u.id));
    if (!free.length) { refuse("All your aircraft that hunt submarines are out or resting."); return; }
    // The nearest first, over the place as long as its fuel allows.
    for (const { u } of free.slice(0, 3)) for (const loiterH of [6, 4, 2, 1]) {
      if (!planFlight(s.world, { unit: u.id, count: 1, task: "patrol", target: { lat: c.lat, lon: c.lon }, loiterH }, sidesOf(s.setup)).ok) continue;
      get().startDraft(u.id, "flight");
      set({ tool: "select" });
      get().editDraft({ task: "patrol", count: 1, loiterH });
      get().editDraftTarget({ lat: c.lat, lon: c.lon });
      set({ rightOpen: true, notice: { kind: "ok", text: "The nearest aircraft that hunts submarines is ready. Press Launch on the right, or change the plan.", n: Date.now() } });
      return;
    }
    refuse("None of your aircraft that hunt submarines can reach that place now.");
  },
  setPhotoPoint: (point) => set((s) => (s.photoDraft ? { photoDraft: { ...s.photoDraft, point } } : {})),
  sendPhoto: () => {
    const s = get();
    const d = s.photoDraft;
    if (!d?.point) return;
    const r = requestPhoto(s.world, d.unit, d.point, sidesOf(s.setup));
    if (!r.ok) { set({ notice: { kind: "refused", text: r.reason, n: Date.now() } }); return; }
    record({ t: s.world.timeS, kind: "photo", unit: d.unit, point: d.point });
    set({ ...withWorld(r.value), photoDraft: null, tool: "select", playing: d.resume, steppedAt: performance.now(), notice: { kind: "ok", text: `Photo requested. ${r.why}`, n: Date.now() } });
  },
  cancelPhoto: () => {
    const d = get().photoDraft;
    set({ photoDraft: null, tool: "select", playing: d?.resume ?? get().playing, steppedAt: performance.now() });
  },
  hideLaunchers: (units, hide) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    const mine = units.filter((id) => { const u = s.deployment.units[id]; return !!u && isControlled(s.setup, u.mapId); });
    const o = { units: mine, hide };
    const r = orderHide(s.world, o, sidesOf(s.setup));
    apply(set, r, {});
    if (r.ok) record({ t: s.world.timeS, kind: "hide", o });
  },
  setFireMode: (countries, mode) => {
    const s = get();
    if (warLocked(s)) { set(lockedNotice()); return; }
    let world = s.world, why = "";
    for (const country of countries) {
      if (!isControlled(s.setup, s.deployment.countries[country]?.mapId ?? "")) continue;
      const r = orderFireMode(world, { country, mode });
      if (!r.ok) continue;
      world = r.value;
      why = countries.length > 1 ? (mode === "save" ? "Your air defence saves interceptors: long-range systems leave drones and rockets to fighters and short-range systems, and the last ones are kept for each country's most important bases." : "Your air defence fires at everything in reach.") : r.why;
      record({ t: s.world.timeS, kind: "fire", o: { country, mode } });
    }
    if (world !== s.world) set({ ...withWorld(world), notice: { kind: "ok", text: why, n: Date.now() } });
  },
  startTurns: (hours) => {
    const s = get();
    if (s.war) return;
    if (!s.setup.A.countries.length || !s.setup.B.countries.length) { set({ notice: { kind: "refused", text: "Put at least one country in each coalition first.", n: Date.now() } }); return; }
    const people = [...s.setup.A.countries, ...s.setup.B.countries];
    set({ ...clean(), turns: { who: "A", phase: "cover", hours, people, sinceS: s.world.timeS, round: 1 }, setup: { ...s.setup, control: { mode: "countries", countries: s.setup.A.countries } }, playing: false });
  },
  stopTurns: () => set((s) => (s.war || !s.turns ? {} : { turns: null, setup: { ...s.setup, control: { mode: s.turns.who } } })),
  setTurnHours: (hours) => set((s) => (s.turns ? { turns: { ...s.turns, hours } } : {})),
  turnReady: () => set((s) => (s.turns ? { turns: { ...s.turns, phase: s.turns.phase === "cover" && (s.war || s.turns.round > 1) ? "report" : "plan" } } : {})),
  endTurn: () => {
    const s = get();
    const tn = s.turns;
    if (!tn || tn.phase !== "plan" || warLocked(s)) return;
    const who: Side = tn.who === "A" ? "B" : "A";
    const control: Control = { mode: "countries", countries: s.setup[who].countries.filter((id) => tn.people.includes(id)) };
    const setup = { ...s.setup, control };
    const first = s.war ? s.war.choice.player : "A";
    if (who !== first) {
      // The second player plans for the same moment: the clock has not moved.
      set({ ...clean(), setup, intelView: who, turns: { ...tn, who, phase: "cover" }, ...warSeenBy(s, s.world, who) });
      return;
    }
    const next = step(withAi(s), warCap(s, tn.hours * 3600), sidesOf(s.setup));
    const turned = { ...s, setup: setupAfter(setup, next), intelView: who };
    const { begin, ...rest } = tn;
    const turns: Turns = { ...rest, who, phase: "cover", sinceS: s.world.timeS, round: tn.round + 1 };
    set({ ...clean(), ...withWorld(next), setup: turned.setup, intelView: who, turns, ...warAfter(turned, next) });
    if (begin !== undefined) set((x) => begun(x, x.world));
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

/** The files of every country of the game, whatever war is on the screen. */
const WORLD_FILES = { region: WORLD.id };
/** Both sides in full on the map while a war is being made. */
const setupOf = (s: Scenario): WarSetup => ({ A: s.A, B: s.B, control: { mode: "both" } });
/** Stops the trial that is running. */
let haltTrial: (() => void) | null = null;
/** What a trial depends on: everything but the texts and the numbers of the goals, which are tried on the same wars. */
export function trialKey(s: Scenario): string {
  const goals = s.goals.map((g) => (g.kind === "aircraft" || g.kind === "coalition" ? { ...g, max: 0 } : g.kind === "named" || g.kind === "protect" ? g : { ...g, count: 0 }));
  return JSON.stringify([s.region, s.A.countries, s.B.countries, s.attacker, s.days, s.stance, s.changes, goals]);
}

/** Turns the map to the countries at war, wherever they are. */
function flyToWar(setup: WarSetup, w: World): NonNullable<UiState["flyTo"]> {
  // The smaller countries say where the war is: the forces of the largest stand all over the world.
  const at = [...setup.A.countries, ...setup.B.countries].flatMap((id) => COUNTRY_BY_ID.get(id) ?? []).filter((c) => { const [x0, y0, x1, y1] = c.bbox; return (x1 - x0) * (y1 - y0) <= 1500; });
  if (!at.length) return flyToRegion(regionOf(w));
  const lons = at.map((c) => c.labelAt[0]), lats = at.map((c) => c.labelAt[1]);
  const mid = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2, wide = Math.max(Math.max(...lons) - Math.min(...lons), (Math.max(...lats) - Math.min(...lats)) * 1.5);
  return { target: { lat: mid(lats), lon: mid(lons) }, altitude: Math.min(2.4, Math.max(0.35, wide / 45)), n: Date.now() };
}

/** A click on the map in the builder. False: it is one of the ordinary map tools. */
function buildClick(s: UiState, b: Building, point: LatLon, countryId: string | null): boolean {
  if (s.tool === "measure" || s.tool === "ring") return false;
  if (s.tool === "sail" && s.sailingBaseId) {
    const ref = s.sailingBaseId;
    if (s.changeScenario((x) => withPlace(x, ref, point))) useUi.setState({ tool: "select", sailingBaseId: null });
  } else if (s.tool === "build" && s.builder) {
    const iso = s.builder;
    const kind = s.buildKind ?? "air";
    if (s.changeScenario((x) => withBase(x, s.world, iso, point, kind))) {
      const last = useUi.getState().build!.scenario.changes[iso]?.bases?.at(-1);
      useUi.setState({ tool: "select", builder: null, buildKind: null, selectedBaseId: last ? `${iso}:${last.id}` : null });
      s.setBuild({ tab: "forces", country: iso });
    }
  } else if (s.tool === "move") {
    useUi.setState({ notice: { kind: "refused", text: "Click a base marker, or press Esc to cancel.", n: Date.now() } });
  } else if (countryId && s.brush !== "inspect") {
    useUi.setState({ selectedId: countryId });
    s.assignCountry(countryId, s.brush);
  } else if (countryId && b.picking === null) {
    const iso = sideOf(s.setup, countryId) ? forceOnMap(s.world, countryId)?.id : undefined;
    useUi.setState({ selectedId: countryId, selectedBaseId: null });
    if (iso) s.setBuild({ tab: b.tab === "sides" ? "sides" : "forces", country: iso });
  }
  return true;
}

/** A click on a base in the builder: where a unit starts, a base of a goal, a country for a side, or the base to change. */
function buildPick(s: UiState, b: Building, id: string): void {
  const base = s.deployment.bases[id];
  const owner = base ? s.deployment.countries[base.country] : undefined;
  if (!base || !owner) return;
  if (s.tool === "move" && s.movingUnitId) { startAt(s.movingUnitId, id); return; }
  const side = sideOf(s.setup, owner.mapId);
  const goal = b.picking !== null ? b.scenario.goals[b.picking] : undefined;
  if (goal && (goal.kind === "named" || goal.kind === "protect")) {
    const wanted: Side = goal.kind === "named" ? (b.scenario.attacker === "A" ? "B" : "A") : b.scenario.attacker;
    if (side !== wanted || base.atSea) { useUi.setState({ notice: { kind: "refused", text: base.atSea ? "Pick a base on land." : `Pick a base of ${b.scenario[wanted].name}.`, n: Date.now() } }); return; }
    const at = b.picking!;
    s.changeScenario((x) => ({ ...x, goals: x.goals.map((g, i) => (i === at && g.kind === goal.kind && "bases" in g ? { ...g, bases: g.bases.includes(id) ? g.bases.filter((y) => y !== id) : [...g.bases, id].slice(-12) } : g)) }));
    return;
  }
  if (s.brush !== "inspect") { useUi.setState({ selectedId: owner.mapId }); s.assignCountry(owner.mapId, s.brush); return; }
  useUi.setState({ selectedBaseId: id, selectedId: owner.mapId });
  s.setBuild({ tab: "forces", country: base.country });
}

/** In the builder: a unit starts at this base. */
function startAt(unitId: string, baseId: string): void {
  const s = useUi.getState();
  // On the map every ship is a unit of its own ("USA:ddg-ford.1"); in the scenario they start together.
  const files = Object.fromEntries(forcesOf(s.world).map((f) => [f.id, f]));
  const whole = files[isoOf(unitId)]?.units.some((u) => `${isoOf(unitId)}:${u.id}` === unitId) ? unitId : unitId.replace(/\.\d+$/, "");
  const before = s.build!.scenario;
  const ok = s.changeScenario((x) => {
    const next = withUnit(x, whole, { base: baseId });
    const old = new Set(scenarioFiles(x).notes), why = scenarioFiles(next).notes.find((n) => !old.has(n));
    return why ? { ok: false, reason: why } : { ok: true, value: next, why: `It starts at ${s.deployment.bases[baseId]!.name.replace(/ \(.*\)$/, "")}.` };
  });
  if (ok || before !== useUi.getState().build?.scenario) useUi.setState({ tool: "select", movingUnitId: null, selectedBaseId: baseId });
}

/** Which coalition a country is in, for the simulation. */
export const sidesOf = (setup: WarSetup): SideOf => (id) => sideOf(setup, id);

/** The coalitions as they are now: a country that left the war (step 11) is neutral. */
export function setupAfter(setup: WarSetup, w: World): WarSetup {
  let out = setup;
  for (const iso of Object.keys(w.left ?? {})) {
    const id = w.deployment.countries[iso]?.mapId;
    if (id && sideOf(out, id)) out = assign(out, id, "neutral");
  }
  return out;
}

/** The coalitions at a moment of a finished war, for the replay. */
function setupIn(w: War, now: WarSetup, world: World): WarSetup {
  return setupAfter({ ...w.campaign.setup, control: now.control }, world);
}

/** Free play: a country put back in a coalition starts afresh, also after it left the war. */
function rejoin(w: World, mapId: string): Partial<UiState> {
  const iso = forceOnMap(w, mapId)?.id;
  if (!iso || !w.left?.[iso]) return {};
  const { [iso]: _left, ...left } = w.left;
  const { [iso]: _support, ...support } = w.support ?? {};
  return withWorld({ ...w, left, support });
}

/** The side whose intelligence the screen shows: the one you command (or the one you picked, if you command countries on both). */
export function intelSideOf(s: Pick<UiState, "setup" | "intelView">): Side {
  const seen = visibleSides(s.setup);
  if (seen.size === 1) return [...seen][0]!;
  return s.intelView;
}

/** Units the player may give orders to. */
export const canUseOf = (setup: WarSetup) => (u: DUnit) => isControlled(setup, u.mapId);

/** Whether the clock ran before the planning that is open now paused it. */
function plannedFrom(s: Pick<UiState, "strike" | "draft" | "photoDraft" | "raidDraft" | "squadDraft" | "bringTo" | "playing">): boolean {
  return (s.strike ?? s.draft ?? s.photoDraft ?? s.raidDraft ?? s.squadDraft ?? s.bringTo)?.resume ?? s.playing;
}

/** Your flotillas and ships that carry missiles against ships, in port, and why each cannot reach this target now (null: it can). */
export function raidUnits(s: Pick<UiState, "world" | "setup" | "intelView">, target: string | null): { unit: DUnit; why: string | null; plan: RaidPlan | null }[] {
  const side = intelSideOf(s);
  return Object.values(s.world.deployment.units)
    .filter((u) => u.count > 0 && isControlled(s.setup, u.mapId) && sideOf(s.setup, u.mapId) === side && raidArms(u))
    .map((unit) => {
      const no = raidProblem(s.world, unit);
      if (no || !target) return { unit, why: no, plan: null };
      const p = planRaid(s.world, side, { units: [unit.id], target }, sidesOf(s.setup));
      return p.ok ? { unit, why: null, plan: p.value } : { unit, why: p.reason, plan: null };
    })
    .sort((a, b) => Number(isFlotilla(b.unit)) - Number(isFlotilla(a.unit)) || Number(a.why !== null) - Number(b.why !== null) || a.unit.equipment.localeCompare(b.unit.equipment) || a.unit.name.localeCompare(b.unit.name));
}

/** A fresh suggestion for the package's targets, and its plan. */
function suggestFor(st: StrikeDraft): StrikeDraft {
  const s = useUi.getState();
  const pkg = suggestPackage(s.world, intelSideOf(s), sidesOf(s.setup), canUseOf(s.setup), st.pkg.targets, st.style ?? "usual");
  return replanStrike({ ...st, pkg: { ...pkg, tot: st.pkg.tot } });
}

function replanStrike(st: StrikeDraft): StrikeDraft {
  const s = useUi.getState();
  if (st.pkg.targets.length === 0) return { ...st, plan: null };
  return { ...st, plan: planPackage(s.world, intelSideOf(s), st.pkg, sidesOf(s.setup)) };
}

/** A notice when one of your reconnaissance flights was shot down during the step. */
/** The world a war starts from: the campaign's seed, and the computer playing every country nobody commands. */
export function startWorld(c: Campaign, ai: readonly string[] = aiCountriesOf({ setup: c.setup, turns: null, world: c })): World {
  return { ...(c.made ? scenarioStart(c.made, c.seed) : createGame(c.seed, regionOf(c).forces, c.region)), ai };
}

/** Nothing half-planned or selected: for the moment the computer changes hands. */
function clean(): Partial<UiState> {
  return {
    playing: false, draft: null, strike: null, photoDraft: null, raidDraft: null, squadDraft: null, cancelAsk: null, roomConfirm: null, bringTo: null, notice: null, tool: "select", movingUnitId: null, sailingBaseId: null, sailingUnitId: null, builder: null, buildKind: null,
    selectedId: null, selectedBaseId: null, selectedMissionId: null, selectedContactId: null, specId: null, specUnit: null, specMission: null, specContact: null, specBase: null, resultsOpen: false, view3d: null, model3d: false, war3d: false, suppliesOpen: false, reconOpen: false, sheetId: null,
  };
}

/** The war's goals as one side sees them. */
function warSeenBy(s: Pick<UiState, "war" | "setup">, w: World, side: Side): Partial<UiState> {
  if (!s.war) return {};
  return { war: { ...s.war, status: warStatus(w, s.war.campaign, sidesOf(s.war.campaign.setup), s.war.startS, side) } };
}

/** Who commands what in a shared war. Links from before step 10 have no list of computer-run countries: the US-led side was played. */
function sharedChoice(d: SharedWar, c: Campaign): WarChoice {
  const player: Side = d.as === "B" ? "B" : "A";
  if (typeof d.two === "number") return { player: "A", control: { mode: "A" }, turnHours: Math.min(24, Math.max(1, d.two)) };
  if (!Array.isArray(d.ai)) return { player, control: { mode: player } };
  const ai = new Set(d.ai.map((iso) => ISO3_TO_NUMERIC[iso]));
  const countries = c.setup[player].countries.filter((id) => !ai.has(id));
  return { player, control: countries.length === c.setup[player].countries.length || !countries.length ? { mode: player } : { mode: "countries", countries } };
}

/** After the war: no more orders until you start again. */
export function warLocked(s: Pick<UiState, "war" | "build">): boolean {
  if (s.build) return true; // a war that is being made has not begun
  return !!s.war && (s.war.phase === "ended" || s.war.phase === "replay");
}
function lockedNotice(): Partial<UiState> {
  const text = useUi.getState().build ? "You are still making this war. Press Play this war to begin." : "The war is over. Watch the replay, share it, or press Play again.";
  return { notice: { kind: "refused", text, n: Date.now() } };
}

/** What to call a place on the map: the enemy base close to it, or its coordinates. */
export function placeName(w: World, setup: WarSetup, side: Side, p: LatLon, own = false): string {
  let best: { name: string; km: number } | null = null;
  for (const b of Object.values(w.deployment.bases)) {
    const of = sideOf(setup, w.deployment.countries[b.country]?.mapId ?? "");
    if (!of || (of === side) !== own || b.atSea || b.built) continue;
    const km = distanceM(b, p) / 1000;
    if (km < (own ? 300 : 150) && (!best || km < best.km)) best = { name: b.name.replace(/ \(.*\)$/, ""), km };
  }
  if (best) return best.km < 10 ? best.name : `${Math.round(best.km)} km from ${best.name}`;
  return `${Math.abs(p.lat).toFixed(1)}°${p.lat >= 0 ? "N" : "S"} ${Math.abs(p.lon).toFixed(1)}°${p.lon >= 0 ? "E" : "W"}`;
}

/** The name of a point that fighters stay over: "Al Udeid Air Base", "a point 40 km from Al Udeid Air Base". */
const capPlace = (s: UiState, p: LatLon): string => placeName(s.world, s.setup, intelSideOf(s), p, true).replace(/^(\d+ km from )/, "a point $1");

/** The longest time before a war that a link may hold: playing it again must not stop the screen for minutes. */
const LONGEST_PREP_S = 120 * 86400;

/** The world of a war that has not begun: its days wait for Start the war. */
const getReady = (w: World): World => ({ ...w, beganS: null });

/** Starts the war at this moment: from here its days, its goals and the replay count. Free play has only the days. */
function begun(s: UiState, world: World): Partial<UiState> {
  const w = s.war;
  const o: Order = { t: world.timeS, kind: "begin" };
  const r = applyOrder(world, o, sidesOf(s.setup));
  if (!r.ok) return {};
  if (!w) return withWorld(r.value);
  const side = s.turns ? intelSideOf(s) : w.campaign.player;
  return { ...withWorld(r.value), war: { ...w, startS: world.timeS, orders: [...w.orders, o], snaps: [r.value], replayT: world.timeS, status: warStatus(r.value, w.campaign, sidesOf(w.campaign.setup), world.timeS, side) } };
}

/** Says that nobody attacks before the war. True when it is too early. */
function refusedEarly(s: Pick<UiState, "world">): boolean {
  if (!beforeWar(s.world)) return false;
  useUi.setState({ notice: { kind: "refused", text: NOT_YET, n: Date.now() } });
  return true;
}

/** One step of a long jump: hour by hour for a short while, so that the screen can be drawn in between. */
function skipOn(s: UiState, to: number): Partial<UiState> {
  const from = performance.now(), sides = sidesOf(s.setup), start = withAi(s);
  let next = start;
  while (next.timeS < to && performance.now() - from < 60) next = step(next, Math.min(3600, to - next.timeS), sides);
  const moved = moveOn(s, next);
  const stop = next.timeS >= to || moved.notice?.kind === "alert";
  return { ...moved, steppedAt: performance.now(), ...(stop ? { playing: false, skipTo: null } : {}) };
}

/** The clock stops at the end of the war. */
function warCap(s: UiState, seconds: number): number {
  const w = s.war;
  if (!w || w.phase !== "playing" || beforeWar(s.world)) return seconds;
  return Math.max(0, Math.min(seconds, w.status.endS - s.world.timeS));
}

function record(o: Order): void {
  const w = useUi.getState().war;
  if (w?.phase === "playing") useUi.setState({ war: { ...w, orders: [...w.orders, o] } });
}

/** Goals, snapshots for the replay, and the end of the war, after time moved on. */
function warAfter(s: UiState, next: World): Partial<UiState> {
  const w = useUi.getState().war;
  if (!w || w.phase !== "playing") return {};
  // Goals count with the sides from the start: a country that left still counts.
  const sides = sidesOf(w.campaign.setup);
  const mine = warStatus(next, w.campaign, sides, w.startS, s.turns ? intelSideOf(s) : w.campaign.player);
  // The end screen of a two-player war is written for the first player's side, with the other side next to it.
  const status = mine.outcome === "playing" ? mine : warStatus(next, w.campaign, sides, w.startS);
  if (beforeWar(next)) return { war: { ...w, status } };
  const last = w.snaps.at(-1)!;
  const snaps = Math.floor(next.timeS / 3600) > Math.floor(last.timeS / 3600) ? [...w.snaps, next] : w.snaps;
  if (status.outcome === "playing") return { war: { ...w, status, snaps } };
  return {
    war: { ...w, status, snaps: snaps.at(-1) === next ? snaps : [...snaps, next], final: next, phase: "ended" },
    playing: false, draft: null, strike: null, photoDraft: null, raidDraft: null, squadDraft: null, tool: "select",
    // With two players nothing is secret any more: both see both sides.
    ...(s.turns ? { turns: null, setup: { ...setupAfter(s.setup, next), control: { mode: "both" as const } } } : {}),
  };
}

/** The world at a time of a finished war: the nearest snapshot before it, then its orders and the clock. */
function worldAt(w: War, t: number): World {
  let snap = w.snaps[0]!;
  for (const x of w.snaps) if (x.timeS <= t) snap = x;
  if (snap.timeS === t) return snap;
  const sides = (m: string) => sideOf(w.campaign.setup, m);
  // Orders given before the war are in its first picture already.
  const orders = w.orders.slice(w.orders.findIndex((o) => o.kind === "begin") + 1);
  return replay(snap, orders.filter((o) => o.t >= snap.timeS && o.t <= t), t, sides);
}

interface SharedWar {
  v: 1; e: string; c: string; o: Order[]; end: number | null;
  /** Countries the computer played at the start (ISO3), the side commanded when not A, and the turn length with two players. */
  ai?: string[]; as?: Side; two?: number;
  /** The scenario, when the war was made in the builder. */
  s?: Scenario;
}

export function encodeWar(d: SharedWar): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(d)));
}

export function decodeWar(code: string): SharedWar | null {
  try {
    const d = JSON.parse(new TextDecoder().decode(fromBase64Url(code))) as SharedWar;
    if (!d || d.v !== 1 || !Array.isArray(d.o)) return null;
    return d.s === undefined ? d : { ...d, s: ScenarioSchema.parse(d.s) };
  } catch {
    return null;
  }
}

/** Countries the computer plays (ISO3): every country in the war that nobody commands. None while a coalition is empty. */
export function aiCountriesOf(s: Pick<UiState, "setup" | "turns"> & { world?: Pick<World, "region" | "files"> }): string[] {
  if (s.setup.A.countries.length === 0 || s.setup.B.countries.length === 0) return [];
  const commanded = (id: string) => (s.turns ? s.turns.people.includes(id) : isControlled(s.setup, id));
  return [...s.setup.A.countries, ...s.setup.B.countries].filter((id) => !commanded(id)).flatMap((id) => { const f = forceOnMap(s.world ?? {}, id); return f ? [f.id] : []; }).sort();
}

/** The world with the computer playing the countries of the present setup (in free play the setup can change at any time). */
export function withAi(s: UiState): World {
  if (s.war) return s.world; // changed only by a recorded order
  const ai = aiCountriesOf(s);
  return ai.join() === s.world.ai.join() ? s.world : { ...s.world, ai };
}

/** After the clock moved: the new world, countries that left, what to tell the player, and the state of the war. */
function moveOn(s: UiState, stepped: World): Partial<UiState> {
  let next = stepped;
  let setup = setupAfter(s.setup, next);
  const notice = lossNotice(s, next);
  if (s.setup.control.mode === "countries" && setup.control.mode === "countries" && s.setup.control.countries.length > 0 && setup.control.countries.length === 0) {
    // The last country the player commanded left: they take over the rest of the coalition.
    const side = intelSideOf(s);
    if (setup[side].countries.length > 0) {
      setup = { ...setup, control: { mode: side } };
      const o = { ai: aiCountriesOf({ setup, turns: null, world: s.world }) };
      const r = orderControl(next, o, sidesOf(setup));
      if (r.ok) {
        next = r.value;
        record({ t: next.timeS, kind: "control", o });
        if (notice.notice) notice.notice = { ...notice.notice, text: `${notice.notice.text} You command the rest of the ${setup[side].name} now.` };
      }
    }
  }
  return { ...withWorld(next), setup, ...notice, ...warAfter(s, next) };
}

/** What to tell the player after time moved on: losses first, then an incoming wave, then results. */
function lossNotice(s: UiState, next: World): Partial<UiState> {
  const side = intelSideOf(s);
  const say = (kind: "alert" | "ok", text: string) => ({ notice: { kind, text, n: Date.now() } });
  const yours = (m: Mission) => m.side === side && isControlled(s.setup, next.deployment.countries[m.country]?.mapId ?? "");
  const gone = Object.keys(next.left ?? {}).filter((iso) => !s.world.left?.[iso]);
  if (gone.length) {
    // Big news: the clock stops, so that you can move your forces.
    const text = next.intel[side].log.filter((l) => l.text.includes("leaves the war")).slice(-gone.length).map((l) => l.text).join(" ");
    return { ...say("alert", text || `${gone.map((iso) => next.deployment.countries[iso]!.name).join(" and ")} left the war.`), playing: false };
  }
  const fights = capOf(next).fights.filter((f) => !capOf(s.world).fights.some((x) => x.id === f.id));
  const defended = fights.filter((f) => f.side === side && yours(next.missions[f.cap]!));
  if (defended.length) return say(defended.some((f) => f.downed.length) ? "ok" : "alert", `${defended.map((f) => `Your ${f.summary}`).slice(-2).join(" ")} Results shows why.`);
  for (const m of Object.values(next.missions)) {
    if (!yours(m)) continue; // allies the computer runs report in Results
    if (m.lost && !s.world.missions[m.id]?.lost) return say("alert", `${m.name} was shot down. ${m.lost.why}`);
    const before = s.world.missions[m.id]?.downed?.length ?? 0;
    if ((m.downed?.length ?? 0) > before) return say("alert", `${m.name}: one aircraft lost. ${m.downed!.at(-1)!.why}`);
  }
  const oldLog = s.world.intel[side].log;
  const fresh = next.intel[side].log.filter((l) => l.s > (oldLog.at(-1)?.s ?? -1) && /^Incoming /.test(l.text));
  if (fresh.length) return say("alert", `${fresh.at(-1)!.text} Open Results to follow it.`);
  const sent = Object.values(next.missions).filter((m) => m.cap?.chase && yours(m) && m.cap.chase.atS > next.timeS && s.world.missions[m.id]?.cap?.chase?.target !== m.cap.chase.target);
  if (sent.length) return say("ok", `Enemy aircraft are attacking. ${sent.map((m) => `${m.count} × ${EQUIPMENT_BY_ID.get(m.equipment)?.name}`).join(" and ")} on patrol turn to meet them at ${clockText(Math.min(...sent.map((m) => m.cap!.chase!.atS)), next)}.`);
  const sea = seaNews(next.intel[side].log.filter((l) => l.s > (oldLog.at(-1)?.s ?? -1)).map((l) => l.text));
  if (sea) return say(sea.good ? "ok" : "alert", sea.text);
  const boats = boatNews(next.intel[side].log.filter((l) => l.s > (oldLog.at(-1)?.s ?? -1)).map((l) => l.text));
  if (boats) return say("alert", boats);
  const delivered = Object.values(next.missions).filter((m) => yours(m) && m.cargo && m.result && !s.world.missions[m.id]?.result);
  if (delivered.length) return say("ok", delivered.map((m) => m.result).join(" "));
  const own = (iso: string) => isControlled(s.setup, next.deployment.countries[iso]?.mapId ?? "");
  if (next.depots !== s.world.depots) {
    // A base of yours that just ran low on missiles of its batteries or launchers. One that has only just come there with few is no news.
    const sides = sidesOf(s.setup), key = (r: { base: string; weapon: string; country: string }) => `${r.base}|${r.country}|${r.weapon}`;
    const before = new Set(lowMagazines(s.world, side, sides).map(key));
    const low = lowMagazines(next, side, sides).find((r) => own(r.country) && !before.has(key(r)) && depotAt(s.world, r.base, r.country, r.weapon) > (r.left ?? 0));
    if (low) return say("alert", `${next.deployment.bases[low.base]!.name} is running low on ${isPodMissile(low.weapon) ? "rocket launcher" : "air defence"} missiles: ${low.left} ${EQUIPMENT_BY_ID.get(low.weapon)?.name} left. Open the base and press Bring equipment here.`);
  }
  const ready = Object.values(next.deployment.bases).filter((b) => b.built && b.readyAtS > s.world.timeS && b.readyAtS <= next.timeS && own(b.country));
  if (ready.length) return say("ok", `${ready.map((b) => b.name.replace(/ \(.*\)$/, "")).join(" and ")} ${ready.length > 1 ? "are" : "is"} ready. Click ${ready.length > 1 ? "one" : "it"} on the map and press Bring equipment here.`);
  const trucks = (s.world.hauls ?? []).filter((h) => own(h.country) && !next.hauls?.some((x) => x.id === h.id));
  if (trucks.length) return say("ok", trucks.map((h) => `Trucks ${h.back ? "brought back" : "delivered"} ${h.amount} ${EQUIPMENT_BY_ID.get(h.weapon)?.name} missiles to ${next.deployment.bases[h.to]?.name}.`).join(" "));
  const landed = Object.values(next.missions).filter((m) => m.result && !m.cargo && !m.parent && !s.world.missions[m.id]?.result && (yours(m) || ownTarget(next, m, side, sidesOf(s.setup))));
  if (landed.length) {
    const ours = landed.filter((m) => m.side === side).length;
    const theirs = landed.length - ours;
    const shut = Object.keys(next.repairs ?? {}).flatMap((id) => {
      const b = next.deployment.bases[id]!;
      const until = isControlled(s.setup, next.deployment.countries[b.country]?.mapId ?? "") ? closedFor(next, id, "aircraft") ?? closedFor(next, id, "launcher") : null;
      return until !== null && closedFor(s.world, id, "aircraft") === null && closedFor(s.world, id, "launcher") === null ? [`${b.name.replace(/ \(.*\)$/, "")} is closed until about ${clockText(until, next)}.`] : [];
    });
    if (shut.length) return say("alert", `Hit: ${shut.join(" ")} Open the base to see its repairs.`);
    return say("ok", `${ours ? `${ours === 1 ? "One" : ours} of your strikes landed` : ""}${ours && theirs ? "; " : ""}${theirs ? `${theirs} enemy salvo${theirs === 1 ? "" : "s"} arrived` : ""}. See Results for what happened and why.`);
  }
  return {};
}

/** The news from under and on the sea that matters most: your ships hit, your submarines lost, submarines sunk or heard, ships fired at. */
export function seaNews(fresh: readonly string[]): { text: string; good: boolean } | null {
  for (const [what, good] of [
    [/ was hit by (a torpedo|\d+ torpedoes) /, false], [/ was sunk by .*torpedo/, false], [/ heard torpedoes and turned away/, false], [/ was attacked with torpedoes and got away/, false],
    [/: hit\. A .* was sunk\./, true], [/: \d+ hits?, .* (sunk|damaged)\. \(\d+% per torpedo/, true], [/ something under water, /, false], [/ fired at .* from \d+ km: /, true], [/ fired \d+ × .*torpedo.* at /, true],
  ] as const) {
    const text = fresh.filter((x) => what.test(x)).at(-1);
    if (text) return { text, good };
  }
  return null;
}

/** The news about fast boats that matters most: boats lost or seen near your ships, then what an attack did. Null when there is none. */
export function boatNews(fresh: readonly string[]): string | null {
  for (const what of [/ saw (fast attack|small) boats /, / broke off: /, / sunk by /, / sank \d+ boats? /, /^Boat attack \d+: .* fired /, / (did not find|turned back: it has only) /]) {
    const text = fresh.filter((x) => what.test(x)).at(-1);
    if (text) return text;
  }
  return null;
}

/**
 * Enemy missiles and drones on their way to this side's bases that the side knows of: the waves its early
 * warning announced, and what its radars see in the air. Strikes nobody has seen yet are not listed.
 */
export function incomingAt(w: World, side: Side, sides: SideOf): Mission[] {
  const t = w.timeS;
  const coming = Object.values(w.missions).filter((m) => !m.cargo && !m.cancelled && !m.result && m.arriveS[m.targetIndex]! > t && ownTarget(w, m, side, sides));
  if (!coming.length) return [];
  const seen = coming.some((m) => !m.op?.startsWith("Wave ")) ? new Set(airPicture(w, side, sides, t).map((a) => a.id)) : new Set<string>();
  return coming.filter((m) => m.op?.startsWith("Wave ") || (m.kind === "missile" && seen.has(m.id)));
}

/** What your side calls an enemy attack: what came and at what, not the enemy's own name for it or where it started. */
export function enemyMissionName(m: Mission): string {
  if (!m.aim || m.op?.startsWith("Wave ")) return m.name;
  return `${m.aim.weapons || m.count} × ${EQUIPMENT_BY_ID.get(m.aim.weapon)?.name ?? m.aim.weapon} at ${m.aim.name}`;
}

/** Whether an enemy mission aims at one of this side's bases. */
export function ownTarget(w: World, m: { side: Side; aim: { targetId: string } | null }, side: Side, sides: SideOf): boolean {
  if (m.side === side || !m.aim?.targetId.startsWith("base:")) return false;
  const b = w.deployment.bases[m.aim.targetId.slice(5)];
  const c = b ? w.deployment.countries[b.country] : undefined;
  return !!c && sides(c.mapId) === side;
}


function withWorld(world: World): Pick<UiState, "world" | "deployment"> {
  return { world, deployment: world.deployment };
}

/** A strike flight or a missile launch from the base panel: it attacks what was clicked, with the chosen weapon. */
export function isAttack(d: Draft): boolean {
  return d.mode === "launch" || (d.mode === "flight" && d.task === "strike");
}

/** What a click on the map means as a target: an enemy base, a target the side has found, or just a point. */
function draftTargetOf(s: UiState, what: { base: string } | { contact: string }): StrikeTarget | null {
  const side = intelSideOf(s);
  const id = "base" in what ? `base:${what.base}` : what.contact;
  if (id.startsWith("base:")) {
    const b = s.deployment.bases[id.slice(5)];
    if (!b) return null;
    const theirs = sideOf(s.setup, s.deployment.countries[b.country]?.mapId ?? "");
    return theirs && theirs !== side ? targetFromBase(s.world, side, id.slice(5)) : targetFromPoint({ lat: b.lat, lon: b.lon });
  }
  const c = s.world.intel[side].contacts[id];
  return c ? targetFromContact(c) : null;
}

/** The plan of a flight. For an aircraft that swaps sensors, with one that fits the weather when the player picked none. */
function planWithSensor(w: World, o: FlightOrder, sides: SideOf): Outcome<Plan> {
  const plan = planFlight(w, o, sides);
  const m = plan.ok ? plan.value.missions[0] : undefined;
  const sensor = m && !o.sensor && o.task === "recon" ? bestSensor(w, m) : undefined;
  return sensor && sensor !== m?.sensor ? planFlight(w, { ...o, sensor }, sides) : plan;
}

/** What a patrol being planned takes along: its air-to-air missile, its targets, and a strike weapon for later. */
function patrolKit(d: Draft): Pick<FlightOrder, "airWeapon" | "engage" | "strike"> {
  if (d.mode !== "flight" || d.task !== "patrol") return {};
  const engage = engageList(d.engage);
  return { ...(d.airWeapon ? { airWeapon: d.airWeapon } : {}), ...(engage ? { engage } : {}), ...(d.carry ? { strike: d.carry } : {}) };
}

/** The order of an attack by a patrol in the air, once its target is picked. */
function attackOrder(d: Draft): PatrolStrikeOrder | null {
  if (d.mode !== "attack" || !d.mission || !d.target) return null;
  return { mission: d.mission, target: d.strikeTarget ?? targetFromPoint(d.target), ...(d.weapons ? { weapons: d.weapons } : {}) };
}

/** Works out the plan for a draft's current choices, without launching it. */
function replan(d: Draft): Draft {
  if (!d.target) return { ...d, plan: null };
  const s = useUi.getState();
  if (d.mode === "retarget") return { ...d, plan: planRetarget(s.world, { mission: d.mission ?? "", target: d.target, loiterH: d.loiterH, fit: true, ...(d.low ? { low: true } : {}) }) };
  if (d.mode === "attack") {
    const o = attackOrder(d);
    const p = o ? planPatrolStrike(s.world, o, sidesOf(s.setup)) : null;
    // The new route is drawn like any other plan.
    return { ...d, attack: p, plan: !p ? null : p.ok ? { ok: true, why: p.why, value: { missions: p.value.missions, warnings: p.value.warnings, why: p.why } } : p };
  }
  if (isAttack(d)) {
    // A strike or a missile launch: a package of one, with the weapon chosen (or the best one for this target).
    const u = s.world.deployment.units[d.unit];
    const t = d.strikeTarget ?? targetFromPoint(d.target);
    if (!u) return { ...d, plan: { ok: false, reason: "Unknown unit." } };
    const choices = weaponChoices(s.world, u, t);
    const weapon = choices.some((c) => c.id === d.weapon) ? d.weapon : choices[0]?.id ?? null;
    if (!weapon) {
      const base = s.world.deployment.bases[u.base]?.name;
      return { ...d, weapon, plan: { ok: false, reason: u.cls === "aircraft"
        ? `${u.name} has no bombs or missiles at ${base} for this target. Fly some there with cargo aircraft, or choose Patrol or Reconnaissance.`
        : `${u.name} has nothing left that can hit this target.` } };
    }
    const p = planPackage(s.world, intelSideOf(s), singleAttack(t, u, weapon, d.count), sidesOf(s.setup));
    const why = p.ok ? [p.value.elements[0]?.why, p.value.why].filter(Boolean).join(" ") : "";
    return { ...d, weapon, plan: p.ok ? { ok: true, why, value: { missions: p.value.missions, warnings: p.value.warnings, why } } : p };
  }
  const plan = d.mode === "flight"
    ? planWithSensor(s.world, { unit: d.unit, count: d.count, task: d.task, target: d.target, loiterH: d.loiterH, ...(d.sensor ? { sensor: d.sensor } : {}), ...(d.low && d.task === "recon" ? { low: true } : {}), ...patrolKit(d) }, sidesOf(s.setup))
    : planLaunch(s.world, { unit: d.unit, weapon: d.weapon ?? "", count: d.count, target: d.target }, sidesOf(s.setup));
  return { ...d, plan };
}

/** Refuses an order to forces that you do not command, or once the war is over. */
function refuseOrder(set: (p: Partial<UiState>) => void, s: UiState, mapId: string): boolean {
  if (warLocked(s)) { set(lockedNotice()); return true; }
  if (isControlled(s.setup, mapId)) return false;
  set({ notice: { kind: "refused", text: `You do not control ${COUNTRY_BY_ID.get(mapId)?.name ?? "that country"}; the computer does.`, n: Date.now() } });
  return true;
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
  else set({ notice: { kind: "refused", text: r.reason, n: Date.now() }, ...(onOk.tool === "select" && !("selectedBaseId" in onOk) ? { tool: "select", movingUnitId: null, sailingBaseId: null, sailingUnitId: null } : {}) });
}

// A country taken off its side takes its bases off the map (free play), so none of them stays selected or open.
useUi.subscribe((s, before) => {
  if (s.war || (s.setup === before.setup && !before.war)) return;
  const d = s.deployment, off = (iso: string | undefined) => { const c = iso ? d.countries[iso] : undefined; return !!c && !sideOf(s.setup, c.mapId); };
  const baseOff = (id: string | null) => !!id && off(d.bases[id]?.country);
  if (baseOff(s.specBase) || (s.specUnit && off(d.units[s.specUnit]?.country))) s.closeSpec();
  if (baseOff(s.selectedBaseId)) useUi.setState({ selectedBaseId: null });
});
