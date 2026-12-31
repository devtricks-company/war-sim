import { BUILD_KINDS, isControlled, type BuildKind } from "../data";
import { RULES, beforeWar, roomText } from "../sim";
import { BASE_ICON } from "./deployView";
import { usePanel } from "./panel";

/** The kinds of base you can build, in the order of the list: what they are called and what they are for. */
export const BUILD_TEXT: Record<BuildKind, { label: string; use: string }> = {
  air: { label: "Air base", use: "Fighters, bombers, tankers, drones and cargo aircraft fly from here." },
  naval: { label: "Naval base", use: "Ships take on new missiles here. It needs a coast." },
  army: { label: "Ground forces base", use: "Tanks, guns and infantry wait here for the front." },
  artillery: { label: "Artillery base", use: "HIMARS, M270 and other launchers fire from here. Guns wait here for the front." },
  missile: { label: "Missile base", use: "Many missile and drone launchers, with their own air defence." },
  "air-defence": { label: "Air defence site", use: "Patriot, THAAD and other batteries, and radars." },
};

const builds = (h: number) => (h < 48 ? `${h} hours` : `${h / 24} days`);

/** The button in the map tools. */
export function BuildControl() {
  const { setup, deployment, tool, startBuild } = usePanel();
  const mine = Object.entries(deployment.countries).filter(([, c]) => isControlled(setup, c.mapId));
  if (mine.length === 0) return null;
  const on = tool === "build";
  return <button aria-pressed={on} onClick={() => startBuild(on ? null : mine[0]![0])} title="Build a new air, naval, ground forces, artillery or missile base, or an air defence site">🏗 Build base</button>;
}

/** Build base: which kind, which of your countries builds it, and then a click on the map. Once the kind is chosen the list closes, so that it does not lie over the place where you want the base. */
export function BuildPanel() {
  const { setup, deployment, world, war, build, tool, builder, buildKind, startBuild } = usePanel();
  if (tool !== "build" || !builder) return null;
  const mine = Object.entries(deployment.countries).filter(([, c]) => isControlled(setup, c.mapId)).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const leftH = war?.phase === "playing" && !beforeWar(world) ? (war.status.endS - world.timeS) / 3600 : Infinity;
  const built = Object.values(deployment.bases).filter((b) => b.built && b.country === builder).length;
  return (
    <div className="card build-panel">
      <div className="row-between">
        <h3 className="sub-h">Build a new base</h3>
        <button className="x" onClick={() => startBuild(null)} aria-label="Close">×</button>
      </div>
      {mine.length > 1 && (
        <label className="field">Built by
          <select value={builder} onChange={(e) => startBuild(e.target.value, buildKind)} aria-label="Country that builds">
            {mine.map(([iso, c]) => <option key={iso} value={iso}>{c.name}</option>)}
          </select>
        </label>
      )}
      <div className="build-kinds" role="radiogroup" aria-label="Kind of base">
        {(buildKind ? [buildKind] : BUILD_KINDS).map((k) => {
          const rule = RULES.build[k], late = rule.hours > leftH;
          return (
            <button key={k} role="radio" aria-checked={buildKind === k} onClick={() => startBuild(builder, k)} title={`Room for ${roomText(k)}. At least ${rule.spacingKm} km from any other base.`}>
              <span className="build-icon" aria-hidden>{BASE_ICON[k]}</span>
              <span><b>{BUILD_TEXT[k].label}</b><span className="sub">{BUILD_TEXT[k].use}</span><span className={`sub${late ? " warn-text" : ""}`}>{build ? "Ready from the start" : `Ready in ${builds(rule.hours)}${late ? ": this war ends before that" : ""}`}</span></span>
            </button>
          );
        })}
      </div>
      {buildKind && <button className="build-other" onClick={() => startBuild(builder)}>Choose another kind</button>}
      <p className="hint">{buildKind ? <b className="build-next">{buildKind === "naval" ? "Now click on a coast of your own or an allied country." : "Now click on land in your own or an allied country."}</b> : "Choose a kind of base first. Then click on the map."}{built > 0 ? ` ${deployment.countries[builder]!.name} has built ${built} of ${RULES.maxBuiltPerCountry} bases.` : ""}</p>
    </div>
  );
}
