import { seenAreas, type Seen } from "../sim";
import type { Coverage } from "../render";
import { theatreBox } from "./intelView";
import { intelSideOf, type useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

/** Degrees per square of the coverage map, and the hours back it shows. */
const STEP = 0.1;
const HOURS = 8;
const NOW_S = 15 * 60;
const RECENT_S = 2 * 3600;

/** Which class a square is in, by how long ago it was seen: 3 now, 2 in the last two hours, 1 in the last eight. */
const classOf = (ago: number) => (ago <= NOW_S ? 3 : ago <= RECENT_S ? 2 : 1);

/** Paints the areas seen into a grid of squares: 0 not seen, 1 to 3 from longest ago to now. Pure. */
export function coverageGrid(seen: readonly Seen[], box: { s: number; n: number; w: number; e: number }, t: number, step = STEP): Coverage {
  const cols = Math.max(1, Math.round((box.e - box.w) / step)), rows = Math.max(1, Math.round((box.n - box.s) / step));
  const cells = new Uint8Array(cols * rows);
  for (const x of seen) {
    const c = classOf(t - x.s);
    const dLat = x.radiusKm / 111.2;
    const r0 = Math.max(0, Math.floor((x.at.lat - dLat - box.s) / step)), r1 = Math.min(rows - 1, Math.floor((x.at.lat + dLat - box.s) / step));
    for (let r = r0; r <= r1; r++) {
      const lat = box.s + (r + 0.5) * step;
      const y = (lat - x.at.lat) * 111.2;
      const half = Math.sqrt(Math.max(0, x.radiusKm ** 2 - y * y)) / (111.2 * Math.cos((lat * Math.PI) / 180));
      const c0 = Math.max(0, Math.ceil((x.at.lon - half - box.w) / step - 0.5)), c1 = Math.min(cols - 1, Math.floor((x.at.lon + half - box.w) / step - 0.5));
      for (let k = c0; k <= c1; k++) if (cells[r * cols + k]! < c) cells[r * cols + k] = c;
    }
  }
  return { box, cols, rows, cells };
}

/** The coverage map of the side being shown, or null when it is off. */
export function coverageNow(s: State): Coverage | null {
  const box = s.showSeen ? theatreBox(s) : null;
  return box ? coverageGrid(seenAreas(s.world, intelSideOf(s), HOURS), box, s.world.timeS) : null;
}
