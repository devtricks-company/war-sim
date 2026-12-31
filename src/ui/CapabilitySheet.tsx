import { usePanel } from "./panel";
import { useEffect } from "react";
import {
  COUNTRY_BY_ID, EQUIPMENT_BY_ID, ISO3_TO_NUMERIC, forceOf, forceOnMap, forcesOf, regionOf, GROUP_TITLES, groupOf, networkLines, postName, playbookLines, sheetTotals, sideOf,
  type CountryForces, type SheetGroup, type Sourced, type Total,
} from "../data";


const GROUPS: SheetGroup[] = ["air", "support", "drones", "strike", "defence", "ground", "navy", "space"];
const fmt = (x: number) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-GB");
const dateText = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A sourced number: the range when sources disagree, with where it came from on hover. */
export function Num({ s }: { s: Sourced }) {
  const tip = [s.note, `Source: ${s.source}`, `Read ${dateText(s.sourceDate)}`].filter(Boolean).join("\n");
  const text = s.range ? `${fmt(s.range[0])}–${fmt(s.range[1])}` : fmt(s.value);
  const body = <span className="num">{text}</span>;
  return (
    <span className="sourced" title={tip}>
      {s.source.startsWith("http") ? <a href={s.source} target="_blank" rel="noreferrer">{body}</a> : body}
      {s.estimate && <span className="est" title="Our estimate: no exact public figure">est.</span>}
    </span>
  );
}

function Tile({ label, t }: { label: string; t: Total }) {
  if (t.hi === 0) return null;
  return (
    <div className="tile">
      <div className="tile-num">{t.lo === t.hi ? fmt(t.mid) : `${fmt(t.lo)}–${fmt(t.hi)}`}</div>
      <div className="tile-label">{label}{t.estimated ? " (partly estimated)" : ""}</div>
    </div>
  );
}

function Sheet({ c }: { c: CountryForces }) {
  const { flyToPoint, setup, world } = usePanel();
  const region = regionOf(world);
  const t = sheetTotals(c);
  const baseName = new Map(c.bases.map((b) => [b.id, b]));
  const side = sideOf(setup, c.mapId);
  return (
    <article className="sheet">
      <header className="sheet-head">
        <div>
          <h1>{c.name}</h1>
          <div className="muted">{c.forces}</div>
        </div>
        <div className="sheet-meta">
          {side && <span className={`pill side-${side.toLowerCase()}`}>{setup[side].name}</span>}
          <span className="pill">Forces as of {dateText(c.asOf)}</span>
          <span className={`pill ${c.approved ? "ok" : "wait"}`}>{c.approved ? `Approved ${dateText(c.approved)}` : "Waiting for your approval"}</span>
        </div>
      </header>
      <p className="sheet-summary">{c.summary}</p>

      <div className="tiles">
        <Tile label="Combat aircraft" t={t.combatAircraft} />
        <Tile label="Missiles, rockets and guided bombs" t={t.missiles} />
        <Tile label="Attack drones" t={t.attackDrones} />
        <Tile label="Interceptors" t={t.interceptors} />
        <Tile label="Warships" t={t.ships} />
        <div className="tile"><div className="tile-num">{t.bases}</div><div className="tile-label">Bases and sites</div></div>
      </div>

      <div className="sheet-cols">
        <section>
          <h2>Forces</h2>
          {GROUPS.map((g) => {
            const units = c.units.filter((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e && groupOf(e) === g; });
            const stocks = c.stocks.filter((s) => { const e = EQUIPMENT_BY_ID.get(s.equipment); return e && groupOf(e) === g; });
            if (!units.length && !stocks.length) return null;
            return (
              <div key={g} className="group">
                <h3>{GROUP_TITLES[g]}</h3>
                {units.length > 0 && (
                  <table>
                    <tbody>
                      {units.map((u) => {
                        const e = EQUIPMENT_BY_ID.get(u.equipment)!;
                        const b = baseName.get(u.base);
                        return (
                          <tr key={u.id}>
                            <td className="n"><Num s={u.count} /></td>
                            <td>
                              <div>{u.name}</div>
                              <div className="sub" title={e.summary}>{e.name}{b ? ` · ${b.name}` : ""}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {stocks.length > 0 && (
                  <table className="stocks">
                    <caption>In stock{g === "defence" ? " (interceptors)" : ""}</caption>
                    <tbody>
                      {stocks.map((s) => (
                        <tr key={s.equipment}>
                          <td className="n"><Num s={s.count} /></td>
                          <td title={EQUIPMENT_BY_ID.get(s.equipment)!.summary}>{EQUIPMENT_BY_ID.get(s.equipment)!.name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            );
          })}
        </section>

        <section>
          <h2>Strengths</h2>
          <ul>{c.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
          <h2>Weaknesses</h2>
          <ul>{c.weaknesses.map((s) => <li key={s}>{s}</li>)}</ul>
          <h2>Network</h2>
          <p className="stay"><b>{c.network.joins ?? "No network"}.</b> {c.network.how}{c.network.estimate ? " (Our judgement.)" : ""} <a href={c.network.source} target="_blank" rel="noreferrer">Source</a></p>
          {c.network.post && <p className="stay"><b>Command post: {postName(c.network.post.base, region.forces)}.</b> {c.network.post.what}{c.network.post.estimate ? " (Our judgement.)" : ""} <a href={c.network.post.source} target="_blank" rel="noreferrer">Source</a></p>}
          <p className="hint">In the game:</p>
          {c.lowFlight && <p className="stay"><b>Jets fly low.</b> {c.lowFlight.how} <a href={c.lowFlight.source} target="_blank" rel="noreferrer">Source</a></p>}
          <ul className="playbook">{networkLines(c, region.forces).map((s) => <li key={s}>{s}</li>)}</ul>
          <h2>How the computer plays it</h2>
          <ul>{c.doctrine.map((s) => <li key={s}>{s}</li>)}</ul>
          <p className="hint">In the game the computer does this with it (game settings, not measured facts):</p>
          <ul className="playbook">{playbookLines(c.playbook, (iso) => forceOf(world, iso)?.name ?? iso).map((s) => <li key={s}>{s}</li>)}</ul>
          <h2>What comes in</h2>
          {(c.supply ?? []).length === 0 ? <p className="hint">Nothing new reaches it during a war of a few days.</p> : (
            <table className="stocks supply">
              <caption>New missiles, drones and interceptors a day. During a war they arrive every morning.</caption>
              <tbody>
                {c.supply!.map((s) => (
                  <tr key={s.equipment}>
                    <td className="n">{s.perDay.value < 0.8 && !s.perDay.range ? <>1 in <Num s={{ ...s.perDay, value: Math.round(2 / s.perDay.value) / 2 }} /> days</> : <Num s={s.perDay} />}</td>
                    <td title={EQUIPMENT_BY_ID.get(s.equipment)?.summary}>{EQUIPMENT_BY_ID.get(s.equipment)?.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h2>How long it stays in the war</h2>
          <p className="stay"><b>{c.politics.stays ? "It never leaves." : `Support for the war at the start: ${c.politics.support} of 100. Hits on its soil lower it, and at 0 it leaves.`}</b> {c.politics.why}</p>
          {c.sinceThen.length > 0 && (
            <>
              <h2>{region.sinceHeading}</h2>
              <ul className="since">{c.sinceThen.map((s) => <li key={s}>{s}</li>)}</ul>
            </>
          )}
          <h2>Bases and sites</h2>
          <ul className="bases">
            {c.bases.map((b) => (
              <li key={b.id}>
                <button className="link" onClick={() => flyToPoint(b.lat, b.lon, 0.004)} title={`${b.lat.toFixed(3)}, ${b.lon.toFixed(3)}${b.note ? `\n${b.note}` : ""}`}>
                  <span className={`kind k-${b.kind}`}>{b.kind}</span>
                  <span>{b.name}{b.host ? ` (in ${b.occupied ? "occupied " : ""}${COUNTRY_BY_ID.get(ISO3_TO_NUMERIC[b.host] ?? "")?.name ?? b.host})` : ""}</span>
                </button>
              </li>
            ))}
          </ul>
          <h2>Sources</h2>
          <ul className="sources">
            {c.sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> <span className="muted">read {dateText(s.date)}</span></li>
            ))}
          </ul>
          <p className="hint">Hover a number to see its source and date; click it to open the source. "est." marks our own estimate where no public figure exists. Ranges show where sources disagree; the game uses the middle.</p>
        </section>
      </div>
    </article>
  );
}

/** Full-size capability sheets over the map, one tab per country. */
export function CapabilitySheets() {
  const { sheetId, openSheet, world } = usePanel();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") openSheet(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSheet]);
  const c = sheetId ? forceOnMap(world, sheetId) : undefined;
  if (!c) return null;
  return (
    <div className="sheets" role="dialog" aria-label="Capability sheets">
      <nav className="sheet-tabs">
        <div className="sheet-tabs-title">Capability sheets</div>
        {forcesOf(world).map((f) => (
          <button key={f.mapId} className={f.mapId === c.mapId ? "on" : ""} onClick={() => openSheet(f.mapId)}>
            <span>{f.name}</span>
            <span className={`tick ${f.approved ? "ok" : ""}`} title={f.approved ? "Approved" : "Waiting for approval"}>{f.approved ? "✓" : "•"}</span>
          </button>
        ))}
      </nav>
      <div className="sheet-scroll"><Sheet c={c} /></div>
      <button className="x sheet-close" onClick={() => openSheet(null)} aria-label="Close sheets">×</button>
    </div>
  );
}
