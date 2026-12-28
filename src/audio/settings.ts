/**
 * How loud each kind of sound is. Kept in this browser; where storage is switched off (a private window, an
 * embedded page) it lasts until the page closes.
 */
export interface SoundSettings {
  /** All sound on or off. */
  on: boolean;
  /** 0 to 1: explosions, launches and alarms; radio voices; music. */
  sounds: number;
  radio: number;
  music: number;
}
export const SOUND_START: SoundSettings = { on: true, sounds: 0.8, radio: 0.8, music: 0.5 };
const KEY = "warsim.sound";

/** Reads settings, whatever is stored there: a wrong or missing value is the normal one. */
export function readSettings(raw: string | null): SoundSettings {
  let x: Partial<Record<keyof SoundSettings, unknown>> = {};
  try { const v: unknown = JSON.parse(raw ?? "{}"); if (v && typeof v === "object") x = v; } catch { /* not ours */ }
  const level = (k: "sounds" | "radio" | "music") => { const v = x[k]; return typeof v === "number" && v >= 0 && v <= 1 ? v : SOUND_START[k]; };
  return { on: typeof x.on === "boolean" ? x.on : SOUND_START.on, sounds: level("sounds"), radio: level("radio"), music: level("music") };
}
export function storedSettings(): SoundSettings { try { return readSettings(localStorage.getItem(KEY)); } catch { return SOUND_START; } }
export function storeSettings(s: SoundSettings): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* it lasts until the page closes */ } }
