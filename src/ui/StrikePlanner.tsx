import { useMemo } from "react";
import { EQUIPMENT_BY_ID, loadsFor } from "../data";
import {
  STRIKE_RULES, aimPointsFor, attackOptions, candidates, isDecoy, stillThere, weaponChoices, weaponsForTarget,
  type AttackKind, type AttackOption, type DUnit, type Element, type StrikeRole, type StrikeTarget,
} from "../sim";
import { formatDuration } from "./deployView";
import { usePanel } from "./panel";
import { canUseOf, intelSideOf, sidesOf, useUi } from "./store";
import { formatClock } from "./clock";

const ROLE: Record<StrikeRole, string> = {
  strike: "Strike", escort: "Escort", sead: "Suppress", standoff: "Missiles", decoy: "Decoys", jam: "Jamming", hunt: "Wild Weasels",
};
const ROLE_HELP: Record<StrikeRole, string> = {
  strike: "Strike aircraft with their weapons",
  escort: "Fighters that protect the strike aircraft from enemy fighters",
  sead: "Aircraft with anti-radar missiles against known air defence",
  standoff: "Missiles or attack drones fired from ships or launchers, from far away",
  decoy: "Aircraft that release decoys just ahead of the attack. Enemy radars take the decoys for fighters and fire at them",
  jam: "Jamming aircraft that wait outside the air defence's reach, jam its radars, and fire anti-radar missiles at radars that switch on",
  hunt: "Wild Weasels that wait near the target, find radars by their signals, and fire anti-radar missiles first at any that switch on",
};
/** What an element without a weapon of its own carries. */
const KIT: Partial<Record<StrikeRole, string>> = {
  escort: "Guns and air-to-air missiles", jam: "Jamming pods and 2 HARMs each", hunt: "HTS pod and 2 HARMs each",
};
const GROUP: Record<AttackKind, string> = { aircraft: "Aircraft with bombs or missiles", ship: "Ships with missiles", launcher: "Missile launchers", drone: "Attack drones" };

/** Name of an element's job: ship missiles, missiles from launchers and drones are told apart. */
function roleName(el: Element, u: DUnit | undefined): string {
  if (el.role !== "standoff") return ROLE[el.role];
  if (u?.cls === "ship") return "Ship missiles";
  return EQUIPMENT_BY_ID.get(el.weapon ?? "")?.kind === "drone" ? "Drones" : "Missiles";
}

/** How many to add at first: a flight of up to four aircraft, or a salvo of up to eight missiles. */
function firstCount(o: AttackOption): number {
  return o.kind === "aircraft" ? Math.max(1, Math.min(STRIKE_RULES.maxPerFlight, o.free, Math.floor(o.stock / o.per)))
    // Whole launchers: six rockets from one HIMARS rather than eight from two.
    : Math.max(1, Math.min(STRIKE_RULES.maxShipSalvo - (o.kind === "launcher" && o.per <= STRIKE_RULES.maxShipSalvo ? STRIKE_RULES.maxShipSalvo % o.per : 0), o.free * o.per, o.stock));
}

/** The strike planner: targets, the suggested package, one time on target, warnings, launch. */
export function StrikePlanner() {
  const s = usePanel();
  const st = s.strike;
  const side = intelSideOf(s);
  const sides = sidesOf(s.setup);
  const canUse = canUseOf(s.setup);
  // Options for "swap unit" and "add flight": worked out once per change of targets or world.
  const options = useMemo(() => {
    if (!st) return [];
    return st.pkg.targets.map((t) => ({
      strike: candidates(s.world, side, sides, canUse, t, "strike"),
      escort: candidates(s.world, side, sides, canUse, t, "escort"),
      decoy: candidates(s.world, side, sides, canUse, t, "decoy"),
      jam: candidates(s.world, side, sides, canUse, t, "jam"),
      hunt: candidates(s.world, side, sides, canUse, t, "hunt"),
      // Everything that can attack this target, with each of its weapons: the "Add to the attack" list.
      attack: attackOptions(s.world, side, sides, canUse, t),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st?.pkg.targets, s.world, s.setup]);
  if (!st) return null;
  const plan = st.plan?.ok ? st.plan.value : null;
  const mission = (el: Element) => (plan ? plan.missions.find((m) => m.id === plan.elements.find((x) => x.id === el.id)?.mission) : undefined);

  return (
    <div className="card planner strike-planner">
      <div className="row-between">
        <div className="big">Strike package</div>
        <button className="x" onClick={s.cancelStrike} aria-label="Cancel">×</button>
      </div>
      <div className="muted">Pick targets; the game suggests aircraft, weapons, escorts and tankers. Change what you like, then launch. The clock is paused.</div>

      <h3 className="sub-h">Targets</h3>
      {st.pkg.targets.length === 0 && <p className="hint">Click enemy bases or targets you have found on the map, or a point. Targets in several regions are fine.</p>}
      <ul className="units">
        {st.pkg.targets.map((t, i) => (
          <li key={t.id}>
            <span className="cnt">{i + 1}</span>
            <span className="nm">{t.name}<span className="sub">{targetLine(t, s.world, side)}</span></span>
            <span className="acts"><button className="mini" onClick={() => s.removeStrikeTarget(i)} aria-label="Remove target">×</button></span>
          </li>
        ))}
      </ul>
      <div className="row">
        <button onClick={() => s.setTool("strike")} aria-pressed={s.tool === "strike"}>{s.tool === "strike" ? "Picking targets…" : "Pick more targets"}</button>
        {st.pkg.targets.length > 0 && <button onClick={() => s.resuggest("usual")} aria-pressed={st.style !== "joint"} title="Throw away your changes and suggest the usual package again">Suggest again</button>}
        {st.pkg.targets.length > 0 && <button onClick={() => s.resuggest("joint")} aria-pressed={st.style === "joint"} title="Decoys first, Growlers jamming, Wild Weasels waiting for radars, stealth aircraft bombing">Joint attack</button>}
      </div>
      {st.style === "joint" && st.pkg.targets.length > 0 && (
        <p className="hint joint-how">
          Joint attack: decoys reach the target just before the attack. The enemy's radars take them for fighters, switch on and fire at them.
          Growlers jam the radars from outside their reach. Wild Weasels fire anti-radar missiles at radars that switch on. Then the stealth aircraft bomb.
        </p>
      )}

      {st.pkg.targets.map((t, ti) => {
        const els = st.pkg.elements.filter((e) => e.target === ti);
        const opt = options[ti];
        const groups = (["aircraft", "ship", "launcher", "drone"] as const)
          .map((k) => ({ k, list: (opt?.attack ?? []).filter((o) => o.kind === k) }))
          .filter((g) => g.list.length > 0);
        const planned = els.reduce((n, el) => n + (plan?.elements.find((x) => x.id === el.id)?.weapons ?? 0), 0);
        return (
          <div key={t.id} className="pkg-target">
            <div className="asset-title">{ti + 1}. {t.name}<span className="sub"> · {planned} of about {aimPointsFor(t)} weapons it needs</span></div>
            {els.length === 0 && <p className="plan-refused">No flights for this target. Add one below.</p>}
            <table className="pkg">
              <tbody>
                {els.map((el) => {
                  const u = s.world.deployment.units[el.unit];
                  const base = u ? s.world.deployment.bases[u.base] : undefined;
                  // Other units that could do the same job: aircraft for aircraft, ships for ships, launchers for launchers.
                  const sameKind = (o: AttackOption) => (u?.cls === "ship" ? o.kind === "ship" : o.kind === "launcher" || o.kind === "drone");
                  const swap = el.role === "strike" || el.role === "escort" || el.role === "decoy" || el.role === "jam" || el.role === "hunt" ? opt?.[el.role]
                    : el.role === "standoff" ? uniqueUnits((opt?.attack ?? []).filter(sameKind)) : undefined;
                  const weapons = !u ? [] : el.role === "sead" ? weaponsForTarget(s.world, u, "radar-only", false).map((x) => ({ ...x, stock: 0 }))
                    : weaponChoices(s.world, u, t).filter((x) => isDecoy(x.id) === (el.role === "decoy"));
                  const per = el.role === "standoff" ? 1 : loadsFor(u?.equipment ?? "").find((l) => l.weapon === el.weapon)?.perAircraft.value ?? 0;
                  const m = mission(el);
                  return (
                    <tr key={el.id}>
                      <td className="grow">
                        <span className={`role r-${el.role}`} title={ROLE_HELP[el.role]}>{roleName(el, u)}</span>
                        {swap && swap.length > 1 ? (
                          <select value={el.unit} aria-label="Unit"
                            onChange={(ev) => { const c = swap.find((x) => x.unit.id === ev.target.value); if (c) s.editElement(el.id, { unit: c.unit.id, weapon: c.weapon, count: el.role === "standoff" ? el.count : Math.min(el.count, c.unit.count) }); }}>
                            {swap.map((c) => <option key={c.unit.id} value={c.unit.id}>{c.unit.name} · {s.world.deployment.bases[c.unit.base]?.name}</option>)}
                          </select>
                        ) : <span>{u?.name}</span>}
                        {el.weapon && weapons.length > 1 ? (
                          <select className="wpn" value={el.weapon} aria-label="Weapon" onChange={(ev) => s.editElement(el.id, { weapon: ev.target.value })}>
                            {weapons.map((x) => <option key={x.id} value={x.id}>{el.role === "standoff" ? "" : `${x.per} × `}{EQUIPMENT_BY_ID.get(x.id)?.name}{el.role === "standoff" ? "" : " each"}{x.stock ? ` (${x.stock} left)` : ""}</option>)}
                          </select>
                        ) : el.weapon ? <span className="sub wpn-text">{per > 1 ? `${per} × ` : ""}{EQUIPMENT_BY_ID.get(el.weapon)?.name}{per > 1 ? " each" : ""}</span> : <span className="sub wpn-text">{KIT[el.role] ?? ""}</span>}
                        <span className="sub">{base?.name}{el.site ? ` · against ${el.site.name}` : ""}{m ? ` · takes off ${formatClock(m.leaveS[0]!)}` : ""}</span>
                      </td>
                      <td>
                        <span className="stepper">
                          <button className="mini" onClick={() => s.editElement(el.id, { count: Math.max(1, el.count - 1) })} aria-label="Fewer">−</button>
                          <b>{el.count}</b>
                          <button className="mini" onClick={() => s.editElement(el.id, { count: el.count + 1 })} aria-label="More">+</button>
                        </span>
                      </td>
                      <td><button className="mini" onClick={() => s.removeElement(el.id)} aria-label="Remove flight">×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="row">
              {groups.length > 0 && (
                <select className="add-attack" value="" aria-label="Add to the attack" onChange={(ev) => {
                  const o = opt?.attack.find((x) => `${x.unit.id}|${x.weapon}` === ev.target.value);
                  if (o) s.addElement(ti, o.role, o.unit, o.weapon, firstCount(o));
                }}>
                  <option value="">+ Add to the attack: choose aircraft, ships, missiles or drones…</option>
                  {groups.map((g) => (
                    <optgroup key={g.k} label={GROUP[g.k]}>
                      {g.list.slice(0, 60).map((o) => (
                        <option key={`${o.unit.id}|${o.weapon}`} value={`${o.unit.id}|${o.weapon}`}>{optionText(o, s.world)}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              )}
              {!els.some((e) => e.role === "escort") && (opt?.escort.length ?? 0) > 0 && (
                <button className="mini" onClick={() => { const c = opt!.escort[0]!; s.addElement(ti, "escort", c.unit, null, Math.min(2, c.unit.count)); }}>+ Escort</button>
              )}
              {!els.some((e) => e.role === "jam") && (opt?.jam.length ?? 0) > 0 && (
                <button className="mini" title={ROLE_HELP.jam} onClick={() => { const c = opt!.jam[0]!; s.addElement(ti, "jam", c.unit, null, Math.min(2, c.unit.count)); }}>+ Jamming</button>
              )}
              {!els.some((e) => e.role === "hunt") && (opt?.hunt.length ?? 0) > 0 && (
                <button className="mini" title={ROLE_HELP.hunt} onClick={() => { const c = opt!.hunt[0]!; s.addElement(ti, "hunt", c.unit, null, Math.min(2, c.unit.count)); }}>+ Wild Weasels</button>
              )}
            </div>
          </div>
        );
      })}

      {st.pkg.targets.length > 0 && (
        <>
          <h3 className="sub-h">Time on target</h3>
          {plan ? (
            <div className="tot">
              <b>{formatClock(plan.tot)}</b>{plan.tot === plan.earliest ? " (earliest)" : ""} · in {formatDuration(plan.tot - s.world.timeS)}
              <span className="row">
                <button className="mini" onClick={() => s.setTot(null)} disabled={st.pkg.tot === null}>Earliest</button>
                <button className="mini" onClick={() => s.setTot(plan.tot + 15 * 60)}>+15 min</button>
                <button className="mini" onClick={() => s.setTot(plan.tot + 3600)}>+1 h</button>
                <button className="mini" onClick={() => s.setTot(Math.max(plan.earliest, plan.tot - 15 * 60))} disabled={plan.tot <= plan.earliest}>−15 min</button>
              </span>
            </div>
          ) : null}
          {st.plan && !st.plan.ok && <p className="plan-refused">Not possible: {st.plan.reason}</p>}
          {plan && (
            <div className="plan-ok">
              <div>{plan.why}</div>
              {plan.warnings.map((w) => <p key={w} className="plan-warn">{w}</p>)}
              <button className="primary launch" onClick={s.launchStrike}>Launch operation</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function targetLine(t: StrikeTarget, world: ReturnType<typeof useUi.getState>["world"], side: "A" | "B"): string {
  const need = aimPointsFor(t);
  const what = t.kind === "base" ? "Base" : t.kind === "group" ? (t.cls === "air-defence" ? "Air defence" : "Launcher group") : "Point";
  const c = world.intel[side].contacts[t.id];
  const age = c ? ` · seen ${formatDuration(world.timeS - c.seenS)} ago${t.kind === "group" ? `, ${Math.round(stillThere(c, world.timeS) * 100)}% still there` : ""}` : "";
  return `${what} · needs about ${need} weapons${age}`;
}

/** One line of the "Add to the attack" list: what, from where, with what, how many ready and when it gets there. */
function optionText(o: AttackOption, world: ReturnType<typeof useUi.getState>["world"]): string {
  const where = world.deployment.bases[o.unit.base]?.name ?? "";
  const wpn = EQUIPMENT_BY_ID.get(o.weapon)?.name ?? o.weapon;
  const when = `there in ${formatDuration(o.arrive - world.timeS)}`;
  if (o.kind === "aircraft") {
    const e = EQUIPMENT_BY_ID.get(o.unit.equipment)?.name ?? o.unit.name;
    return `${e} · ${where} · ${o.per} × ${wpn} each · ${o.free} ready · ${when}`;
  }
  return `${o.unit.name} · ${where} · ${wpn} · ${o.stock} left · ${when}`;
}

/** The first option of each unit, keeping the order (for the swap menu). */
function uniqueUnits(list: AttackOption[]): { unit: DUnit; weapon: string | null }[] {
  const seen = new Set<string>();
  const out: { unit: DUnit; weapon: string | null }[] = [];
  for (const o of list) if (!seen.has(o.unit.id)) { seen.add(o.unit.id); out.push({ unit: o.unit, weapon: o.weapon }); }
  return out;
}
