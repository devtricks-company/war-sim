import { SpecCard } from "./SpecCard";
import { BaseDrawer } from "./BaseDrawer";
import { BoatPlanner } from "./Boats";
import { SquadronPlanner } from "./SquadronPlanner";
import { Planner } from "./Planner";
import { PhotoPlanner, ReconPanel } from "./Recon";
import { StrikePlanner } from "./StrikePlanner";
import { ResultsDialog } from "./Results";
import { BaseView3D } from "./BaseView3D";
import { ModelView3D } from "./ModelView3D";
import { WarView3D } from "./WarView3D";
import { SoundButton } from "./SoundButton";
import { followSounds } from "./soundCues";
import { AccountButton, AccountForm } from "./AccountScreens";
import { keepSaving, whoPlays } from "./account";
import { sound } from "../audio/sound";
import { RoomConfirm } from "./RoomConfirm";
import { BringWindow } from "./BringWindow";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { COUNTRY_BY_ID, forceOnMap, forcesOf, heldAt, isControlled, regionOf, type WarSetup } from "../data";
import { beforeWar, type Deployment } from "../sim";
import { CapabilitySheets } from "./CapabilitySheet";
import { DetailsPanel, fmtLL } from "./DetailsPanel";
import { GlobeCanvas } from "./GlobeCanvas";
import { SIDE_COLORS } from "./colors";
import { SetupPanel } from "./SetupPanel";
import { Builder, BuilderBar } from "./Builder";
import { Operations } from "./Operations";
import { BuildControl, BuildPanel } from "./BuildBase";
import { WarScreens } from "./War";
import { TurnScreens } from "./Turns";
import { usePanel, usePick } from "./panel";
import { SPEEDS, incomingAt, intelSideOf, sidesOf, useUi, type Tool } from "./store";
import { formatClock } from "./clock";

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: "select", label: "Select", key: "S" },
  { id: "measure", label: "Distance", key: "D" },
  { id: "ring", label: "Range ring", key: "R" },
];

/** Speeds in plain words: how much game time passes in one real second. */
const SPEED_LABEL: Record<number, string> = {
  1: "Real time", 10: "10× real time", 60: "1 minute a second", 600: "10 minutes a second", 3600: "1 hour a second",
};

export function App() {
  const s = usePanel();
  const cls = ["app", s.build ? "building" : "", s.leftOpen ? "" : "no-left", s.rightOpen && !s.build ? "" : "no-right"].join(" ");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      const st = useUi.getState();
      if (st.sheetId || (st.turns && st.turns.phase !== "plan")) return; // the sheet handles its own keys; the cover hides everything
      if (e.key === "Escape" && st.roomConfirm) { st.cancelRoomMove(); return; }
      if (e.key === "Escape") {
        if (st.tool === "strike") { st.setTool("select"); return; } // first Esc stops picking, the package stays
        if (st.draft) st.cancelDraft(); if (st.photoDraft) st.cancelPhoto(); if (st.raidDraft) st.cancelRaid(); if (st.squadDraft) st.cancelSquad(); st.setTool("select"); st.clearMarks();
      }
      if (e.key === " " && !st.draft && !st.photoDraft && !st.raidDraft && !st.squadDraft && !st.strike && !st.bringTo) { e.preventDefault(); st.setPlaying(!st.playing); return; }
      if (e.key === "Escape" && st.build?.picking != null) st.setBuild({ picking: null });
      if (st.resultsOpen || st.bringTo) return; // the window covers the map
      const t = TOOLS.find((t) => t.key.toLowerCase() === e.key.toLowerCase());
      if (t) st.setTool(t.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    // The clock: steps the simulation ten times a second while playing. The map moves smoothly in between.
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      useUi.getState().tick(Math.min(1, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Sound: it starts with the first click, and follows the war from then on.
  useEffect(() => { const a = sound.listen(), b = followSounds(); return () => { a(); b(); }; }, []);

  // Who plays, and their games: asked once, then every game saves itself.
  useEffect(() => { void whoPlays(); return keepSaving(); }, []);

  return (
    <div className={cls}>
      <header className="topbar">
        <button className="icon" onClick={s.toggleLeft} aria-pressed={s.leftOpen} title="Goals and setup panel">☰</button>
        <span className="title">WAR SIM</span>
        {s.build ? <BuilderBar /> : (
          <>
            <MainActions />
            <span className="spacer" />
            <TimeControls />
            <SoundButton />
            <AccountButton />
            <button className="icon" onClick={s.toggleRight} aria-pressed={s.rightOpen} title="Details panel">ⓘ</button>
          </>
        )}
      </header>

      {s.leftOpen && <aside className="panel left">{s.build ? <Builder /> : <SetupPanel />}</aside>}

      <main className={["view", s.specId || s.specBase || (s.specContact && s.world.intel[intelSideOf(s)].contacts[s.specContact]) ? "spec-open" : "", s.draft || s.photoDraft || s.raidDraft || s.squadDraft || s.strike || s.reconOpen ? "plan-open" : ""].join(" ")}>
        <GlobeCanvas />
        <Notice />
        <WarScreens />
        <TurnScreens />
        <SpecCard />
        <BaseDrawer />
      <RoomConfirm />
        <Operations />
        <CapabilitySheets />
        <MapTools />
        <Near3D />
        <MapHelp />
        <MapCredit />
      </main>

      {s.rightOpen && !s.build && <aside className="panel right"><DetailsPanel /></aside>}
      <PlanDrawer />
      <WarView3D />
      <ModelView3D />
      <BaseView3D />
      <ResultsDialog />
      <BringWindow />
      <AccountForm />
    </div>
  );
}

/** What the mouse points at. On its own, because it changes with every move of the mouse. */
function MapHelp() {
  const { hover, world } = usePanel();
  const held = hover.point && hover.countryId ? heldAt(regionOf(world).held, hover.point.lat, hover.point.lon) : undefined;
  return (
    <div className="map-help">
      Drag to turn · scroll to zoom · Esc cancels a tool
      {hover.point && <span className="cursor"> · {fmtLL(hover.point)} · {hover.countryId ? COUNTRY_BY_ID.get(hover.countryId)?.name : "Sea"}{held && ` (held by ${COUNTRY_BY_ID.get(held.by)?.name})`}</span>}
    </div>
  );
}

/** Who made the map pictures on the screen. */
function MapCredit() {
  const { photos, mapStyle, streetsCredit, imagery } = usePanel();
  return (
    <div className="map-credit">
      {photos.credit && <div>{photos.credit}</div>}
      {mapStyle === "satellite" && photos.status === "bad-key" && <div className="warn">Close-up photos are off: the Esri key was refused. Check VITE_ESRI_KEY in .env.local.</div>}
      {mapStyle === "satellite" && photos.status === "unreachable" && <div className="warn">Close-up photos could not be reached (offline?).</div>}
      {streetsCredit && <div>{streetsCredit}</div>}
      {mapStyle === "satellite" && (
        <div>
          {imagery.state === "ready" ? imagery.credit
            : imagery.state === "error" ? `Satellite imagery could not load: ${imagery.message}`
            : "Loading satellite imagery…"}
        </div>
      )}
    </div>
  );
}

/**
 * Find targets, a new mission, a satellite photo or a strike package opens in its own drawer on the right,
 * over the details. The map stays clickable, to pick the target. A planner started from Find targets
 * takes the drawer; when it is launched or closed, Find targets comes back.
 */
function PlanDrawer() {
  const { draft, photoDraft, raidDraft, squadDraft, strike, reconOpen } = usePanel();
  const planning = !!(draft || photoDraft || raidDraft || squadDraft || strike);
  if (!planning && !reconOpen) return null;
  return (
    <aside className="plan-drawer" role="dialog" aria-label={strike ? "Strike package" : raidDraft ? "Attack ships" : squadDraft ? "Send a squadron" : photoDraft ? "Satellite photo" : draft?.mode === "retarget" ? "New target" : draft?.mode === "attack" ? "Attack a target" : draft ? "New mission" : "Find targets"}>
      {planning ? (
        <>
          <StrikePlanner />
          <PhotoPlanner />
          <BoatPlanner />
          <SquadronPlanner />
          <Planner />
        </>
      ) : <ReconPanel />}
    </aside>
  );
}

/** Zoomed in on a base: the way into its 3D view. Scrolling on at the closest zoom opens it too. */
function Near3D() {
  const id = usePick((s) => s.near3d), b = usePick((s) => (s.near3d ? s.deployment.bases[s.near3d] : undefined)), open3d = usePick((s) => s.open3d);
  if (!id || !b) return null;
  return <button className="near3d" onClick={() => open3d({ base: id })} title="Or keep scrolling in">3D view of {b.name.replace(/ \(.*\)$/, "")}</button>;
}

/** The three things you do in a war, in the order you do them, and each country's forces. */
function MainActions() {
  const s = usePanel();
  const war = s.setup.A.countries.length > 0 && s.setup.B.countries.length > 0;
  const sheet = () => s.openSheet(s.sheetId ? null : (s.selectedId && forceOnMap(s.world, s.selectedId) ? s.selectedId : forcesOf(s.world)[0]!.mapId));
  if (!war) return <nav className="main-actions"><button onClick={sheet} aria-pressed={!!s.sheetId} title="Each country's forces: aircraft, missiles, air defence, bases">Country forces</button></nav>;
  const side = intelSideOf(s);
  const found = Object.values(s.world.intel[side].contacts).filter((c) => c.kind === "group" && c.goneS === null && c.destroyedS === null).length;
  const incoming = incomingAt(s.world, side, sidesOf(s.setup)).length;
  // The Results window covers the rest: another button closes it and shows its own panel, also one that was open underneath.
  const show = (open: boolean, toggle: () => void) => () => {
    s.closeBring();
    if (s.resultsOpen) s.toggleResults();
    if (!s.resultsOpen || !open) toggle();
  };
  return (
    <nav className="main-actions" aria-label="What to do">
      <button onClick={show(s.reconOpen, s.toggleRecon)} aria-pressed={s.reconOpen} title="Find enemy targets with satellites, spy planes and drones">
        <span className="step-num">1</span>Find targets{found ? <span className="badge">{found} found</span> : null}
      </button>
      <button onClick={show(!!s.strike, s.strike ? s.cancelStrike : s.openStrike)} aria-pressed={!!s.strike} className={beforeWar(s.world) ? "later" : ""} title={beforeWar(s.world) ? "Nobody attacks before the war: press Start the war first" : "Pick targets; the game suggests aircraft and weapons"}>
        <span className="step-num">2</span>Strike
      </button>
      <button onClick={s.toggleResults} aria-pressed={s.resultsOpen} className={incoming ? "warn" : ""} title="What happened and why: your strikes, enemy waves, losses">
        <span className="step-num">3</span>Results{incoming ? <span className="badge warn">{incoming} incoming</span> : null}
      </button>
      <span className="divider" />
      <button onClick={show(!!s.sheetId, sheet)} aria-pressed={!!s.sheetId} title="Each country's forces: aircraft, missiles, air defence, bases">Country forces</button>
    </nav>
  );
}

/** The time on the clock. On its own, so it can follow every step of the clock while the panels take it calmer. */
function Clock() {
  const text = useUi((s) => formatClock(s.deployment.timeS));
  return <span className="clock" title="Game time since the start">{text}</span>;
}

/** The game clock: time, play or pause, speed, and jumps ahead. */
function TimeControls() {
  const s = usePanel();
  const next = nextArrival(s.deployment);
  const prep = beforeWar(s.world);
  const coming = prep ? lastArrival(s.deployment, s.setup) : null;
  const busy = !!s.draft || !!s.photoDraft || !!s.strike || !!s.bringTo;
  if (s.turns) {
    // Two players: the clock runs only after both have planned.
    const last = s.turns.who !== (s.war?.choice.player ?? "A");
    return (
      <div className="time-controls" role="group" aria-label="Game time">
        <Clock />
        <span className="turn-who" title={`Turn ${s.turns.round}. The clock runs ${s.turns.hours} h after both have planned.`}><span className="dot" style={{ background: SIDE_COLORS[s.turns.who].you }} />{s.setup[s.turns.who].name}</span>
        <button className="play" onClick={s.endTurn} disabled={busy} title={busy ? "Launch or close the plan you are making first" : last ? `Both have planned then: the clock runs ${s.turns.hours} h` : "Hand the computer to the other player"}>End turn</button>
        <StartWar />
        {!s.war && <button onClick={s.stopTurns} title="Back to one player">Stop taking turns</button>}
      </div>
    );
  }
  return (
    <div className="time-controls" role="group" aria-label="Game time">
      <Clock />
      <button className={`play ${s.playing ? "on" : ""}`} onClick={() => s.setPlaying(!s.playing)} title={busy ? "The clock waits while you plan" : s.playing ? "Pause (space)" : "Play (space)"} aria-pressed={s.playing} disabled={busy}>
        {s.playing ? "❚❚ Pause" : "▶ Play"}
      </button>
      <select className="speed" value={s.speed} onChange={(e) => s.setSpeed(Number(e.target.value))} aria-label="Speed" title="How fast the clock runs">
        {SPEEDS.map((x) => <option key={x} value={x}>{SPEED_LABEL[x]}</option>)}
      </select>
      <Menu label="Skip ahead ▾" title="Move the clock forward. Units on the move arrive when their time comes.">
        {(close) => (
          <>
            {([["1 hour", 3600], ["6 hours", 6 * 3600], ["1 day", 86400]] as const).map(([label, sec]) => (
              <button key={label} onClick={() => { s.advanceTime(sec); close(); }}>{label}</button>
            ))}
            {prep && <button onClick={() => { s.advanceTime(7 * 86400); close(); }}>1 week</button>}
            <button disabled={next === null} onClick={() => { const d = useUi.getState().deployment, at = nextArrival(d); if (at !== null) s.advanceTime(at - d.timeS); close(); }}>To the next arrival</button>
            {prep && <button disabled={coming === null} onClick={() => { const u = useUi.getState(), at = lastArrival(u.deployment, u.setup); if (at !== null) u.advanceTime(at - u.deployment.timeS); close(); }}>Until all your moves have arrived</button>}
          </>
        )}
      </Menu>
      <StartWar />
    </div>
  );
}

/** Before the war: the button that starts it. With two players it starts when this turn is over. */
function StartWar() {
  const s = usePanel();
  const { A, B } = s.setup, both = A.countries.length > 0 && B.countries.length > 0;
  if (!beforeWar(s.world) || (s.war ? s.war.phase !== "playing" : !A.countries.length && !B.countries.length)) return null;
  const by = s.turns?.begin, theirs = by !== undefined && by !== s.turns!.who;
  if (theirs) return <span className="turn-who" title="The other side has pressed Start the war">The war starts after this turn</span>;
  return (
    <button className="start-war" onClick={s.declareWar} disabled={!both} aria-pressed={s.turns ? by !== undefined : undefined} title={!both ? "Put at least one country on each side first" : s.turns ? "The war starts when the time of this turn has passed. Press again to take it back." : "The days of the war count from now, and both sides may attack"}>
      {by !== undefined ? "War after this turn ✓" : "Start the war"}
    </button>
  );
}

/** A button that opens a short list of choices below it. */
function Menu({ label, title, children }: { label: string; title?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} title={title}>{label}</button>
      {open && <div className="menu-list" role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** Map tools in the corner of the map: measure, range rings, build a base, and how the map looks. */
function MapTools() {
  const s = usePanel();
  const toggle = (t: Tool) => s.setTool(s.tool === t ? "select" : t);
  if (s.sheetId) return null;
  return (
    <div className="map-tools">
      <div className="map-tools-row">
        <button aria-pressed={s.tool === "measure"} onClick={() => toggle("measure")} title="Measure a distance: click two points (D)">📏 Distance</button>
        <button aria-pressed={s.tool === "ring"} onClick={() => toggle("ring")} title="Draw a range ring: set the radius, then click the centre (R)">◎ Range ring</button>
        {!s.build && <BuildControl />}
        {(s.measure || s.rings.length > 0) && <button onClick={s.clearMarks} title="Remove distances and range rings">✕ Clear marks</button>}
      </div>
      <BuildPanel />
      {s.tool === "ring" && (
        <label className="radius">
          Radius
          <input
            type="number" min={1} max={20000} step={50} value={s.ringRadiusKm}
            onChange={(e) => s.setRingRadiusKm(Math.max(1, Math.min(20000, Number(e.target.value) || 1)))}
          />
          km
        </label>
      )}
      <div className="map-tools-row">
        <div className="seg" role="radiogroup" aria-label="Map style">
          {(["map", "satellite"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={s.mapStyle === m} onClick={() => s.setMapStyle(m)}>
              {m === "map" ? "Map" : "Satellite"}
            </button>
          ))}
          {!s.build && <button role="radio" aria-checked={s.war3d} onClick={s.open3dWar} disabled={!s.setup.A.countries.length || !s.setup.B.countries.length} title="The war in 3D: every engagement is shown by itself as it happens">3D</button>}
        </div>
        <label className="clouds-toggle" title="Clouds on the map. Optical satellites cannot see through them.">
          <input type="checkbox" checked={s.showClouds} onChange={s.toggleClouds} /> Clouds
        </label>
      </div>
    </div>
  );
}

function nextArrival(d: Deployment): number | null {
  let t: number | null = null;
  for (const u of Object.values(d.units)) if (u.move && (t === null || u.move.arriveS < t)) t = u.move.arriveS;
  for (const b of Object.values(d.bases)) {
    if (b.move && (t === null || b.move.arriveS < t)) t = b.move.arriveS;
    if (b.readyAtS > d.timeS && (t === null || b.readyAtS < t)) t = b.readyAtS;
  }
  return t;
}

/** When the last of your own moves arrives, or null when nothing of yours is on its way. */
function lastArrival(d: Deployment, setup: WarSetup): number | null {
  const own = (iso: string) => isControlled(setup, d.countries[iso]?.mapId ?? "");
  const at = [...Object.values(d.units), ...Object.values(d.bases)].flatMap((x) => (x.move && own(x.country) ? [x.move.arriveS] : []));
  return at.length ? Math.max(...at) : null;
}

function Notice() {
  const { notice, dismissNotice } = usePanel();
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(dismissNotice, notice.kind === "ok" ? 7000 : 10000);
    return () => clearTimeout(t);
  }, [notice, dismissNotice]);
  if (!notice) return null;
  return (
    <div className={`notice ${notice.kind}`} role="status" onClick={dismissNotice}>
      {notice.kind === "refused" ? "Not allowed: " : ""}{notice.text}
    </div>
  );
}
