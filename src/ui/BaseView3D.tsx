import { useEffect, useRef, useState } from "react";
import { sound } from "../audio/sound";
import { GROUND_CREDIT } from "../data/ground-list";
import { EQUIPMENT_BY_ID } from "../data";
import type { Clip } from "../render/base3d/clip";
import type { BaseView, CameraMode } from "../render/base3d/view3d";
import { type Mission, type World } from "../sim";
import { AutoSwitch } from "./FilmList";
import { decided, LIVE, lineUp } from "./live";
import { ModelFilm } from "./ModelFilm";
import { clipOf, clockOf, happened, shownPlace, weatherAt } from "./placeView";
import { fight } from "./soundCues";
import { useUi } from "./store";
import type { Past } from "./useScenes";
import { warEngagements } from "./warEngagements";
import { formatClock } from "./clock";

/**
 * The close 3D view of a base (step 16). It covers the map under the top bar, so the clock's buttons stay in
 * reach. An attack on the base is played when it is decided: the clock of the war waits until it is over. An engagement
 * elsewhere in the war is shown over it, as a film, and then the base comes back.
 */
export function BaseView3D() {
  const view = useUi((s) => s.view3d);
  // Another attack can be at another hour, so it gets its own light and its own place.
  return view ? <Stage key={`${view.target}|${view.mission ?? ""}`} target={view.target} mission={view.mission} n={view.n} /> : null;
}

const CAMERAS: { id: CameraMode; label: string; title: string }[] = [
  { id: "auto", label: "Auto", title: "The best place to look from, changing by itself" },
  { id: "base", label: "Base", title: "Around the base" },
  { id: "weapon", label: "Missile", title: "Fly along with what comes in" },
  { id: "battery", label: "Air defence", title: "From the ground, following the interceptors" },
];
interface Hud { t: number; length: number; rate: number; mode: CameraMode; free: boolean; marks: boolean; line: string; ended: boolean }
const QUIET: Hud = { t: 0, length: 0, rate: 1, mode: "auto", free: false, marks: true, line: "", ended: false };

function Stage({ target, mission, n }: { target: string; mission: string | null; n: number }) {
  const host = useRef<HTMLDivElement>(null), view = useRef<BaseView | null>(null), clip = useRef<Clip | null>(null), box = useRef<HTMLDivElement>(null);
  /** Lines of the radio already said, and whether the war's clock ran before this clip stopped it. */
  const said = useRef(0), held = useRef(false), waiting = useRef<Mission[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  const [hud, setHud] = useState<Hud>(QUIET);
  const [shown, setShown] = useState<Clip | null>(null);
  const close = useUi((s) => s.close3d);
  /** An engagement elsewhere that is on the screen, those that wait, and all that were there before. */
  const [away, setAway] = useState<Past | null>(null), afar = useRef<{ over: boolean } | null>(null), line = useRef<Past[]>([]), seen = useRef<Set<string> | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), [left, setLeft] = useState(0);
  const [place] = useState(() => { const s = useUi.getState(); return shownPlace(s, target, mission ? s.world.missions[mission] : undefined); });
  const [sky] = useState(() => { const s = useUi.getState(), m = mission ? s.world.missions[mission] : undefined; return place ? weatherAt(s.world, place.at, m ? m.arriveS[m.targetIndex]! : s.world.timeS) : null; });

  const later = (ms: number, f: () => void) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(f, ms); };
  const film = (x: Past | null) => { if (timer.current) clearTimeout(timer.current); afar.current = x && { over: false }; setAway(x); setLeft(line.current.length); view.current?.rest(!!x); };
  /** Shows the next engagement elsewhere, if one waits. */
  const look = (): boolean => {
    const x = line.current.shift(), s = useUi.getState();
    if (!x) return false;
    sound.hush(); film({ ...x, key: `${x.key}:${performance.now()}` });
    if (s.playing) { held.current = true; s.setPlaying(false); }
    return true;
  };
  const go = (c: Clip) => {
    const v = view.current;
    if (!v) return;
    film(null);
    clip.current = c; said.current = 0;
    v.play(c);
    sound.hush();
    setShown(c);
    const s = useUi.getState();
    if (s.playing) { held.current = true; s.setPlaying(false); }
  };
  const watch = (m: Mission): boolean => { const s = useUi.getState(), c = place && clipOf(s, m, place.name); if (c) go(c); return !!c; };
  const over = () => {
    // The result of this one stays for a moment before the next one starts.
    if (waiting.current.length || line.current.length) { later(LIVE.gapMs, on); return; }
    rest();
  };
  /** The next one: at this base first, then elsewhere, then the war goes on. */
  const on = () => {
    const next = waiting.current.shift();
    if ((next && watch(next)) || look()) return;
    film(null); rest();
  };
  const rest = () => {
    if (held.current) { held.current = false; useUi.getState().setPlaying(true); }
    if (finished()) close();
  };
  /** The war ended while this was open: its end screen is under this view. */
  const [endedBefore] = useState(() => useUi.getState().war?.phase === "ended"), finished = () => !endedBefore && useUi.getState().war?.phase === "ended";
  const act = useRef({ over, watch, finished, look });
  act.current = { over, watch, finished, look };
  /** An engagement elsewhere was shown to the end. */
  const shownAway = () => {
    if (afar.current) afar.current.over = true;
    later(LIVE.gapMs, () => {
      if (waiting.current.length || line.current.length) { on(); return; }
      if (held.current) { held.current = false; useUi.getState().setPlaying(true); }
      later(LIVE.stayMs, on);
    });
  };

  const againAway = () => {
    if (timer.current) clearTimeout(timer.current);
    if (afar.current) afar.current.over = false;
    const s = useUi.getState();
    if (s.playing) { held.current = true; s.setPlaying(false); }
  };

  // Build the place once, and take it down when the view closes.
  useEffect(() => {
    if (!place || !sky || !host.current) { setState("none"); return; }
    let gone = false, made: BaseView | null = null;
    const el = host.current;
    void import("../render/base3d/view3d").then(async ({ BaseView: View }) => {
      if (gone) return;
      made = new View(el, {
        onSound: (s) => sound.effect({ kind: s.kind, size: s.size, away: s.away, pan: s.pan }),
        onEnd: () => act.current.over(),
        onLeave: () => useUi.getState().close3d(),
      });
      await made.open(place.spec, sky, place.damage);
      if (gone) return;
      view.current = made;
      (window as unknown as { __warsim3d?: unknown }).__warsim3d = made; // test hook, as the map has
      setState("ready");
    }).catch(() => { if (!gone) setState("none"); });
    sound.place({ sea: place.spec.atSea });
    return () => {
      gone = true;
      if (timer.current) clearTimeout(timer.current);
      made?.dispose();
      view.current = null;
      sound.place(null); sound.hush();
      if (held.current) { held.current = false; useUi.getState().setPlaying(true); }
    };
  }, [place, sky]);

  // The attack it was opened for. The same one can be asked for again.
  useEffect(() => {
    if (state !== "ready" || !mission) return;
    const m = useUi.getState().world.missions[mission];
    if (m) act.current.watch(m);
  }, [state, mission, n]);

  // What happens here while the clock runs.
  useEffect(() => {
    if (state !== "ready" || !place) return;
    let before: World = useUi.getState().world;
    seen.current ??= new Set(warEngagements(useUi.getState()).map((f) => f.id));
    return useUi.subscribe((s) => {
      if (s.world === before) return;
      const v = view.current, h = happened(before, s.world, target, place.known), was = before;
      before = s.world;
      if (!v) return;
      if (decided(was, s.world) && s.war?.phase !== "replay") {
        const news = warEngagements(s).filter((f) => !seen.current!.has(f.id));
        for (const f of news) seen.current!.add(f.id);
        // What happens here is shown here, with the real ground around it.
        if (s.auto3d) line.current = lineUp(line.current, news.filter((f) => !f.of.some((id) => s.world.missions[id]?.aim?.targetId === target)).map((f): Past => ({ key: f.id, kind: "war", title: f.title, result: f.result, act: f.act, s: f.s, weight: f.weight })));
      }
      if (h.attacks.length) {
        // One clip shows all that hit the place together; what came later waits for its turn.
        if ((clip.current && v.time < v.length && v.length > 0) || afar.current?.over === false) waiting.current.push(h.attacks[0]!); else act.current.watch(h.attacks[0]!);
        return;
      }
      const quiet = !(clip.current && v.time < v.length) && afar.current?.over !== false;
      if (quiet && !s.resultsOpen && act.current.look()) return;
      if (act.current.finished() && quiet && !afar.current) { s.close3d(); return; }
      const m = h.left[0];
      if (!m || afar.current || (v.length > 0 && v.time < v.length)) return;
      const u = s.world.deployment.units[m.unit];
      const to = m.waypoints[1] ?? m.waypoints[0]!, bearing = (Math.atan2((to.lon - place.at.lon) * Math.cos((place.at.lat * Math.PI) / 180), to.lat - place.at.lat) * 180) / Math.PI;
      const ok = m.kind === "flight" ? v.takeoff(m.equipment, m.count) : v.launch(m.equipment, m.count, bearing);
      if (ok && u) { clip.current = null; setShown(null); sound.radio(m.kind === "flight" ? "takeoff" : "launch"); }
    });
  }, [state, place, target]);

  // The buttons and the subtitles follow the clip a few times a second.
  useEffect(() => {
    if (state !== "ready") return;
    const id = setInterval(() => {
      const v = view.current;
      if (!v) return;
      const c = clip.current, lines = c?.lines ?? [];
      if (c && v.time < v.length && v.rate > 0) fight();
      while (said.current < lines.length && lines[said.current]!.t <= v.time) {
        const l = lines[said.current++]!;
        if (l.call && v.time - l.t < 0.6 && v.rate === 1) sound.radio(l.call, l.take);
      }
      const now = [...lines].reverse().find((l) => v.time >= l.t && v.time < l.t + 4.2);
      setHud({ t: v.time, length: v.length, rate: v.rate, mode: v.mode, free: v.free, marks: v.markers, line: now?.text ?? "", ended: v.length > 0 && v.time >= v.length });
    }, 120);
    return () => clearInterval(id);
  }, [state]);

  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const s = useUi.getState();
      if (s.resultsOpen || s.roomConfirm || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const v = view.current;
      if (e.key === "Escape") { e.stopImmediatePropagation(); s.close3d(); }
      else if (e.key === " " && v && v.length > 0 && v.time < v.length) { e.preventDefault(); e.stopImmediatePropagation(); v.rate = v.rate > 0 ? 0 : 1; }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); if (before instanceof HTMLElement && document.contains(before)) before.focus(); };
  }, []);

  const waits = !useUi((s) => s.playing), ever = useRef(false), back = useUi((s) => s.war3d) ? "Back to the war in 3D" : "Back to the map"; // the film player is made with the first film
  if (away) ever.current = true;
  const v = view.current, playing = hud.length > 0 && !hud.ended;
  const seek = (t: number) => { if (!v) return; v.seek(t); said.current = (clip.current?.lines ?? []).filter((l) => l.t < t).length; sound.hush(); };
  const camera = (m: CameraMode) => { if (v) { v.mode = m; v.free = false; } };
  const kinds = shown ? [...new Set(shown.threats.map((t) => t.equipment))].map((id) => `${shown.threats.filter((t) => t.equipment === id).length} × ${EQUIPMENT_BY_ID.get(id)?.name ?? id}`).join(", ") : "";
  return (
    <div className="view3d base3d" role="dialog" aria-label={`3D view of ${place?.name ?? "a place"}`} tabIndex={-1} ref={box}>
      <div className="view3d-canvas" ref={host} />
      <div className="view3d-head">
        <div className="view3d-name">
          <b>{place?.name ?? "3D view"}</b>
          <span>{place?.sub}</span>
          {sky && <span>Local time {clockOf(sky.hour)} · {sky.cloudy ? "clouds" : "clear sky"}</span>}
        </div>
        {shown && (
          <div className="view3d-what">
            <b className={shown.own ? "own" : "enemy"}>{shown.title}</b>
            <span>{kinds}{shown.note ? `. ${shown.note}` : ""}</span>
          </div>
        )}
      </div>

      {state === "loading" && <div className="view3d-wait">Loading the ground…</div>}
      {state === "none" && <div className="view3d-wait">The 3D view cannot be shown here. It needs a browser with 3D graphics (WebGL 2) switched on.</div>}

      <div className="view3d-foot">
        {hud.line && playing && <div className="view3d-line" aria-live="polite"><span>Radio</span>{hud.line}</div>}
        {hud.ended && shown && <div className="view3d-result">{shown.result}</div>}
        {state === "ready" && (
          <div className="view3d-bar">
            {hud.length > 0 && (
              <>
                {hud.ended
                  ? <button className="primary" onClick={() => { if (!v) return; seek(0); v.rate = 1; }}>↺ Watch again</button>
                  : <button className="play" onClick={() => { if (v) v.rate = v.rate > 0 ? 0 : 1; }} title="Pause or go on (space)">{hud.rate > 0 ? "❚❚ Pause" : "▶ Go on"}</button>}
                <button aria-pressed={hud.rate > 0 && hud.rate < 1} onClick={() => { if (v) v.rate = v.rate > 0 && v.rate < 1 ? 1 : 0.25; }} title="Four times slower">Slow motion</button>
                <input type="range" min={0} max={hud.length} step={0.05} value={hud.t} onChange={(e) => seek(Number(e.target.value))} aria-label="Moment of the clip" />
                <span className="view3d-t">{Math.floor(hud.t)} / {Math.round(hud.length)} s</span>
                <span className="divider" />
                <div className="seg" role="group" aria-label="Camera">
                  {CAMERAS.map((c) => <button key={c.id} aria-pressed={!hud.free && hud.mode === c.id} onClick={() => camera(c.id)} title={c.title}>{c.label}</button>)}
                </div>
                <button aria-pressed={hud.marks} onClick={() => { if (v) v.markers = !v.markers; }} title="Red frames: what comes in. Blue frames: what is fired at it.">Frames</button>
              </>
            )}
            {hud.length === 0 && <span className="view3d-hint">Drag to look around, scroll to come closer. {place?.known ? "Press ▶ Play: take-offs, launches and attacks here are shown as they happen." : "Strikes on this place are shown as they land."}</span>}
          </div>
        )}
      </div>
      <div className="view3d-credit">{place?.spec.atSea ? null : GROUND_CREDIT}</div>
      {ever.current && <ModelFilm scene={away} onEnd={shownAway} onAgain={againAway} skip={{ left, go: on }} />}
      {away && (
        <div className="view3d-head">
          <div className="view3d-what"><b className="film-war">{away.title}</b><span>{formatClock(away.s)} · just happened{place && away.title.includes(place.name) ? "" : " elsewhere"}{waits ? ", the clock waits" : ""}</span></div>
        </div>
      )}
      <button className="view3d-close" onClick={close} title={`${back} (Esc, or zoom all the way out)`}>← {back}</button>
      <div className="base3d-auto"><AutoSwitch /></div>
    </div>
  );
}
