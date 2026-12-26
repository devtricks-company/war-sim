import { EQUIPMENT_BY_ID } from "../equipment";
import type { CheckedForces } from "./schema";

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/**
 * What a country's network gives it in the game, in plain sentences for its capability sheet. The rules
 * themselves are in src/sim/network.ts; this only reads the country files.
 */
type Country = Pick<CheckedForces, "id" | "name" | "network" | "units" | "stocks" | "bases">;

/** The name of a network's command post ("USA:caoc"), from the country files. */
export function postName(baseId: string, all: readonly Country[]): string {
  const [iso, id] = baseId.split(":");
  return all.find((x) => x.id === iso)?.bases.find((b) => b.id === id)?.name ?? baseId;
}

export function networkLines(c: Country, all: readonly Country[]): string[] {
  const joins = c.network.joins;
  const members = joins ? all.filter((x) => x.network.joins === joins) : [c];
  const nodes = (kind: (e: NonNullable<ReturnType<typeof EQUIPMENT_BY_ID.get>>) => boolean, counted: boolean) => {
    const out: string[] = [];
    for (const m of members) {
      const by = new Map<string, number>();
      for (const u of m.units) {
        const e = EQUIPMENT_BY_ID.get(u.equipment);
        if (e && kind(e)) by.set(e.name, (by.get(e.name) ?? 0) + u.count.value);
      }
      if (by.size) out.push(`${list([...by].map(([name, n]) => (counted ? `${Math.round(n)} ${name}` : name)))} (${m.name})`);
    }
    return out;
  };
  const planes = nodes((e) => e.kind === "aircraft" && e.role === "awacs", true);
  const radars = nodes((e) => e.kind === "radar" && e.role === "early-warning", true);
  const sats = nodes((e) => e.kind === "satellite", false);
  const lines: string[] = [];
  const others = members.filter((x) => x.id !== c.id).map((x) => x.name);
  lines.push(joins && !others.length
    ? "No other country joins it: the picture is shared only among its own forces."
    : joins
    ? `Shares a live picture with ${list(others)}: what their sensors see reaches its batteries, ships and aircraft at once.`
    : "Fights with its own sensors only: other countries' radar planes, early-warning radars and satellites do not help its air defence or its strikes.");
  lines.push(planes.length
    ? `Radar planes: ${list(planes)}. Where one watches, its air defence fires at low-flying cruise missiles and drones as far as it reaches, and its fighters get there in time.`
    : "No radar planes: its air defence and fighters see low-flying cruise missiles and drones only about 40 km away, hidden by the curve of the Earth.");
  const heat = nodes((e) => e.kind === "warning-satellite", false);
  lines.push((radars.length
    ? `Early-warning radars: ${list(radars)}. Long-range air defence sees ballistic missiles early.`
    : "No early-warning radar: long-range air defence sees ballistic missiles late, with three quarters of its chance.")
    + (heat.length ? ` From space: ${list(heat)}. They see every enemy ballistic missile launch and mark the launchers that fired, roughly.` : ""));
  const redirect: string[] = [];
  if (c.network.aircraftLink) redirect.push("its strike aircraft (over Link 16)");
  for (const s of c.stocks) {
    const e = EQUIPMENT_BY_ID.get(s.equipment);
    if (e?.kind === "missile" && e.inFlightUpdate) redirect.push(`its ${e.name.split(" ")[0]}s (over their satellite link)`);
  }
  lines.push(`${sats.length ? `Satellites: ${list(sats)}. ` : ""}${redirect.length
    ? `When a satellite, drone or spy plane of the network sees a target group that has moved, before the weapons arrive, ${list(redirect)} are sent the new place on the way.`
    : "Its strikes cannot be sent a new place in flight: a group that has moved is missed."}`);
  const post = c.network.post;
  if (post) {
    const name = postName(post.base, all);
    lines.push(post.ifCut === "alone"
      ? `Command post: ${name}. Two hits there cut the network until they are repaired: each battery then fights alone with its own radar, takes on half as many threats at once and gets no early warning, and fighters get no ground control.`
      : `Command post: ${name}. Two hits there cut the sharing between partners until they are repaired: ${c.name} then keeps only what its own sensors see.`);
  }
  return lines;
}
