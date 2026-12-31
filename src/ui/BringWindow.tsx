import { useEffect, useMemo, useRef, useState, type KeyboardEvent as KeyEvent, type RefObject } from "react";
import { EQUIPMENT_BY_ID } from "../data";
import { equipmentIcon } from "../render";
import { bringWay, loadText, planUnitMove, roomLeft, roomUsed, takesAlong, unitsAt, type DBase, type Outcome } from "../sim";
import { LoadList, comingTo } from "./AirDefenceStore";
import { BRING_GROUPS, GROUP_NAME, bringItems, countText, notYours, sameAirfield, searchItems, weaponsAtBase, type BringItem, type Source } from "./bringView";
import { formatClock } from "./clock";
import { formatDuration } from "./deployView";
import { MoveList, shortName } from "./Moves";
import { usePanel, usePick } from "./panel";
import { PhotoCredit } from "./PhotoCredit";
import { sidesOf, useUi, type BringPick, type BringTo } from "./store";

/**
 * "Bring equipment here": one window for everything that can be brought to a base. Search or pick a type on the left,
 * say how many from which base on the right, press Bring. The clock waits while it is open.
 */
export function BringWindow() {
  const to = usePick((s) => s.bringTo);
  const base = usePick((s) => (s.bringTo ? s.deployment.bases[s.bringTo.base] : undefined));
  return to && base ? <Window key={base.id} to={to} b={base} /> : null;
}

const n0 = (n: number) => n.toLocaleString("en-GB");
/** Bases listed for a type of missile before "Show all bases": working out the way from each takes a moment. */
const NEAREST = 6;

function Window({ to, b }: { to: BringTo; b: DBase }) {
  const { world, setup, deployment: d, closeBring } = usePanel();
  const [text, setText] = useState("");
  const [group, setGroup] = useState<BringTo["group"]>(to.group);
  const [picked, setPicked] = useState<string | null>(to.pick);
  // Bombs picked for an aircraft: those of its own country first, because it cannot load others.
  const [owner, setOwner] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null), go = useRef<HTMLButtonElement>(null), rows = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    search.current?.focus();
    // First in line for Esc, so it closes only this window and not also a drawer under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || useUi.getState().roomConfirm) return;
      e.stopImmediatePropagation();
      useUi.getState().closeBring();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (document.activeElement === document.body && before instanceof HTMLElement) before.focus();
    };
  }, []);

  const items = useMemo(() => bringItems(world, setup, b.id, sidesOf(setup)), [world, setup, b.id]);
  const { list: found, guessed } = useMemo(() => searchItems(items, text), [items, text]);
  const typed = text.trim() !== "";
  const inGroup = found.filter((x) => group === "all" || x.group === group);
  const open = inGroup.filter((x) => !x.blocked);
  // What cannot come is shown only to someone who looks for it, with the reason.
  const shut = typed || group !== "all" ? inGroup.filter((x) => x.blocked) : [];
  const shown = [...open, ...shut];
  const item = shown.find((x) => x.key === picked) ?? shown[0];
  const loads = comingTo(world, b.id, true), units = unitsAt(d, b.id).inbound;
  const coming = loads.length + units.length;

  const onKey = (e: KeyEvent) => {
    if (e.key === "Enter") { e.preventDefault(); go.current?.focus(); return; }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step || !item || group === "coming") return;
    e.preventDefault();
    const next = shown[Math.max(0, Math.min(shown.length - 1, shown.indexOf(item) + step))]!;
    setPicked(next.key);
    rows.current?.querySelector(`[data-key="${CSS.escape(next.key)}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="results-back" onPointerDown={(e) => { if (e.target === e.currentTarget) closeBring(); }}>
      <section className="results-window bring-window" role="dialog" aria-modal="true" aria-labelledby="bring-h">
        <header>
          <div className="row-between">
            <h2 id="bring-h">Bring equipment to {shortName(b.name)}</h2>
            <button className="x" onClick={closeBring} aria-label="Close">×</button>
          </div>
          <div className="bring-search">
            <svg viewBox="0 0 20 20" aria-hidden><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4.5 4.5" /></svg>
            <input ref={search} id="bring-search" type="text" value={text} autoComplete="off" spellCheck={false} onKeyDown={onKey}
              onChange={(e) => { setText(e.target.value); setGroup("all"); setPicked(null); }}
              placeholder="Search by name, kind, country or base: F-35, Patriot, tanker, Qatar" aria-label="Search equipment" />
            {typed && <button className="bring-clear" onClick={() => { setText(""); search.current?.focus(); }}>Clear</button>}
          </div>
          <div className="bring-groups" role="group" aria-label="Kind of equipment">
            <button aria-pressed={group === "all"} onClick={() => setGroup("all")}>All</button>
            {BRING_GROUPS.map((g) => {
              const n = found.filter((x) => x.group === g && !x.blocked).length;
              return n > 0 || group === g ? <button key={g} aria-pressed={group === g} onClick={() => { setGroup(g); setPicked(null); }}>{GROUP_NAME[g]} <span className="n">{n}</span></button> : null;
            })}
            {coming > 0 && <button className="coming" aria-pressed={group === "coming"} onClick={() => setGroup("coming")}>On the way here <span className="n">{coming}</span></button>}
          </div>
        </header>
        {group === "coming" ? (
          <div className="bring-coming">
            {coming === 0 && <p className="empty">Nothing is on its way to this base.</p>}
            {units.length > 0 && <MoveList units={units} here={b.id} />}
            {loads.length > 0 && <LoadList list={loads} coming />}
          </div>
        ) : (
          <div className="bring-cols">
            <div className="bring-types" ref={rows}>
              {guessed && <p className="hint">Nothing is called “{text.trim()}”. Did you mean:</p>}
              {shown.length === 0 && <NothingFound items={items} text={text} clear={() => { setText(""); setGroup("all"); search.current?.focus(); }} />}
              {open.map((x, i) => (
                <div key={x.key}>
                  {!typed && group === "all" && x.group !== open[i - 1]?.group && <h3>{GROUP_NAME[x.group]}</h3>}
                  <TypeRow x={x} on={x === item} now={world.timeS} pick={() => setPicked(x.key)} />
                </div>
              ))}
              {shut.length > 0 && <h3>Cannot come here now</h3>}
              {shut.map((x) => <TypeRow key={x.key} x={x} on={x === item} now={world.timeS} pick={() => setPicked(x.key)} />)}
            </div>
            {item && <Detail key={item.key} x={item} b={b} said={to.said} go={go} owner={item.group === "missiles" ? owner : null} pick={(key, country) => { setText(""); setGroup("missiles"); setPicked(key); setOwner(country); }} items={items} />}
          </div>
        )}
      </section>
    </div>
  );
}

function NothingFound({ items, text, clear }: { items: readonly BringItem[]; text: string; clear: () => void }) {
  const other = notYours(items, text);
  return (
    <div className="empty">
      {text.trim() === "" ? "None of your equipment at other bases can come here now." : other ? `None of the countries you command has the ${other} in this war.` : `None of your equipment is called “${text.trim()}”.`}
      {text.trim() !== "" && <div className="row"><button onClick={clear}>Show everything</button></div>}
    </div>
  );
}

function Picture({ x, big }: { x: BringItem; big?: boolean }) {
  return x.photo ? <img src={x.photo.file} alt={big ? x.name : ""} loading={big ? "eager" : "lazy"} decoding="async" />
    : <span className="sil" dangerouslySetInnerHTML={{ __html: equipmentIcon(x.equipment) }} />;
}

function TypeRow({ x, on, now, pick }: { x: BringItem; on: boolean; now: number; pick: () => void }) {
  const bases = new Set(x.sources.map((s) => s.base)).size;
  return (
    <button className={`bring-type${on ? " on" : ""}${x.blocked ? " shut" : ""}`} data-key={x.key} aria-pressed={on} onClick={pick}>
      <span className="pic"><Picture x={x} /></span>
      <span className="what">
        <b>{x.name}</b>
        <span>{x.blocked ? "See why" : `${countText(x.group, x.free)} at ${bases === 1 ? "1 base" : `${bases} bases`}`}{x.here > 0 ? ` · ${n0(x.here)} here` : ""}</span>
      </span>
      {x.soonestS !== null && <span className="when"><span>from</span> {formatDuration(x.soonestS - now)}</span>}
    </button>
  );
}

/** How a source's equipment gets here, for the number that is asked: when, or why not. */
type Way = Outcome<{ arriveS: number; by: string }>;

function Detail({ x, b, said, go, owner, pick, items }: { x: BringItem; b: DBase; said: BringTo["said"]; go: RefObject<HTMLButtonElement | null>; owner: string | null; pick: (key: string, country: string) => void; items: readonly BringItem[] }) {
  const { world, setup, deployment: d, bring } = usePanel();
  const [all, setAll] = useState(false);
  // How many from each base. Untouched: the usual number from the base that is here soonest.
  const [asked, setAsked] = useState<Record<string, number> | null>(null);
  // What was said about something else that was sent before is not shown here again.
  const [before] = useState(said);
  const answer = said !== before ? said : null;
  // After an order nothing is filled in, so that a second press does not send more by mistake.
  useEffect(() => { if (answer?.ok) setAsked({}); }, [answer]);

  const wayOf = (s: Source, n: number): Way => {
    if (s.kind === "unit") {
      const r = planUnitMove(world, s.key, b.id, sidesOf(setup), n);
      return r.ok ? { ok: true, why: r.why, value: { arriveS: r.value.arriveS, by: "" } } : r;
    }
    const r = bringWay(world, { country: s.country, from: s.base, weapon: x.equipment, amount: n }, b.id, sidesOf(setup));
    return r.ok ? { ok: true, why: r.why, value: { arriveS: r.value.arriveS, by: r.value.by === "truck" ? "by truck" : `by ${EQUIPMENT_BY_ID.get(d.units[r.value.order.unit]!.equipment)?.name}` } } : r;
  };
  const other = (s: Source) => Number(owner !== null && s.country !== owner);
  const near = all || x.group !== "missiles" ? x.sources : [...x.sources].sort((a, c) => other(a) - other(c)).slice(0, NEAREST);
  const sources = useMemo(() => {
    const list = near.map((s): { s: Source; way: Way } => ({ s, way: s.kind === "unit" ? { ok: true, why: s.arrival.why, value: { arriveS: s.arrival.arriveS, by: "" } } : wayOf(s, s.suggest) }));
    return list.sort((a, c) => Number(c.way.ok) - Number(a.way.ok) || other(a.s) - other(c.s) || (a.way.ok && c.way.ok ? a.way.value.arriveS - c.way.value.arriveS : 0));
  }, [x, all, world, setup, owner]);
  const count = (s: Source) => Math.min(s.free, asked ? asked[s.key] ?? 0 : s === sources[0]?.s && sources[0].way.ok ? s.suggest : 0);
  const lines = sources.map(({ s, way }) => { const n = count(s); return { s, n, way: n > 0 && !(n === s.suggest && s.kind === "store") ? wayOf(s, n) : way }; });
  const picked = lines.filter((l) => l.n > 0), total = picked.reduce((n, l) => n + l.n, 0);
  const refused = picked.find((l) => !l.way.ok);
  const lastS = Math.max(0, ...picked.map((l) => (l.way.ok ? l.way.value.arriveS : 0)));
  const set = (s: Source, n: number) => setAsked({ ...Object.fromEntries(lines.map((l) => [l.s.key, l.n])), [s.key]: Math.max(0, Math.min(s.free, Math.round(n) || 0)) });

  const cls = x.sources[0]?.kind === "unit" ? x.sources[0].arrival.unit.cls : null;
  const left = cls && cls !== "ground" ? roomLeft(d, b.id, cls) : null;
  const over = left !== null ? total - left : 0;
  const photo = x.photo;
  const country = (picked[0] ?? lines[0])?.s.country ?? "", whose = d.countries[country]?.name ?? country;
  // Only what its country has somewhere: here, or at a base it can come from.
  const arms = x.group === "combat" || x.group === "support" || x.group === "drones"
    ? weaponsAtBase(world, b.id, x.equipment, country).map((a) => ({ ...a, more: items.some((i) => i.key === `store:${a.weapon}` && i.sources.some((s) => s.country === country)) })).filter((a) => a.more || a.here > 0) : [];
  const send = () => bring(b.id, picked.map((l): BringPick => (l.s.kind === "unit" ? { unit: l.s.key, count: l.n } : { country: l.s.country, from: l.s.base, weapon: x.equipment, amount: l.n })));

  return (
    <div className="bring-detail">
      <div className="bring-scroll">
        <div className="bring-head">
          <div className="pic"><Picture x={x} big /></div>
          <div>
            <h3>{x.name}</h3>
            <p>{x.fact}</p>
            <p>{x.here > 0 ? `${countText(x.group, x.here)} here now` : "None here now"}{x.coming > 0 ? `, ${n0(x.coming)} on the way` : ""}{left !== null ? `. Room for ${n0(left)} more.` : "."}</p>
            {photo && <p className="credit-line"><PhotoCredit p={photo} /></p>}
          </div>
        </div>
        {x.blocked ? <p className="status-line warn">{x.blocked}</p> : (
          <>
            <h4>How many, and from where</h4>
            <ul className="bring-from">
              {lines.map((l) => <SourceRow key={l.s.key} here={b} s={l.s} n={l.n} way={l.way} missiles={x.group === "missiles"} set={(n) => set(l.s, n)} />)}
            </ul>
            {near.length < x.sources.length && <button onClick={() => setAll(true)}>Show all {x.sources.length} bases</button>}
            {arms.length > 0 && (
              <div className="bring-arms">
                <h4>Weapons for it at {shortName(b.name)}</h4>
                <p className="hint">{arms.some((a) => a.here > 0) ? `The number is what lies here now (${whose}). Aircraft load only what their own base holds. Click one to bring more.` : `Nothing here yet (${whose}). Aircraft load only what their own base holds: click one to bring it too.`}</p>
                <div className="bring-groups">
                  {arms.map((a) => a.more
                    ? <button key={a.weapon} onClick={() => pick(`store:${a.weapon}`, country)} title={`Bring ${a.name}`}>{a.name} <span className="n">{n0(a.here)}</span></button>
                    : <span key={a.weapon} className="chip">{a.name} {n0(a.here)}</span>)}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {(!x.blocked || answer) && (
        <footer>
          {answer && <p className={`bring-said ${answer.ok ? "ok" : "no"}`} role="status">{answer.text}</p>}
          {!x.blocked && (
            <div className="bring-go">
              <button ref={go} className="primary" disabled={total === 0 || !!refused} onClick={send}>{total === 0 ? "Choose how many" : `Bring ${n0(total)} × ${x.name}`}</button>
              <span className={over > 0 || refused ? "over-room sub" : "sub"}>
                {refused && !refused.way.ok ? refused.way.reason
                  : over > 0 ? `${n0(over)} more than this base has room for. You will be asked first.`
                  : total > 0 ? `${picked.length > 1 ? "All there" : "There"} in ${formatDuration(lastS - world.timeS)}, ${formatClock(lastS)}` : ""}
              </span>
            </div>
          )}
        </footer>
      )}
    </div>
  );
}

function SourceRow({ here, s, n, way, missiles, set }: { here: DBase; s: Source; n: number; way: Way; missiles: boolean; set: (n: number) => void }) {
  const { world, deployment: d } = usePanel();
  const along = s.kind === "unit" ? loadText(takesAlong(world, s.arrival.unit, Math.max(1, n)), "missiles") : "";
  const from = d.bases[s.base]!;
  const step = missiles ? Math.max(1, s.suggest >= 20 ? 10 : 1) : 1;
  return (
    <li className={n > 0 ? "on" : ""} title={way.ok ? way.why : way.reason}>
      <span className="what">
        <b>{shortName(from.name)}{!here.atSea && !from.atSea && sameAirfield(from, here) ? ", same airfield" : ""}</b>
        <span>{d.countries[s.country]?.name}{s.kind === "unit" ? ` · ${s.arrival.unit.name}` : ""}</span>
        {way.ok ? <span>There in {formatDuration(way.value.arriveS - world.timeS)}{way.value.by ? ` ${way.value.by}` : ""}{along ? `, with ${along}` : ""}</span> : <span className="over-room">{way.reason}</span>}
      </span>
      <span className="bring-count">
        <button onClick={() => set(n - step)} disabled={n === 0} aria-label="Fewer">−</button>
        <input type="number" inputMode="numeric" min={0} max={s.free} value={n} onFocus={(e) => e.target.select()} onChange={(e) => set(Number(e.target.value))} aria-label={`How many from ${from.name}`} />
        <button onClick={() => set(n + step)} disabled={n >= s.free} aria-label="More">+</button>
        <button className="all" onClick={() => set(n === s.free ? 0 : s.free)} title={n === s.free ? "None" : "All of them"}>of {n0(s.free)}</button>
      </span>
    </li>
  );
}

const ROOM: [keyof ReturnType<typeof roomUsed>, string][] = [["aircraft", "aircraft"], ["launchers", "launchers"], ["airDefence", "air defence batteries"], ["ships", "ships"]];
/** "Room for 51 more aircraft, 20 launchers and 3 air defence batteries", under the button that opens the window. */
export function roomText(d: Parameters<typeof roomUsed>[0], b: DBase): string {
  const used = roomUsed(d, b.id);
  const parts = ROOM.flatMap(([k, name]) => (b.capacity[k] > used[k] ? [`${n0(b.capacity[k] - used[k])} ${name}`] : []));
  return parts.length ? `Room for ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]} more.` : "This base is full.";
}
