import { useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_RULES, nameProblem, passwordProblem, type GameRow } from "../shared";
import { deleteGame, enter, leaveGame, listGames, logOut, openGame, playAsGuest, saveNow, useAccount } from "./account";
import { inMemoryOnly } from "./gameStore";
import { formatDuration } from "./deployView";
import { usePick } from "./panel";
import { worthSaving } from "./savegame";
import { clockText } from "../sim";

/**
 * Signing up, logging in, and the saved games. The start screen asks who plays first, then shows the games to go
 * on with, and then the choice of a new war (`fresh`).
 */
export function StartScreen({ fresh }: { fresh: ReactNode }) {
  const { status, guest, page, games } = useAccount();
  if (status === "checking") return null;
  if (status === "out" && !guest) return <div className="war-modal" role="dialog" aria-label="Sign up or log in"><div className="war-card account-card"><div className="war-title">War Sim</div><EnterForm /></div></div>;
  if (page === "new") return fresh;
  if (!games) return <div className="war-modal"><div className="war-card"><p role="status">Looking for your games…</p></div></div>;
  return games.length || status === "in" ? <SavedGames games={games} /> : fresh;
}

/** The same form over a game that is being played, opened from the button at the top right. */
export function AccountForm() {
  const form = useAccount((s) => s.form);
  const close = () => useAccount.setState({ form: false });
  useEffect(() => {
    if (!form) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); close(); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [form]);
  if (!form) return null;
  return (
    <div className="war-modal over-all" role="dialog" aria-label="Sign up or log in">
      <div className="war-card account-card">
        <div className="row-between"><div className="war-title">Save this game</div><button onClick={close}>Back to the game</button></div>
        <EnterForm />
      </div>
    </div>
  );
}

function EnterForm() {
  const { form, name: before } = useAccount();
  const [how, setHow] = useState<"signup" | "login">(before ? "login" : "signup");
  const [name, setName] = useState(before ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isNew = how === "signup";
  const send = async () => {
    const no = isNew ? nameProblem(name) ?? passwordProblem(password, name) : !name.trim() || !password ? "Fill in your name and your password." : null;
    if (no) { setWrong(no); return; }
    setBusy(true); setWrong(null);
    const r = await enter(how, name, password);
    setBusy(false);
    if (r) setWrong(r); // when it worked, this form is gone
  };
  return (
    <>
      <p>{form ? "With an account this game is saved by itself, and you can go on with it later." : "Make an account to save your games and go on with them later."}</p>
      <div className="seg" role="radiogroup" aria-label="New or known player">
        {(["signup", "login"] as const).map((x) => <button key={x} role="radio" aria-checked={how === x} onClick={() => { setHow(x); setWrong(null); }}>{x === "signup" ? "Sign up" : "Log in"}</button>)}
      </div>
      <form className="account-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label>Player name
          <input name="username" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={60} autoFocus={!before} />
        </label>
        <label>Password
          <span className="password-line">
            <input name="password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isNew ? "new-password" : "current-password"} maxLength={ACCOUNT_RULES.passwordMax} autoFocus={!!before} />
            <button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</button>
          </span>
        </label>
        {isNew && <p className="muted">At least {ACCOUNT_RULES.passwordMin} characters. Keep it safe: there is no email to get a forgotten password back.</p>}
        {wrong && <p className="form-wrong" role="alert">{wrong}</p>}
        <button type="submit" className="primary big-btn" disabled={busy}>{busy ? "One moment…" : isNew ? "Create my account" : "Log in"}</button>
      </form>
      {!form && <button className="guest" onClick={playAsGuest}>Play without an account</button>}
      {!form && <p className="muted center">Without an account, games are kept only in this browser.</p>}
    </>
  );
}

/** When something was saved, in the player's own time. */
export function whenSaved(at: number, now = Date.now()): string {
  const d = new Date(at), time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = (x: number) => { const y = new Date(x); return new Date(y.getFullYear(), y.getMonth(), y.getDate()).getTime(); };
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  return days <= 0 ? `today at ${time}` : days === 1 ? `yesterday at ${time}` : `${d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }) })} at ${time}`;
}

/** Who plays, and what happened to the last game when it could not be saved. */
function SavedGames({ games }: { games: readonly GameRow[] }) {
  const { status, name, opening, gamesError } = useAccount();
  const [wrong, setWrong] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const go = async (id: string) => { setWrong(null); setWrong(await openGame(id)); };
  const running = games.filter((g) => g.info.phase === "playing"), over = games.filter((g) => g.info.phase === "ended");
  const line = (g: GameRow) => (
    <li key={g.id}>
      <div className="scenario-line">
        <b>{g.info.title}</b>
        <div className="scenario-sides"><span>{g.info.side}</span></div>
        <div className="scenario-sides muted">
          {g.info.outcome && <span className={g.info.outcome === "victory" ? "won" : "lost"}>{g.info.outcome === "victory" ? "Victory" : "Defeat"}</span>}
          <span>{clockText(g.info.timeS, g.info.before ? { beganS: null } : {})}{g.info.before ? ", the war has not begun" : g.info.leftS !== null && `, ${formatDuration(g.info.leftS)} left`}</span>
          {g.info.score !== null && <span>score {g.info.score}</span>}
          <span>saved {whenSaved(g.updated)}</span>
        </div>
      </div>
      <div className="scenario-acts">
        <button className={g.info.phase === "playing" ? "primary" : ""} disabled={!!opening} onClick={() => void go(g.id)}>{opening === g.id ? "Opening…" : g.info.phase === "playing" ? "Continue" : "Result and replay"}</button>
        <button disabled={!!opening} onClick={() => { if (sure !== g.id) { setSure(g.id); return; } setSure(null); void deleteGame(g.id); }} onBlur={() => setSure(null)}>{sure === g.id ? "Really delete?" : "Delete"}</button>
      </div>
    </li>
  );
  return (
    <div className="war-modal" role="dialog" aria-label="Your games">
      <div className="war-card wide">
        <div className="row-between">
          <div className="war-title">{status === "in" ? (games.length ? `Welcome back, ${name}` : `Welcome, ${name}`) : "Your games"}</div>
          {status === "in" && <LogOut />}
          {status === "out" && <button onClick={() => useAccount.setState({ guest: false })}>Sign up or log in</button>}
        </div>
        <NotSaved />
        {wrong && <p className="form-wrong" role="alert">{wrong}</p>}
        {gamesError && <p className="form-wrong" role="alert">{gamesError} <button onClick={() => void listGames()}>Try again</button></p>}
        <button className="primary big-btn" onClick={() => useAccount.setState({ page: "new" })}>New game</button>
        <h3>Continue a game</h3>
        {running.length ? <ul className="scenario-list">{running.map(line)}</ul> : <p className="muted">{gamesError ? "Not known right now." : over.length ? "No game is waiting for you." : "You have not played yet. Your games save themselves and appear here."}</p>}
        {over.length > 0 && <><h3>Finished wars</h3><ul className="scenario-list">{over.map(line)}</ul></>}
        {status !== "in" && <p className="muted">{keptWhere()}</p>}
      </div>
    </div>
  );
}

const keptWhere = () => (inMemoryOnly() ? "This page cannot keep anything in your browser: games are lost when you close it." : "You play without an account: these games are kept only in this browser.");

/** On the screen for a new game: the way back to the saved ones, or a word on where games are kept. */
export function YourGames() {
  const { status, name, games, offWhy } = useAccount();
  return (
    <div className="your-games">
      {status === "in" || games?.length ? <button onClick={() => useAccount.setState({ page: "games" })}>‹ Your games</button> : null}
      {status === "in" ? <span className="muted">Playing as {name}</span>
        : status === "off" ? <span className="muted">{offWhy ?? "This copy of the game has no accounts."} {keptWhere()}</span>
        : <button onClick={() => useAccount.setState({ guest: false })}>Sign up or log in</button>}
      <NotSaved />
    </div>
  );
}

/** The last game, left behind before it could be saved. */
function NotSaved() {
  const saving = useAccount((s) => s.saving);
  if (saving.state !== "failed") return null;
  return <p className="form-wrong" role="alert">Your last game is not saved yet: {saving.why} <button onClick={() => void saveNow()}>Try again</button></p>;
}

function LogOut({ onDone }: { onDone?: () => void }) {
  const [stuck, setStuck] = useState(false);
  const out = async () => { if (await logOut(stuck)) setStuck(true); else onDone?.(); };
  return <button onClick={() => void out()}>{stuck ? "Log out without saving" : "Log out"}</button>;
}

/** The player in the top bar: their games, a new game, whether this one is saved, and logging out. */
export function AccountButton() {
  const { status, name, saving, guest } = useAccount();
  const playing = usePick((s) => !s.welcome);
  const kept = usePick(worthSaving);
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
  if (status === "checking" || (status === "out" && !guest && !playing)) return null; // the start screen asks who plays
  const failed = saving.state === "failed";
  const close = () => setOpen(false);
  return (
    <div className="menu account" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className={failed ? "warn" : ""} title={failed ? `Not saved: ${saving.why}` : "Your games and your account"}>
        <span className="who">{status === "in" ? name : "Games"}</span>{failed ? " · not saved" : ""} ▾
      </button>
      {open && (
        <div className="menu-list account-list" role="group" aria-label="Your account">
          {playing && (
            <p className={failed ? "form-wrong" : "muted"} role="status">
              {failed ? `Not saved: ${saving.why}` : !kept ? "This game is saved by itself once it has begun." : saving.state === "saving" ? "Saving…" : saving.at ? `Saved ${whenSaved(saving.at)}` : "This game is saved by itself."}
            </p>
          )}
          {playing && kept && <button onClick={() => void saveNow()}>Save now</button>}
          <button onClick={() => { close(); void leaveGame("games"); }}>Your games</button>
          <button onClick={() => { close(); void leaveGame("new"); }}>New game</button>
          {status === "in" ? <LogOut onDone={close} />
            : status === "out" && (playing || guest) ? <button onClick={() => { close(); useAccount.setState(playing ? { form: true } : { guest: false }); }}>Sign up or log in</button> : null}
        </div>
      )}
    </div>
  );
}
