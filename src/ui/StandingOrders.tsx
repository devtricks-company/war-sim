import { forceOnMap, isControlled } from "../data";
import { COVER_RULES, coastMissile, coverAt, fireModeOf, seaState, type DUnit, type World } from "../sim";
import { formatDuration } from "./deployView";
import { usePanel } from "./panel";

/** Whether a unit is one that can hide between launches: launchers on land. */
export function canHide(w: World, u: DUnit): boolean {
  return u.cls === "launcher" && u.count > 0 && !w.deployment.bases[u.base]?.atSea;
}

/** Where a launcher unit stands with its order to hide, in a few words. */
export function coverText(w: World, id: string): string {
  const c = w.cover?.[id];
  const ready = c ? c.sinceS + COVER_RULES.readyH * 3600 - w.timeS : 0;
  if (!c?.on) return c && ready > 0 ? `coming out, ready in ${formatDuration(ready)}` : "in the open, ready to fire";
  return coverAt(w, w.timeS).get(id)?.covered ? "hidden, fires 1 h after the order" : "out to fire, then hides again";
}

/**
 * Standing orders: what your launchers and air defence do all the time, until you change it. For the
 * countries given (one, or all of yours).
 */
export function StandingOrders({ mapIds }: { mapIds: readonly string[] }) {
  const s = usePanel();
  const w = s.world;
  const isos = mapIds.filter((id) => isControlled(s.setup, id)).flatMap((id) => { const f = forceOnMap(w, id); return f ? [f.id] : []; });
  if (!isos.length) return null;
  const units = Object.values(w.deployment.units).filter((u) => isos.includes(u.country) && canHide(w, u));
  const hidden = units.filter((u) => w.cover?.[u.id]?.on);
  const saving = isos.filter((iso) => fireModeOf(w, iso) === "save");
  const defends = Object.values(w.deployment.units).some((u) => isos.includes(u.country) && u.cls === "air-defence" && u.count > 0);
  const coast = units.filter((u) => coastMissile(u));
  const quiet = coast.filter((u) => seaState(w).coastHold[u.id]);
  if (!units.length && !defends) return null;
  const some = (n: number, all: number) => (n > 0 && n < all ? ` (now ${n} of ${all})` : "");
  return (
    <div className="standing">
      {units.length > 0 && (
        <>
          <div className="standing-name">Launchers{some(hidden.length, units.length)}</div>
          <div className="seg" role="radiogroup" aria-label="Launchers">
            <button role="radio" aria-checked={hidden.length === 0} onClick={() => s.hideLaunchers(hidden.map((u) => u.id), false)} disabled={hidden.length === 0 && units.length > 0}
              title="They stand in the open, ready to fire at once. Easier for the enemy to find.">Ready to fire</button>
            <button role="radio" aria-checked={hidden.length === units.length} onClick={() => s.hideLaunchers(units.filter((u) => !w.cover?.[u.id]?.on).map((u) => u.id), true)} disabled={hidden.length === units.length}
              title={`They hide in tunnels and under nets between launches, and move after they fire. About half as easy to find, but they need ${COVER_RULES.readyH} hour to come out before they fire.`}>Hide</button>
          </div>
        </>
      )}
      {coast.length > 0 && (
        <>
          <div className="standing-name">Coastal missiles{some(quiet.length, coast.length)}</div>
          <div className="seg" role="radiogroup" aria-label="Coastal missiles">
            <button role="radio" aria-checked={quiet.length === 0} onClick={() => s.orderBatteries(quiet.map((u) => u.id), "fire")} disabled={quiet.length === 0}
              title="They fire by themselves at enemy warships that your side is tracking within reach.">Fire at warships</button>
            <button role="radio" aria-checked={quiet.length === coast.length} onClick={() => s.orderBatteries(coast.filter((u) => !quiet.includes(u)).map((u) => u.id), "hold")} disabled={quiet.length === coast.length}
              title="They keep their missiles until you fire them yourself from 2 Strike.">Hold fire</button>
          </div>
        </>
      )}
      {defends && (
        <>
          <div className="standing-name">Interceptors{some(saving.length, isos.length)}</div>
          <div className="seg" role="radiogroup" aria-label="Interceptors">
            <button role="radio" aria-checked={saving.length === 0} onClick={() => s.setFireMode(isos, "all")} disabled={saving.length === 0} title="Air defence fires at everything in reach.">Fire at everything</button>
            <button role="radio" aria-checked={saving.length === isos.length} onClick={() => s.setFireMode(isos, "save")} disabled={saving.length === isos.length}
              title={`Long-range systems leave drones and rockets to fighters and short-range systems, and the last ${Math.round(COVER_RULES.keepShare * 100)}% are kept for the most important bases.`}>Save them</button>
          </div>
        </>
      )}
    </div>
  );
}
