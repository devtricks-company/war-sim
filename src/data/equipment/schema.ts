import { z } from "zod";
import { SourcedSchema } from "../sourced";

/**
 * The equipment catalogue: one entry per type, as data. The game keeps only what it uses
 * (see .claude/skills/add-equipment). Units: km, km/h, kg, hours, minutes.
 */

/** How the game groups threats for air defence: each class has its own chance to intercept. */
export const ThreatClass = z.enum(["ballistic", "hypersonic", "cruise", "drone", "aircraft", "rocket"]);
export type ThreatClass = z.infer<typeof ThreatClass>;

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
  /** Weight of one round, for air-delivered weapons that cargo planes carry between bases. */
  weightKg: SourcedSchema.optional(),
  /** Circular error probable: half of the shots land within this distance, m. */
  cepM: SourcedSchema.optional(),
  guidance: z.string().min(1),
  /** Satellite or radio guidance that jamming can degrade. */
  jammable: z.boolean(),
  /** Manoeuvres in flight to dodge interceptors. */
  manoeuvring: z.boolean(),
  /** Can be sent a new target in flight over a two-way data link: how, and where that is published. */
  inFlightUpdate: z.object({ how: z.string().min(1), source: z.string().url() }).optional(),
  /**
   * A decoy, not a weapon: it flies like an aircraft and looks like one on radar, so air defence
   * tracks it and fires at it. `enduranceMin`: how long it flies after release (it circles over the
   * target until its fuel runs out).
   */
  decoy: z.object({ looksLike: z.literal("aircraft"), enduranceMin: SourcedSchema }).optional(),
});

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

export const ShipSchema = z.object({
  ...base,
  kind: z.literal("ship"),
  role: z.enum(["carrier", "cruiser", "destroyer", "frigate", "corvette", "fast-attack", "amphibious"]),
  maxSpeedKn: SourcedSchema,
  /** Missile cells or launchers for air defence and strike. */
  missileCells: SourcedSchema,
  /** Carriers: aircraft on board. */
  aircraft: SourcedSchema.optional(),
  /** Air defence fitted, by catalogue id. */
  airDefence: z.array(z.string()),
});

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

export const RadarSchema = z.object({
  ...base,
  kind: z.literal("radar"),
  role: z.enum(["early-warning", "fire-control"]),
  rangeKm: SourcedSchema,
});

export const EquipmentSchema = z.discriminatedUnion("kind", [
  AircraftSchema,
  DroneSchema,
  MissileSchema,
  AirDefenceSchema,
  ShipSchema,
  SatelliteSchema,
  RadarSchema,
]);

export type Equipment = z.infer<typeof EquipmentSchema>;
export type EquipmentKind = Equipment["kind"];
