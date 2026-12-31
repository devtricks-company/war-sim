import { airAsw, EQUIPMENT, EQUIPMENT_BY_ID, loadsFor, podsFor, shipAsw, shipToShip } from "../../../data";
import { aOf, nameOf, type Act, type Target, type Who } from "./act";

/** What each type does in a war, for an item that has done nothing yet. These are demonstrations: nothing of them happens in the player's war. */
export interface Demo { title: string; act: Act }

const EAST: ReadonlySet<string> = new Set(["IRN", "RUS", "CHN", "YEM", "LBN", "IRQ", "SYR", "PRK", "CUB", "VEN", "BLR", "PAK"]);
/** A side to practise against. */
interface Foe { fighter: Who; ship: Who; sub: Who; tank: Who; radar: Who; sam: Who; short: Who; cruise: Who; ballistic: Who; drone: Who; launcher: Who; artillery: Who }
const W = (id: string, country: string): Who => ({ id, country });
const RED: Foe = { fighter: W("su-35s", "RUS"), ship: W("type-052d", "CHN"), sub: W("kilo-636", "RUS"), tank: W("t-72b3", "RUS"), radar: W("s-300pmu2", "RUS"), sam: W("s-400", "RUS"), short: W("tor-m2", "RUS"), cruise: W("paveh", "IRN"), ballistic: W("emad", "IRN"), drone: W("shahed-136", "IRN"), launcher: W("kheibar-shekan", "IRN"), artillery: W("msta-s", "RUS") };
const BLUE: Foe = { fighter: W("f-16", "USA"), ship: W("arleigh-burke", "USA"), sub: W("virginia", "USA"), tank: W("abrams", "USA"), radar: W("patriot-pac3", "USA"), sam: W("patriot-pac3", "USA"), short: W("nasams", "NOR"), cruise: W("tomahawk", "USA"), ballistic: W("atacms", "USA"), drone: W("mq-9a", "USA"), launcher: W("himars", "USA"), artillery: W("m109", "USA") };
/** Who fires a missile from the ground in a demonstration: its own launcher where it comes in pods, else the truck that is drawn with it. */
const firedBy = (id: string, country: string): Who => W(EQUIPMENT.find((x) => podsFor(x.id, id) > 0)?.id ?? id, country);
const foeOf = (country: string): Foe => (EAST.has(country) ? BLUE : RED);
const at = (t: Who, name = aOf(t.id), sea = false): Target => ({ name, things: [t], sea });
const part = (id: string, name: string, country: string): Target => ({ name, things: [{ id, country }], sea: false });
/** Ships that fire cruise missiles at land. */
const LAND_ATTACK: Readonly<Record<string, string>> = { "arleigh-burke": "tomahawk", "ohio-ssgn": "tomahawk", virginia: "tomahawk", "los-angeles": "tomahawk", "kilo-636": "kalibr", "buyan-m": "kalibr", "admiral-grigorovich": "kalibr", karakurt: "kalibr", talwar: "brahmos-ship", kolkata: "brahmos-ship" };

function strike(who: Who, weapon: string, foe: Foe, from: Extract<Act, { kind: "strike" }>["from"], n = 1): Demo | null {
  const e = EQUIPMENT_BY_ID.get(weapon);
  if (e?.kind !== "missile") return null;
  const target = e.target === "ship" ? at(foe.ship, undefined, true) : e.target === "radar" ? at(foe.radar) : e.target === "bunker" ? part("@bunker", "a bunker", foe.ship.country) : e.threat === "ballistic" || e.threat === "rocket" ? part("@hangar", "a hangar", foe.ship.country) : part("@shelter", "an aircraft shelter", foe.ship.country);
  const fired = e.threat === "rocket" ? 6 : from === "air" ? 2 * n : e.target === "ship" ? 2 : e.threat === "ballistic" ? 1 : 2;
  return { title: `Attack on ${target.name} with ${nameOf(weapon)}`, act: { kind: "strike", who, n, weapon, fired, from, target, stopped: 0, by: null, hits: e.threat === "rocket" ? 4 : fired, missed: e.threat === "rocket" ? 2 : 0 } };
}
const under = (who: Who, by: Who, lost: number, weapon: string | null = null): Demo => ({ title: lost ? `Shot down by ${nameOf(by.id)}` : `Fired at by ${nameOf(by.id)}, and it gets away`, act: { kind: "shotat", who, n: 1, weapon, by, byName: nameOf(by.id), shots: lost ? 1 : 2, lost } });
const struck = (who: Who, weapon: Who, from: Who | null, sea = false): Demo => ({ title: `Hit by ${nameOf(weapon.id)}`, act: { kind: "struck", who, weapon, from, hits: 1, missed: 0, gone: true, sea, place: aOf(who.id) } });

/** Two to five demonstrations for a type in the colours of a country; `arms`: the weapons this country has for it. */
export function demosOf(id: string, country: string, arms: readonly string[] = []): Demo[] {
  const e = EQUIPMENT_BY_ID.get(id), me: Who = { id, country }, foe = foeOf(country), out: (Demo | null)[] = [];
  if (!e) return [];
  const loads = arms.length ? arms : loadsFor(id).map((l) => l.weapon), use = loads.filter((x) => EQUIPMENT_BY_ID.get(x)?.kind === "missile");
  const byTarget = (t: string) => use.find((x) => { const m = EQUIPMENT_BY_ID.get(x); return m?.kind === "missile" && m.target === t && !m.decoy; });
  const strikes = () => ["land", "ship", "radar", "bunker"].forEach((t) => { const w = byTarget(t); if (w) out.push(strike(me, w, foe, "air", t === "land" && e.kind === "aircraft" && e.role !== "bomber" ? 2 : 1)); });
  switch (e.kind) {
    case "aircraft":
      if (e.role === "tanker") { const own = EQUIPMENT.find((x) => x.kind === "aircraft" && x.airRefuel && x.origin === country && x.role === "fighter")?.id, taker = own ?? (EAST.has(country) ? (country === "CHN" ? "j-10c" : "su-30sm") : "f-16"); out.push({ title: `Gives fuel to ${nameOf(taker)}`, act: { kind: "refuel", tanker: me, taker: W(taker, country), n: 3 } }, { title: "Takes off", act: { kind: "takeoff", who: me, weapon: null, text: `${e.name} takes off.` } }, under(me, foe.sam, 1)); break; }
      if (e.role === "awacs") { out.push({ title: "Finds low flyers and guides fighters", act: { kind: "sweep", who: me, friend: W(EAST.has(country) ? "su-30sm" : "f-16", country), sees: foe.cruise } }, { title: "Takes off", act: { kind: "takeoff", who: me, weapon: null, text: `${e.name} takes off.` } }, under(me, foe.sam, 1)); break; }
      if (e.role === "transport") { out.push({ title: "Brings weapons and vehicles", act: { kind: "unload", who: me } }, { title: "Takes off", act: { kind: "takeoff", who: me, weapon: null, text: `${e.name} takes off, fully loaded.` } }, under(me, foe.short, 1)); break; }
      if (e.role === "sigint" || e.role === "isr") { out.push({ title: e.role === "sigint" ? "Listens for radars" : "Looks at a radar site", act: { kind: "look", who: me, target: at(foe.radar), place: aOf(foe.radar.id), how: e.role === "sigint" ? "listen" : "camera" } }, { title: "Takes off", act: { kind: "takeoff", who: me, weapon: null, text: `${e.name} takes off.` } }, under(me, foe.sam, 0)); break; }
      if (e.role === "maritime") { const t = airAsw(id)?.torpedo; out.push({ title: "Searches the sea", act: { kind: "look", who: me, target: at(foe.ship, undefined, true), place: aOf(foe.ship.id), how: "radar" } }); if (t) out.push({ title: "Attacks a submarine", act: { kind: "torpedo", who: me, weapon: t, fired: 1, hits: 1, target: at(foe.sub), sunk: true, from: "air" } }); strikes(); out.push(under(me, foe.sam, 0)); break; }
      if (e.role === "electronic-attack") out.push({ title: "Jams a radar", act: { kind: "jam", who: me, radar: foe.radar } });
      strikes();
      if (e.role === "fighter" || e.role === "electronic-attack") out.push({ title: `Shoots down ${nameOf(foe.fighter.id)}`, act: { kind: "defend", who: me, weapon: "__interceptor", from: "air", threat: foe.fighter, threats: 1, fired: 1, down: 1 } });
      out.push(under(me, foe.sam, 0, use[0] ?? null), under(me, foe.sam, 1, use[0] ?? null));
      if (!use.length && e.role !== "fighter") out.push({ title: "Takes off", act: { kind: "takeoff", who: me, weapon: null, text: `${e.name} takes off.` } });
      break;
    case "drone":
      if (e.role === "one-way-attack") { const target = part("@tanks", "a fuel store", foe.ship.country); out.push({ title: "Attack on a fuel store", act: { kind: "strike", who: me, n: 1, weapon: id, fired: 3, from: "air", target, stopped: 1, by: foe.short, hits: 2, missed: 0 } }, { title: `Shot down by ${nameOf(foe.short.id)}`, act: { kind: "defend", who: foe.short, weapon: foe.short.id, from: "ground", threat: me, threats: 1, fired: 1, down: 1 } }); break; }
      out.push({ title: "Finds a launcher", act: { kind: "look", who: me, target: at(foe.launcher), place: aOf(foe.launcher.id), how: "camera" } }); strikes(); out.push(under(me, foe.short, 1)); break;
    case "missile": {
      if (e.decoy) { out.push({ title: "Draws the fire of air defence", act: { kind: "defend", who: foe.sam, weapon: foe.sam.id, from: "ground", threat: me, threats: 1, fired: 2, down: 1 } }, { title: "Looks like an aircraft on radar", act: { kind: "cruise", weapon: me, n: 3, over: "land", text: "On radar each of them looks like a real aircraft." } }); break; }
      if (e.launch === "ground") out.push(strike(firedBy(id, country), id, foe, "ground"));
      else { const from = EQUIPMENT.filter((x) => (e.launch === "air" ? (x.kind === "aircraft" || x.kind === "drone") && loadsFor(x.id).some((l) => l.weapon === id) : x.kind === "ship" && x.role !== "submarine" && (x.antiShip?.weapon === id || shipToShip(x.id)?.weapon === id || LAND_ATTACK[x.id] === id))).sort((a, b) => +(b.origin === country) - +(a.origin === country))[0]; const who = W(from?.id ?? (EAST.has(country) ? (e.launch === "air" ? "su-34" : "type-052d") : e.launch === "air" ? "f-15e" : "arleigh-burke"), country); out.push(strike(who, id, foe, e.launch === "air" ? "air" : "sea")); }
      const stop = e.target === "ship" ? W(EAST.has(country) ? "sm-2" : "hhq-9", foe.ship.country) : foe.sam, sea = e.target === "ship"; out.push({ title: `Shot down by ${nameOf(stop.id)}`, act: { kind: "defend", who: sea ? foe.ship : stop, weapon: stop.id, from: sea ? "sea" : "ground", threat: me, threats: 1, fired: 2, down: 1 } }); break;
    }
    case "launcher": {
      // One salvo of each type its country has, the shortest range first.
      for (const l of e.loads.filter((x) => !arms.length || arms.includes(x.weapon)).slice(0, 4)) out.push(strike(me, l.weapon, foe, "ground"));
      out.push({ title: "On the move", act: { kind: "drive", who: me, n: 3, text: `${e.name} drives off before the enemy can answer.` } }, struck(me, W(EAST.has(country) ? "@hellfire" : "skystriker", foe.tank.country), null)); break;
    }
    case "air-defence": {
      const sea = e.platform === "ship", from = sea ? W(EQUIPMENT.filter((x) => x.kind === "ship" && x.airDefence.includes(id)).sort((a, b) => +(b.origin === country) - +(a.origin === country))[0]?.id ?? "arleigh-burke", country) : me, big = e.layer === "exo" || e.layer === "upper" || e.envelopes.some((v) => v.threat === "ballistic" && v.pk.value > 0.2), shoot = (threat: Who, threats: number, fired: number, down: number, title: string): Demo => ({ title, act: { kind: "defend", who: from, weapon: id, from: sea ? "sea" : "ground", threat, threats, fired, down } });
      if (big) out.push(shoot(foe.ballistic, 1, 2, 1, `Stops ${aOf(foe.ballistic.id)}`));
      if (e.layer !== "exo") { out.push(shoot(foe.cruise, 1, 1, 1, `Stops ${aOf(foe.cruise.id)}`)); if (e.layer !== "upper") out.push(shoot(foe.drone, 3, 3, 3, `Stops ${nameOf(foe.drone.id)} drones`)); if (id !== "interceptor-drones") out.push(shoot(foe.fighter, 1, 2, 1, `Shoots down ${nameOf(foe.fighter.id)}`)); } else out.push(shoot(foe.ballistic, 3, 4, 2, "Several at once: one gets through"));
      if (!sea) out.push(struck(me, W(EAST.has(country) ? "agm-88" : "kh-31p", foe.fighter.country), W(EAST.has(country) ? "f-16cj" : "su-35s", foe.fighter.country))); break;
    }
    case "ship": {
      const asw = shipAsw(id), anti = e.antiShip?.weapon ?? shipToShip(id)?.weapon, land = LAND_ATTACK[id], air = e.airDefence.find((x) => { const a = EQUIPMENT_BY_ID.get(x); return a?.kind === "air-defence" && a.layer !== "exo"; });
      if (e.submarine) { out.push({ title: "Torpedoes a ship", act: { kind: "torpedo", who: me, weapon: e.submarine.torpedo, fired: 2, hits: 1, target: at(foe.ship, undefined, true), sunk: true, from: "under" } }, land ? strike(me, land, foe, "under") : anti ? strike(me, anti, foe, "under") : null, { title: "Hunted by a helicopter", act: { kind: "torpedo", who: W("@helicopter", foe.ship.country), weapon: EAST.has(country) ? "mk-54" : "yu-7", fired: 1, hits: 1, target: at(me), sunk: true, from: "air" } }); break; }
      if (e.role === "carrier" || e.aircraft) out.push({ title: "Under way with its helicopter", act: { kind: "sail", who: me, under: false, mates: [], heli: true, text: `${e.name} under way.` } });
      if (anti) out.push(strike(me, anti, foe, "sea")); if (land) out.push(strike(me, land, foe, "sea"));
      if (air) out.push({ title: "Defends itself against missiles", act: { kind: "defend", who: me, weapon: air, from: "sea", threat: W(EAST.has(country) ? "harpoon" : "yj-83", foe.ship.country), threats: 2, fired: 3, down: 2 } });
      if (asw?.torpedo && asw.helicopters) out.push({ title: "Its helicopter attacks a submarine", act: { kind: "torpedo", who: W("@helicopter", country), weapon: asw.torpedo, fired: 1, hits: 1, target: at(foe.sub), sunk: true, from: "air", ship: me } });
      if (e.boat) out.push({ title: "Attacks a ship at close range", act: { kind: "guns", who: me, target: at(foe.ship, undefined, true), shots: 3, hits: 2 } });
      out.push(struck(me, W(EAST.has(country) ? "harpoon" : "yj-83", foe.ship.country), null, true)); break;
    }
    case "torpedo": { const heavy = e.size === "heavy", from = heavy ? W(EQUIPMENT.filter((x) => x.kind === "ship" && x.submarine?.torpedo === id).sort((a, b) => +(b.origin === country) - +(a.origin === country))[0]?.id ?? "kilo", country) : W("@helicopter", country); out.push({ title: heavy ? "Hits a ship" : "Hits a submarine", act: { kind: "torpedo", who: from, weapon: id, fired: heavy ? 2 : 1, hits: 1, target: heavy ? at(foe.ship, undefined, true) : at(foe.sub), sunk: true, from: heavy ? "under" : "air" } }, { title: "Misses", act: { kind: "torpedo", who: from, weapon: id, fired: 1, hits: 0, target: heavy ? at(foe.ship, undefined, true) : at(foe.sub), sunk: false, from: heavy ? "under" : "air" } }); break; }
    case "radar": out.push({ title: "Finds missiles far away", act: { kind: "sweep", who: me, friend: null, sees: foe.ballistic } }, struck(me, foe.cruise, null)); break;
    case "satellite": out.push({ title: "Takes a picture", act: { kind: "space", who: me, target: at(e.sensor === "signals" ? foe.radar : foe.launcher, "a launcher in the open") } }, { title: "Finds ships", act: { kind: "space", who: me, target: at(foe.ship, undefined, true) } }); break;
    case "warning-satellite": out.push({ title: "Sees a missile launch", act: { kind: "space", who: me, target: null } }); break;
    case "ground": {
      const hit = (title: string, act: Act): void => { out.push({ title, act }); };
      if (id.endsWith("-team")) hit(`Attack on ${nameOf(foe.tank.id)}`, { kind: "guns", who: me, target: at(foe.tank), shots: 1, hits: 1 });
      else hit(e.role === "artillery" ? "Fires at supplies" : `Attack on ${nameOf(foe.tank.id)}`, { kind: "guns", who: me, target: e.role === "artillery" ? part("@dump", "a supply dump", foe.tank.country) : at(foe.tank), shots: 3, hits: 2 });
      if (!id.endsWith("-team") && id !== "m777") hit("On the move", { kind: "drive", who: me, n: 3, text: `${e.name} on the move.` }); out.push(struck(me, W(EAST.has(country) ? "@hellfire" : "skystriker", foe.tank.country), null)); break;
    }
    default: break;
  }
  return out.filter((d): d is Demo => d !== null);
}
