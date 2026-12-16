import { useEffect } from "react";
import { COUNTRY_BY_ID, FORCES, FORCES_BY_MAP_ID, isControlled } from "../data";
import { ENGINE_VERSION } from "../sim";
import { CapabilitySheets } from "./CapabilitySheet";
import { DetailsPanel, fmtLL } from "./DetailsPanel";
import { GlobeCanvas } from "./GlobeCanvas";
import { SetupPanel } from "./SetupPanel";
import { useUi, type Tool } from "./store";

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: "select", label: "Select", key: "S" },
  { id: "measure", label: "Distance", key: "D" },
  { id: "ring", label: "Range ring", key: "R" },
];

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
      if (e.key === "Escape") { st.setTool("select"); st.clearMarks(); }
      const t = TOOLS.find((t) => t.key.toLowerCase() === e.key.toLowerCase());
      if (t) st.setTool(t.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
        <button onClick={() => s.openSheet(s.sheetId ? null : (s.selectedId && FORCES_BY_MAP_ID.has(s.selectedId) ? s.selectedId : FORCES[0]!.mapId))} aria-pressed={!!s.sheetId}>
          Capability sheets
        </button>
        <span className="spacer" />
        <span className="clock" title="War time">T+ 00:00:00</span>
        <button className="icon" onClick={s.toggleRight} aria-pressed={s.rightOpen} title="Details panel">ⓘ</button>
      </header>

      {s.leftOpen && <aside className="panel left"><SetupPanel /></aside>}

      <main className="view">
        <GlobeCanvas />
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
        <button disabled title="Play (step 5)">▶</button>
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
