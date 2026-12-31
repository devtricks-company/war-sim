import { useEffect, useRef, useState } from "react";
import { sound } from "../audio/sound";
import type { Act } from "../render/model3d/film/act";
import type { filmOf } from "../render/model3d/film/films";
import type { FilmPlayer } from "../render/model3d/film/player";
import { fight } from "./soundCues";
import { useUi } from "./store";

/** One film to play. Another `key` plays it again. */
export interface Scene {
  key: string;
  /** What it does right now (goes on and on), what the war decided, or an example that has nothing to do with the war. */
  kind: "now" | "war" | "demo";
  title: string;
  /** What came of it, shown at the end. */
  result: string | null;
  act: Act;
}
interface Hud { t: number; length: number; rate: number; text: string; sensor: string | null; over: boolean }
const STILL: Hud = { t: 0, length: 0, rate: 1, text: "", sensor: null, over: false };

/**
 * Plays the open item in action, over its 3D model (src/render/model3d/film). Its own picture, buttons and
 * subtitles; what is played is chosen in the list beside it. Shows nothing without a scene.
 */
interface Props {
  scene: Scene | null;
  onEnd: () => void;
  onAgain: () => void;
  /** Shown by itself: how many more wait, and what to do when the player does not want to see it. */
  skip?: { left: number; go: () => void } | null;
  /** The player turned the camera. */
  onTouch?: () => void;
}
export function ModelFilm({ scene, onEnd, onAgain, skip, onTouch }: Props) {
  const host = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), player = useRef<FilmPlayer | null>(null), make = useRef<typeof filmOf | null>(null);
  const [ready, setReady] = useState<boolean | "failed">(false);
  const [hud, setHud] = useState(STILL);
  const wanted = scene !== null, act = useRef({ onEnd, scene, onTouch });
  act.current = { onEnd, scene, onTouch };

  // Loaded with the first film, and kept while the 3D view is open: the next one starts sooner.
  useEffect(() => {
    if (!wanted || player.current || !host.current) return;
    let gone = false;
    const el = host.current;
    void Promise.all([import("../render/model3d/film/player"), import("../render/model3d/film/films")]).then(([{ FilmPlayer: Player }, films]) => {
      if (gone || player.current) return;
      player.current = new Player(el, { onSound: (s) => sound.effect(s), onEnd: () => act.current.onEnd(), onTouch: () => act.current.onTouch?.() });
      make.current = films.filmOf;
      (window as unknown as { __warsimFilm?: unknown }).__warsimFilm = player.current; // test hook, as the map has
      setReady(true);
    }).catch(() => { if (!gone) setReady("failed"); });
    return () => { gone = true; };
  }, [wanted]);
  useEffect(() => () => { player.current?.dispose(); player.current = null; sound.hush(); }, []);

  const key = scene?.key;
  useEffect(() => {
    const p = player.current, s = act.current.scene;
    if (ready !== true || !p || !make.current) return;
    setHud(STILL);
    if (!s) { p.stop(); return; }
    p.rate = 1;
    try { p.play(make.current(s.act, p.wardrobe)); } catch (e) { console.error(e); p.stop(); setReady("failed"); }
  }, [ready, key]);
  // A film that cannot be shown must not keep the war waiting.
  useEffect(() => { if (ready === "failed" && wanted) act.current.onEnd(); }, [ready, wanted, key]);

  // Buttons and subtitles follow the film a few times a second.
  useEffect(() => {
    if (ready !== true || !wanted) return;
    const id = setInterval(() => {
      const p = player.current, c = p?.cut;
      if (!p || !c) return;
      if (act.current.scene?.kind === "war" && !p.over && p.rate > 0) fight();
      setHud({ t: p.time, length: p.length, rate: p.rate, text: act.current.scene?.kind === "now" && p.film?.cuts.length === 1 ? "" : c.text, sensor: c.sensor, over: p.over }); // the title says it already
    }, 120);
    return () => clearInterval(id);
  }, [ready, wanted]);

  // What happens stays above the buttons, whatever room they take.
  useEffect(() => {
    const el = foot.current;
    if (!el || ready !== true || !wanted) return;
    const fit = () => player.current?.room(el.offsetHeight + 26), seen = new ResizeObserver(fit);
    seen.observe(el); fit();
    return () => seen.disconnect();
  }, [ready, wanted]);

  useEffect(() => {
    if (!wanted) return;
    const onKey = (e: KeyboardEvent) => {
      const s = useUi.getState(), p = player.current, box = host.current?.closest(".view3d");
      if (!p || (s.view3d && !box?.matches(".base3d")) || s.resultsOpen || s.roomConfirm || !(e.target instanceof HTMLElement) || !box?.contains(e.target)) return;
      if (e.key === " " && !(e.target instanceof HTMLButtonElement) && !p.over) { e.preventDefault(); e.stopImmediatePropagation(); p.rate = p.rate > 0 ? 0 : 1; return; }
      if (e.target instanceof HTMLInputElement) return;
      const move: Record<string, [number, number, number]> = { ArrowLeft: [-0.2, 0, 1], ArrowRight: [0.2, 0, 1], ArrowUp: [0, 0.12, 1], ArrowDown: [0, -0.12, 1], "+": [0, 0, 0.85], "=": [0, 0, 0.85], "-": [0, 0, 1.18] };
      const m = move[e.key];
      if (m) { e.preventDefault(); e.stopImmediatePropagation(); p.nudge(...m); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [wanted]);

  const p = player.current, now = scene?.kind === "now";
  return (
    <div className="film" hidden={!wanted}>
      <div className="view3d-canvas" ref={host} />
      {hud.sensor && <div className="film-sensor" aria-hidden="true"><i /><span>{hud.sensor}</span></div>}
      {wanted && hud.length === 0 && <div className="view3d-wait">{ready === "failed" ? "This scene cannot be shown here." : "Making the scene…"}</div>}
      <span className="film-hint">Drag to look around, scroll to come closer</span>
      <div className="view3d-foot" ref={foot}>
        {hud.text && !hud.over && <div className="view3d-line film-line" aria-live="polite">{hud.text}</div>}
        {hud.over && scene?.result && <div className="view3d-result"><b>{scene.title}.</b> {scene.result}</div>}
        {hud.length > 0 && (
          <div className="view3d-bar">
            {hud.over
              ? <button className="primary" onClick={() => { if (p) { p.rate = 1; p.again(); onAgain(); } }}>↺ Watch again</button>
              : <button className="play" onClick={() => { if (p) p.rate = p.rate > 0 ? 0 : 1; }} title="Pause or go on (space)">{hud.rate > 0 ? "❚❚ Pause" : "▶ Go on"}</button>}
            <button aria-pressed={hud.rate > 0 && hud.rate < 1} onClick={() => { if (p) p.rate = p.rate > 0 && p.rate < 1 ? 1 : 0.25; }} title="Four times slower">Slow motion</button>
            {!now && <input type="range" min={0} max={hud.length} step={0.05} value={hud.t} onChange={(e) => p?.seek(Number(e.target.value))} aria-label="Moment of the film" />}
            {!now && <span className="view3d-t">{Math.floor(hud.t)} / {Math.round(hud.length)} s</span>}
            {skip && <button onClick={skip.go} title={skip.left ? "On to the next engagement" : "Back to the war: its clock goes on"}>Skip ▸{skip.left ? ` ${skip.left} more` : ""}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
