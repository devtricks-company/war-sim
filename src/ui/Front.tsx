import { useMemo, useState } from "react";
import { isControlled } from "../data";
import { LAND_RULES, NOT_YET, beforeWar, groundFactor, landState, outlook, paceOf, type DBase, type Outlook, type Side } from "../sim";
import { ago } from "./intelView";
import { kmText, sectorText } from "./frontView";
import { usePanel, usePick } from "./panel";
import { intelSideOf, sidesOf } from "./store";

/**
 * The war on land (step 14): the front in the panel on the left, and the orders of an army group on its base card.
 * Everything shown comes from one side's own troops and what they see of the enemy opposite.
 */

const n0 = (x: number) => Math.round(x).toLocaleString("en-GB");
const times = (x: number) => `${Math.round(x * 10) / 10} times`;
const short = (name: string) => name.replace(/ \(.*\)$/, "");

/** The front as the player's side sees it, sector by sector. */
function useOutlook(): { side: Side; list: Outlook[] } {
  const { world, setup, intelView } = usePanel();
  const side = intelSideOf({ setup, intelView });
  const list = useMemo(() => outlook(world, side, sidesOf(setup)), [world, side, setup]);
  return { side, list };
}

const useOver = () => usePick((s) => s.war?.phase === "ended" || s.war?.phase === "replay");

const UNCOUNTED = "Your troops count the enemy opposite in the first hour of the war.";

/** What both attacks would do in a sector, or that nobody has counted the enemy there yet. */
const bothText = (l: Outlook) => (l.seenS === null ? UNCOUNTED : `${pushText(l, l.attack, true)} ${pushText(l, l.threat, false)}`);

/** What an attack with this strength would do in a sector, in one sentence. */
function pushText(l: Outlook, ratio: number, mine: boolean): string {
  const km = paceOf(l.sector.s, ratio);
  const who = mine ? `Your attack is ${times(ratio)} as strong as their defence` : `Their attack is ${times(ratio)} as strong as your defence`;
  return `${who}: ${km <= 0 ? "it would not move the line" : `about ${km < 1 ? "1" : Math.round(km)} km a day`}.`;
}

/** The front on land in the panel on the left: every sector, how it goes, and Attack or Hold for the groups you command. */
export function FrontCard() {
  const { world, setup, orderArmy, selectBase, flyToPoint } = usePanel();
  const { side, list } = useOutlook();
  const over = useOver();
  if (!list.length) return null;
  const lost = Object.entries(landState(world).lost).reduce((n, [id, x]) => n + (sidesOf(setup)(world.deployment.units[id]?.mapId ?? "") === side ? x : 0), 0);
  return (
    <>
      <h2>The front on land</h2>
      <div className="card front-card">
        <ul>
          {list.map((l) => {
            const yours = isControlled(setup, world.deployment.countries[l.mine.country]?.mapId ?? "") && !over;
            const moved = Math.abs(l.km) >= 0.1;
            return (
              <li key={l.sector.s.id}>
                <button className="front-row" onClick={() => { selectBase(l.mine.id); flyToPoint(l.mine.lat, l.mine.lon, 0.06); }} title={bothText(l)}>
                  <span className="row-between"><b>{l.sector.s.name}</b>{moved && <span className={l.km > 0 ? "good" : "bad"}>{l.km > 0 ? "+" : "−"}{kmText(l.km)}</span>}</span>
                  <span className="sub">{sectorText(world, l, side)}</span>
                </button>
                {yours && <button className={`mini${l.attacking ? "" : " go"}`} onClick={() => orderArmy({ base: l.mine.id, act: l.attacking ? "hold" : "attack" })} disabled={!l.attacking && beforeWar(world)} title={beforeWar(world) ? NOT_YET : l.attacking ? "Stops the attack and holds the ground" : l.seenS === null ? UNCOUNTED : pushText(l, l.attack, true)}>{l.attacking ? "Hold" : "Attack"}</button>}
              </li>
            );
          })}
        </ul>
        {lost > 0 && <p className="hint">Your side has lost {n0(lost)} tanks, vehicles, guns and teams in the fighting on the ground.</p>}
      </div>
    </>
  );
}

/** On an army group of your side: both armies side by side, what an attack would do, and the order to attack or hold. */
export function ArmyOrders({ b, yours }: { b: DBase; yours: boolean }) {
  const { world, orderArmy } = usePanel();
  const { side, list } = useOutlook();
  const [why, setWhy] = useState(false);
  const over = useOver();
  if (b.kind !== "front") return null;
  const l = list.find((x) => x.mine.id === b.id);
  if (!l) return <p className="hint">The army opposite this group is not in the war.</p>;
  const now = landState(world).last[l.sector.s.id];
  const ground = groundFactor(l.sector.s, l.km);
  const known = l.seenS !== null;
  const both = !!now && now.attacks[0] && now.attacks[1];
  const shape = (x: number) => (x < 1 ? <span className="warn-text"> ({Math.round(x * 100)}%)</span> : null);
  return (
    <>
      <h3 className="sub-h">At the front: {l.sector.s.name}</h3>
      <p className="status-line">{sectorText(world, l, side)}.{Math.abs(l.km) >= 0.1 ? <> <b>{l.km > 0 ? "Your side has gained" : "Your side has lost"} {kmText(l.km)}.</b></> : null}</p>
      <table className="room front-table">
        <thead><tr><th /><th>Yours</th><th>Theirs</th></tr></thead>
        <tbody>
          <tr><td>Tanks, vehicles, guns and teams</td><td className="n">{n0(l.own.vehicles)}</td><td className="n">{known ? n0(l.enemy.vehicles) : "?"}</td></tr>
          <tr><td>Strength in attack</td><td className="n">{n0(l.own.attack * l.ownShape)}{shape(l.ownShape)}</td><td className="n">{known ? n0(l.enemy.attack * l.enemyShape) : "?"}{shape(l.enemyShape)}</td></tr>
          <tr><td title={l.sector.s.why}>Strength in defence, with the ground (× {Math.round(ground * 10) / 10})</td><td className="n">{n0(l.own.defence * l.ownShape * ground)}{shape(l.ownShape)}</td><td className="n">{known ? n0(l.enemy.defence * l.enemyShape * ground) : "?"}{shape(l.enemyShape)}</td></tr>
        </tbody>
      </table>
      <p className="hint">{!known ? UNCOUNTED : both ? "Both sides attack, so nobody fights from trenches and the stronger one pushes. If your group held its ground: " + pushText(l, l.threat, false) : bothText(l)}</p>
      {yours && !over && (
        <div className="seg" role="radiogroup" aria-label="Orders for this army group">
          <button role="radio" aria-checked={!l.attacking} onClick={() => { if (l.attacking) orderArmy({ base: b.id, act: "hold" }); }} title="It stays in its positions and defends them">Hold</button>
          <button role="radio" aria-checked={l.attacking} onClick={() => { if (!l.attacking) orderArmy({ base: b.id, act: "attack" }); }} disabled={beforeWar(world)} title={beforeWar(world) ? NOT_YET : "It tries to push the line forward. The attacker loses more than the defender unless it is clearly stronger."}>Attack</button>
        </div>
      )}
      {(l.ownShape < 1 || l.enemyShape < 1) && <p className="hint">{[l.ownShape < 1 ? "Your group fights with less strength" : "", l.enemyShape < 1 ? `${l.ownShape < 1 ? "and the enemy" : "The enemy fights with less strength"}` : ""].filter(Boolean).join(" ")}: supply dumps or command posts were hit from the air and are being replaced.</p>}
      <button className="text-btn" onClick={() => setWhy(!why)} aria-expanded={why}>{why ? "Close" : "Why?"}</button>
      {why && (
        <ul className="why-list">
          {now ? now.why.map((x) => <li key={x}>{x}</li>) : <li>Nobody attacks here now. {l.sector.s.why}</li>}
          {now && <li>Lost in the last hour: {now.lost[l.sector.sides[0] === side ? 0 : 1]} of yours.</li>}
          <li>Strikes on an army group destroy vehicles, and hits on its supply dumps or command posts take away {Math.round((1 - LAND_RULES.noSupply) * 100)}% or {Math.round((1 - LAND_RULES.noCommand) * 100)}% of its strength until they are replaced.</li>
          <li>{l.seenS === null ? UNCOUNTED : `Your troops last counted the enemy opposite ${ago(world, l.seenS)}.`} All strengths are game values.</li>
        </ul>
      )}
    </>
  );
}

/** On an enemy army group: which of your groups stands opposite, and how the sector goes. */
export function ArmyOpposite({ b }: { b: DBase }) {
  const { world, selectBase } = usePanel();
  const { side, list } = useOutlook();
  const l = b.kind === "front" ? list.find((x) => x.theirs.id === b.id) : undefined;
  if (!l) return null;
  return (
    <>
      <h3 className="sub-h">At the front: {l.sector.s.name}</h3>
      <p className="status-line">{sectorText(world, l, side)}. {bothText(l)}</p>
      <div className="row"><button onClick={() => selectBase(l.mine.id)} title={short(l.mine.name)}>Show your group opposite</button></div>
    </>
  );
}
