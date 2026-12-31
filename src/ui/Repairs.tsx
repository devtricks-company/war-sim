import { isControlled } from "../data";
import {
  NETWORK_RULES, REPAIR_RULES, baseState, believedCut, believedState, closedFor, cutUntil, hostProblem, postOf, unitsAt,
  type BaseState, type DBase, type PartState, type World,
} from "../sim";
import { baseSide, formatDuration, visibleSides } from "./deployView";
import { usePanel } from "./panel";
import { intelSideOf, type UiState } from "./store";
import { formatClock } from "./clock";

/** What a damaged part means for the base, in a few words. */
function effectOf(w: World, p: PartState, b: DBase): string {
  if (postOf(w, b.id) && (NETWORK_RULES.postParts as readonly string[]).includes(p.name)) return "carries the network";
  if (p.closedUntilS !== null) {
    const stops = REPAIR_RULES.parts[p.name]?.stops;
    return stops === "aircraft" ? "no take-offs" : stops === "launcher" ? "launchers cannot fire" : "ships cannot reload";
  }
  if (p.role !== "turn") return `${REPAIR_RULES.slowStartH} h longer to get ready`;
  return b.kind === "missile" ? "reloading takes twice as long" : "twice as long between flights";
}

/** One line for a base that is damaged: closed until when, or working slowly. */
export function stateLine(s: BaseState, sure: boolean): string {
  if (s.closedUntilS !== null) return `${sure ? "Closed" : "Probably closed"} until about ${formatClock(s.closedUntilS)}`;
  return `${sure ? "Open" : "Probably open"}, but slower`;
}

/**
 * Working order of a base (step 11): which parts are damaged, what that stops, when they are repaired,
 * and the button to repair this base first. For an enemy base: what your own crews' reports suggest.
 */
export function WorkingOrder({ b, known, side }: { b: DBase; known: boolean; side: "A" | "B" }) {
  const { world, setup, repairFirst } = usePanel();
  const s = known ? baseState(world, b.id) : believedState(world, side, b.id);
  const mine = isControlled(setup, world.deployment.countries[b.country]?.mapId ?? "");
  const look = known ? undefined : world.intel[side].contacts[`base:${b.id}`]?.damage;
  const stuck = known ? leftHost(world, b, side) : null;
  const post = <PostLine b={b} known={known} side={side} />;
  if (!s.parts.length) return <>{post}{stuck ? <p className="status-line warn">{stuck}</p> : null}</>;
  return (
    <div className="repairs">
      {post}
      {stuck && <p className="status-line warn">{stuck}</p>}
      <div className={`status-line ${s.closedUntilS !== null ? (known ? "warn" : "") : ""}`}><b>{stateLine(s, known)}</b></div>
      <ul className="repair-list">
        {s.parts.map((p) => (
          <li key={p.name}>
            <span className="nm">{p.name}<span className="sub">{effectOf(world, p, b)}</span></span>
            <span className="when" title={formatClock(p.doneS)}>{formatDuration(p.doneS - world.timeS)}</span>
          </li>
        ))}
      </ul>
      {known ? (mine && (
        <div className="row">
          {s.first
            ? <><span className="tag">Repaired first: {REPAIR_RULES.firstFactor} times as fast</span><button className="mini" onClick={() => repairFirst(b.country, null)}>Stop</button></>
            : <button onClick={() => repairFirst(b.country, b.id)} title={`Its repairs go ${REPAIR_RULES.firstFactor} times as fast. Each country can repair one base first.`}>Repair this base first</button>}
        </div>
      )) : <p className="hint">{look ? `From the look at ${formatClock(look.s)} by ${look.by}, and your strikes since then.` : "Worked out from your own strikes; no photo of the damage yet."} It counts with usual repair times. The enemy may repair this base first and be faster.</p>}
    </div>
  );
}

/**
 * A command post: the network it runs, and whether it is cut now (src/sim/network.ts). For an enemy
 * post, what your own crews' reports suggest.
 */
function PostLine({ b, known, side }: { b: DBase; known: boolean; side: "A" | "B" }) {
  const { world } = usePanel();
  const post = postOf(world, b.id);
  if (!post) return null;
  const until = known ? cutUntil(world, b.id, world.timeS) : believedCut(world, side, b.id, world.timeS);
  const cut = post.ifCut === "alone" ? "each of its batteries fights alone, with its own radar" : "the partners stop sharing what their sensors see";
  if (until === null) return <p className="status-line">Runs <b>{post.network}</b>. {NETWORK_RULES.cutAboveHits + 1} hits here cut it until they are repaired: {cut}.</p>;
  return <p className="status-line warn"><b>{post.network} {known ? "is cut" : "is probably cut"} until about {formatClock(until)}</b>: {cut}.</p>;
}

/** Your forces at a base whose host country left the war. */
function leftHost(w: World, b: DBase, side: "A" | "B"): string | null {
  const u = unitsAt(w.deployment, b.id).here.find((x) => x.cls !== "air-defence" && x.count > 0);
  return u ? hostProblem(w, u, b, side) : null;
}

/** Whether a base is closed for what stands there, for the map (your own bases for sure, enemy ones as your side believes). */
function closedNow(w: World, baseId: string, known: boolean, side: "A" | "B"): boolean {
  if (known) return closedFor(w, baseId, "aircraft") !== null || closedFor(w, baseId, "launcher") !== null;
  return !!w.damage[baseId] && believedState(w, side, baseId).closedUntilS !== null;
}

/** Every base on the map that is closed now, as far as the player knows. */
export function closedBases(s: Pick<UiState, "world" | "setup" | "intelView">): ReadonlySet<string> {
  const seen = visibleSides(s.setup);
  const side = intelSideOf(s);
  return new Set(Object.keys(s.world.repairs ?? {}).filter((id) => {
    const b = s.world.deployment.bases[id];
    const of = b && baseSide(s.world.deployment, s.setup, b);
    return !!of && closedNow(s.world, id, seen.has(of), side);
  }));
}
