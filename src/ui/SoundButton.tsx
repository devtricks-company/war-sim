import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sound } from "../audio/sound";
import type { SoundSettings } from "../audio/settings";

const LEVELS: { id: "sounds" | "radio" | "music"; label: string }[] = [
  { id: "sounds", label: "Sounds and alarms" }, { id: "radio", label: "Radio voices" }, { id: "music", label: "Music" },
];

/** The speaker in the top bar: sound on or off, and how loud each kind is. */
export function SoundButton() {
  const s: SoundSettings = useSyncExternalStore(sound.subscribe, sound.settings);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  return (
    <div className="menu sound" ref={ref}>
      <button className="icon" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Sound" title="Sound, radio and music">{s.on ? "🔊" : "🔇"}</button>
      {open && (
        <div className="menu-list sound-list" role="group" aria-label="Sound">
          <button onClick={() => sound.change({ on: !s.on })} aria-pressed={s.on}>{s.on ? "Sound is on" : "Sound is off"}</button>
          {LEVELS.map((l) => (
            <label key={l.id} className={s.on ? "" : "off"}>
              <span>{l.label}</span>
              <input type="range" min={0} max={1} step={0.05} value={s[l.id]} disabled={!s.on} onChange={(e) => sound.change({ [l.id]: Number(e.target.value) })}
                onPointerUp={() => { if (l.id === "sounds") sound.effect({ kind: "airblast", size: 14, away: 250, pan: 0 }); else if (l.id === "radio") sound.radio("splash", 1, true); }} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
