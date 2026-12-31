import { useEffect, useRef, useState } from "react";
import type { Scene } from "./ModelFilm";
import { decided, LIVE, lineUp } from "./live";
import { useUi, type UiState } from "./store";

/** An engagement that can be watched. */
export interface Past extends Scene { /** War time, seconds. */ s: number; /** How much there is to see, for when more happens than can be shown. */ weight: number }
export type Mode = "model" | Scene["kind"];

/** What a 3D view has to show. */
export interface Show {
  /** What is open: another one starts afresh. */
  item: string;
  /** What goes on now, best first. */
  now: readonly Scene[];
  /** Engagements in the list of this view, newest first, and those elsewhere in the war. */
  war: readonly Past[];
  away: readonly Past[];
  demos: readonly Scene[];
}
interface On {
  /** The item it was chosen for. */
  item: string; mode: Mode; id: string; n: number;
  /** Who chose it: the view when it opened, the player, or the war, because it just happened. */
  by: "view" | "player" | "war";
}

/** Films that go on and on. */
const LOOPS: ReadonlySet<string> = new Set(["fly", "drive", "sail", "cruise", "stand"]);

/**
 * What a 3D view plays. It opens with what goes on now, else the newest engagement, else a demonstration. What the war
 * decides while it is open plays by itself, whatever was being looked at: the clock of the war waits meanwhile, and
 * afterwards the view goes back to where it was. `find` gives the engagements of any moment of the war; `live` is off
 * when the player switched that off; while `covered` by another window, new ones wait.
 */
export function useScenes(show: Show, find: (s: UiState) => readonly Past[], { live, covered }: { live: boolean; covered: boolean }) {
  const { item, now, war, away, demos } = show;
  /** The player wants to look at the model itself, also of the next item. */
  const model = useRef(false);
  const held = useRef(false), line = useRef<Past[]>([]), timer = useRef<ReturnType<typeof setTimeout> | null>(null), done = useRef(false), back = useRef<Pick<On, "mode" | "id" | "by"> | null>(null);
  const first = (n: number): On => ({ item, n, by: "view", ...(model.current ? { mode: "model", id: "" } : now[0] ? { mode: "now", id: now[0].key } : war[0] ? { mode: "war", id: war[0].key } : demos[0] ? { mode: "demo", id: demos[0].key } : { mode: "model", id: "" }) });
  const [chosen, setOn] = useState<On>(() => first(0));
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [left, setLeft] = useState(0);
  let on = chosen;
  if (on.item !== item || (on.by === "view" && !model.current && (on.mode === "demo" || on.mode === "model") && now.length > 0)) { on = first(on.n + 1); setOn(on); }
  // "Now" follows what goes on: on the way, over the target, on the way home.
  if (on.mode === "now" && now.length > 0 && !now.some((x) => x.key === on.id)) { on = { ...on, id: now[0]!.key, by: "view" }; setOn(on); }
  const found = on.mode === "now" ? now.find((x) => x.key === on.id) : on.mode === "war" ? war.find((x) => x.key === on.id) ?? away.find((x) => x.key === on.id) : on.mode === "demo" ? demos.find((x) => x.key === on.id) : null;
  const scene: Scene | null = found ? { ...found, key: `${on.mode}:${found.key}:${on.n}` } : null;
  const at = useRef({ on, now, live, covered, item });
  at.current = { on, now, live, covered, item };

  const free = () => { if (held.current) { held.current = false; useUi.getState().setPlaying(true); } };
  const hold = () => { const u = useUi.getState(); if (u.playing) { held.current = true; u.setPlaying(false); } };
  const wait = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const later = (ms: number, f: () => void) => { wait(); timer.current = setTimeout(f, ms); };
  const play = (mode: Mode, id: string, by: On["by"]) => {
    wait(); done.current = false; setLeft(line.current.length);
    const next: On = { item: at.current.item, mode, id, n: at.current.on.n + 1, by };
    at.current = { ...at.current, on: next };
    setOn(next); setFresh((f) => { if (!f.has(id)) return f; const g = new Set(f); g.delete(id); return g; });
  };
  /** The next one that waits. What was being looked at is remembered. */
  const next = () => {
    const x = line.current.shift(), o = at.current.on;
    if (!x) return;
    if (o.by !== "war") back.current = o.mode === "war" ? null : o;
    play("war", x.key, "war");
  };
  const home = () => {
    const b = back.current, n = at.current.now[0];
    if (b && b.by === "player" && (b.mode !== "now" || at.current.now.some((x) => x.key === b.id))) play(b.mode, b.id, "player"); else if (b?.mode === "demo" && !n) play("demo", b.id, "view"); else if (n) play("now", n.key, "view"); else play("model", "", "view");
  };

  const watched = scene?.kind === "war" ? scene.key : null;
  useEffect(() => { done.current = false; if (watched) hold(); else if (at.current.on.mode !== "war") free(); }, [watched]);
  useEffect(() => () => { wait(); free(); }, []);

  // What was decided since the last look.
  const known = useRef<{ item: string; ids: Set<string> } | null>(null), ids = [...war, ...away].map((e) => e.key).join("\n");
  useEffect(() => {
    const before = known.current, list = [...war, ...away];
    if (before?.item !== item) { known.current = { item, ids: new Set(list.map((x) => x.key)) }; line.current = []; back.current = null; setFresh(new Set()); return; }
    const news = list.filter((x) => !before.ids.has(x.key));
    for (const x of news) before.ids.add(x.key);
    if (!news.length) return;
    setFresh((f) => new Set([...f, ...news.map((x) => x.key)]));
    if (!live) return;
    line.current = lineUp(line.current, news);
    setLeft(line.current.length);
    if (!covered && (on.mode !== "war" || done.current)) next();
  }, [item, ids]);
  // The window over it closed, or it was switched off.
  useEffect(() => { if (!live) { line.current = []; setLeft(0); } else if (!covered && line.current.length && (at.current.on.mode !== "war" || done.current)) next(); }, [covered, live]);

  // The panels follow the clock a little late, so the clock is stopped at the very step that decided something.
  const seek = useRef(find); seek.current = find;
  useEffect(() => {
    let world = useUi.getState().world;
    return useUi.subscribe((s) => {
      if (s.world === world) return;
      const was = world, k = known.current, a = at.current; world = s.world;
      if (s.playing && a.live && !a.covered && k && decided(was, s.world) && seek.current(s).some((x) => !k.ids.has(x.key))) hold();
    });
  }, []);
  // Never leaves the clock standing when there is nothing to show after all.
  const lost = on.mode === "war" && scene === null;
  useEffect(() => { if (lost) { free(); home(); } }, [lost]);
  useEffect(() => { if (held.current && at.current.on.mode !== "war" && !line.current.length) free(); });

  // Several things go on: each has its turn, unless the player chose one or looks around.
  const [touched, setTouched] = useState(0), tour = on.mode === "now" && on.by === "view" && now.length > 1;
  const turn = () => { const l = at.current.now, i = l.findIndex((x) => x.key === at.current.on.id); if (l.length > 1 && at.current.on.mode === "now") play("now", l[(i + 1) % l.length]!.key, "view"); };
  useEffect(() => {
    if (!tour) return;
    // A film with an end is seen to its end.
    const id = setTimeout(turn, touched || !LOOPS.has(scene?.act.kind ?? "") ? LIVE.turnMs * 4 : LIVE.turnMs);
    return () => clearTimeout(id);
  }, [tour, on.id, on.n, touched]);
  useEffect(() => setTouched(0), [on.id]);

  const still = useRef(false);
  still.current = scene === null;
  return {
    on, scene, fresh, still,
    /** Shown because it just happened, and how many more wait. */
    live: on.mode === "war" && on.by === "war", left,
    /** Something is being shown, or waits to be shown. */
    busy: (on.mode === "war" && scene !== null && !done.current) || left > 0,
    /** When the engagement on the screen happened, war time. */
    when: on.mode === "war" ? (war.find((x) => x.key === on.id) ?? away.find((x) => x.key === on.id))?.s ?? 0 : 0,
    pick: (mode: Mode, id: string) => { model.current = mode === "model"; line.current = []; play(mode, id, mode === "now" && now[0]?.key === id && now.length < 2 ? "view" : "player"); },
    again: () => { done.current = false; wait(); if (at.current.on.mode === "war") hold(); },
    touch: () => setTouched((x) => x + 1),
    /** On with the next one, or back to the war. */
    skip: () => { if (line.current.length) next(); else { free(); home(); } },
    ended: () => {
      const o = at.current.on;
      if (o.mode === "now" && o.by === "view" && at.current.now.length > 1) later(1000, turn);
      if (o.mode !== "war") return;
      done.current = true;
      if (o.by !== "war") { free(); return; }
      // Time to read the result before the next one, or before the war goes on.
      later(LIVE.gapMs, () => { if (line.current.length) next(); else { free(); later(LIVE.stayMs, home); } });
    },
  };
}
