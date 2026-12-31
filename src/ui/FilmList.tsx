import { useEffect, useRef } from "react";
import { usePick } from "./panel";

/** One line of the list beside a film. */
export function FilmItem({ title, sub, fresh, on, pick }: { title: string; sub: string | null; fresh: boolean; on: boolean; pick: () => void }) {
  return (
    <button className={fresh ? "film-item fresh" : "film-item"} aria-pressed={on} onClick={pick}>
      {sub && <small>{sub}</small>}{title}
    </button>
  );
}

/** Whether engagements that just happened are shown by themselves. One switch for all 3D views. */
export function AutoSwitch() {
  const on = usePick((s) => s.auto3d), set = usePick((s) => s.setAuto3d);
  return (
    <label className="film-auto" title="The war's clock waits while an engagement is shown.">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>Show engagements by themselves as they happen</span>
    </label>
  );
}

/** The war ended while a 3D view was open: its end screen is under this view, which goes when the last fight was shown. */
export function useWarEnd(busy: boolean, close: () => void): void {
  const ended = usePick((s) => s.war?.phase === "ended"), before = useRef(ended);
  useEffect(() => { if (ended && !before.current && !busy) close(); }, [ended, busy, close]);
}
