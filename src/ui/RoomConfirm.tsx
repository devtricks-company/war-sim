import { usePick } from "./panel";

/**
 * Asks before a move puts a base over its room. The room is a soft limit: confirming sends the
 * units anyway and the base is then over its limit.
 */
export function RoomConfirm() {
  const c = usePick((s) => s.roomConfirm);
  const d = usePick((s) => s.deployment);
  const confirm = usePick((s) => s.confirmRoomMove);
  const cancel = usePick((s) => s.cancelRoomMove);
  if (!c) return null;
  const b = d.bases[c.baseId];
  const parts = c.moves.map((m) => { const u = d.units[m.unit]; return m.count && u && m.count < u.count ? `${m.count} of ${u.name}` : u?.name; });
  const what = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return (
    <div className="modal-back" onClick={cancel}>
      <div className="card modal room-confirm" role="dialog" aria-modal="true" aria-labelledby="room-confirm-h" onClick={(e) => e.stopPropagation()}>
        <h3 id="room-confirm-h" className="sub-h">Not enough room at {b?.name}</h3>
        <p>This base has a limit on how much equipment it can take.</p>
        <p className="status-line warn">{c.text}</p>
        <p>Send {what} there anyway? The base will be over its limit.</p>
        <div className="row">
          <button className="primary" onClick={confirm}>Send anyway</button>
          <button onClick={cancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
