import { CAP_RULES, CAP_TARGETS, type AirGear, type CapTarget } from "../sim";

const TARGET_NAME: Record<CapTarget, string> = { aircraft: "Aircraft", drone: "Drones", cruise: "Cruise missiles" };

/** One missile in a list: "AIM-120D AMRAAM · 4 each · fires within 87 km". Short, so that it fits in the list. */
export function gearLine(g: AirGear, each = true): string {
  return `${g.name}${each ? ` · ${g.per} each` : ""} · fires within ${g.reachKm} km`;
}

/** What is special about a missile, in one sentence; nothing for the ordinary ones. */
export function gearHint(g: AirGear | undefined): string | null {
  if (!g?.id) return null;
  if (g.seeker === "infrared") return "It homes on heat: as good against stealth aircraft as against any other, but only from close by.";
  if (g.seeker === "semi-active") return "An older missile: the fighter must keep its radar on the target, so fewer hit.";
  return null;
}

/**
 * The missile a patrol takes and what it goes for: one list and three boxes.
 * `choices`: the missiles to pick from, the usual one first. `usual`: the words for "no choice" when the
 * fighters are not known yet (a standing patrol); without it the first of the list is the default.
 */
export function GearChoice({ choices, weapon, engage, onWeapon, onEngage, usual }: {
  choices: readonly AirGear[];
  weapon: string | null;
  engage: readonly CapTarget[];
  onWeapon(id: string | null): void;
  onEngage(xs: CapTarget[]): void;
  usual?: string;
}) {
  const picked = choices.find((g) => g.id === weapon) ?? (usual ? undefined : choices[0]);
  const hint = gearHint(picked);
  const toggle = (x: CapTarget) => onEngage(CAP_TARGETS.filter((k) => (k === x ? !engage.includes(k) : engage.includes(k))));
  return (
    <div className="patrol-gear">
      {choices.length > 0 ? (
        <label className="field stack">Air-to-air missile
          <select value={picked?.id ?? ""} onChange={(ev) => onWeapon(ev.target.value || null)} aria-label="Air-to-air missile">
            {usual && <option value="">{usual}</option>}
            {choices.map((g) => <option key={g.id} value={g.id ?? ""}>{gearLine(g, !usual)}</option>)}
          </select>
        </label>
      ) : <p className="hint">{CAP_RULES.missiles} air-to-air missiles each, fired within {CAP_RULES.reachKm} km. There is no list of missiles for this type.</p>}
      {hint && <p className="hint">{hint}</p>}
      <div className="row gear-targets" role="group" aria-label="What the patrol goes for">
        <span className="muted">Goes for</span>
        {CAP_TARGETS.map((x) => (
          <label key={x} className="check">
            <input type="checkbox" checked={engage.includes(x)} disabled={engage.includes(x) && engage.length === 1} onChange={() => toggle(x)} />
            {TARGET_NAME[x]}
          </label>
        ))}
      </div>
    </div>
  );
}
