import type * as THREE from "three";
import type { BaseMarker } from "./globe";

/**
 * Writing to the page costs far more than looking: after every write the browser works out and paints the labels
 * again, also when the new value is the old one. So these write only what changed.
 */
const movedTo = new WeakMap<HTMLElement, string>();
export function moveTo(el: HTMLElement, transform: string): void {
  if (movedTo.get(el) === transform) return;
  movedTo.set(el, transform);
  el.style.transform = transform;
}
export function show(el: HTMLElement, on: boolean): void {
  const v = on ? "" : "none";
  if (el.style.display !== v) el.style.display = v;
}
export function setClass(el: HTMLElement, cls: string): void { if (el.className !== cls) el.className = cls; }
export function setText(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }

/** A line on the map: its name, what it was made from, and how to make it. */
export interface KeptLine { readonly key: string; readonly from: readonly unknown[]; readonly make: () => THREE.Line }

/** Lines that stay on the map from one update to the next: only new ones are made, and only those that are gone are thrown away. */
export class LineKeeper {
  private kept = new Map<string, { from: readonly unknown[]; line: THREE.Line }>();
  constructor(private readonly group: THREE.Group) {}
  show(lines: readonly KeptLine[]): void {
    const next = new Map<string, { from: readonly unknown[]; line: THREE.Line }>();
    for (const l of lines) {
      let key = l.key;
      while (next.has(key)) key += "'";
      const was = this.kept.get(key);
      const same = !!was && was.from.length === l.from.length && was.from.every((x, i) => x === l.from[i]);
      const ln = same ? was.line : l.make();
      if (!same) this.group.add(ln);
      next.set(key, { from: l.from, line: ln });
    }
    for (const [key, k] of this.kept) if (next.get(key)?.line !== k.line) { this.group.remove(k.line); k.line.geometry.dispose(); }
    this.kept = next;
  }
}

/** True when two lists of base icons look the same on the map. */
export function sameMarkers(a: readonly BaseMarker[], b: readonly BaseMarker[]): boolean {
  return a.length === b.length && a.every((x, i) => {
    const y = b[i]!;
    return x.id === y.id && x.lat === y.lat && x.lon === y.lon && x.cls === y.cls && x.badge === y.badge && x.name === y.name && x.icon === y.icon
      && x.svg === y.svg && x.priority === y.priority && x.lead === y.lead && x.leadSelected === y.leadSelected
      && (x.ships?.length ?? 0) === (y.ships?.length ?? 0) && (x.ships ?? []).every((sh, k) => { const o = y.ships![k]!; return sh.unit === o.unit && sh.name === o.name && sh.svg === o.svg && sh.selected === o.selected; });
  });
}
