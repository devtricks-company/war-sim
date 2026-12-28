import { visibleSides } from "./deployView";
import { usePanel } from "./panel";
import { intelSideOf } from "./store";

/** If you command countries on both sides: whose reports to show. */
export function SideSwitch() {
  const s = usePanel();
  if (visibleSides(s.setup).size < 2) return null;
  const side = intelSideOf(s);
  return (
    <div className="seg small" role="radiogroup" aria-label="Whose reports">
      {(["A", "B"] as const).map((x) => (
        <button key={x} role="radio" aria-checked={side === x} onClick={() => s.setIntelView(x)}>{s.setup[x].name}</button>
      ))}
    </div>
  );
}
