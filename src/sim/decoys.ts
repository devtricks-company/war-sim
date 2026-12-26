/**
 * Decoys and the joint attack. Jay asked on 24 Dec 2026 for joint attacks with Growlers, F-35s and
 * MALD decoys, the way the US flies them against strong air defence:
 *
 * 1. Decoys first. F-16s (or a B-52) release ADM-160 MALD-J decoys short of the target. The decoys fly
 *    on like fighters and look like fighters on radar. They reach the target just ahead of the attack
 *    and circle over it until their fuel runs out.
 * 2. The air defence takes them for aircraft (defence.ts, defend): its radars switch on and it fires at
 *    them. Every shot and every engagement used on a decoy is not free for the real weapons arriving
 *    in the same few minutes. While decoys fly within its reach, a battery also has less chance against
 *    the real aircraft (recon.ts, shots).
 * 3. Radars that switch on to track the decoys are what the Wild Weasels and Growlers wait for: they
 *    fire HARMs at them (weasel.ts, ew.ts), and the battery goes quiet.
 * 4. Growlers jam from outside the batteries' reach. F-35s, hard to see, bomb the target.
 *
 * The package is built by suggestPackage with style "joint" (strike.ts). The computer opponent keeps
 * its usual packages.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { distanceM, intermediate } from "./detmath";
import type { LatLon, Side } from "./deployment";
import { missionAt, type Mission, type World } from "./missions";

export const DECOY_RULES = {
  /**
   * Decoys are released this far short of the target, km: the carrying aircraft stays outside the
   * reach of most air defence around it, and the decoys keep most of their fuel to circle over it.
   * Game value (the MALD-J flies up to 900 km).
   */
  releaseKm: 250,
  /** They reach the target this many seconds before the time on target, so air defence fires at them first. */
  aheadS: 30,
  /**
   * While decoys fly within a battery's reach, its chance against your aircraft is multiplied by this:
   * it tracks and fires at the decoys too, and cannot tell which tracks are real. Game estimate.
   */
  vsAircraft: 0.5,
} as const;

/** Joint attack: where the jamming aircraft and Wild Weasels wait, and when. Game values. */
export const JOINT_RULES = {
  /** Growlers hold this share of their jamming range away from the target: they still cover it, from as far out as they can. */
  jamShare: 0.85,
  /** Wild Weasels hold this share of HARM range away from the target, so a radar that switches on near it is in reach. */
  huntShare: 0.7,
  /** Growlers and Wild Weasels are in place this many minutes before the time on target... */
  leadMin: 15,
  /** ...and stay this many minutes after it. */
  stayMin: 30,
  /** Decoys per known air defence site that covers the target; at least one site's worth, at most maxDecoys. */
  decoysPerSite: 8,
  maxDecoys: 16,
  /** Aircraft in a jamming or Wild Weasel flight. */
  pair: 2,
} as const;

const KM = 1000;

/** The decoy part of a catalogue item, if it is a decoy. */
export function decoySpec(id: string | null | undefined) {
  if (!id) return undefined;
  const e = EQUIPMENT_BY_ID.get(id);
  return e?.kind === "missile" ? e.decoy : undefined;
}

export const isDecoy = (id: string | null | undefined): boolean => !!decoySpec(id);

/** Where an aircraft releases decoys: releaseKm short of the target, on the way from its base (over the base if that is nearer). */
export function decoyRelease(from: LatLon, target: LatLon): LatLon {
  const D = distanceM(from, target);
  const f = Math.min(0.95, (DECOY_RULES.releaseKm * KM) / Math.max(1, D));
  return intermediate(target, from, f);
}

/** Seconds a decoy flies from its release point to the target. */
export function decoyFlightS(weapon: string, from: LatLon, target: LatLon): number {
  const e = EQUIPMENT_BY_ID.get(weapon);
  const speed = e?.kind === "missile" ? e.speedKmh.value / 3.6 : 300;
  return Math.round(distanceM(from, target) / speed);
}

/** When decoys released at relS run out of fuel: their endurance after release, and never before they reach the target. */
export function decoyEndS(weapon: string, relS: number, flightS: number): number {
  const d = decoySpec(weapon);
  return relS + Math.max(flightS, Math.round((d?.enduranceMin.value ?? 0) * 60));
}

/** A side's decoys in the air at t (released, not all shot down, fuel left), and where they are. */
export function decoysUp(w: World, side: Side, t: number): { mission: Mission; pos: LatLon }[] {
  const out: { mission: Mission; pos: LatLon }[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "missile" || !isDecoy(m.equipment) || m.cancelled) continue;
    const last = m.arriveS[m.arriveS.length - 1]!;
    const end = m.lost ? Math.min(m.lost.s, last) : last;
    if (t < m.leaveS[0]! || t >= end) continue;
    out.push({ mission: m, pos: missionAt(m, t).position });
  }
  return out.sort((a, b) => Number(a.mission.id.slice(1)) - Number(b.mission.id.slice(1)));
}

/** The first of these decoy salvos within km of a point, or null. */
export function decoyNear(up: readonly { mission: Mission; pos: LatLon }[], p: LatLon, km: number): Mission | null {
  return up.find((d) => distanceM(d.pos, p) <= km * KM)?.mission ?? null;
}
