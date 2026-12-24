import { useUi } from "./store";

/**
 * Asks before a move puts a base over its room. The room is a soft limit: confirming sends the
 * units anyway and the base is then over its limit.
 */
export function RoomConfirm() {
  const c = useUi((s) => s.roomConfirm);
  const d = useUi((s) => s.deployment);
  const confirm = useUi((s) => s.confirmRoomMove);
  const cancel = useUi((s) => s.cancelRoomMove);
  if (!c) return null;
  const u = d.units[c.unitId];
  const b = d.bases[c.baseId];
  const what = c.count && u && c.count < u.count ? `${c.count} of ${u.name}` : u?.name;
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
