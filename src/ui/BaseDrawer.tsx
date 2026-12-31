import { usePanel, usePick } from "./panel";
import { useEffect, useMemo, useState } from "react";
import { COUNTRY_BY_ID, EQUIPMENT_BY_ID } from "../data";
import { roomUsed, unitsAt } from "../sim";
import { equipmentIcon } from "../render";
import { GROUPS, basesHere, capabilities, facilities, inventory, isFriendlyBase, placePhotos, type CapabilityId, type Item } from "./baseView";
import { formatDuration } from "./deployView";
import { opensSpec, useSpecSelected } from "./opensSpec";
import { PhotoCredit } from "./PhotoCredit";
import { formatClock } from "./clock";


export const BASE_KIND: Record<string, string> = {
  air: "Air base", naval: "Naval base", missile: "Missile base", "air-defence": "Air defence site", army: "Army base", artillery: "Artillery base",
  command: "Command centre", nuclear: "Nuclear site", oil: "Oil and gas site", front: "Army group at the front",
};

const CAP_ICON: Record<CapabilityId, string> = { strike: "🎯", guard: "✈", fire: "🚀", defend: "🛡", warn: "📡", see: "👁", sea: "🌊", listen: "👂", jam: "📶", refuel: "⛽", airlift: "📦", space: "🛰", launches: "🔥", boats: "🚤", sink: "🚢", subs: "🌀", asw: "🔎", land: "⚔", coast: "⚓" };

/**
 * The base drawer: opens on the left when one of your side's bases is clicked. A photo of the real
 * place, what the base can do, and everything there as photo cards. A card opens the equipment
 * drawer; its "Back" button returns here. Orders (move, mission, cargo) stay in the panel on the right.
 */
export function BaseDrawer() {
  const { specBase, specId, specContact, closeSpec, world, setup, deployment: d } = usePanel();
  const shown = specBase && !specId && !specContact ? d.bases[specBase] : undefined;
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeSpec(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [!shown, closeSpec]);
  const bases = useMemo(() => (shown && isFriendlyBase(world, setup, shown.id) ? basesHere(world, setup, shown.id) : []), [shown?.id, world, setup]);
  const items = useMemo(() => inventory(world, bases), [world, bases]);
  const can = useMemo(() => capabilities(world, bases), [world, bases]);
  const b = bases[0];
  if (!b) return null;

  const owners = bases.map((x) => d.countries[x.country]!.name);
  const shared = bases.length > 1;
  const host = COUNTRY_BY_ID.get(b.hostMapId)?.name;
  const inbound = bases.flatMap((x) => unitsAt(d, x.id).inbound);
  const parts = facilities(world, setup, b);
  const used = roomUsed(d, b.id);
  const room = ([["aircraft", "aircraft"], ["ships", "ships"], ["airDefence", "air defence batteries"], ["launchers", "launchers"]] as const).filter(([k]) => b.capacity[k] > 0);

  return (
    <aside className="spec-drawer base-drawer" role="dialog" aria-label={`Everything at ${b.name}`}>
      <div className="spec-drawer-head">
        <div>
          <div className="big">{b.name}</div>
          <div className="muted">{b.atSea ? "Group at sea" : BASE_KIND[b.kind]} · {owners.join(" and ")}{!b.atSea && host && !owners.includes(host) ? `, in ${b.occupied ? "occupied " : ""}${host}` : ""}</div>
        </div>
        <button className="x" onClick={closeSpec} aria-label="Close">×</button>
      </div>
      <div className="spec-drawer-body" key={b.id}>
        <PlacePhoto baseId={b.id} />
        {shared && <p className="hint">{owners.join(" and ")} share this airfield, so everything of both is shown.</p>}

        <h3 className="sub-h">What this {b.atSea || b.kind === "front" ? "group" : "base"} can do</h3>
        {can.length === 0 ? <p className="hint">Nothing now: no aircraft, air defence or launchers are here.{b.kind === "air" ? " It is an open airfield: move aircraft here with Bring forces here, on the right." : ""}</p> : (
          <ul className="cap-list">
            {can.map((c) => (
              <li key={c.id}>
                <span className="cap-icon" aria-hidden>{CAP_ICON[c.id]}</span>
                <span><b>{c.title}</b><span className="cap-text">{c.text}</span><span className="sub">{c.by}</span></span>
              </li>
            ))}
          </ul>
        )}

        {items.length === 0 && <><h3 className="sub-h">Equipment</h3><p className="hint">No equipment is stationed here now.</p></>}
        {GROUPS.map((g) => {
          const list = items.filter((x) => x.group === g);
          return list.length === 0 ? null : (
            <section key={g}>
              <h3 className="sub-h">{g} <span className="group-n">{list.reduce((n, x) => n + x.count, 0).toLocaleString("en-GB")}</span></h3>
              <div className="eq-cards">{list.map((x) => <ItemCard key={x.key} x={x} owner={shared ? d.countries[x.country]?.name : undefined} />)}</div>
            </section>
          );
        })}

        {inbound.length > 0 && (
          <>
            <h3 className="sub-h">On the way here</h3>
            <ul className="units">
              {inbound.map((u) => (
                <li key={u.id}><span className="cnt">{u.count}</span><span className="nm">{EQUIPMENT_BY_ID.get(u.equipment)?.name ?? u.name}<span className="sub">arrives in {formatDuration(u.move!.arriveS - d.timeS)} ({formatClock(u.move!.arriveS)})</span></span></li>
              ))}
            </ul>
          </>
        )}

        {parts.length > 0 && (
          <>
            <h3 className="sub-h">Parts of the base</h3>
            <div className="dmg-parts">{parts.map((p) => <span key={p.name} className={`chip${p.hits ? " hit" : ""}`}>{p.name}{p.hits ? <b> · hit ×{p.hits}</b> : null}</span>)}</div>
            <p className="hint">Room for {room.map(([k, label]) => `${b.capacity[k]} ${label} (${used[k]} used)`).join(", ")}.</p>
          </>
        )}
        <p className="hint">Click a picture for its full specification. Numbers are game estimates from public sources; see Country forces.</p>
      </div>
    </aside>
  );
}

/** The photo of the place, with small pictures to switch between when there are more. */
function PlacePhoto({ baseId }: { baseId: string }) {
  const b = usePick((s) => s.deployment.bases[baseId])!;
  const flyToPoint = usePick((s) => s.flyToPoint);
  const photos = placePhotos(b);
  const [at, setAt] = useState(0);
  const p = photos[at] ?? photos[0];
  if (!p) {
    return (
      <div className="spec-photo none place-none">
        <span className="hint">{b.built ? "Built during this war: no photo." : b.kind === "air-defence" ? "These batteries stand in several places, so there is no one picture." : b.kind === "front" ? "The troops stand along the whole front, so there is no one picture." : `No photo of this ${b.atSea ? "group" : "place"} yet.`}</span>
        <button onClick={() => flyToPoint(b.lat, b.lon, 0.004)}>See it on the map</button>
      </div>
    );
  }
  return (
    <figure className="spec-photo place">
      <img src={p.file} alt={p.caption} />
      <figcaption><span className="cap">{p.caption}</span><PhotoCredit p={p} /></figcaption>
      {photos.length > 1 && (
        <div className="place-thumbs">
          {photos.map((x, i) => <button key={x.file} aria-pressed={i === at} onClick={() => setAt(i)} title={x.caption}><img src={x.file} alt={x.caption} /></button>)}
        </div>
      )}
    </figure>
  );
}

const TAKEN = { base: "Taken here", country: "", type: "" } as const;

function ItemCard({ x, owner }: { x: Item; owner: string | undefined }) {
  const openSpec = usePick((s) => s.openSpec);
  const selected = useSpecSelected(x.equipment, x.unit ?? undefined);
  const title = [x.photo?.caption, x.units.length > 1 ? x.units.join(", ") : null, "Click for its specification"].filter(Boolean).join(". ");
  return (
    <button className={`eq-card${selected ? " selected" : ""}`} title={title} {...opensSpec(() => openSpec(x.equipment, x.unit ?? undefined))}>
      <span className="eq-pic">
        {x.photo ? <img src={x.photo.photo.file} alt="" loading="lazy" /> : <span className="eq-sil" dangerouslySetInnerHTML={{ __html: equipmentIcon(x.equipment) }} />}
        <span className="eq-n">{x.count.toLocaleString("en-GB")}</span>
        {x.photo && TAKEN[x.photo.of] && <span className="eq-tag">{TAKEN[x.photo.of]}</span>}
      </span>
      <span className="eq-name">{x.name}</span>
      <span className="sub">{owner ? `${owner} · ` : ""}{x.fact}{x.busy ? ` · ${x.busy} on missions` : ""}</span>
    </button>
  );
}
