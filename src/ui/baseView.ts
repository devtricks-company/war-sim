import { EQUIPMENT_BY_ID, PHOTOS, airAsw, shipAsw, basePhotos, photoAtBase, photoOfCountry, loadsFor, sideOf, type BasePhoto, type Equipment, type Photo, type WarSetup } from "../data";
import { ASW_RULES, BASE_PARTS, coastMissile, strengthOf, DEFENCE_RULES, SUB_RULES, antiShipLoad, busyCount, canScramble, damageSummary, depotList, isFlotilla, magazinesAt, isSubmarine, raidArms, seaPatrolOf, unitsAt, subState, watchLimitH, weaponsFor, type DBase, type DUnit, type World } from "../sim";
import { inverse } from "../shared";
import { baseSide, visibleSides } from "./deployView";

/**
 * Everything at one of your side's bases, for the base drawer: the units and stored weapons as photo
 * cards, and what the base can do with them. Only reads the world; the drawer never opens on an enemy base.
 */

/** Bases of two countries on the same airfield (Al Udeid is both US and Qatari) are this close, metres. */
export const SAME_PLACE_M = 8_000;

/** The bases of your side at this place: the one that was clicked first, then any ally sharing the same airfield. */
export function basesHere(w: World, setup: WarSetup, baseId: string): DBase[] {
  const d = w.deployment;
  const b = d.bases[baseId];
  if (!b) return [];
  if (b.atSea) return [b];
  const side = baseSide(d, setup, b);
  return [b, ...Object.values(d.bases).filter((x) => x.id !== b.id && !x.atSea && baseSide(d, setup, x) === side && inverse(b, x).distanceM < SAME_PLACE_M)];
}

/** Whether the player may see everything at this base: it is on a side they command. */
export function isFriendlyBase(w: World, setup: WarSetup, baseId: string): boolean {
  const b = w.deployment.bases[baseId];
  const side = b && baseSide(w.deployment, setup, b);
  return !!side && visibleSides(setup).has(side);
}

export const GROUPS = ["Army", "Combat aircraft", "Support aircraft", "Drones", "Air defence and radars", "Missile and drone launchers", "Ships", "Satellites", "Weapons stored here"] as const;
export type Group = (typeof GROUPS)[number];

export interface Item {
  key: string;
  group: Group;
  equipment: string;
  name: string;
  country: string;
  count: number;
  /** Of the count, how many are out on a mission. */
  busy: number;
  /** The unit to open in the equipment drawer, when there is just one. */
  unit: string | null;
  /** Names of the units that make up the count. */
  units: string[];
  /** One short line: the figure that matters most for this kind of equipment. */
  fact: string;
  photo: ItemPhoto | null;
}

export interface ItemPhoto {
  photo: Photo;
  /** Where the picture was taken: at this very base, of this country's own equipment, or just the same type. */
  of: "base" | "country" | "type";
  caption: string | null;
}

const km = (n: number) => `${Math.round(n).toLocaleString("en-GB")} km`;
const n0 = (n: number) => Math.round(n).toLocaleString("en-GB");
const plural = (n: number, one: string, many = `${one}s`) => `${n0(n)} ${n === 1 ? one : many}`;

function groupOf(e: Equipment): Group {
  switch (e.kind) {
    case "aircraft": return e.role === "fighter" || e.role === "strike" || e.role === "bomber" ? "Combat aircraft" : "Support aircraft";
    case "drone": return e.role === "one-way-attack" ? "Missile and drone launchers" : "Drones";
    case "launcher":
    case "missile": return "Missile and drone launchers";
    case "air-defence":
    case "radar": return "Air defence and radars";
    case "torpedo":
    case "ship": return "Ships";
    case "ground": return "Army";
    case "satellite":
    case "warning-satellite": return "Satellites";
  }
}

const ROLE: Record<string, string> = {
  fighter: "Fighter", strike: "Strike fighter", bomber: "Bomber", tanker: "Tanker", awacs: "Radar plane", sigint: "Listening plane",
  maritime: "Sea patrol", "electronic-attack": "Jamming", isr: "Spy plane", transport: "Cargo plane",
};

/** "6 GMLRS M31, 6 ER GMLRS, 2 PrSM or 1 ATACMS": what one pod of a rocket launcher holds. */
function podText(e: Extract<Equipment, { kind: "launcher" }>): string {
  const list = e.loads.map((l) => `${n0(l.perPod.value)} ${(EQUIPMENT_BY_ID.get(l.weapon)?.name ?? l.weapon).replace(/ \(.*\)$/, "").replace("Precision Strike Missile", "PrSM")}`);
  return `${list.slice(0, -1).join(", ")} or ${list.at(-1)}`;
}

/** The figure that matters most: reach for fighters, fuel for tankers, range for air defence. */
export function keyFact(e: Equipment): string {
  switch (e.kind) {
    case "aircraft": {
      const role = ROLE[e.role] ?? e.role;
      if (e.seaPatrol) return `${role} · finds ships within ${km(e.seaPatrol.radar.shipKm.value)}${antiShipLoad(e.id) ? ", sinks them with missiles" : ""}${airAsw(e.id) ? ", hunts submarines" : ""}`;
      if (e.fuelOffloadKg) return `${role} · gives ${n0(e.fuelOffloadKg.value / 1000)} t of fuel`;
      if (e.payloadKg) return `${role} · carries ${n0(e.payloadKg.value / 1000)} t`;
      if (e.sensorRangeKm && e.role !== "fighter" && e.role !== "strike") return `${role} · sees ${km(e.sensorRangeKm.value)}`;
      return `${role} · reaches ${km(e.combatRadiusKm.value)}`;
    }
    case "drone": return e.seaPatrol ? `Sea patrol drone · finds ships within ${km(e.seaPatrol.radar.shipKm.value)}` : `${e.role === "one-way-attack" ? "Attack drone" : e.role === "isr" ? "Spy drone" : "Armed drone"} · range ${km(e.rangeKm.value)}${e.externalTanks ? " with extra tanks" : ""}`;
    case "missile": return `Range ${km(e.rangeKm.value)} · ${n0(e.warheadKg.value)} kg warhead`;
    case "launcher": return `${e.pods.value === 1 ? "One missile pod" : `${n0(e.pods.value)} missile pods`} · each holds ${podText(e)}`;
    case "torpedo": return `${e.size === "heavy" ? "Heavy" : "Light"} torpedo · range ${km(e.rangeKm.value)}`;
    case "air-defence": return `Reaches ${km(Math.max(...e.envelopes.map((v) => v.rangeKm.value)))}`;
    case "ship": return e.submarine ? `Submarine · ${n0(e.submarine.torpedoes.value)} torpedoes, ${plural(e.missileCells.value, "missile tube")}` : e.boat ? `${e.boat.short} · fires from ${km(e.boat.fireKm.value)}` : e.aircraft ? `Carries about ${n0(e.aircraft.value)} aircraft` : `${n0(e.missileCells.value)} missile cells`;
    case "satellite": return e.sensor === "radar" ? "Sees through cloud" : "Sees by day, in clear sky";
    case "warning-satellite": return `Sees every missile launch, within ${km(e.launchFixKm.value)}`;
    case "ground": return e.role === "infantry" ? `Hits tanks up to ${km(e.rangeKm.value)} away` : `${{ tank: "Tank", vehicle: "Armoured vehicle", artillery: "Howitzer" }[e.role]}${e.gunMm ? ` · ${n0(e.gunMm.value)} mm gun` : ""}${e.role === "artillery" ? `, reaches ${km(e.rangeKm.value)}` : ""}`;
    case "radar": return `Warns out to ${km(e.rangeKm.value)}`;
  }
}

function photoFor(b: DBase, country: string, equipment: string): ItemPhoto | null {
  const here = photoAtBase(b.id, equipment);
  if (here) return { photo: here, of: "base", caption: here.caption };
  const theirs = photoOfCountry(country, equipment);
  if (theirs) return { photo: theirs, of: "country", caption: theirs.caption };
  const type = PHOTOS[equipment];
  return type ? { photo: type, of: "type", caption: null } : null;
}

/** The picture an equipment drawer opened from a base can add: this type at that base, or in that country's colours. */
export function photoFromBase(w: World, baseId: string, equipment: string, unitId: string | null): ItemPhoto | null {
  const b = w.deployment.bases[baseId];
  if (!b) return null;
  const p = photoFor(b, (unitId ? w.deployment.units[unitId]?.country : undefined) ?? b.country, equipment);
  return p && p.of !== "type" ? p : null;
}

/** Everything at these bases as cards, in the order of GROUPS, the most numerous first. Ships each get their own card. */
export function inventory(w: World, bases: readonly DBase[]): Item[] {
  const items = new Map<string, Item>();
  for (const b of bases) {
    for (const u of unitsAt(w.deployment, b.id).here) {
      const e = EQUIPMENT_BY_ID.get(u.equipment);
      if (!e || u.count < 1) continue;
      const key = e.kind === "ship" ? u.id : `${u.country}:${u.equipment}`;
      const have = items.get(key);
      if (have) {
        have.count += u.count; have.busy += busyCount(w, u.id); have.units.push(u.name); have.unit = null;
        continue;
      }
      items.set(key, {
        key, group: groupOf(e), equipment: e.id, name: e.kind === "ship" ? u.name : e.name, country: u.country, count: u.count, busy: busyCount(w, u.id),
        unit: u.id, units: [u.name], fact: e.kind === "ship" ? `${e.name} · ${keyFact(e).toLowerCase()}` : keyFact(e), photo: photoFor(b, u.country, e.id),
      });
    }
    const missiles = magazinesAt(w, b.id).flatMap((r) => (r.left ? [{ country: r.country, weapon: r.weapon, count: r.left }] : []));
    for (const x of [...missiles, ...depotList(w, b.id)]) {
      const e = EQUIPMENT_BY_ID.get(x.weapon);
      if (!e) continue;
      const rounds = e.kind === "air-defence";
      const key = `store:${x.country}:${x.weapon}`;
      const have = items.get(key);
      if (have) { have.count += x.count; continue; }
      items.set(key, { key, group: "Weapons stored here", equipment: e.id, name: rounds ? `${e.name} missiles` : e.name, country: x.country, count: x.count, busy: 0, unit: null, units: [], fact: keyFact(e), photo: photoFor(b, x.country, e.id) });
    }
  }
  // The clicked base's own country first where two share the airfield.
  const own = (x: Item) => (x.country === bases[0]?.country ? 0 : 1);
  return [...items.values()].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || own(a) - own(b) || b.count - a.count || (a.key < b.key ? -1 : 1));
}

export type CapabilityId = "strike" | "guard" | "fire" | "defend" | "warn" | "see" | "sea" | "listen" | "jam" | "refuel" | "airlift" | "space" | "launches" | "boats" | "sink" | "subs" | "asw" | "land" | "coast";
export interface Capability {
  id: CapabilityId;
  title: string;
  /** The headline: what and how far. */
  text: string;
  /** What does it. */
  by: string;
}

const THREAT: Record<string, string> = { ballistic: "ballistic missiles", hypersonic: "hypersonic missiles", cruise: "cruise missiles", drone: "drones", aircraft: "aircraft", rocket: "rockets" };

/** What the units at these bases can do now, worked out from the same figures the game plays with. */
export function capabilities(w: World, bases: readonly DBase[]): Capability[] {
  const units: { u: DUnit; e: Equipment }[] = [];
  for (const b of bases) for (const u of unitsAt(w.deployment, b.id).here) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e && u.count > 0) units.push({ u, e });
  }
  const out: Capability[] = [];
  const names = (xs: { u: DUnit; e: Equipment }[]) => {
    const by = new Map<string, number>();
    for (const x of xs) by.set(x.e.name, (by.get(x.e.name) ?? 0) + x.u.count);
    return [...by].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${n0(n)} × ${name}`).join(", ");
  };

  // Strike: aircraft with a weapon this base holds, as far as they fly plus as far as the weapon does.
  const strikers = units.flatMap(({ u, e }) => {
    if (e.kind !== "aircraft" || antiShipLoad(e.id)) return [];
    const ready = loadsFor(e.id).filter((l) => (w.depots[u.base]?.[u.country]?.[l.weapon] ?? 0) > 0);
    if (ready.length === 0) return [];
    const reach = Math.max(...ready.map((l) => { const m = EQUIPMENT_BY_ID.get(l.weapon); return e.combatRadiusKm.value + (m?.kind === "missile" ? m.rangeKm.value : 0); }));
    return [{ u, e, reach }];
  });
  if (strikers.length > 0) {
    const n = strikers.reduce((s, x) => s + x.u.count, 0);
    out.push({ id: "strike", title: "Strike from the air", text: `${plural(n, "aircraft", "aircraft")} can hit targets up to ${km(Math.max(...strikers.map((x) => x.reach)))} away without a tanker`, by: names(strikers) });
  }

  // Sea patrol aircraft with anti-ship missiles in the store.
  const hunters = units.flatMap(({ u, e }) => {
    const load = antiShipLoad(e.id), n = load ? w.depots[u.base]?.[u.country]?.[load.weapon] ?? 0 : 0;
    return e.kind === "aircraft" && load && n > 0 ? [{ u, e, n, reach: e.combatRadiusKm.value + load.rangeKm, name: EQUIPMENT_BY_ID.get(load.weapon)!.name }] : [];
  });
  if (hunters.length > 0) {
    const x = hunters[0]!;
    out.push({ id: "sink", title: "Sink ships", text: `${n0(x.n)} × ${x.name} here, against ships at sea up to ${km(Math.max(...hunters.map((y) => y.reach)))} away without a tanker`, by: names(hunters) });
  }

  // Submarines: what they do to ships, and with how many torpedoes.
  const subs = units.filter((x) => isSubmarine(x.u));
  if (subs.length > 0) {
    const n = subs.reduce((s, x) => s + subState(w, x.u).torpedoes, 0);
    out.push({ id: "subs", title: "Sink ships from under water", text: `${plural(n, "torpedo", "torpedoes")} on board. A submarine hears ships up to ${km(SUB_RULES.hearKm)} away in deep water and goes after them by itself when told to attack`, by: names(subs) });
  }

  // Against submarines: patrol aircraft with sonobuoys, and warships with sonar and helicopters.
  const aircraft = units.filter((x) => !!airAsw(x.e.id));
  const listeners = units.filter((x) => !!shipAsw(x.e.id));
  if (aircraft.length + listeners.length > 0) {
    out.push({
      id: "asw", title: "Hunt submarines",
      text: [aircraft.length > 0 ? `Aircraft drop sonobuoys that hear a submarine up to ${km(ASW_RULES.buoyKm)} away, and torpedoes` : "", listeners.length > 0 ? "Warships at sea listen with sonar and send helicopters with torpedoes" : ""].filter(Boolean).join(". "),
      by: names([...aircraft, ...listeners]),
    });
  }

  // Fighters: patrols, and scrambles against slow threats (the game's own rule for how many are on alert).
  const fighters = units.filter((x) => canScramble(x.e));
  if (fighters.length > 0) {
    const reach = Math.max(...fighters.map((x) => (x.e.kind === "aircraft" ? x.e.combatRadiusKm.value : 0)));
    const alert = fighters.reduce((s, x) => s + Math.floor(x.u.count * DEFENCE_RULES.fighterAlertShare), 0);
    out.push({
      id: "guard", title: "Patrol the sky", text: `Fighters patrol up to ${km(reach)} away without a tanker${alert > 0 ? `; ${n0(alert)} stand ready to take off against drones and cruise missiles` : ""}`, by: names(fighters),
    });
  }

  // Missiles and one-way drones fired from launchers and ships.
  const shooters = units.filter(({ u, e }) => (u.cls === "launcher" || e.kind === "ship") && weaponsFor(w, u.id).length > 0);
  if (shooters.length > 0) {
    const weapons = new Map<string, number>();
    for (const { u } of shooters) for (const x of weaponsFor(w, u.id)) weapons.set(x.name, x.kind === "missile" || x.kind === "drone" ? x.rangeKm.value : 0);
    const far = [...weapons].sort((a, b) => b[1] - a[1]);
    out.push({ id: "fire", title: "Fire missiles", text: `${far.map(([name, r]) => `${name} (${km(r)})`).join(", ")}`, by: names(shooters) });
  }

  // The army: tanks, armoured vehicles, artillery and infantry.
  const troops = units.filter((x) => x.e.kind === "ground");
  if (troops.length > 0) {
    const p = strengthOf(troops.map((x) => ({ equipment: x.e.id, count: x.u.count })));
    const front = bases.some((b) => b.kind === "front");
    out.push({ id: "land", title: front ? "Hold the front, or attack" : "Send troops to the front", text: `${n0(p.vehicles)} tanks, vehicles, guns and teams: strength ${n0(p.attack)} in attack and ${n0(p.defence)} in defence${front ? "" : ". They go by road when you move them to an army group"}`, by: names(troops) });
  }

  // Coastal batteries.
  const coast = units.filter((x) => coastMissile(x.u));
  if (coast.length > 0) out.push({ id: "coast", title: "Guard the sea", text: `Fires by itself at enemy warships that your side is tracking, up to ${km(Math.max(...coast.map((x) => coastMissile(x.u)!.rangeKm)))} away`, by: names(coast) });

  // Fast boats, and ships that go out to attack other ships.
  const raiders = units.filter((x) => isFlotilla(x.u));
  if (raiders.length > 0) {
    const reach = Math.max(...raiders.map((x) => raidArms(x.u)?.reachKm ?? 0));
    out.push({ id: "boats", title: "Attack ships at sea", text: `Fast boats go out to enemy ships up to ${km(reach)} away by sea, fire from close by and run home`, by: names(raiders) });
  }

  // Air defence: batteries on the ground, and what ships carry.
  const batteries: { e: Extract<Equipment, { kind: "air-defence" }>; n: number; unit: { u: DUnit; e: Equipment } }[] = [];
  for (const x of units) {
    if (x.e.kind === "air-defence") batteries.push({ e: x.e, n: x.u.count, unit: x });
    if (x.e.kind === "ship") for (const id of x.e.airDefence) { const a = EQUIPMENT_BY_ID.get(id); if (a?.kind === "air-defence") batteries.push({ e: a, n: x.u.count, unit: x }); }
  }
  if (batteries.length > 0) {
    const reach = new Map<string, number>();
    for (const b of batteries) for (const v of b.e.envelopes) reach.set(v.threat, Math.max(reach.get(v.threat) ?? 0, v.rangeKm.value));
    // What the launchers hold, but no more than the base has in its store (magazines.ts).
    const loads = new Map<string, { full: number; left: number }>();
    for (const { e, n, unit: { u } } of batteries) {
      const key = `${u.base}|${u.country}|${e.id}`, left = u.cls === "air-defence" && w.stocks[u.country]?.[e.id] !== undefined ? w.depots[u.base]?.[u.country]?.[e.id] ?? 0 : Infinity;
      loads.set(key, { full: (loads.get(key)?.full ?? 0) + n * e.launchersPerBattery.value * e.interceptorsPerLauncher.value, left });
    }
    const ready = [...loads.values()].reduce((s, x) => s + Math.min(x.full, x.left), 0);
    const atOnce = batteries.reduce((s, b) => s + b.n * (b.e.targetsAtOnce?.value ?? DEFENCE_RULES.channelsPerBattery), 0);
    const list = [...reach].sort((a, b) => b[1] - a[1]).map(([t, r]) => `${THREAT[t] ?? t} (${km(r)})`);
    out.push({
      id: "defend", title: "Shoot down attacks", text: `Stops ${list.join(", ")}. Up to ${n0(atOnce)} targets at once, ${ready > 0 ? `about ${n0(ready)}` : "but no"} interceptors ready to fire`,
      by: names([...new Map(batteries.map((b) => [b.unit.u.id, b.unit])).values()]),
    });
  }

  const some = (test: (e: Equipment) => number | null) => units.flatMap((x) => { const r = test(x.e); return r === null ? [] : [{ ...x, r }]; });
  const max = (xs: { r: number }[]) => Math.max(...xs.map((x) => x.r));

  const warn = some((e) => (e.kind === "radar" ? e.rangeKm.value : e.kind === "aircraft" && e.role === "awacs" ? e.sensorRangeKm?.value ?? null : null));
  if (warn.length > 0) out.push({ id: "warn", title: "Watch the sky", text: `Radar sees aircraft or missiles out to ${km(max(warn))}`, by: names(warn) });

  const see = some((e) => ((e.kind === "drone" && e.role !== "one-way-attack") || (e.kind === "aircraft" && (e.role === "isr" || e.role === "maritime")) ? e.sensorRangeKm?.value ?? null : null));
  if (see.length > 0) out.push({ id: "see", title: "Find targets", text: `Cameras and radar find targets on the ground up to ${km(max(see))} from the aircraft`, by: names(see) });

  const sea = some((e) => seaPatrolOf(e.id)?.radar.shipKm.value ?? null);
  if (sea.length > 0) out.push({ id: "sea", title: "Search the sea", text: `Radar finds ships at sea up to ${km(max(sea))} around the aircraft, for up to ${Math.max(...sea.map((x) => watchLimitH(x.e.id)))} hours at a time`, by: names(sea) });

  const listen = some((e) => (e.kind === "aircraft" && (e.role === "sigint" || e.role === "electronic-attack") ? e.sensorRangeKm?.value ?? null : e.kind === "aircraft" || e.kind === "drone" ? e.listening?.rangeKm.value ?? null : null));
  if (listen.length > 0) out.push({ id: "listen", title: "Listen for radars", text: `Hears enemy radars up to ${km(max(listen))} away`, by: names(listen) });

  const jam = some((e) => (e.kind === "aircraft" ? e.electronicWarfare?.jamKm.value ?? null : null));
  if (jam.length > 0) out.push({ id: "jam", title: "Jam enemy radars", text: `Blocks radars and radios within ${km(max(jam))} of the aircraft`, by: names(jam) });

  const fuel = some((e) => (e.kind === "aircraft" ? e.fuelOffloadKg?.value ?? null : null));
  if (fuel.length > 0) out.push({ id: "refuel", title: "Refuel in the air", text: `Tankers can give up to ${n0(fuel.reduce((s, x) => s + (x.r * x.u.count) / 1000, 0))} tonnes of fuel in one round of flights`, by: names(fuel) });

  const lift = some((e) => (e.kind === "aircraft" ? e.payloadKg?.value ?? null : null));
  if (lift.length > 0) out.push({ id: "airlift", title: "Move cargo by air", text: `Can carry up to ${n0(lift.reduce((s, x) => s + (x.r * x.u.count) / 1000, 0))} tonnes in one round of flights`, by: names(lift) });

  const space = units.filter((x) => x.e.kind === "satellite");
  if (space.length > 0) out.push({ id: "space", title: "Photograph from space", text: "Satellites pass over and take photos you ask for", by: names(space) });
  const heat = units.filter((x) => x.e.kind === "warning-satellite");
  if (heat.length > 0) out.push({ id: "launches", title: "See missile launches from space", text: "Sees the heat of every enemy ballistic missile launch and marks the launchers, roughly", by: names(heat) });
  return out;
}

/** The parts a base is made of (runway, shelters, fuel store...) and how often each was hit. None for a group at sea. */
export function facilities(w: World, setup: WarSetup, b: DBase): { name: string; hits: number }[] {
  if (b.atSea) return [];
  const side = sideOf(setup, w.deployment.countries[b.country]?.mapId ?? "");
  const hit = side ? damageSummary(w, side === "A" ? "B" : "A").bases.find((x) => x.baseId === b.id)?.parts ?? [] : [];
  return (BASE_PARTS[b.kind] ?? []).map(([name]) => ({ name, hits: hit.find((p) => p.name === name)?.hits ?? 0 }));
}

/** Pictures of the place itself. */
export function placePhotos(b: DBase): readonly BasePhoto[] {
  return b.built ? [] : basePhotos(b.id);
}
