import type { MouseEvent, PointerEvent } from "react";
import { useUi } from "./store";

/**
 * Props for an icon button that opens the equipment drawer. It opens on press, not on release: while the clock runs,
 * lists re-sort (missions finish, counts change) and the row can move between press and release, which would lose the
 * click or open the wrong thing. Enter and Space still work, through the click with no mouse behind it (detail 0).
 */
export function opensSpec(open: () => void) {
  return {
    onPointerDown: (e: PointerEvent) => {
      e.stopPropagation();
      if (e.button === 0) open();
    },
    onClick: (e: MouseEvent) => {
      e.stopPropagation();
      if (e.detail === 0) open();
    },
  };
}

/**
 * True when the drawer shows this icon's equipment, so the icon is drawn as selected. With a unit, it must be that
 * unit; without one, the drawer must show the type itself (opened from a type list, not from one unit or mission).
 */
export function useSpecSelected(equipment: string, unit?: string): boolean {
  return useUi((s) => (unit ? s.specUnit === unit && s.specMission === null : s.specId === equipment && s.specUnit === null && s.specMission === null));
}
