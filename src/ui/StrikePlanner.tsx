import { useMemo } from "react";
import { EQUIPMENT_BY_ID, loadsFor } from "../data";
import {
  aimPointsFor, candidates, clockText, stillThere, weaponsForTarget,
  type Element, type StrikeRole, type StrikeTarget,
} from "../sim";
import { formatDuration } from "./deployView";
import { canUseOf, intelSideOf, sidesOf, useUi } from "./store";

const ROLE: Record<StrikeRole, string> = { strike: "Strike", escort: "Escort", sead: "Suppress", standoff: "Ship missiles" };
const ROLE_HELP: Record<StrikeRole, string> = {
  strike: "Strike aircraft with their weapons",
  escort: "Fighters that protect the strike aircraft from enemy fighters",
  sead: "Aircraft with anti-radar missiles against known air defence",
  standoff: "Missiles fired from ships, from far away",
};

/** The strike planner: targets, the suggested package, one time on target, warnings, launch. */
export function StrikePlanner() {
  const s = useUi();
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
      standoff: candidates(s.world, side, sides, canUse, t, "standoff"),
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
        {st.pkg.targets.length > 0 && <button onClick={s.resuggest} title="Throw away your changes and suggest again">Suggest again</button>}
      </div>

      {st.pkg.targets.map((t, ti) => {
        const els = st.pkg.elements.filter((e) => e.target === ti);
        const opt = options[ti];
        const usedUnits = new Set(st.pkg.elements.map((e) => e.unit));
        const addable = (opt?.strike ?? []).filter((c) => !usedUnits.has(c.unit.id));
        return (
          <div key={t.id} className="pkg-target">
            <div className="asset-title">{ti + 1}. {t.name}</div>
            {els.length === 0 && <p className="plan-refused">No flights for this target. Add one below.</p>}
            <table className="pkg">
              <tbody>
                {els.map((el) => {
                  const u = s.world.deployment.units[el.unit];
                  const base = u ? s.world.deployment.bases[u.base] : undefined;
                  const swap = el.role === "strike" ? opt?.strike : el.role === "escort" ? opt?.escort : el.role === "standoff" ? opt?.standoff : undefined;
                  const weapons = u ? weaponsForTarget(s.world, u, el.role === "sead" ? "radar-only" : t.baseKind === "nuclear" ? "bunker" : t.cls === "air-defence" ? "radar" : "land", false) : [];
                  const per = el.role === "standoff" ? 1 : loadsFor(u?.equipment ?? "").find((l) => l.weapon === el.weapon)?.perAircraft.value ?? 0;
                  const m = mission(el);
                  return (
                    <tr key={el.id}>
                      <td><span className={`role r-${el.role}`} title={ROLE_HELP[el.role]}>{ROLE[el.role]}</span></td>
                      <td className="grow">
                        {swap && swap.length > 1 ? (
                          <select value={el.unit} aria-label="Unit"
                            onChange={(ev) => { const c = swap.find((x) => x.unit.id === ev.target.value); if (c) s.editElement(el.id, { unit: c.unit.id, weapon: c.weapon, count: Math.min(el.count, c.unit.count) }); }}>
                            {swap.map((c) => <option key={c.unit.id} value={c.unit.id}>{c.unit.name} · {s.world.deployment.bases[c.unit.base]?.name}</option>)}
                          </select>
                        ) : <span>{u?.name}</span>}
                        <span className="sub">{base?.name}{el.site ? ` · against ${el.site.name}` : ""}{m ? ` · takes off ${clockText(m.leaveS[0]!)}` : ""}</span>
                      </td>
                      <td>
                        <span className="stepper">
                          <button className="mini" onClick={() => s.editElement(el.id, { count: Math.max(1, el.count - 1) })} aria-label="Fewer">−</button>
                          <b>{el.count}</b>
                          <button className="mini" onClick={() => s.editElement(el.id, { count: el.count + 1 })} aria-label="More">+</button>
                        </span>
                      </td>
                      <td>
                        {el.weapon && weapons.length > 1 && el.role !== "standoff" ? (
                          <select value={el.weapon} aria-label="Weapon" onChange={(ev) => s.editElement(el.id, { weapon: ev.target.value })}>
                            {weapons.map((x) => <option key={x.id} value={x.id}>{x.per} × {EQUIPMENT_BY_ID.get(x.id)?.name}</option>)}
                          </select>
                        ) : el.weapon ? <span className="muted">{per > 1 ? `${per} × ` : ""}{EQUIPMENT_BY_ID.get(el.weapon)?.name}</span> : <span className="muted">guns and air-to-air</span>}
                      </td>
                      <td><button className="mini" onClick={() => s.removeElement(el.id)} aria-label="Remove flight">×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="row">
              {addable.length > 0 && (
                <select value="" aria-label="Add a strike flight" onChange={(ev) => {
                  const c = addable.find((x) => x.unit.id === ev.target.value);
                  if (c) s.addElement(ti, "strike", c.unit, c.weapon, Math.min(4, c.unit.count));
                }}>
                  <option value="">+ Add a strike flight…</option>
                  {addable.slice(0, 25).map((c) => (
                    <option key={c.unit.id} value={c.unit.id}>
                      {c.unit.name} · {s.world.deployment.bases[c.unit.base]?.name} · {EQUIPMENT_BY_ID.get(c.weapon ?? "")?.name} · there in {formatDuration(c.arrive - s.world.timeS)}
                    </option>
                  ))}
                </select>
              )}
              {!els.some((e) => e.role === "escort") && (opt?.escort.length ?? 0) > 0 && (
                <button className="mini" onClick={() => { const c = opt!.escort[0]!; s.addElement(ti, "escort", c.unit, null, Math.min(2, c.unit.count)); }}>+ Escort</button>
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
              <b>{clockText(plan.tot)}</b>{plan.tot === plan.earliest ? " (earliest)" : ""} · in {formatDuration(plan.tot - s.world.timeS)}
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
