import { EQUIPMENT_BY_ID, forcesOf, loadsFor } from "../data";
import { knownType } from "./intelView";
import { shownSides } from "./missionView";
import { intelSideOf, type useUi } from "./store";

type State = ReturnType<typeof useUi.getState>;

/** What the drawer shows, as the 3D view needs it. */
export interface ModelOf {
  id: string;
  /** Whose colours it wears, ISO alpha-3. */
  country: string;
  /** Weapons this country has for it, from the published figures (not what is left now). All of them when nothing is known. */
  arms: readonly string[];
  /** The weapon this very flight carries, when your side knows it. */
  weapon: string | null;
  /** A missile in the air rather than its launcher. */
  missile: boolean;
}

/** The item in the open drawer, or null when nothing is open or your side does not know what it is: then there is nothing to show in 3D either. Pure. */
export function modelOf(s: Pick<State, "specId" | "specUnit" | "specMission" | "specContact" | "world" | "deployment" | "setup" | "intelView" | "war">): ModelOf | null {
  const contact = s.specContact ? s.world.intel[intelSideOf(s)].contacts[s.specContact] : undefined;
  if (s.specContact && !contact) return null;
  const id = contact ? knownType(contact) : s.specId;
  if (!id || !EQUIPMENT_BY_ID.has(id)) return null;
  const mission = s.specMission ? s.world.missions[s.specMission] : undefined;
  const country = contact?.country ?? mission?.country ?? (s.specUnit ? s.deployment.units[s.specUnit]?.country : undefined) ?? ownerOf(s, id);
  // What an enemy flight carries does not show on radar.
  const weapon = mission && shownSides(s).has(mission.side) ? mission.aim?.weapon ?? null : null;
  const all = [...loadsFor(id).map((l) => l.weapon), ...((e) => (e.kind === "launcher" ? e.loads.map((l) => l.weapon) : []))(EQUIPMENT_BY_ID.get(id)!)], stocks = forcesOf(s.world).find((c) => c.id === country)?.stocks ?? [], own = all.filter((w) => stocks.some((x) => x.equipment === w));
  return { id, country, arms: own.length ? own : all, weapon, missile: mission?.kind === "missile" };
}

/** Whose colours a type wears when it was opened from a list: the country that makes it, or the first one here that uses it. */
function ownerOf(s: Pick<State, "world">, id: string): string {
  const made = EQUIPMENT_BY_ID.get(id)!.origin, users = forcesOf(s.world).filter((c) => c.units.some((u) => u.equipment === id) || c.stocks.some((x) => x.equipment === id)).map((c) => c.id);
  return users.includes(made) ? made : users[0] ?? made;
}

/** Changes when the player turns to the map or to another window: the 3D view covers those, so it makes way. The end of the war is not in it: its last fight is shown first. Pure. */
export function elsewhere(s: Pick<State, "tool" | "draft" | "strike" | "photoDraft" | "raidDraft" | "squadDraft" | "reconOpen" | "opsOpen" | "suppliesOpen" | "movingUnitId" | "sailingBaseId" | "sailingUnitId" | "flyTo" | "sheetId" | "build" | "scenariosOpen" | "leftOpen" | "rightOpen" | "war">): string {
  return [s.tool, s.draft?.mode, !!s.strike, !!s.photoDraft, !!s.raidDraft, !!s.squadDraft, s.reconOpen, s.opsOpen, s.suppliesOpen, s.movingUnitId, s.sailingBaseId, s.sailingUnitId, s.flyTo?.n, s.sheetId, !!s.build, s.scenariosOpen, s.leftOpen, s.rightOpen, s.war?.phase === "ended" ? "playing" : s.war?.phase].join("|");
}
