import { EQUIPMENT_BY_ID, airAsw, loadsFor, type Equipment } from "../data";
import { CAP_RULES, CAP_TARGETS, DECOY_RULES, EW_RULES, RECON_RULES, antiShipLoad, beforeWar, busyCount, canScramble, engageText, gearChoices, gearOf, isCap, knownDanger, missionAt, sensorOf, strikeLeft, strikeLoad, strikeLoads, targetFromPoint, watchLimitH, weaponChoices, weaponStock, type Mission } from "../sim";
import { formatDuration } from "./deployView";
import { PilotsLine, SensorChoice, sensorText } from "./HighFlight";
import { LookChoice, seaText } from "./SeaPatrol";
import { GearChoice } from "./PatrolGear";
import { usePanel } from "./panel";
import { intelSideOf, isAttack, sidesOf } from "./store";

/** What a signals or jamming aircraft does over its point, in one or two sentences. */
function sigintText(e: Equipment | undefined, rangeKm: number): string {
  const ew = e?.kind === "aircraft" ? e.electronicWarfare : undefined;
  const ww = e?.kind === "aircraft" ? e.wildWeasel : undefined;
  if (ww) {
    return `Its HTS pod hears air defence radars that are on within ${Math.round(rangeKm)} km. One aircraft alone fixes a radar to about ${ww.soloFixKm.value} km at first, then closer with every new bearing; `
      + `two or more fix it to about ${Math.round(ww.teamFixKm.value * 1000)} m at once over Link 16. Fly at the edge of a battery's reach as bait: when its radar switches on to fire, `
      + `the Wild Weasel fires two HARMs first and the battery goes quiet. Then strike the fix with bombs to destroy it.`;
  }
  if (!ew) return `Hears air defence radars within ${Math.round(rangeKm)} km and fixes them to about ${RECON_RULES.sigintErrorKm} km.`;
  return `Hears air defence radars within ${Math.round(rangeKm)} km and fixes them to about ${ew.fixKm.value} km, and sometimes hears launcher crews' radios. `
    + `Jams radars and radios within ${Math.round(ew.jamKm.value)} km (green ring): enemy air defence there is weaker against your aircraft and missiles. `
    + `Fires its anti-radar missiles at radars that track your aircraft.`;
}

/** The mission being planned: what flies or fires, how many, where, and with which weapon. Launch starts it. */
export function Planner() {
  const { draft, world, editDraft, launchDraft, cancelDraft, setTool, startSquad, setup, intelView } = usePanel();
  if (!draft) return null;
  if (draft.mode === "retarget") return <RetargetPlanner />;
  if (draft.mode === "attack") return <AttackPlanner />;
  const u = world.deployment.units[draft.unit];
  if (!u) return null;
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const base = world.deployment.bases[u.base];
  const free = u.count - busyCount(world, u.id);
  const attack = isAttack(draft);
  // Weapons it can use: against the target picked, or an ordinary target on land until one is.
  const choices = attack && base ? weaponChoices(world, u, draft.strikeTarget ?? targetFromPoint({ lat: base.lat, lon: base.lon })) : [];
  const weapon = draft.weapon ? EQUIPMENT_BY_ID.get(draft.weapon) : undefined;
  const stayH = watchLimitH(u.equipment);
  const plan = draft.plan;
  const ms = plan?.ok ? plan.value.missions : [];
  const main = attack ? ms.find((m) => m.kind === "flight" && m.role) ?? ms.find((m) => m.kind === "missile") : ms[0];
  const tanker = ms.find((m) => m.kind === "tanker");
  const hit = ms.find((m) => m.aim && !m.aim.released);
  const sensor = sensorOf(e);
  // Spy planes, signals planes, flying radars and unarmed drones only do reconnaissance; armed drones can also strike;
  // jamming aircraft jam and listen over a point, or attack a radar with anti-radar missiles.
  // Wild Weasels hunt radars (listen, bait and shoot first), strike, or patrol.
  const ew = e?.kind === "aircraft" ? e.electronicWarfare : undefined;
  const weasel = e?.kind === "aircraft" && !!e.wildWeasel;
  // Sea patrol aircraft with anti-ship missiles search, go on armed patrol, or attack ships that were found.
  const hunter = antiShipLoad(u.equipment);
  const subs = !!airAsw(u.equipment);
  const armed = (!!hunter || subs) && draft.task === "patrol";
  // A fighter patrol chooses its air-to-air missile and what it goes for; any patrol can take a bomb or missile along for later.
  const patrol = draft.mode === "flight" && draft.task === "patrol";
  const fighter = patrol && canScramble(e);
  const carries = patrol && !hunter && !subs ? strikeLoads(u.equipment).map((l) => ({ ...l, stock: weaponStock(world, u, l.weapon) })).filter((l) => l.stock >= l.per) : [];
  const carried = carries.find((l) => l.weapon === draft.carry);
  const tasks = hunter ? (["recon", "patrol", "strike"] as const) : subs ? (["recon", "patrol"] as const) : ew ? (["recon", "strike"] as const) : weasel ? (["recon", "strike", "patrol"] as const) : sensor && (e?.kind === "aircraft" || (e?.kind === "drone" && e.role === "isr")) ? (["recon"] as const) : (["strike", "patrol", "recon"] as const);
  const danger = main && (draft.task === "recon" || armed) ? knownDanger(world, intelSideOf({ setup, intelView }), main, undefined, sidesOf(setup)) : null;
  const what = draft.mode === "launch" ? (weapon?.kind === "drone" ? "Drones" : "Missiles") : e?.kind === "drone" ? "Drones" : "Aircraft";
  const most = draft.mode === "launch" ? Math.min(choices.find((c) => c.id === draft.weapon)?.stock ?? 0, free * (choices.find((c) => c.id === draft.weapon)?.per ?? 1)) : free;

  return (
    <div className="card planner">
      <div className="row-between">
        <div className="big">{draft.mode === "flight" ? (attack ? "New attack" : "New mission") : "Missile launch"}</div>
        <button className="x" onClick={cancelDraft} aria-label="Cancel">×</button>
      </div>
      <div className="muted">{u.name} · {e?.name} · {free} of {u.count} ready{base ? ` · ${base.name}` : ""}</div>
      <PilotsLine unitId={u.id} />

      {draft.mode === "flight" && (
        <div className="seg small" role="radiogroup" aria-label="Task">
          {tasks.filter((t) => t !== "strike" || !beforeWar(world)).map((t) => (
            <button key={t} role="radio" aria-checked={draft.task === t} onClick={() => editDraft({ task: t })}>
              {t === "strike" ? (ew ? "Attack a radar" : hunter ? "Attack ships" : "Strike") : t === "patrol" ? (hunter || subs ? "Armed patrol" : "Patrol") : hunter || subs ? "Search" : ew ? "Jam and listen" : weasel ? "Hunt radars" : "Reconnaissance"}
            </button>
          ))}
        </div>
      )}
      {attack && (choices.length > 0 ? (
        <label className="field stack">Weapon
          <select value={draft.weapon ?? ""} onChange={(ev) => editDraft({ weapon: ev.target.value })} aria-label="Weapon">
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {EQUIPMENT_BY_ID.get(c.id)?.name} · {draft.mode === "flight" ? `${c.per} per aircraft, ${c.stock} at ${base?.name ?? "the base"}` : `${c.stock} left`}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="plan-refused">{hunter ? (weaponStock(world, u, hunter.weapon) < hunter.per ? `No ${EQUIPMENT_BY_ID.get(hunter.weapon)?.name} missiles left at ${base?.name}. Fly some there with cargo aircraft, or choose Search.`
          : `${e?.name} attacks ships only: click enemy ships at sea that you have found, or choose Armed patrol to find them.`)
          : ew ? `${e?.name} carries anti-radar missiles only: click a known enemy air defence radar on the map, or choose Jam and listen.`
          : u.cls === "aircraft" ? `No bombs or missiles for ${e?.name} at ${base?.name}. Fly some there with cargo aircraft, or choose Patrol or Reconnaissance.` : "Nothing left that can hit this target."}</p>
      ))}
      <label className="field">{what}
        <input type="number" min={1} max={Math.max(1, most)} value={draft.count}
          onChange={(ev) => editDraft({ count: Math.max(1, Math.round(Number(ev.target.value) || 1)) })} />
      </label>
      {attack && draft.mode === "flight" && weapon && (
        <p className="hint">{draft.count} × {e?.name} carry {draft.count * (choices.find((c) => c.id === draft.weapon)?.per ?? 0)} × {weapon.name}.{weapon.kind === "missile" && weapon.decoy ? ` Released about ${DECOY_RULES.releaseKm} km short of the target. They fly on and circle over it, looking like fighters on the enemy's radar.` : weapon.kind === "missile" && weapon.rangeKm.value >= 40 ? ` Let go about ${Math.round(weapon.rangeKm.value * 0.8).toLocaleString("en-GB")} km short of the target.` : " Dropped over the target."}</p>
      )}
      {draft.mode === "flight" && draft.task !== "strike" && (
        <label className="field">Hours over the point
          <input type="number" min={0.25} max={stayH} step={0.25} value={draft.loiterH}
            onChange={(ev) => editDraft({ loiterH: Math.max(0.25, Math.min(stayH, Number(ev.target.value) || 1)) })} />
        </label>
      )}
      {fighter && <GearChoice choices={gearChoices(u.equipment)} weapon={draft.airWeapon ?? null} engage={draft.engage ?? CAP_TARGETS}
        onWeapon={(airWeapon) => editDraft({ airWeapon })} onEngage={(engage) => editDraft({ engage })} />}
      {carries.length > 0 && (
        <label className="field stack">Also carries, for a target on the ground or at sea
          <select value={carried?.weapon ?? ""} onChange={(ev) => editDraft({ carry: ev.target.value || null })} aria-label="Strike weapon it also carries">
            <option value="">Nothing</option>
            {carries.map((l) => <option key={l.weapon} value={l.weapon}>{EQUIPMENT_BY_ID.get(l.weapon)?.name} · {l.per} each · {l.stock} in store</option>)}
          </select>
        </label>
      )}
      {carried && <p className="hint">{draft.count} × {e?.name} carry {Math.min(draft.count * carried.per, carried.stock)} × {EQUIPMENT_BY_ID.get(carried.weapon)?.name}. When the patrol is in the air, click it and press Attack a target… to send it against a target you pick.{beforeWar(world) ? " It cannot attack before the war begins." : ""}</p>}
      {draft.mode === "flight" && <SensorChoice equipment={u.equipment} />}
      {draft.mode === "flight" && <LookChoice equipment={u.equipment} task={draft.task} />}
      {draft.mode === "launch" && weapon && (
        <p className="hint">Range {Math.round(weapon.kind === "missile" || weapon.kind === "drone" ? weapon.rangeKm.value : 0).toLocaleString("en-GB")} km{weapon.kind === "missile" ? ` · ${weapon.threat} missile` : " · one-way attack drone"}</p>
      )}

      <div className="row">
        <button onClick={() => setTool("target")}>{draft.target ? "Change target" : "Click the target on the map"}</button>
      </div>
      {attack && draft.strikeTarget && <p className="hint">Target: <b>{draft.strikeTarget.name}</b>{draft.strikeTarget.kind === "point" ? " (a point on the map, not a target you have found)" : ""}</p>}

      {!draft.target && <p className="hint">{attack ? "Click an enemy base, a target you have found, or a point on the map." : "Click a point or an enemy base on the map."} The clock stays paused while you plan.</p>}
      {plan && !plan.ok && !(attack && choices.length === 0) && <p className="plan-refused">Not possible: {plan.reason}</p>}
      {plan?.ok && main && (
        <div className="plan-ok">
          <div><b>{draft.mode === "launch" ? "Fires" : "Takes off"}</b> in {formatDuration(main.leaveS[0]! - world.timeS)}</div>
          {attack && hit
            ? <div><b>Weapons hit</b> in {formatDuration(hit.arriveS[hit.targetIndex]! - world.timeS)}: {hit.aim!.weapons} × {EQUIPMENT_BY_ID.get(hit.aim!.weapon)?.name}</div>
            : <div><b>Reaches the target</b> in {formatDuration(main.arriveS[main.targetIndex]! - world.timeS)}</div>}
          {!main.oneWay && <div><b>Back home</b> in {formatDuration(main.arriveS.at(-1)! - world.timeS)}</div>}
          {main.minFuel !== null && <div><b>Lowest fuel</b> {Math.round(main.minFuel * 100)}%</div>}
          {tanker && <div className="tanker-line">Needs a tanker: {tanker.count} × {EQUIPMENT_BY_ID.get(tanker.equipment)?.name} from {world.deployment.bases[world.deployment.units[tanker.unit]!.base]?.name}</div>}
          {isCap(main) && <div className="recon-line">On patrol it goes by itself for enemy {engageText(main.engage)} that attack near it (aircraft up to {CAP_RULES.chaseKm} km away): the nearest patrol first. {gearOf(main).per} × {gearOf(main).name}{gearOf(main).id ? "" : "s"} each, fired within {gearOf(main).reachKm} km. To keep fighters up day and night, use Air patrols on the left.
            {draft.mode === "flight" && u.count > draft.count && <> <button className="as-link" onClick={() => startSquad(u.id)}>Send the whole squadron to a region…</button></>}</div>}
          {armed && <div className="recon-line">{seaText(main)}</div>}
          {armed && hunter && weaponStock(world, u, hunter.weapon) < hunter.per * draft.count && <p className="plan-warn">{base?.name} has {weaponStock(world, u, hunter.weapon)} {EQUIPMENT_BY_ID.get(hunter.weapon)?.name} missiles left, not a full load.</p>}
          {draft.task === "recon" && draft.mode === "flight" && sensor && (
            <div className="recon-line">
              {sensor.kind === "imaging" ? sensorText(main) ?? seaText(main) ?? `Sees launchers, air defence and what is in bases within ${Math.round(sensor.rangeKm)} km.`
                : sensor.kind === "sigint" ? sigintText(e, sensor.rangeKm)
                : `Sees enemy aircraft, drones and cruise missiles within ${Math.round(sensor.rangeKm)} km.`}
            </div>
          )}
          {danger && (danger.risk > 0.005
            ? <p className="plan-warn">Known air defence on the route ({danger.threats.join(", ")}): chance of losing it about {Math.round(danger.risk * 100)}%.{weasel ? ` Its HARMs are not counted: it fires first at the first ${Math.floor((draft.count * (loadsFor(u.equipment).find((l) => l.weapon === EW_RULES.harm)?.perAircraft.value ?? 0)) / EW_RULES.harmPair)} radars that switch on, which then can't shoot.` : ""}</p>
            : <p className="hint">No known air defence on the route. Air defence you have not found yet can still shoot it down.</p>)}
          <p className="hint">{plan.why}</p>
          {plan.value.warnings.map((w) => <p key={w} className="plan-warn">{w}</p>)}
          <button className="primary launch" onClick={launchDraft}>{attack ? "Launch attack" : "Launch"}</button>
        </div>
      )}
    </div>
  );
}

const STATUS: Record<string, string> = {
  preparing: "getting ready", outbound: "on its way out", holding: "over its point", returning: "on its way home",
};

/** A patrol in the air is sent to hit a target with the bombs or missiles it carries: the target, how many, then Attack. */
function AttackPlanner() {
  const { draft, world, editDraft, launchDraft, cancelDraft, setTool } = usePanel();
  const m: Mission | undefined = draft?.mission ? world.missions[draft.mission] : undefined;
  if (!draft || !m) return null;
  const load = strikeLoad(m), left = strikeLeft(world, m);
  const p = draft.attack;
  const use = Math.min(left, draft.weapons ?? left);
  return (
    <div className="card planner">
      <div className="row-between">
        <div className="big">Attack a target</div>
        <button className="x" onClick={cancelDraft} aria-label="Cancel">×</button>
      </div>
      <div className="muted">{m.name} · {STATUS[missionAt(m, world.timeS).status] ?? "in the air"} · carries {left} × {load?.name}</div>
      <label className="field">Weapons to use
        <input type="number" min={1} max={Math.max(1, left)} value={use}
          onChange={(ev) => editDraft({ weapons: Math.max(1, Math.min(left, Math.round(Number(ev.target.value) || 1))) })} />
      </label>
      <div className="row">
        <button onClick={() => setTool("target")}>{draft.target ? "Change target" : "Click the target on the map"}</button>
      </div>
      {draft.target && draft.strikeTarget && <p className="hint">Target: <b>{draft.strikeTarget.name}</b>{draft.strikeTarget.kind === "point" ? " (a point on the map, not a target you have found)" : ""}</p>}
      {!draft.target && <p className="hint">Click an enemy base, a target you have found, or a point on the map. The clock stays paused while you choose.</p>}
      {p && !p.ok && <p className="plan-refused">Not possible: {p.reason}</p>}
      {p?.ok && (
        <div className="plan-ok">
          <div><b>Lets its weapons go</b> {p.value.fireS <= world.timeS ? "now" : `in ${formatDuration(p.value.fireS - world.timeS)}`}</div>
          <div><b>Weapons hit</b> in {formatDuration(p.value.hitS - world.timeS)}: {p.value.weapons} × {load?.name}</div>
          {p.value.warnings.map((x) => <p key={x} className="plan-warn">{x}</p>)}
          <p className="hint">{p.value.why}</p>
          <p className="hint">The weapons fly on by themselves. Enemy air defence can shoot at them on the way.</p>
          <button className="primary launch" onClick={launchDraft}>Attack</button>
        </div>
      )}
    </div>
  );
}

/** New orders for a flight already out: a new point (and hours over it), then home. */
function RetargetPlanner() {
  const { draft, world, editDraft, launchDraft, cancelDraft, setTool, setup, intelView } = usePanel();
  const m: Mission | undefined = draft?.mission ? world.missions[draft.mission] : undefined;
  if (!draft || !m) return null;
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  const now = missionAt(m, world.timeS);
  const stayH = watchLimitH(m.equipment);
  const plan = draft.plan;
  const next = plan?.ok ? plan.value.missions[0] : undefined;
  const sensor = sensorOf(e);
  // Where it meets its tanker from here on.
  const refuels = next ? next.refuelAt.filter((i) => next.arriveS[i]! > world.timeS) : [];
  const danger = next && m.task !== "strike" ? knownDanger(world, intelSideOf({ setup, intelView }), next, world.timeS, sidesOf(setup)) : null;
  const point = m.task === "patrol" ? "patrol point" : m.task === "recon" ? "watch point" : "target";
  return (
    <div className="card planner">
      <div className="row-between">
        <div className="big">New target</div>
        <button className="x" onClick={cancelDraft} aria-label="Cancel">×</button>
      </div>
      <div className="muted">{m.name} · {STATUS[now.status] ?? now.status}{now.fuel !== null ? ` · fuel ${Math.round(now.fuel * 100)}%` : ""}</div>
      <p className="hint">Now going to: {m.labels[m.targetIndex]} ({m.waypoints[m.targetIndex]!.lat.toFixed(2)}, {m.waypoints[m.targetIndex]!.lon.toFixed(2)}). It turns from where it is and flies home afterwards.</p>
      {m.task !== "strike" && (
        <label className="field">Hours over the new point
          <input type="number" min={0.25} max={stayH} step={0.25} value={draft.loiterH}
            onChange={(ev) => editDraft({ loiterH: Math.max(0.25, Math.min(stayH, Number(ev.target.value) || 1)) })} />
        </label>
      )}
      <LookChoice equipment={m.equipment} task={m.task} />
      <div className="row">
        <button onClick={() => setTool("target")}>{draft.target ? "Change the new point" : "Click the new point on the map"}</button>
      </div>
      {!draft.target && <p className="hint">Click a point, a base or a target you have found. The clock stays paused while you choose.</p>}
      {plan && !plan.ok && <p className="plan-refused">Not possible: {plan.reason}</p>}
      {plan?.ok && next && (
        <div className="plan-ok">
          {plan.value.warnings.map((x) => <p key={x} className="plan-warn">{x}</p>)}
          {refuels.filter((i) => i < next.targetIndex).map((i) => <div key={i} className="tanker-line"><b>Refuels from its tanker</b> in {formatDuration(next.arriveS[i]! - world.timeS)}</div>)}
          <div><b>Reaches the new {point}</b> in {formatDuration(next.arriveS[next.targetIndex]! - world.timeS)}</div>
          {m.task !== "strike" && <div><b>Stays there</b> {formatDuration(next.leaveS[next.targetIndex]! - next.arriveS[next.targetIndex]!)}</div>}
          {refuels.filter((i) => i > next.targetIndex).map((i) => <div key={i} className="tanker-line"><b>Refuels on the way home</b> in {formatDuration(next.arriveS[i]! - world.timeS)}</div>)}
          <div><b>Back home</b> in {formatDuration(next.arriveS.at(-1)! - world.timeS)}</div>
          {next.minFuel !== null && <div><b>Fuel on landing</b> {Math.round(next.fuel!.at(-1)! * 100)}%</div>}
          {m.task === "recon" && sensor && (
            <div className="recon-line">
              {sensor.kind === "imaging" ? sensorText(next) ?? seaText(next) ?? `Sees launchers, air defence and what is in bases within ${Math.round(sensor.rangeKm)} km.`
                : sensor.kind === "sigint" ? sigintText(e, sensor.rangeKm)
                : `Sees enemy aircraft, drones and cruise missiles within ${Math.round(sensor.rangeKm)} km.`}
            </div>
          )}
          {danger && (danger.risk > 0.005
            ? <p className="plan-warn">Known air defence on the new route ({danger.threats.join(", ")}): chance of losing it about {Math.round(danger.risk * 100)}%.</p>
            : <p className="hint">No known air defence on the new route. Air defence you have not found yet can still shoot it down.</p>)}
          {isCap(next) && <p className="hint">It patrols there against enemy aircraft. It does not attack anything on the ground: that is done with 2 Strike.</p>}
          <p className="hint">{plan.why}</p>
          <button className="primary launch" onClick={launchDraft}>Send to the new point</button>
        </div>
      )}
    </div>
  );
}
