import { usePanel } from "./panel";
import { useState } from "react";
import { sideOf } from "../data";
import { occupiedBases, roomUsed, type DBase } from "../sim";
import { visibleSides } from "./deployView";
import { theatreBox } from "./intelView";


const AREAS = ["In the war area", "Elsewhere in the world"] as const;

/**
 * Every base a country in the war has, near the war and around the world, for your own side.
 * Clicking one flies the map there and opens it, so its units can be moved (to the war or anywhere else).
 */
export function CountryBases({ mapId }: { mapId: string }) {
  const s = usePanel();
  const { deployment: d, setup, selectedBaseId, selectBase, flyToPoint } = s;
  const [open, setOpen] = useState(false);
  const side = sideOf(setup, mapId);
  if (!side || !visibleSides(setup).has(side)) return null;
  const owner = Object.entries(d.countries).find(([, c]) => c.mapId === mapId)?.[0];
  if (!owner) return null;
  const box = theatreBox(s);
  const inArea = (b: { lat: number; lon: number }) =>
    !box || (b.lat >= box.s && b.lat <= box.n && b.lon >= box.w && b.lon <= box.e);
  const occupied = occupiedBases(d);
  // A group at sea whose last ship has left is gone.
  const mine = Object.values(d.bases).filter((b) => b.country === owner && (!b.atSea || occupied.has(b.id)));
  if (mine.length === 0) return null;
  const groups: Record<(typeof AREAS)[number], DBase[]> = { "In the war area": [], "Elsewhere in the world": [] };
  for (const b of mine) groups[inArea(b) ? AREAS[0] : AREAS[1]].push(b);
  const far = groups[AREAS[1]].length;
  const go = (b: DBase) => { selectBase(b.id); flyToPoint(b.lat, b.lon, 0.5); };

  return (
    <div className="country-bases">
      <button className="link-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "▾" : "▸"} All {mine.length} bases{far ? ` (${far} outside the war area)` : ""}
      </button>
      {open && (
        <>
          {far > 0 && <button onClick={() => flyToPoint(30, 20, 3.2)}>Zoom out to the globe</button>}
          {AREAS.map((a) => groups[a].length > 0 && (
            <div key={a}>
              <h3 className="sub-h">{a}</h3>
              <ul className="base-list">
                {groups[a].map((b) => {
                  const u = roomUsed(d, b.id);
                  const n = u.aircraft + u.ships + u.airDefence + u.launchers;
                  return (
                    <li key={b.id}>
                      <button className={b.id === selectedBaseId ? "on" : ""} onClick={() => go(b)} title="Fly there and open the base">
                        <span className="nm">{b.name}</span>
                        <span className="cnt">{n > 0 ? n : ""}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <p className="hint">Open a base, then press Move next to a unit and click a base in the war area. Aircraft fly there in hours; ships take days.</p>
        </>
      )}
    </div>
  );
}
