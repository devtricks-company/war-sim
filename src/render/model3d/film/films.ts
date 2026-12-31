import { EQUIPMENT_BY_ID } from "../../../data";
import { lookOf as wayOf } from "../../base3d/clip";
import { onSand } from "../coats";
import { aOf, nameOf, type Act, type Who } from "./act";
import { flies, isSub, Reel, type Shot } from "./cuts";
import type { Cut, Film, Wardrobe } from "./cut";

/**
 * From what happened to a film. An `Act` holds only what the war knows: who, against what, how many were fired,
 * shot down, hit and missed. Its film shows exactly that; more weapons than fit in the picture are told in words.
 */
const some = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
const kindOf = (id: string) => EQUIPMENT_BY_ID.get(id);
const GUNS = /phalanx|ciws|c-ram|cram|centurion|goalkeeper|gepard|skyshield|zsu|ak-630|kashtan|type-730|type-1130|korkut/i, LASERS = /laser|iron-beam|helios/i;
/** Aircraft that take fuel through the boom of a tanker; the others and the Navy use a hose. */
const BOOM = new Set(["f-35a", "f-22a", "f-15e", "f-15c", "f-15j", "f-16", "f-16v", "f-16cj", "f-2a", "b-2a", "b-52h", "b-1b", "e-3", "e-7a", "e-767", "rc-135", "c-17a", "c-5m", "kc-46a", "kc-135r", "kc-767j", "p-8a", "a330-mrtt"]), BOOMERS = new Set(["kc-135r", "kc-46a", "kc-767j", "a330-mrtt"]);
/** Who is shot at in the picture: the misses first, the hits last. */
function shotList(on: number, fired: number, down: number, show = 5): Shot[] {
  const hits = Math.min(down, on), miss = Math.max(0, Math.min(fired - down, show - hits)), out: Shot[] = [];
  for (let i = 0; i < miss; i++) out.push({ on: i % on, hit: false });
  for (let i = 0; i < hits; i++) out.push({ on: i, hit: true });
  return out;
}
const high = (id: string): boolean => { const e = kindOf(id); return e?.kind === "missile" && (e.threat === "ballistic" || e.threat === "hypersonic") && e.rangeKm.value > 150 && e.launch !== "air"; };
const isDrone = (id: string): boolean => kindOf(id)?.kind === "drone";

export function filmOf(act: Act, w: Wardrobe): Film {
  const r = new Reel(w), sand = (c: Who) => onSand(c.country), cuts: Cut[] = [];
  const loop = ["fly", "drive", "sail", "cruise", "stand"].includes(act.kind);
  switch (act.kind) {
    case "strike": {
      const { who, weapon, target: t } = act, W: Who = { id: weapon, country: who.country }, name = nameOf(weapon), way = wayOf(weapon, t.sea), self = who.id === weapon, over = t.sea ? "sea" as const : undefined;
      const fires = self ? (act.fired === 1 ? `${cap(aOf(weapon))} is launched.` : `${act.fired} × ${name} are launched.`) : act.fired === 1 ? `${cap(nameOf(who.id))} fires ${aOf(weapon)}.` : `${act.n > 1 ? `${act.n} × ` : ""}${nameOf(who.id)} ${act.n > 1 ? "fire" : "fires"} ${act.fired} × ${name}.`;
      const drops = way === "bomb" ? fires.replace("fires", "drops").replace(" fire ", " drop ") : fires;
      if (act.from === "air") { if (self) cuts.push(r.transit("On the way", W, act.fired, { text: drops, over: t.sea ? "sea" : "land" })); else { cuts.push(r.fly("On the way", who, { text: `${act.n > 1 ? `${act.n} × ` : ""}${nameOf(who.id)} on the way to ${t.name}.`, n: act.n, weapon, length: 5 }), r.release("Weapons away", who, weapon, act.fired, { text: drops, escorts: Math.min(2, act.n - 1) })); } }
      else { if (act.from === "under") cuts.push(r.sail("Under water", who, { text: `${nameOf(who.id)} comes up to firing depth.`, under: true })); cuts.push(r.launch("Launch", who, weapon, act.fired, { text: act.from === "under" ? fires.replace(/\.$/, " from below the surface.") : fires, sea: act.from !== "ground", under: act.from === "under" })); }
      if (high(weapon)) cuts.push(r.transit("Through space", W, Math.min(5, act.fired), { text: `Its engine has burnt out. It falls towards ${t.name}.`.replace("Its engine has burnt out. It falls", act.fired > 1 ? "Their engines have burnt out. They fall" : "Its engine has burnt out. It falls"), over: "space" }));
      else if (["cruise", "skimmer", "drone"].includes(way) && !self || (self && act.from !== "air" && way !== "rocket")) cuts.push(r.transit("Low flight", W, Math.min(5, act.fired), { text: `Low ${t.sea ? "over the water" : "over the ground"}, on the way to ${t.name}.`, over: t.sea ? "sea" : "land" }));
      if (act.underway) break;
      if (act.stopped > 0) { const seen = Math.min(3, act.stopped + (act.hits + act.missed ? 1 : 0)), down = Math.min(seen, act.stopped); cuts.push(r.meet("Shot down", Array.from({ length: seen }, () => W), act.by ?? { id: "__interceptor", country: "" }, shotList(seen, down, down), { text: `${act.fired === 1 ? "It is" : `${act.stopped} of ${act.fired} ${act.stopped === 1 ? "is" : "are"}`} shot down${act.byName ? ` by ${act.byName}` : act.by ? ` by ${nameOf(act.by.id)}` : ""}.`, place: over, style: act.by && GUNS.test(act.by.id) ? "gun" : act.by && LASERS.test(act.by.id) ? "laser" : "missile" })); }
      if (act.hits + act.missed > 0) cuts.push(r.impact("On target", weapon, t.things, { text: act.hits ? `${some(act.hits, "hit")} on ${t.name}${act.missed ? `, ${act.missed} missed` : ""}${act.lost ? `, ${act.lost} failed on the way` : ""}.${act.sunk ? " It sinks." : ""}` : `${act.missed === 1 ? "It misses" : `All ${act.missed} miss`} ${t.name}.`, hits: act.hits, misses: act.missed, sea: t.sea, sand: sand(t.things[0]!), sinks: !!act.sunk }));
      break;
    }
    case "attack": {
      // The whole fight, from the launch to the last hit. Of the enemy's weapons it shows them coming in, as it is not known who fired them.
      const { volleys, guards, target: t } = act, to = { ...t, name: t.name.split(": ")[0]! }, place = t.sea ? "sea" as const : "land" as const, all = volleys.map((v) => (v.fired === 1 ? aOf(v.weapon) : `${v.fired} × ${nameOf(v.weapon)}`)), names = all.length > 3 ? `${all.slice(0, 2).join(", ")} and ${volleys.slice(2).reduce((n, v) => n + v.fired, 0)} others` : all.join(", ").replace(/, ([^,]*)$/, " and $1");
      if (act.theirs) {
        // Those that come from space and those that fly low, one picture of each.
        const above = volleys.find((v) => high(v.weapon)), below = volleys.find((v) => !high(v.weapon));
        [above, below].filter((v) => !!v).forEach((v, i) => cuts.push(r.transit(i ? "Low as well" : "Coming in", { id: v.weapon, country: v.who.country }, Math.min(5, v.fired), { text: i ? `${v.fired === 1 ? cap(aOf(v.weapon)) : `${v.fired} × ${nameOf(v.weapon)}`} ${v.fired === 1 ? "comes" : "come"} in low.` : `${cap(names)} on the way to ${to.name}.`, over: v === above ? "space" : place })));
      } else volleys.slice(0, 2).forEach((v, i) => {
        const own = filmOf({ kind: "strike", who: v.who, n: v.n, weapon: v.weapon, fired: v.fired, from: v.from, target: to, stopped: 0, by: null, hits: 0, missed: 0, underway: true }, w).cuts;
        cuts.push(...(i ? own.filter((c) => c.name === "Weapons away" || c.name === "Launch") : own));
      });
      const shown = act.theirs ? guards.filter((g, i) => !i || g.down > 0).slice(0, 2) : [];
      shown.forEach((g, i) => {
        const own = filmOf({ kind: "defend", ...g, brief: true }, w).cuts, hit = own[own.length - 1]!;
        if (i) hit.text = `${cap(nameOf(g.who.id))} shoots down ${g.down === g.threats ? (g.down === 1 ? "another one" : `${g.down} more`) : `${g.down} of ${g.threats} others`}.`;
        cuts.push(...(i ? [hit] : own));
      });
      const more = act.stopped - shown.reduce((n, g) => n + g.down, 0), end = cuts[cuts.length - 1];
      if (shown.length && more > 0 && end) end.text += ` Others shoot down ${more === 1 ? "one" : more} more.`;
      if (!act.theirs && act.stopped > 0) {
        const g = guards[0], id = g?.threat.id ?? volleys[0]!.weapon, seen = Math.min(3, act.stopped + (act.hits + act.missed ? 1 : 0)), down = Math.min(seen, act.stopped), by = g?.weapon ?? "__interceptor";
        cuts.push(r.meet("Shot down", Array.from({ length: seen }, () => ({ id, country: volleys[0]!.who.country })), { id: by, country: g?.who.country ?? "" }, shotList(seen, down, down), { text: `${act.fired === 1 ? "It is" : act.stopped === act.fired ? `${act.fired === 2 ? "Both" : `All ${act.fired}`} are` : `${act.stopped} of ${act.fired} ${act.stopped === 1 ? "is" : "are"}`} shot down${g ? `${guards.length > 1 ? ", most" : ""} by ${g.from === "air" ? nameOf(g.who.id) : nameOf(g.weapon)}` : ""}.`.replace(/(1 of \d+ is shot down), most/, "$1"), place: t.sea ? "sea" : undefined, style: GUNS.test(by) ? "gun" : LASERS.test(by) ? "laser" : "missile" }));
      }
      if (act.hits + act.missed > 0) { const v = [...volleys].sort((a, b) => b.hits - a.hits || b.fired - a.fired)[0]!; cuts.push(r.impact("On target", v.weapon, t.things, { text: act.hits ? `${some(act.hits, "hit")} on ${t.name}${act.missed ? `, ${act.missed} missed` : ""}${act.lost ? `, ${act.lost} failed on the way` : ""}.${act.sunk ? (t.things.length > 1 ? " They sink." : " It sinks.") : ""}` : `${act.missed === 1 ? (act.fired === 1 ? "It misses" : "One gets through and misses") : `${act.missed === act.fired ? `All ${act.missed}` : `${act.missed} get through and`} miss`} ${t.name}.`, hits: act.hits, misses: act.missed, sea: t.sea, sand: sand(t.things[0]!), sinks: act.sunk, tiny: v.weapon === "@missile" })); }
      break;
    }
    case "defend": {
      const { who, weapon, threat } = act, gun = GUNS.test(weapon), laser = LASERS.test(weapon), exo = (kindOf(weapon) as { layer?: string } | undefined)?.layer === "exo", W: Who = { id: weapon, country: who.country }, seen = Math.min(3, Math.max(1, act.threats)), down = Math.min(seen, act.down), air = act.from === "air";
      const many = act.mixed ? `${act.threats} of them` : act.threats === 1 ? aOf(threat.id) : `${act.threats} × ${nameOf(threat.id)}`, fired = `${nameOf(who.id)} fires ${act.fired > 1 ? `${act.fired} missiles` : "a missile"} at ${many}.`;
      const says = act.down === 0 ? `${act.fired > 2 ? `All ${act.fired} shots miss` : act.fired > 1 ? "Both shots miss" : "It misses"}. ${act.threats > 1 ? "They fly" : "It flies"} on.` : act.down >= act.threats ? `${act.fired > act.down && act.threats < 4 ? `${act.fired - act.down === 1 ? "One missile misses" : `${act.fired - act.down} missiles miss`}, but ` : ""}${act.threats === 1 ? "it is shot down" : `${act.threats === 2 ? "both" : `all ${act.threats}`} are shot down`}.` : `${act.down} of ${act.threats} ${act.down === 1 ? "is" : "are"} shot down.`;
      if (air) cuts.push(r.release("Missile away", who, "__interceptor", Math.min(2, act.fired), { text: fired }));
      else if (gun || laser) cuts.push(r.stand("Ready", who, { text: `${nameOf(who.id)} waits for ${many}.`, length: 4.5, sweep: true }));
      else cuts.push(r.launch("Launch", who, weapon, act.brief ? Math.min(3, act.fired) : act.fired, { text: fired, sea: act.from === "sea", high: high(act.threat.id) }));
      cuts.push(r.meet(act.down ? "Hit" : "Miss", Array.from({ length: seen }, () => threat), air ? { id: "__interceptor", country: who.country } : W, shotList(seen, Math.min(act.fired, act.brief ? down + 1 : 5), down), { text: cap(says), place: exo && high(threat.id) ? "space" : ["cruise"].includes(wayOf(threat.id)) && !flies(threat.id) ? (act.from === "sea" ? "sea" : "field") : isDrone(threat.id) ? (act.from === "sea" ? "sea" : "field") : undefined, style: gun ? "gun" : laser ? "laser" : "missile", flares: air && !isDrone(threat.id) }));
      break;
    }
    case "shotat": {
      const { who } = act, n = Math.min(3, act.n), down = Math.min(n, act.lost), by = act.by ?? { id: "__interceptor", country: "" };
      cuts.push(r.fly("On the way", who, { text: `${act.n > 1 ? `${act.n} × ` : ""}${nameOf(who.id)} in the air.`, n: act.n, weapon: act.weapon, length: 4 }));
      if (act.by && kindOf(act.by.id)?.kind === "air-defence" && (kindOf(act.by.id) as { platform?: string }).platform === "ground") cuts.push(r.launch("Fired at", act.by, act.by.id, Math.min(3, act.shots), { text: `${act.byName} fires${act.shots > 1 ? ` ${act.shots} missiles` : ""} at it.` }));
      cuts.push(r.meet(act.lost ? "Shot down" : "Got away", Array.from({ length: Math.max(1, act.lost ? n : 1) }, () => who), by, shotList(Math.max(1, act.lost ? n : 1), Math.max(act.shots, down), down), { text: act.lost ? `${act.lost === 1 ? (act.n > 1 ? "One aircraft is" : "It is") : `${act.lost} aircraft are`} shot down by ${act.byName}.` : `It turns hard and throws out flares. ${act.shots > 1 ? "The missiles miss" : "The missile misses"}.`, weapon: act.weapon, flares: !isDrone(who.id) || kindOf(who.id)?.kind === "aircraft", style: GUNS.test(by.id) ? "gun" : LASERS.test(by.id) ? "laser" : "missile" }));
      break;
    }
    case "struck": {
      const { who, weapon, from } = act, way = wayOf(weapon.id, act.sea), n = act.hits + act.missed;
      if (from && from.id !== weapon.id && flies(from.id)) cuts.push(r.release("Fired at", from, weapon.id, Math.min(4, n), { text: `${nameOf(from.id)} ${way === "bomb" ? "drops" : "fires"} ${n > 1 ? `${n} × ${nameOf(weapon.id)}` : aOf(weapon.id)}.` }));
      else if (high(weapon.id)) cuts.push(r.transit("Coming in", weapon, Math.min(5, n), { text: `${n} × ${nameOf(weapon.id)} on the way to ${act.place}.`, over: "space" }));
      else cuts.push(r.transit("Coming in", weapon, Math.min(5, n), { text: `${n} × ${nameOf(weapon.id)} on the way to ${act.place}.`, over: act.sea ? "sea" : "land" }));
      cuts.push(r.impact("Hit", weapon.id, [who], { text: act.hits ? `${some(act.hits, "hit")}${act.missed ? `, ${act.missed} missed` : ""}. ${nameOf(who.id)} is ${act.gone ? (act.sea ? "sunk" : "destroyed") : "damaged"}.` : `${n === 1 ? "It misses" : `All ${n} miss`}.`, hits: act.hits, misses: act.missed, sea: act.sea, sand: sand(who), sinks: act.gone && act.sea, ...(flies(who.id) ? { pose: "ground" as const } : {}) }));
      break;
    }
    case "refuel": {
      const boom = BOOMERS.has(act.tanker.id) && BOOM.has(act.taker.id);
      cuts.push(r.refuel("Fuel in the air", act.tanker, act.taker, { text: `${nameOf(act.tanker.id)} gives fuel to ${act.n > 1 ? `${act.n} × ${nameOf(act.taker.id)}` : aOf(act.taker.id)}, through a ${boom ? "boom" : "hose"}.`, n: act.n, boom }));
      cuts.push(r.fly("On again", act.taker, { text: `${act.n > 1 ? "They fly on with full tanks" : "It flies on with full tanks"}.`, n: act.n, length: 5 }));
      break;
    }
    case "jam": cuts.push(r.jam("Jamming", act.who, { text: `${nameOf(act.who.id)} sends out strong radio waves.${act.radar ? "" : " Radars see them as noise."}` })); if (act.radar) cuts.push(r.stand("Blinded", act.radar, { text: `${nameOf(act.radar.id)} sees them as noise and finds its targets later, or not at all.`, sweep: true })); break;
    case "sweep": {
      const ground = !flies(act.who.id);
      cuts.push(ground ? r.stand("Searching", act.who, { text: `The beam of ${nameOf(act.who.id)} searches the sky.`, sweep: true }) : r.watch("Searching", act.who, { text: act.friend ? `${nameOf(act.who.id)} searches the sky and passes on what it sees to ${nameOf(act.friend.id)}.` : `${nameOf(act.who.id)} searches the sky all around.`, how: "sweep", friend: act.friend }));
      if (act.sees) cuts.push(high(act.sees.id) ? r.transit("Found", act.sees, 3, { text: `It finds ${nameOf(act.sees.id)} missiles far away and says where they will come down.`, over: "space" }) : r.transit("Found", act.sees, 3, { text: `It finds ${nameOf(act.sees.id)}, also when it flies low.`, over: "land" }));
      break;
    }
    case "look": {
      const t = act.target, sea = t ? t.sea : !!act.sea, drone = isDrone(act.who.id), listen = act.how === "listen";
      cuts.push(r.watch("On watch", act.who, { text: `${nameOf(act.who.id)} ${listen ? `listens for radars and radios near ${act.place}` : `looks at ${act.place}`}.`, how: "cone", over: drone ? (sea ? "sea" : "land") : undefined }));
      if (t) cuts.push(listen ? r.stand("Heard", t.things[0]!, { text: `The radar of ${nameOf(t.things[0]!.id)} is on. Now it is known where it stands.`, sweep: true }) : r.picture("What it sees", t.things, { text: `${cap(t.name)}, as ${act.how === "radar" ? "its radar" : "its camera"} sees it.`, sensor: act.how === "radar" ? "Radar picture" : "Camera", sea, sand: sand(t.things[0]!), moving: !sea }));
      break;
    }
    case "space":
      if (act.target) cuts.push(r.orbit("In orbit", act.who, { text: `${nameOf(act.who.id)} passes over ${act.target.name}.` }), r.picture("The picture", act.target.things, { text: `${cap(act.target.name)}, seen from space.`, sensor: "Satellite picture", sea: act.target.sea, sand: sand(act.target.things[0]!) }));
      else cuts.push(r.orbit("Launch seen", act.who, { text: "It sees the heat of a missile launch and sends a warning within a minute or so.", launch: true }));
      break;
    case "torpedo": {
      const { who, weapon, target: t } = act, W: Who = { id: weapon, country: who.country }, deep = t.things.some((x) => isSub(x.id));
      if (act.ship) cuts.push(r.sail("Helicopter away", act.ship, { text: `A helicopter leaves ${nameOf(act.ship.id)}.`, heli: true }));
      if (act.from === "air") cuts.push(r.release("Torpedo away", who, weapon, Math.min(2, act.fired), { text: `${nameOf(who.id)} drops ${act.fired > 1 ? `${act.fired} torpedoes` : "a torpedo"}.`, over: "sea" }));
      else if (who.id !== weapon) cuts.push(r.sail(act.from === "under" ? "Under water" : "On the hunt", who, { text: `${nameOf(who.id)} fires ${act.fired > 1 ? `${act.fired} torpedoes` : "a torpedo"}.`, under: act.from === "under" }));
      cuts.push(r.transit("Running", W, Math.min(4, act.fired), { text: `${nameOf(weapon)} runs towards ${t.name}.`, over: "deep" }));
      cuts.push(r.impact(act.hits ? "Hit" : "Miss", weapon, t.things, { text: act.hits ? `${some(act.hits, "hit")} on ${t.name}.${act.sunk ? " It sinks." : ""}` : `${act.fired > 1 ? "The torpedoes miss" : "The torpedo misses"} ${t.name}.`, hits: act.hits, misses: act.hits ? Math.min(1, act.fired - act.hits) : 1, sea: !deep, deep, sand: false, sinks: act.sunk, ...(deep ? { pose: "under" as const } : {}) }));
      break;
    }
    case "guns": cuts.push(r.guns("Fire", act.who, act.shots, { text: `${nameOf(act.who.id)} fires.` }), r.impact("On target", "@shell", act.target.things, { text: act.hits ? `The shells hit ${act.target.name}.` : `The shells miss ${act.target.name}.`, hits: act.hits, misses: Math.max(0, act.shots - act.hits), sea: act.target.sea, sand: sand(act.target.things[0]!), tiny: true })); break;
    case "fly": cuts.push(r.fly("Now", act.who, { text: act.text, n: act.n, weapon: act.weapon, length: 14, over: act.over })); break;
    case "takeoff": cuts.push(r.takeoff("Take-off", act.who, act.weapon, { text: act.text }), r.fly("In the air", act.who, { text: `${nameOf(act.who.id)} in the air.`, weapon: act.weapon, length: 6 })); break;
    case "drive": cuts.push(r.drive("On the road", act.who, act.n, { text: act.text })); break;
    case "sail": cuts.push(r.sail("At sea", act.who, { text: act.text, under: act.under, mates: act.mates, heli: act.heli })); break;
    case "cruise": cuts.push(r.transit("Now", act.weapon, act.n, { text: act.text, over: act.over, length: 12 })); break;
    case "stand": cuts.push(r.stand("Now", act.who, { text: act.text, sweep: act.sweep, length: 12 })); break;
    case "unload": cuts.push(r.fly("On the way", act.who, { text: `${nameOf(act.who.id)} on the way.`, length: 5 }), r.unload("Unloading", act.who, { text: "Weapons and vehicles come out at the back." })); break;
  }
  return { cuts, loop };
}
