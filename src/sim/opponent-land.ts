/**
 * How the computer fights on land (step 14). It gives the same orders as a player and knows no more than its side.
 *
 * A country whose playbook has `ground` tells its army groups to attack where it believes the attack is strong
 * enough, in the best sectors first, once the war has begun for it, and to hold where that is no longer so.
 * Troops behind the front go where an enemy attack would come close to breaking through, else to where its side
 * attacks or could attack best. Without `ground` its groups hold their ground.
 */
import type { Playbook } from "../data";
import { planMove, type Side, type SideOf } from "./deployment";
import { orderUnitMove, type World } from "./missions";
import { landState, orderFront, outlook, strengthOf, troopsAt, type Outlook } from "./land";
import { struckBetween } from "./opponent-waves";
import { beforeWar } from "./prewar";

export const GROUND_ORDERS_RULES = {
  /** It stops an attack that has become this much weaker than what it starts one with. */
  stopBelow: 0.25,
  /** Reserves go only where they arrive within this time, hours. */
  reachH: 36,
  /** A sector counts as in danger when the enemy's attack would be at least this many times as strong as the defence. */
  danger: 0.7,
} as const;

const H = 3600;

export function groundOrders(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const book = p.ground;
  if (!book) return w0;
  let w: World = { ...w0, timeS: t };
  const front = outlook(w, side, sideOf);
  if (!front.length) return w0;
  const mine = front.filter((x) => x.mine.country === iso);

  // 1. Attack or hold, sector by sector.
  const may = !beforeWar(w) && book.most > 0 && (p.posture === "attack" || struckBetween(w, side, -1, t - book.answerH * H));
  const good = mine.filter((x) => x.seenS !== null && x.attack >= book.from - (x.attacking ? GROUND_ORDERS_RULES.stopBelow : 0))
    .sort((a, b) => b.attack - a.attack || a.mine.id.localeCompare(b.mine.id)).slice(0, may ? book.most : 0);
  for (const x of mine) {
    const want = good.includes(x);
    if (want === !!landState(w).attack[x.mine.id]) continue;
    const r = orderFront(w, { base: x.mine.id, act: want ? "attack" : "hold" }, sideOf);
    if (r.ok) w = r.value;
  }

  // 2. One unit of the reserve at a time, to where it is needed most.
  const need = [...front].sort((a, b) => b.threat - a.threat || a.mine.id.localeCompare(b.mine.id));
  const reserve = Object.values(w.deployment.units).filter((u) => u.country === iso && u.cls === "ground" && !u.move && u.count > 0 && ["army", "artillery"].includes(w.deployment.bases[u.base]?.kind ?? "")).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (reserve) {
    const own = (x: Outlook) => x.mine.country === iso, danger = need.filter((x) => x.threat >= GROUND_ORDERS_RULES.danger);
    const best = book.most > 0 ? [...mine].sort((a, b) => b.attack - a.attack || a.mine.id.localeCompare(b.mine.id)).slice(0, 1) : [];
    // First where an enemy attack would come close to breaking through, at home before abroad; then where the side attacks or could.
    for (const x of [...danger.filter(own), ...danger.filter((y) => !own(y)), ...good, ...front.filter((y) => y.attacking), ...best, ...need.filter(own)]) {
      const plan = planMove({ ...w.deployment, timeS: t }, reserve.id, x.mine.id, sideOf);
      if (!plan.ok || plan.value.arriveS - t > GROUND_ORDERS_RULES.reachH * H) continue;
      const r = orderUnitMove(w, reserve.id, x.mine.id, sideOf);
      if (r.ok) w = r.value;
      break;
    }
  }
  return { ...w, timeS: w0.timeS };
}

/** How much more a side wants to strike an enemy army group: one that attacks now, or that its own attack is up against. */
export function frontValue(w: World, side: Side, baseId: string, sideOf: SideOf): { value: number; why: string } {
  const x = outlook(w, side, sideOf).find((y) => y.theirs.id === baseId);
  if (!x || strengthOf(troopsAt(w.deployment, x.mine.id)).vehicles < 1) return { value: 0, why: "" };
  const last = landState(w).last[x.sector.s.id];
  const theyAttack = !!last?.attacks[x.theirs.id === x.sector.groups[0].id ? 0 : 1];
  // With its supplies or command posts out already, more weapons there add little.
  const again = x.enemyShape < 1 ? 0.5 : 1;
  return theyAttack ? { value: 1.5 * again, why: "it attacks at the front" } : x.attacking ? { value: 1.3 * again, why: "it stands against our attack" } : { value: 0.4 * again, why: "" };
}
