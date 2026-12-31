import { useEffect, useMemo, useRef, useState } from "react";
import { AutoSwitch, FilmItem, useWarEnd } from "./FilmList";
import { ModelFilm, type Scene } from "./ModelFilm";
import { elsewhere } from "./modelView";
import { usePanel, usePick } from "./panel";
import { intelSideOf, useUi } from "./store";
import { useScenes, type Mode, type Past } from "./useScenes";
import { goingOn, warEngagements, type Fight } from "./warEngagements";
import { formatClock } from "./clock";

/**
 * The war in 3D, in place of the map: opened with "3D" beside Map and Satellite. While the war plays, every engagement
 * the player's side knows of is shown as it happens, from the launch to the last hit, and the clock of the war waits
 * for it. In between it shows what goes on: attacks on their way, own flights, the front, ships at sea.
 */
export function WarView3D() {
  const open = usePick((s) => s.war3d && !s.view3d);
  return open ? <Stage /> : null;
}
const pastOf = (f: Fight): Past => ({ key: f.id, kind: "war", title: f.title, result: f.result, act: f.act, s: f.s, weight: f.weight });

function Stage() {
  const s = usePanel(), { world, setup, intelView, war: campaign, close3dWar: close, playing } = s, box = useRef<HTMLDivElement>(null);
  const war = useMemo(() => warEngagements(s).map(pastOf), [world, setup, intelView, campaign]);
  const now = useMemo(() => goingOn(s).map((d): Scene => ({ key: d.id, kind: "now", title: d.text, result: null, act: d.act })), [world, setup, intelView, campaign]);
  const live = usePick((u) => u.auto3d && u.war?.phase !== "replay"), covered = usePick((u) => u.resultsOpen);
  const acts = useScenes({ item: ["war", intelSideOf(s), campaign?.startS, world.seed, world.region].join("|"), now, war, away: [], demos: [] }, (u) => warEngagements(u).map(pastOf), { live, covered });
  const { scene } = acts, [listed, setListed] = useState(false); // on a small screen the list opens over the picture
  useWarEnd(acts.busy, close);

  // An order that needs the map, or another window, takes its place.
  useEffect(() => {
    const at = elsewhere(useUi.getState());
    return useUi.subscribe((u) => { if (u.war3d && elsewhere(u) !== at) u.close3dWar(); });
  }, []);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const u = useUi.getState();
      if (e.key !== "Escape" || u.view3d || u.resultsOpen || u.roomConfirm) return;
      e.stopImmediatePropagation(); u.close3dWar();
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); if (before instanceof HTMLElement && document.contains(before)) before.focus(); };
  }, []);

  const item = (x: Scene, mode: Mode, sub: string | null) => <FilmItem key={x.key} title={x.title} sub={sub} fresh={acts.fresh.has(x.key)} on={scene?.kind === mode && acts.on.id === x.key} pick={() => { acts.pick(mode, x.key); setListed(false); }} />;
  return (
    <div className="view3d model3d war3d" role="dialog" aria-label="The war in 3D" tabIndex={-1} ref={box}>
      <div className="model3d-main">
        <ModelFilm scene={scene} onEnd={acts.ended} onAgain={acts.again} skip={acts.live ? { left: acts.left, go: acts.skip } : null} onTouch={acts.touch} />
        {!scene && <div className="view3d-wait">Nothing is going on yet. Press ▶ Play: every engagement is shown here as it happens.</div>}
        {scene && (
          <div className="view3d-head">
            <div className="view3d-what">
              <b className={`film-${scene.kind}`}>{scene.title}</b>
              <span>{scene.kind === "now" ? (playing ? "Now. The next engagement is shown as soon as it happens." : "Now. Press ▶ Play to let the war go on.") : `${formatClock(acts.when)}${acts.live ? ` · just happened${playing ? "" : ", the clock waits"}` : ""}`}</span>
            </div>
          </div>
        )}
        <span className="view3d-credit">Drawn for this game from published sizes and photos</span>
      </div>
      <button className="view3d-close" onClick={close} title="Back to the map (Esc)">← Back to the map</button>
      <button className="film-open" aria-expanded={listed} onClick={() => setListed(!listed)}>Engagements {listed ? "▴" : "▾"}</button>
      <nav className={listed ? "film-list open" : "film-list"} aria-label="What to see">
        <AutoSwitch />
        {now.length > 0 && <><h3>Now</h3>{now.map((x) => item(x, "now", null))}</>}
        <h3>Engagements</h3>
        {war.map((x) => item(x, "war", formatClock(x.s)))}
        {war.length === 0 && <p>None yet. They are shown as they happen, and stay in this list to watch again.</p>}
      </nav>
    </div>
  );
}
