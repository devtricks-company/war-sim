import { ENGINE_VERSION } from "../sim";
import { GlobeCanvas } from "./GlobeCanvas";
import { useUi } from "./store";

export function App() {
  const { leftOpen, rightOpen, toggleLeft, toggleRight } = useUi();
  const cls = ["app", leftOpen ? "" : "no-left", rightOpen ? "" : "no-right"].join(" ");

  return (
    <div className={cls}>
      <header className="topbar">
        <button className="icon" onClick={toggleLeft} aria-pressed={leftOpen} title="Forces panel">☰</button>
        <span className="title">WAR SIM</span>
        <span className="tag">working title</span>
        <span className="spacer" />
        <span className="clock" title="Battle time">T+ 00:00:00</span>
        <span className="status">No battle loaded</span>
        <button className="icon" onClick={toggleRight} aria-pressed={rightOpen} title="Details panel">ⓘ</button>
      </header>

      {leftOpen && (
        <aside className="panel left">
          <h2>Your forces</h2>
          <p className="empty">Units appear here in step 4.</p>
          <h2>Contacts</h2>
          <p className="empty">What your side believes it has detected. Step 5.</p>
        </aside>
      )}

      <main className="view">
        <GlobeCanvas />
      </main>

      {rightOpen && (
        <aside className="panel right">
          <h2>Details</h2>
          <p className="empty">Select a unit or contact to see it here.</p>
          <h2>Why?</h2>
          <p className="empty">Every result will explain itself here. Step 9.</p>
        </aside>
      )}

      <footer className="timeline">
        <button disabled title="Play (step 3)">▶</button>
        <div className="track"><div className="head" /></div>
        <span className="version">engine {ENGINE_VERSION}</span>
      </footer>
    </div>
  );
}
