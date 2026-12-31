import { z } from "zod";
import { SourcedSchema } from "../sourced";

/**
 * The equipment catalogue: one entry per type, as data. The game keeps only what it uses
 * (see .claude/skills/add-equipment). Units: km, km/h, kg, hours, minutes.
 */

/** How the game groups threats for air defence: each class has its own chance to intercept. */
export const ThreatClass = z.enum(["ballistic", "hypersonic", "cruise", "drone", "aircraft", "rocket"]);
export type ThreatClass = z.infer<typeof ThreatClass>;

/**
 * A radar that picks out vehicles as they drive (ground moving target indication): which radar, and
 * where that is published. Drones and spy planes that have one can follow a launcher group that moves.
 */
const MovingTargetRadar = z.object({ how: z.string().min(1), source: z.string().url() });

/**
 * One of the sensors an aircraft can be fitted with before a flight, where only one goes along at a
 * time (the U-2's nose and camera bay). The `id` says how it sees, which decides the rules for it
 * (src/sim/highflight.ts): radar works through cloud and at night, a camera needs clear air, and a film
 * camera needs daylight too and shows nothing until its film is home and developed.
 */
export const SwapSensorSchema = z.object({
  id: z.enum(["radar", "camera", "film"]),
  name: z.string().min(1),
  /** A few words for buttons and lists. */
  short: z.string().min(1),
  where: z.string().min(1),
  does: z.string().min(1),
  source: z.string().url(),
  rangeKm: SourcedSchema,
  /** Film: hours after landing until the pictures are ready. */
  developH: SourcedSchema.optional(),
});
export type SwapSensor = z.infer<typeof SwapSensorSchema>;
export type SwapSensorId = SwapSensor["id"];

/** A plain line about how the aircraft works, for its drawer: the thing, and what it does. */
const KitLineSchema = z.object({ name: z.string().min(1), does: z.string().min(1), source: z.string().url() });
export type KitLine = z.infer<typeof KitLineSchema>;

/**
 * For an aircraft that flies far above all others, close to space (the U-2). What the game does with
 * it is in src/sim/highflight.ts.
 */
const HighFlight = z.object({
  /** Height it works at, km. */
  heightKm: SourcedSchema,
  /** Minutes to 15 km (50,000 ft), and to its working height. */
  climbFastMin: SourcedSchema,
  climbMin: SourcedSchema,
  /** Minutes to come down again. */
  descendMin: SourcedSchema,
  /** Room between flying too slow (stall) and too fast (buffet) at that height, knots. */
  speedMarginKn: SourcedSchema,
  /** Pressure in the cockpit, as the height of a mountain, km. */
  cabinKm: SourcedSchema,
  /** Minutes the pilot breathes pure oxygen before take-off. */
  oxygenMin: SourcedSchema,
  /** Longest flight for its one pilot, hours. */
  maxFlightH: SourcedSchema,
  /** Pilots for each aircraft of a unit. */
  pilotsPerAircraft: SourcedSchema,
  /** Hours a pilot rests before the next high flight, by how long the last one was; longest first. */
  recovery: z.array(z.object({ flownH: z.number(), restH: SourcedSchema })).min(1),
  /** Strongest wind across the runway it may take off and land in, knots. */
  crosswindKn: SourcedSchema,
  /** What its sensors and other mission equipment may weigh together, kg. */
  sensorLoadKg: SourcedSchema,
  /** Bases ("ISO3:base") that have its ground team, chase car and special fuel. */
  groundTeamAt: z.array(z.string().regex(/^[A-Z]{3}:[a-z0-9-]+$/)).min(1),
  /** How it flies, and how it takes off and lands, line by line. */
  flying: z.array(KitLineSchema).min(1),
  landing: z.array(KitLineSchema).min(1),
});
export type HighFlight = z.infer<typeof HighFlight>;

/** Signals receivers an aircraft or drone always carries beside its cameras or radar: they hear enemy radars and radios. */
const Listening = z.object({ name: z.string().min(1), does: z.string().min(1), where: z.string().min(1), source: z.string().url(), rangeKm: SourcedSchema });

/**
 * For a drone or aircraft that searches the sea from far up and goes down to look at what it found (the
 * MQ-4C Triton, the P-8A Poseidon). What the game does with it is in src/sim/seapatrol.ts.
 */
const SeaPatrol = z.object({
  /** Height it works at, km, and minutes to climb there and to come down again. */
  heightKm: SourcedSchema,
  climbMin: SourcedSchema,
  descendMin: SourcedSchema,
  /** The radar that searches the sea all around it. */
  radar: KitLineSchema.extend({
    /** Finds ships out to this distance from its working height, km. Lower down the horizon is nearer. */
    shipKm: SourcedSchema,
    /** Draws a picture of a ship, good enough to tell its class, out to this distance, km. */
    classKm: SourcedSchema,
  }),
  /** The camera turret for the close look from low down. */
  camera: KitLineSchema.extend({
    /** Height it goes down to, km. */
    lowKm: SourcedSchema,
    rangeKm: SourcedSchema,
    /** Its laser marks a target for bombs out to this distance, km. Not every turret has one. */
    laserKm: SourcedSchema.optional(),
  }),
  /** Longest time it stays over one point, hours. Other aircraft: MISSION_RULES.maxLoiterH. */
  maxWatchH: SourcedSchema,
  /** Drones: people in the ground station who fly it. */
  groundCrew: SourcedSchema.optional(),
  /** Aircraft: people on board. */
  crew: SourcedSchema.optional(),
  /** What else it carries, and how it is built for the weather over the sea, line by line. */
  kit: z.array(KitLineSchema).min(1),
  size: z.object({
    wingspanM: SourcedSchema, lengthM: SourcedSchema, tallM: SourcedSchema, emptyKg: SourcedSchema, takeoffKg: SourcedSchema,
    engine: z.string().min(1), thrustKn: SourcedSchema,
  }),
});
export type SeaPatrol = z.infer<typeof SeaPatrol>;

/** How easy it is to see on radar. Public radar cross-section figures are rough, so only classes. */
export const Signature = z.enum(["stealth", "reduced", "conventional", "large"]);

const base = {
  id: z.string().regex(/^[a-z0-9-]+$/, "lowercase letters, digits and dashes only"),
  name: z.string().min(1),
  /** Who makes it, and the country of origin (ISO alpha-3). */
  origin: z.string().length(3),
  /** One plain sentence on what it is for. */
  summary: z.string().min(1),
  /** Main page the figures come from. Per-number sources override it. */
  sources: z.array(z.string().url()).min(1),
  note: z.string().optional(),
};

export const AircraftSchema = z.object({
  ...base,
  kind: z.literal("aircraft"),
  role: z.enum(["fighter", "strike", "bomber", "tanker", "awacs", "sigint", "maritime", "electronic-attack", "isr", "transport"]),
  carrier: z.boolean(),
  signature: Signature,
  maxSpeedKmh: SourcedSchema,
  cruiseSpeedKmh: SourcedSchema,
  /** Radius for a typical mission without tanker support. For support aircraft: range / 2. */
  combatRadiusKm: SourcedSchema,
  /**
   * The whole distance it can fly on one load of fuel, km. Given for types whose published radius
   * includes hours of waiting over the point: their fuel in the game is counted from this instead.
   */
  ferryRangeKm: SourcedSchema.optional(),
  /** Made only for attacking the ground: does not go up against missiles, drones or aircraft. */
  groundAttackOnly: z.literal(true).optional(),
  /** Can take fuel in the air. */
  airRefuel: z.boolean(),
  /** For transports: most cargo it can carry, kg. */
  payloadKg: SourcedSchema.optional(),
  /** For tankers: fuel it can give, kg. */
  fuelOffloadKg: SourcedSchema.optional(),
  /** For AWACS, signals and ISR aircraft: how far it sees, km. For jamming aircraft: how far its receivers hear radars. */
  sensorRangeKm: SourcedSchema.optional(),
  movingTargetRadar: MovingTargetRadar.optional(),
  /** Sensors it can be fitted with, one at a time. The first is fitted when nobody chooses. */
  swapSensors: z.array(SwapSensorSchema).min(1).optional(),
  listening: Listening.optional(),
  /** Radios that pass data between networks that cannot talk to each other: which link reaches which aircraft (no list: all others). */
  relay: z.object({
    does: z.string().min(1),
    source: z.string().url(),
    rangeKm: SourcedSchema,
    links: z.array(z.object({ name: z.string().min(1), to: z.array(z.string()).optional() })).min(1),
  }).optional(),
  highFlight: HighFlight.optional(),
  seaPatrol: SeaPatrol.optional(),
  /** For jamming aircraft: how far its jamming reaches, how closely it fixes a radar, and what it carries. */
  electronicWarfare: z.object({
    /** Enemy radars and radios within this distance of the aircraft are jammed, km. */
    jamKm: SourcedSchema,
    /** Its receivers fix a radar's position to within this distance, km. */
    fixKm: SourcedSchema,
    /** Its electronic warfare equipment and crew, one plain line each. */
    kit: z.array(z.string().min(1)).min(1),
  }).optional(),
  /**
   * For Wild Weasel fighters, which hunt air defence: they hear enemy radars with a pod (within
   * sensorRangeKm), work out where they are, and attack them. How closely they locate a radar, and
   * the pods and weapons they carry.
   */
  wildWeasel: z.object({
    /** One aircraft alone: how far off its first fix of a radar can be, km. Each new bearing as it flies on shrinks it. */
    soloFixKm: SourcedSchema,
    /** Two or more aircraft sharing bearings over their data link: how close their fix is at once, km (good enough to aim GPS bombs). */
    teamFixKm: SourcedSchema,
    /** Its targeting pod, pointed at that fix, finds and confirms the launchers within this distance of it, km. */
    podKm: SourcedSchema,
    /** Each pod and weapon: what it does, and where on the aircraft it hangs. */
    kit: z.array(z.object({ name: z.string().min(1), does: z.string().min(1), where: z.string().min(1) })).min(1),
  }).optional(),
});

export const DroneSchema = z.object({
  ...base,
  kind: z.literal("drone"),
  role: z.enum(["isr", "strike", "isr-strike", "one-way-attack"]),
  /** So small that air defence sees it no farther off than it sees attack drones. */
  small: z.literal(true).optional(),
  /** One-way drones: launched only by its own crews and rails. Left out: any crew of the country can launch it. */
  ownLauncher: z.literal(true).optional(),
  signature: Signature,
  maxSpeedKmh: SourcedSchema,
  cruiseSpeedKmh: SourcedSchema,
  /** Whole distance it can fly on one load of fuel, there and back. With externalTanks: tanks included. */
  rangeKm: SourcedSchema,
  enduranceH: SourcedSchema.optional(),
  /** External fuel tanks under the wings. In the game they are always fitted. */
  externalTanks: z.object({
    count: SourcedSchema,
    /** Fuel they add in all, kg, where published. */
    fuelKg: SourcedSchema.optional(),
    /** Range on internal fuel only, km: the published figure the tanks add to. */
    rangeWithoutKm: SourcedSchema,
  }).optional(),
  /** One-way attack drones: warhead, kg. */
  warheadKg: SourcedSchema.optional(),
  sensorRangeKm: SourcedSchema.optional(),
  movingTargetRadar: MovingTargetRadar.optional(),
  listening: Listening.optional(),
  seaPatrol: SeaPatrol.optional(),
});

export const MissileSchema = z.object({
  ...base,
  kind: z.literal("missile"),
  threat: ThreatClass,
  launch: z.enum(["ground", "air", "ship", "submarine"]),
  /** What it hits: fixed land targets, ships, or radars. */
  target: z.enum(["land", "ship", "radar", "bunker"]),
  rangeKm: SourcedSchema,
  /** Speed near the target, km/h (ballistic: re-entry speed). */
  speedKmh: SourcedSchema,
  warheadKg: SourcedSchema,
  /** Weight of one round, for the weapons that trucks and cargo planes carry between bases. */
  weightKg: SourcedSchema.optional(),
  /** Circular error probable: half of the shots land within this distance, m. */
  cepM: SourcedSchema.optional(),
  guidance: z.string().min(1),
  /** Satellite or radio guidance that jamming can degrade. */
  jammable: z.boolean(),
  /** Manoeuvres in flight to dodge interceptors. */
  manoeuvring: z.boolean(),
  /**
   * Fired only from its own launcher. Left out: any ground launcher of the country that fires the same
   * class of missile can fire it (a brigade with several types that share trucks).
   */
  ownLauncher: z.literal(true).optional(),
  /** Can be sent a new target in flight over a two-way data link: how, and where that is published. */
  inFlightUpdate: z.object({ how: z.string().min(1), source: z.string().url() }).optional(),
  /**
   * A decoy, not a weapon: it flies like an aircraft and looks like one on radar, so air defence
   * tracks it and fires at it. `enduranceMin`: how long it flies after release (it circles over the
   * target until its fuel runs out).
   */
  decoy: z.object({ looksLike: z.literal("aircraft"), enduranceMin: SourcedSchema }).optional(),
});

/**
 * A truck or tracked vehicle that fires several types of guided rockets and missiles, each from a pod made for it
 * (HIMARS, M270). The missiles are entries of their own. They are kept at bases, like interceptors, and a launcher
 * fires only what is stored where it stands (src/sim/magazines.ts).
 */
export const LauncherSchema = z.object({
  ...base,
  kind: z.literal("launcher"),
  /** Pods on one launcher. All pods on it hold the same type. */
  pods: SourcedSchema,
  /** What it fires, by catalogue id, and how many are in one pod. */
  loads: z.array(z.object({ weapon: z.string().min(1), perPod: SourcedSchema })).min(1),
  crew: SourcedSchema,
  weightT: SourcedSchema,
  lengthM: SourcedSchema,
  roadKmh: SourcedSchema,
  /** How far it drives on one tank, km. */
  roadRangeKm: SourcedSchema,
  /** Minutes to take off empty pods and lift new ones on. The game adds the drive away from the firing place: MISSION_RULES.launcherReloadH. */
  reloadMin: SourcedSchema,
  /** How its crews fight and move, line by line. */
  kit: z.array(KitLineSchema).min(1),
});
export type Launcher = z.infer<typeof LauncherSchema>;

/**
 * A torpedo. It runs under water, so no air defence can stop it. Heavy ones are fired by submarines at
 * ships and at other submarines. Light ones are dropped or fired by aircraft, helicopters and warships at
 * submarines. What the game does with them is in src/sim/submarines.ts and src/sim/asw.ts.
 */
export const TorpedoSchema = z.object({
  ...base,
  kind: z.literal("torpedo"),
  size: z.enum(["heavy", "light"]),
  rangeKm: SourcedSchema,
  speedKn: SourcedSchema,
  warheadKg: SourcedSchema,
  weightKg: SourcedSchema.optional(),
  guidance: z.string().min(1),
});
export type Torpedo = z.infer<typeof TorpedoSchema>;

/** Engagement envelope of an air defence system against one threat class. */
export const EnvelopeSchema = z.object({
  threat: ThreatClass,
  rangeKm: SourcedSchema,
  /** Chance one interceptor kills one threat in good conditions. Rarely published: mostly estimates. */
  pk: SourcedSchema,
});

export const AirDefenceSchema = z.object({
  ...base,
  kind: z.literal("air-defence"),
  /** Layer in a layered defence, from outside the atmosphere down to point defence. */
  layer: z.enum(["exo", "upper", "medium", "short", "point"]),
  platform: z.enum(["ground", "ship"]),
  envelopes: z.array(EnvelopeSchema).min(1),
  maxAltitudeKm: SourcedSchema,
  radarRangeKm: SourcedSchema,
  launchersPerBattery: SourcedSchema,
  interceptorsPerLauncher: SourcedSchema,
  reloadMin: SourcedSchema,
  /** Threats one battery (or one ship) can engage at the same time, where published. */
  targetsAtOnce: SourcedSchema.optional(),
  /** Cost of one interceptor, USD. Shapes how much the computer is willing to fire. */
  interceptorCostUsd: SourcedSchema.optional(),
});

/** Helicopters a warship flies from its own deck. They hunt small boats (src/sim/boats.ts). */
const Helicopters = z.object({
  name: z.string().min(1),
  count: SourcedSchema,
  /** Guided missiles against boats that each one carries. */
  missiles: SourcedSchema,
  weapon: z.string().min(1),
  /** How far from the ship they hunt, km. */
  reachKm: SourcedSchema,
  source: z.string().url(),
});
export type Helicopters = z.infer<typeof Helicopters>;

/**
 * A small, fast boat that attacks in groups. One unit is a whole flotilla, not one boat: it leaves port,
 * comes close to enemy ships, fires, and runs home (src/sim/boats.ts).
 */
const FastBoat = z.object({
  /** What one attack looks like for this type, for buttons and lists. */
  short: z.string().min(1),
  /** How near the target it fires, km. */
  fireKm: SourcedSchema,
  /** How far away its own radar or crew sees a ship, km. */
  seesKm: SourcedSchema,
  /** How far from its port it can attack and still get home, km. */
  reachKm: SourcedSchema,
  crew: SourcedSchema,
  lengthM: SourcedSchema,
  weightT: SourcedSchema,
  engines: z.string().min(1),
  kit: z.array(KitLineSchema).min(1),
  /** How crews of this type fight, in a few sentences. */
  tactics: z.array(KitLineSchema).min(1),
});
export type FastBoat = z.infer<typeof FastBoat>;

/** How loud a submarine is under water. The real figures are secret, so the game knows three classes only. */
export const Noise = z.enum(["very-quiet", "quiet", "noisy"]);
export type Noise = z.infer<typeof Noise>;

/** A submarine: how it moves, hides and fights (src/sim/submarines.ts). */
const Submarine = z.object({
  /** What drives it: a reactor (never has to come up), an air-independent engine (weeks without air), or diesel and batteries. */
  power: z.enum(["nuclear", "aip", "diesel"]),
  noise: Noise,
  /** Why that class. */
  noiseWhy: z.string().min(1),
  /** Speed under water at which it stays quiet, knots. It sails and hunts at this speed. */
  quietKn: SourcedSchema,
  /** The heavy torpedo it carries, by catalogue id, how many weapons in all, and through how many tubes. */
  torpedo: z.string().min(1),
  torpedoes: SourcedSchema,
  tubes: SourcedSchema,
  depthM: SourcedSchema,
  /** Days at sea. */
  enduranceDays: SourcedSchema,
  crew: SourcedSchema,
  lengthM: SourcedSchema,
  /** Weight under water, tonnes. */
  weightT: SourcedSchema,
  kit: z.array(KitLineSchema).min(1),
});
export type Submarine = z.infer<typeof Submarine>;

export const ShipSchema = z.object({
  ...base,
  kind: z.literal("ship"),
  role: z.enum(["carrier", "cruiser", "destroyer", "frigate", "corvette", "fast-attack", "amphibious", "submarine"]),
  maxSpeedKn: SourcedSchema,
  /** Missile cells or launchers for air defence and strike. */
  missileCells: SourcedSchema,
  /** Carriers: aircraft on board. */
  aircraft: SourcedSchema.optional(),
  /** Air defence fitted, by catalogue id. */
  airDefence: z.array(z.string()),
  /** The anti-ship missile or rocket it carries, by catalogue id, and how many each ship or boat fires in one attack. */
  antiShip: z.object({ weapon: z.string().min(1), perShip: SourcedSchema }).optional(),
  helicopters: Helicopters.optional(),
  boat: FastBoat.optional(),
  submarine: Submarine.optional(),
}).refine((s) => (s.role === "submarine") === !!s.submarine, "a submarine needs its submarine part, and nothing else has one");

export const SatelliteSchema = z.object({
  ...base,
  kind: z.literal("satellite"),
  sensor: z.enum(["optical", "radar", "signals"]),
  /** Smallest detail it can see, m. */
  resolutionM: SourcedSchema,
  /** Time between passes over the same place, hours. */
  revisitH: SourcedSchema,
  /** Optical satellites see nothing through cloud or at night. */
  blockedByCloud: z.boolean(),
});

/**
 * Satellites that watch for the heat of missile launches. They take no photos: they see every
 * ballistic missile leave, day and night, and tell roughly from where.
 */
export const WarningSatelliteSchema = z.object({
  ...base,
  kind: z.literal("warning-satellite"),
  /** How far off the launch place they give can be, km. */
  launchFixKm: SourcedSchema,
});

export const RadarSchema = z.object({
  ...base,
  kind: z.literal("radar"),
  role: z.enum(["early-warning", "fire-control"]),
  rangeKm: SourcedSchema,
});

/**
 * Tanks, armoured vehicles, artillery and infantry: what army groups at a front are made of (step 14). A unit counts
 * its main vehicles or guns; for infantry, its teams with anti-tank missiles. How they fight is in src/sim/land.ts.
 */
export const GroundSchema = z.object({
  ...base,
  kind: z.literal("ground"),
  role: z.enum(["tank", "vehicle", "artillery", "infantry"]),
  /** Main gun or gun-howitzer, mm. Not for infantry. */
  gunMm: SourcedSchema.optional(),
  /** How far its main weapon reaches, km. */
  rangeKm: SourcedSchema,
  weightT: SourcedSchema.optional(),
  roadKmh: SourcedSchema.optional(),
  crew: SourcedSchema.optional(),
  /** How it compares with others of its kind, for the fighting: a class of the game, and why. */
  class: z.enum(["new", "modern", "old"]),
  classWhy: z.string().min(1),
});
export type Ground = z.infer<typeof GroundSchema>;

export const EquipmentSchema = z.discriminatedUnion("kind", [
  AircraftSchema,
  DroneSchema,
  MissileSchema,
  LauncherSchema,
  TorpedoSchema,
  AirDefenceSchema,
  ShipSchema,
  SatelliteSchema,
  WarningSatelliteSchema,
  RadarSchema,
  GroundSchema,
]);

export type Equipment = z.infer<typeof EquipmentSchema>;
export type EquipmentKind = Equipment["kind"];
