/**
 * How the computer keeps its forces going. Step 11.
 *
 * Each country it plays, every time it thinks:
 * - names the damaged base it needs most as the one to repair first;
 * - moves its aircraft away from a country that left the war;
 * - and, if it has transport aircraft, now and then flies interceptors to an ally of the same side
 *   that is running out while it still has plenty itself.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { startStock } from "./cover";
import { cargoBaseProblem, alliesWith, isInterceptor, isTransport, orderCargo, perAircraft } from "./cargo";
import { distanceM } from "./detmath";
import type { DUnit, Side, SideOf } from "./deployment";
import { busyCount, orderUnitMove, type World } from "./missions";
import { mindOf, remember } from "./opponent";
import { addNote } from "./recon";
import { baseState, orderRepair } from "./repair";
import { hostProblem } from "./politics";

export const UPKEEP_RULES = {
  /** It changes the base it repairs first only for one worth this many times more. */
  switchAbove: 1.5,
  /** Hours between two interceptor flights to allies. */
  giftEveryH: 12,
  /** An ally gets interceptors when it has less than this share of its starting stock left, and the giver more than the second share. */
  needBelow: 0.4,
  giveAbove: 0.5,
  /** It gives at most this share of what it has at a time. */
  giveShare: 0.15,
} as const;

const H = 3600;

/** How much a country needs a damaged base back: what stands there and cannot work, more while it is closed. */
function repairNeed(w: World, baseId: string, units: readonly DUnit[]): number {
  const s = baseState(w, baseId);
  if (!s.parts.length) return 0;
  const here = units.filter((u) => u.base === baseId && !u.move).reduce((n, u) => n + u.count, 0);
  return (1 + here) * (s.closedUntilS !== null ? 4 : 1);
}

function repairs(w: World, iso: string): World {
  if (!w.repairs) return w;
  const units = Object.values(w.deployment.units);
  const now = w.repairFirst?.[iso] ?? null;
  let best: string | null = null, need = 0;
  for (const id of Object.keys(w.repairs).sort()) {
    if (w.deployment.bases[id]?.country !== iso) continue;
    const n = repairNeed(w, id, units);
    if (n > need) { best = id; need = n; }
  }
  if (!best || best === now || (now && need <= UPKEEP_RULES.switchAbove * repairNeed(w, now, units))) return w;
  const r = orderRepair(w, { country: iso, base: best });
  return r.ok ? r.value : w;
}

/** Aircraft that may not fly from where they are, because the host country left, move to the nearest base that takes them. */
function leaveHost(w: World, iso: string, side: Side, sideOf: SideOf): World {
  if (!w.left) return w;
  for (const u of Object.values(w.deployment.units)) {
    if (u.country !== iso || u.cls !== "aircraft" || u.move || u.count < 1) continue;
    const at = w.deployment.bases[u.base];
    const free = u.count - busyCount(w, u.id);
    if (!at || free < 1 || !hostProblem(w, u, at, side)) continue;
    const near = Object.values(w.deployment.bases).filter((b) => b.kind === "air" && !b.atSea && b.id !== at.id && b.hostMapId !== at.hostMapId)
      .sort((a, b) => distanceM(a, at) - distanceM(b, at) || a.id.localeCompare(b.id)).slice(0, 12);
    for (const b of near) {
      if (hostProblem(w, u, b, side)) continue;
      const r = orderUnitMove(w, u.id, b.id, sideOf, free);
      if (r.ok) return addNote(r.value, side, w.timeS, `${free} × ${EQUIPMENT_BY_ID.get(u.equipment)?.name} leave ${at.name} for ${b.name}.`);
    }
  }
  return w;
}

/** Sends interceptors to the ally that needs them most, if there is one. */
function gifts(w: World, iso: string, side: Side, sideOf: SideOf, t: number): World {
  if (t - (mindOf(w, iso).giftS ?? -Infinity) < UPKEEP_RULES.giftEveryH * H) return w;
  const planes = Object.values(w.deployment.units).filter((u) => u.country === iso && !u.move && isTransport(u) && u.count - busyCount(w, u.id) > 0).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!planes) return w;
  const wants: { taker: string; weapon: string; share: number }[] = [];
  for (const [weapon, left] of Object.entries(w.stocks[iso] ?? {})) {
    if (!isInterceptor(weapon) || left <= startStock(w, iso, weapon) * UPKEEP_RULES.giveAbove) continue;
    for (const taker of alliesWith(w, iso, weapon, sideOf)) {
      const start = startStock(w, taker, weapon);
      const share = start > 0 ? (w.stocks[taker]?.[weapon] ?? 0) / start : 0;
      if (share < UPKEEP_RULES.needBelow) wants.push({ taker, weapon, share });
    }
  }
  wants.sort((a, b) => a.share - b.share || a.taker.localeCompare(b.taker) || a.weapon.localeCompare(b.weapon));
  for (const x of wants) {
    const to = Object.values(w.deployment.bases).filter((b) => b.country === x.taker && cargoBaseProblem(w, planes, b, sideOf) === null).sort((a, b) => a.id.localeCompare(b.id))[0];
    if (!to) continue;
    const amount = Math.min(perAircraft(planes, x.weapon), Math.floor((w.stocks[iso]![x.weapon] ?? 0) * UPKEEP_RULES.giveShare));
    const r = amount > 0 ? orderCargo(w, { unit: planes.id, count: 1, from: planes.base, to: to.id, weapon: x.weapon, amount }, sideOf) : null;
    if (!r?.ok) continue;
    const said = addNote(r.value, side, t, `${w.deployment.countries[iso]!.name} sends ${amount} ${EQUIPMENT_BY_ID.get(x.weapon)?.name} interceptors to ${w.deployment.countries[x.taker]!.name}, which is running out.`);
    return remember(said, iso, { giftS: t });
  }
  return w;
}

/** Repairs, aircraft in the wrong country, and help for allies. */
export function upkeepTick(w: World, iso: string, side: Side, sideOf: SideOf, t: number): World {
  return gifts(leaveHost(repairs(w, iso), iso, side, sideOf), iso, side, sideOf, t);
}
