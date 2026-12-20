import { SpecCard } from "./SpecCard";
import { RoomConfirm } from "./RoomConfirm";
import { useEffect } from "react";
import { formatClock } from "./deployView";
import { COUNTRY_BY_ID, FORCES, FORCES_BY_MAP_ID, isControlled } from "../data";
import type { Deployment } from "../sim";
import { ENGINE_VERSION } from "../sim";
import { CapabilitySheets } from "./CapabilitySheet";
import { DetailsPanel, fmtLL } from "./DetailsPanel";
import { GlobeCanvas } from "./GlobeCanvas";
import { SetupPanel } from "./SetupPanel";
import { Operations } from "./Operations";
import { WarScreens } from "./War";
import { SPEEDS, intelSideOf, ownTarget, sidesOf, useUi, type Tool } from "./store";

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: "select", label: "Select", key: "S" },
  { id: "measure", label: "Distance", key: "D" },
  { id: "ring", label: "Range ring", key: "R" },
];

const SPEED_LABEL: Record<number, string> = { 1: "1×", 10: "10×", 60: "1 min/s", 600: "10 min/s", 3600: "1 h/s" };
const SPEED_HELP: Record<number, string> = {
  1: "Real time", 10: "Ten times real time", 60: "One game minute per second", 600: "Ten game minutes per second", 3600: "One game hour per second",
};

export function App() {
  const s = useUi();
  const cls = ["app", s.leftOpen ? "" : "no-left", s.rightOpen ? "" : "no-right"].join(" ");
  const all = [...s.setup.A.countries, ...s.setup.B.countries];
  const yours = all.filter((id) => isControlled(s.setup, id)).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const st = useUi.getState();
      if (st.sheetId) return; // the sheet handles its own keys
      if (e.key === "Escape" && st.roomConfirm) { st.cancelRoomMove(); return; }
      if (e.key === "Escape") {
        if (st.tool === "strike") { st.setTool("select"); return; } // first Esc stops picking, the package stays
        if (st.draft) st.cancelDraft(); if (st.photoDraft) st.cancelPhoto(); st.setTool("select"); st.clearMarks();
      }
      if (e.key === " " && !st.draft && !st.photoDraft && !st.strike) { e.preventDefault(); st.setPlaying(!st.playing); return; }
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

  return (
    <div className={cls}>
      <header className="topbar">
        <button className="icon" onClick={s.toggleLeft} aria-pressed={s.leftOpen} title="Setup panel">☰</button>
        <span className="title">WAR SIM</span>
        <span className="tag">working title</span>
        <div className="seg tools" role="radiogroup" aria-label="Map tool">
          {TOOLS.map((t) => (
            <button key={t.id} role="radio" aria-checked={s.tool === t.id} onClick={() => s.setTool(t.id)} title={`${t.label} (${t.key})`}>
              {t.label}
            </button>
          ))}
        </div>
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
        <div className="seg" role="radiogroup" aria-label="Map style">
          {(["map", "satellite"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={s.mapStyle === m} onClick={() => s.setMapStyle(m)}>
              {m === "map" ? "Map" : "Satellite"}
            </button>
          ))}
        </div>
        <button onClick={s.clearMarks} disabled={!s.measure && s.rings.length === 0}>Clear marks</button>
        <BuildControl />
        <ReconButton />
        <ResultsButton />
        {s.setup.A.countries.length > 0 && s.setup.B.countries.length > 0 && (
          <button onClick={s.strike ? s.cancelStrike : s.openStrike} aria-pressed={!!s.strike} title="Plan a strike package against one or more targets">Strike</button>
        )}
        <button onClick={() => s.openSheet(s.sheetId ? null : (s.selectedId && FORCES_BY_MAP_ID.has(s.selectedId) ? s.selectedId : FORCES[0]!.mapId))} aria-pressed={!!s.sheetId}>
          Capability sheets
        </button>
        <span className="spacer" />
        <span className="clock" title="Game time since the start of deployment">{formatClock(s.deployment.timeS)}</span>
        <button className="icon" onClick={s.toggleRight} aria-pressed={s.rightOpen} title="Details panel">ⓘ</button>
      </header>

      {s.leftOpen && <aside className="panel left"><SetupPanel /></aside>}

      <main className={s.specId ? "view spec-open" : "view"}>
        <GlobeCanvas />
        <Notice />
        <WarScreens />
        <SpecCard />
      <RoomConfirm />
        <Operations />
        <CapabilitySheets />
        <div className="map-help">Drag to turn · scroll to zoom · Esc cancels a tool</div>
        <div className="map-credit">
          {s.photos.credit && <div>{s.photos.credit}</div>}
          {s.mapStyle === "satellite" && s.photos.status === "bad-key" && <div className="warn">Close-up photos are off: the Esri key was refused. Check VITE_ESRI_KEY in .env.local.</div>}
          {s.mapStyle === "satellite" && s.photos.status === "unreachable" && <div className="warn">Close-up photos could not be reached (offline?).</div>}
          {s.streetsCredit && <div>{s.streetsCredit}</div>}
          {s.mapStyle === "satellite" && (
            <div>
              {s.imagery.state === "ready" ? s.imagery.credit
                : s.imagery.state === "error" ? `Satellite imagery could not load: ${s.imagery.message}`
                : "Loading satellite imagery…"}
            </div>
          )}
        </div>
      </main>

      {s.rightOpen && <aside className="panel right"><DetailsPanel /></aside>}

      <footer className="timeline">
        <button className="play" onClick={() => s.setPlaying(!s.playing)} title={s.playing ? "Pause (space)" : "Play (space)"} aria-pressed={s.playing} disabled={!!s.draft || !!s.photoDraft || !!s.strike}>
          {s.playing ? "❚❚" : "▶"}
        </button>
        <div className="seg speeds" role="radiogroup" aria-label="Speed">
          {SPEEDS.map((x) => (
            <button key={x} role="radio" aria-checked={s.speed === x} onClick={() => s.setSpeed(x)} title={SPEED_HELP[x]}>{SPEED_LABEL[x]}</button>
          ))}
        </div>
        <span className="time-step" role="group" aria-label="Move time forward">
          {([["+1 h", 3600], ["+6 h", 6 * 3600], ["+1 day", 86400]] as const).map(([label, sec]) => (
            <button key={label} onClick={() => s.advanceTime(sec)} title="Move the clock forward. Units on the move arrive when their time comes.">{label}</button>
          ))}
          <button onClick={() => { const t = nextArrival(s.deployment); if (t !== null) s.advanceTime(t - s.deployment.timeS); }} disabled={nextArrival(s.deployment) === null}>
            Next arrival
          </button>
          <button onClick={s.resetDeployment} title="Put every unit back where it was before the war">Reset deployment</button>
        </span>
        <label className="clouds-toggle" title="Clouds on the map. Optical satellites cannot see through them.">
          <input type="checkbox" checked={s.showClouds} onChange={s.toggleClouds} /> Clouds
        </label>
        <span className="status">
          {all.length === 0
            ? "No war set up yet"
            : `${s.setup.A.countries.length} against ${s.setup.B.countries.length} countries · you control ${yours}, the computer ${all.length - yours}`}
        </span>
        <span className="spacer" />
        <span className="cursor">
          {s.hover.point ? `${fmtLL(s.hover.point)} · ${s.hover.countryId ? COUNTRY_BY_ID.get(s.hover.countryId)?.name : "Sea"}` : ""}
        </span>
        <span className="version">engine {ENGINE_VERSION}</span>
      </footer>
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

/** Build base: pick which of your countries builds, then click on land. */
function BuildControl() {
  const { setup, deployment, tool, builder, startBuild } = useUi();
  const mine = Object.entries(deployment.countries).filter(([, c]) => isControlled(setup, c.mapId));
  if (mine.length === 0) return null;
  if (tool !== "build") {
    return <button onClick={() => startBuild(mine[0]![0])} title="Build a forward air base (B)">Build base</button>;
  }
  return (
    <span className="build-ctl">
      <select value={builder ?? ""} onChange={(e) => startBuild(e.target.value)} aria-label="Country that builds">
        {mine.map(([iso, c]) => <option key={iso} value={iso}>{c.name}</option>)}
      </select>
      <button aria-pressed onClick={() => startBuild(null)}>Cancel</button>
    </span>
  );
}

/** Opens the reconnaissance panel, with how many enemy groups your side has found. */
function ReconButton() {
  const s = useUi();
  if (s.setup.A.countries.length === 0 || s.setup.B.countries.length === 0) return null;
  const intel = s.world.intel[intelSideOf(s)];
  const found = Object.values(intel.contacts).filter((c) => c.kind === "group" && c.goneS === null).length;
  return (
    <button onClick={s.toggleRecon} aria-pressed={s.reconOpen} title="Find enemy targets: satellites, spy planes, drones">
      Reconnaissance{found ? ` · ${found} found` : ""}
    </button>
  );
}

/** Opens the results panel: strikes, enemy waves and losses, with "Why?". */
function ResultsButton() {
  const s = useUi();
  if (s.setup.A.countries.length === 0 || s.setup.B.countries.length === 0) return null;
  const side = intelSideOf(s);
  const t = s.world.timeS;
  const incoming = Object.values(s.world.missions).filter((m) => !m.result && m.arriveS[m.targetIndex]! > t && ownTarget(s.world, m, side, sidesOf(s.setup))).length;
  return (
    <button onClick={s.toggleResults} aria-pressed={s.resultsOpen} className={incoming ? "warn" : ""} title="Strike results, enemy waves and losses, with Why?">
      Results{incoming ? ` · ${incoming} incoming` : ""}
    </button>
  );
}

function Notice() {
  const { notice, dismissNotice } = useUi();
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
