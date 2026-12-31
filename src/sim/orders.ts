/**
 * Orders as data. Step 9.
 *
 * Every order the player gives is kept with the game time it was given. Because the engine is
 * deterministic (same seed, same orders, same result), a war can be replayed exactly from its seed
 * and its orders: for the truth replay after the war and for sharing a war as a link.
 */
import { regionOf, type BuildKind } from "../data";
import { orderBuildBase, orderStopBuilding, type LatLon, type Outcome, type Side, type SideOf } from "./deployment";
import {
  orderFlight, orderLaunch, orderRetarget, orderSail, orderShipSail, orderUnitMove, step,
  type FlightOrder, type LaunchOrder, type RetargetOrder, type World,
} from "./missions";
import { requestPhoto } from "./recon";
import { leaveWatch, orderChecks, orderUnwatch, orderWatch, type WatchOrder } from "./isr";
import { orderCap, orderUncap, type CapOrder } from "./cap";
import { orderPatrolStrike, type PatrolStrikeOrder } from "./armed";
import { orderPackage, type Package } from "./strike";
import { orderCargo, type CargoOrder } from "./cargo";
import { orderHaul, orderHaulBack, type HaulOrder } from "./magazines";
import { orderMoveBack } from "./moveback";
import { orderCancel, type CancelOrder } from "./cancel";
import { orderFireMode, orderHide, type FireModeOrder, type HideOrder } from "./cover";
import { orderControl, type ControlOrder } from "./opponent";
import { orderRepair, type RepairOrder } from "./repair";
import { sidesNow } from "./politics";
import { orderSub, type SubOrder } from "./submarines";
import { orderShips, type ShipsOrder } from "./surface";
import { orderCoast, type CoastOrder } from "./coast";
import { orderFront, type FrontOrder } from "./land";
import { orderRaid, orderRaidHome, type RaidHomeOrder, type RaidOrder } from "./boats";
import { orderBegin } from "./prewar";

export type Order =
  /** The war starts now, after a time to get ready (prewar.ts). */
  | { t: number; kind: "begin" }
  | { t: number; kind: "flight"; o: FlightOrder }
  | { t: number; kind: "launch"; o: LaunchOrder }
  | { t: number; kind: "retarget"; o: RetargetOrder }
  | { t: number; kind: "photo"; unit: string; point: LatLon }
  | { t: number; kind: "package"; side: Side; pkg: Package }
  | { t: number; kind: "move"; unit: string; base: string; count?: number; overRoom?: boolean }
  | { t: number; kind: "moveBack"; unit: string }
  | { t: number; kind: "sail"; base: string; to: LatLon }
  | { t: number; kind: "sailShip"; unit: string; to: LatLon }
  /** `base`: the kind of base. An air base in wars from before engine 0.41.0. */
  | { t: number; kind: "build"; country: string; at: LatLon; base?: BuildKind }
  | { t: number; kind: "stopBuild"; base: string }
  | { t: number; kind: "cargo"; o: CargoOrder }
  | { t: number; kind: "haul"; o: HaulOrder }
  | { t: number; kind: "haulBack"; id: string }
  | { t: number; kind: "cancel"; o: CancelOrder }
  | { t: number; kind: "hide"; o: HideOrder }
  | { t: number; kind: "fire"; o: FireModeOrder }
  | { t: number; kind: "control"; o: ControlOrder }
  | { t: number; kind: "repair"; o: RepairOrder }
  | { t: number; kind: "watch"; side: Side; o: WatchOrder }
  | { t: number; kind: "unwatch"; id: string }
  | { t: number; kind: "checks"; side: Side; on: boolean }
  | { t: number; kind: "cap"; side: Side; o: CapOrder }
  | { t: number; kind: "uncap"; id: string }
  /** A patrol in the air attacks a target with the strike weapon it carries (armed.ts). */
  | { t: number; kind: "patrolStrike"; o: PatrolStrikeOrder }
  | { t: number; kind: "raid"; side: Side; o: RaidOrder }
  | { t: number; kind: "raidHome"; side: Side; o: RaidHomeOrder }
  | { t: number; kind: "sub"; o: SubOrder }
  | { t: number; kind: "ships"; o: ShipsOrder }
  | { t: number; kind: "coast"; o: CoastOrder }
  | { t: number; kind: "front"; o: FrontOrder };

/** Carries out one order on a world at its current time. */
export function applyOrder(w: World, o: Order, sidesAtStart: SideOf): Outcome<World> {
  const sideOf = sidesNow(w, sidesAtStart);
  switch (o.kind) {
    case "begin": return orderBegin(w);
    case "flight": return orderFlight(w, o.o, sideOf);
    case "launch": return orderLaunch(w, o.o, sideOf);
    case "retarget": {
      const r = orderRetarget(w, o.o);
      return r.ok ? { ...r, value: leaveWatch(r.value, o.o.mission) } : r;
    }
    case "photo": return requestPhoto(w, o.unit, o.point, sideOf);
    case "package": return orderPackage(w, o.side, o.pkg, sideOf);
    case "move": return orderUnitMove(w, o.unit, o.base, sideOf, o.count, o.overRoom ?? false);
    case "moveBack": return orderMoveBack(w, o.unit, sideOf);
    case "sail": return orderSail(w, o.base, o.to, sideOf);
    case "sailShip": return orderShipSail(w, o.unit, o.to, sideOf);
    case "cargo": return orderCargo(w, o.o, sideOf);
    case "haul": return orderHaul(w, o.o, sideOf);
    case "haulBack": return orderHaulBack(w, o.id);
    case "cancel": return orderCancel(w, o.o);
    case "hide": return orderHide(w, o.o, sideOf);
    case "fire": return orderFireMode(w, o.o);
    case "control": return orderControl(w, o.o, sideOf);
    case "repair": return orderRepair(w, o.o);
    case "watch": return orderWatch(w, o.side, o.o, sideOf);
    case "unwatch": return orderUnwatch(w, o.id);
    case "cap": return orderCap(w, o.side, o.o, sideOf);
    case "uncap": return orderUncap(w, o.id);
    case "patrolStrike": return orderPatrolStrike(w, o.o, sideOf);
    case "checks": return orderChecks(w, o.side, o.on);
    case "raid": return orderRaid(w, o.side, o.o, sideOf);
    case "raidHome": return orderRaidHome(w, o.side, o.o);
    case "sub": return orderSub(w, o.o, sideOf);
    case "ships": return orderShips(w, o.o, sideOf);
    case "coast": return orderCoast(w, o.o, sideOf);
    case "front": return orderFront(w, o.o, sideOf);
    case "build": {
      const r = orderBuildBase({ ...w.deployment, timeS: w.timeS }, o.country, o.at, sideOf, regionOf(w).held, o.base);
      return r.ok ? { ok: true, why: r.why, value: { ...w, deployment: r.value } } : r;
    }
    case "stopBuild": {
      if ((w.damage[o.base] ?? 0) > 0) return { ok: false, reason: `${w.deployment.bases[o.base]?.name ?? "This base"} was hit by the enemy. It can no longer be given up.` };
      const r = orderStopBuilding({ ...w.deployment, timeS: w.timeS }, o.base);
      if (!r.ok) return r;
      // Nobody knows of it any more: another base may get its number later.
      const forget = (side: Side) => { const { [`base:${o.base}`]: _seen, ...contacts } = w.intel[side].contacts; return { ...w.intel[side], contacts }; };
      return { ok: true, why: r.why, value: { ...w, deployment: r.value, intel: { ...w.intel, A: forget("A"), B: forget("B") } } };
    }
  }
}

/**
 * Plays a war again from its start and its orders, up to a time. Calls `each` at every whole game
 * hour (and at the end) with the world then, for the replay's time slider.
 */
export function replay(start: World, orders: readonly Order[], untilS: number, sideOf: SideOf, each?: (w: World) => void): World {
  let w = start;
  const sorted = [...orders].sort((a, b) => a.t - b.t);
  let i = 0;
  const H = 3600;
  for (let h = Math.floor(start.timeS / H) + 1; ; h++) {
    const stop = Math.min(h * H, untilS);
    while (i < sorted.length && sorted[i]!.t <= stop) {
      const o = sorted[i++]!;
      if (o.t > w.timeS) w = step(w, o.t - w.timeS, sideOf);
      const r = applyOrder(w, o, sideOf);
      if (r.ok) w = r.value;
    }
    if (stop > w.timeS) w = step(w, stop - w.timeS, sideOf);
    each?.(w);
    if (stop >= untilS) return w;
  }
}
