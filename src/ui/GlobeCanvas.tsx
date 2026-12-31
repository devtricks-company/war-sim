import { closedBases } from "./Repairs";
import { useEffect, useRef } from "react";
import { COUNTRY_BY_ID, heldOutline, regionOf, sideOf, type Country } from "../data";
import { mountGlobe } from "../render";
import { NEUTRAL_COLOR, SIDE_COLORS, countryFills, labelClasses } from "./colors";
import { baseMarkers, markGoals, movementMarkers } from "./deployView";
import { launchDemoMissions } from "./demo";
import { coverageNow } from "./coverageView";
import { contactMarkers, intelRings, subMarkers, theatreBox, watchMarkers } from "./intelView";
import { capMarkers, fightPlayer } from "./capView";
import { interceptPlayer } from "./interceptView";
import { missionDots, missionRoutes, shownSides } from "./missionView";
import { frontAreas } from "./frontView";
import { modelOf } from "./modelView";
import { MAP_MS, followState } from "./panel";
import { intelSideOf, sidesOf, useUi } from "./store";
import { baseNear, countryNear } from "./placeView";
import { cloudCells, RECON_RULES, type LatLon } from "../sim";

/** How far beside a coast, in pixels, a click still picks the country. */
const NEAR_PX = 9;

export function GlobeCanvas() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const intercepts = interceptPlayer(), fights = fightPlayer();
    let looked = 0, turned = 0, turnedAt = 0;
    // While sides are picked, a few pixels beside a coast still mean that country.
    const country = (p: LatLon | null, c: Country | null) => {
      const s = useUi.getState();
      return (c ?? (p && !s.war && !s.turns && s.tool === "select" ? countryNear(p, NEAR_PX * view.kmPerPixel()) : null))?.id ?? null;
    };
    const view = mountGlobe(ref.current, {
      onHover: (p, c) => useUi.getState().hoverEarth(p, country(p, c)),
      onClick: (p, c) => useUi.getState().clickEarth(p, country(p, c)),
      onBaseClick: (id) => useUi.getState().selectBase(id),
      // A carrier or other ship at sea: its group opens on the right and the ship's drawer on the left.
      onShipClick: (baseId, unitId) => useUi.getState().selectShip(baseId, unitId),
      onMissionClick: (id) => {
        // Select it in Operations (if the player keeps the list shown) and open its drawer: photo, specification and what it is doing.
        useUi.setState({ selectedMissionId: id });
        const m = useUi.getState().world.missions[id];
        // An enemy flight or missile on your radar: the drawer says what the radar sees, not which unit sent it.
        if (m) useUi.getState().openSpec(m.equipment, shownSides(useUi.getState()).has(m.side) ? m.unit : undefined, id);
      },
      onUnitClick: (id) => {
        // Trucks with missiles: open the base they are going to.
        if (id.startsWith("haul:")) { const h = useUi.getState().world.hauls?.find((x) => x.id === id.slice(5)); if (h) useUi.getState().selectBase(h.to); return; }
        const u = useUi.getState().deployment.units[id];
        if (u) useUi.getState().openSpec(u.equipment, id);
      },
      onCloser: (at, by) => {
        // A few more turns of the wheel at the closest zoom go into the 3D view.
        const now = performance.now();
        turned = now - turnedAt > 900 ? by : turned + by;
        turnedAt = now;
        const s = useUi.getState(), id = turned > 350 && !s.build ? baseNear(s, at, 4) : null;
        if (id) { turned = 0; s.open3d({ base: id }); }
      },
      onFrame: () => {
        const s = useUi.getState(), now = performance.now();
        // Attacks your air defence is fighting off are drawn with the interceptors, and the rest as always.
        const x = intercepts(s, now, view.kmPerPixel());
        const rest = missionDots(s, now);
        // Air fights between patrols and attackers.
        const f = fights(s, now), shown = x.replaced.size ? [...rest.filter((d) => !d.id || !x.replaced.has(d.id)), ...x.dots] : rest;
        view.setMissionDots(f.dots.length ? [...shown, ...f.dots] : shown);
        view.setIntercepts(f.drawing.trails.length ? { trails: [...x.drawing.trails, ...f.drawing.trails], bursts: [...x.drawing.bursts, ...f.drawing.bursts], labels: [...x.drawing.labels, ...f.drawing.labels] } : x.drawing);
        // Zoomed in on a base: offer its 3D view.
        if (now - looked > 250) {
          looked = now;
          const c = view.middle(), near = c.km < 45 && !s.build ? baseNear(s, c, Math.max(2.5, c.km * 0.35)) : null;
          if (near !== s.near3d) useUi.setState({ near3d: near });
        }
      },
      onBaseDrop: (id, data) => {
        if (data.startsWith("unit:")) useUi.getState().moveUnitTo(data.slice(5), id);
      },
      onStreets: (credit) => useUi.setState({ streetsCredit: credit }),
      onPhotos: (photos) => useUi.setState({ photos }),
      onImagery: (r) =>
        useUi.setState({ imagery: "credit" in r ? { state: "ready", credit: r.credit } : { state: "error", message: r.error } }),
    }, {
      // Jay's own key, from .env.local on their computer (never committed). See README.
      esriKey: import.meta.env["VITE_ESRI_KEY"] as string | undefined,
    });

    // Test hook: launches about 50 missions at once to check the map stays smooth. Not used by the game itself.
    (window as unknown as { __warsimDemo?: unknown }).__warsimDemo = () => launchDemoMissions();
    // Test hook: lets automated browser checks give orders through the same store the panels use. Not used by the game itself.
    (window as unknown as { __warsimUi?: unknown }).__warsimUi = useUi;
    // Test hook: lets automated browser checks move the camera. Not used by the game itself.
    (window as unknown as { __warsimFlyTo?: unknown }).__warsimFlyTo = (lat: number, lon: number, altitude: number) =>
      view.flyTo({ lat, lon }, altitude);

    let last: ReturnType<typeof useUi.getState> | null = null, resting = false;
    const sync = (s: ReturnType<typeof useUi.getState>) => {
      if (!last || s.setup !== last.setup || s.selectedId !== last.selectedId || s.hover.countryId !== last.hover.countryId) {
        view.paint({
          fills: countryFills(s.setup),
          hoveredId: s.hover.countryId && COUNTRY_BY_ID.has(s.hover.countryId) ? s.hover.countryId : null,
          selectedId: s.selectedId,
          labelClasses: labelClasses(s.setup),
        });
      }
      if (!last || s.setup !== last.setup || s.world.region !== last.world.region) {
        view.setHeld((regionOf(s.world).held ?? []).map((h) => {
          const by = sideOf(s.setup, h.by);
          return { outline: heldOutline(h), front: h.front.map(([lat, lon]) => ({ lat, lon })), color: by ? SIDE_COLORS[by].ai : NEUTRAL_COLOR, label: h.name, labelAt: h.labelAt };
        }));
      }
      if (!last || s.setup !== last.setup || s.world.region !== last.world.region || s.world.land !== last.world.land) view.setFront(frontAreas(s.world, s.setup, sidesOf(s.setup)));
      if (!last || s.measure !== last.measure || s.rings !== last.rings) view.setOverlays({ measure: s.measure, rings: s.rings });
      // The map rests while a 3D view covers it.
      const covered = !!s.view3d || s.war3d || (s.model3d && modelOf(s) !== null);
      if (covered !== resting) view.rest((resting = covered));
      if (s.flyTo && s.flyTo !== last?.flyTo) view.flyTo(s.flyTo.target, s.flyTo.altitude);
      if (!last || s.mapStyle !== last.mapStyle) view.setStyle(s.mapStyle);
      if (!last || s.tool !== last.tool) view.setCursor(s.tool === "select" ? "default" : "crosshair");
      const side = intelSideOf(s);
      const intel = s.world.intel[side];
      const lastIntel = last ? last.world.intel[intelSideOf(last)] : null;
      const minute = Math.floor(s.world.timeS / 600) !== (last ? Math.floor(last.world.timeS / 600) : -1);
      if (!last || s.deployment !== last.deployment || s.setup !== last.setup || s.selectedBaseId !== last.selectedBaseId
        || intel !== lastIntel || s.selectedContactId !== last.selectedContactId || minute || s.intelView !== last.intelView || s.specUnit !== last.specUnit || s.specContact !== last.specContact || s.world.repairs !== last.world.repairs || s.world.repairFirst !== last.world.repairFirst || s.world.isr !== last.world.isr || s.world.cap !== last.world.cap || s.world.sea?.contacts !== last.world.sea?.contacts || s.build?.scenario !== last.build?.scenario || s.war?.campaign !== last.war?.campaign) {
        view.setBases([...markGoals(baseMarkers(s.deployment, s.setup, s.selectedBaseId, intel.contacts, s.specUnit, closedBases(s)), s), ...contactMarkers(s), ...subMarkers(s), ...watchMarkers(s), ...capMarkers(s)]);
      }
      if (!last || intel !== lastIntel || s.draft !== last.draft || s.photoDraft !== last.photoDraft || s.squadDraft !== last.squadDraft || s.strike !== last.strike || minute || s.world.missions !== last.world.missions || s.intelView !== last.intelView || s.world.isr !== last.world.isr || s.world.cap !== last.world.cap || s.world.sea?.contacts !== last.world.sea?.contacts) {
        view.setIntelRings(intelRings(s));
      }
      if (!last ? s.showSeen : s.showSeen !== last.showSeen || (s.showSeen && (minute || s.intelView !== last.intelView || s.setup !== last.setup))) view.setCoverage(coverageNow(s));
      const block = Math.floor(s.world.timeS / (RECON_RULES.weatherBlockH * 3600));
      if (!last || s.showClouds !== last.showClouds || s.setup !== last.setup || block !== Math.floor(last.world.timeS / (RECON_RULES.weatherBlockH * 3600))) {
        const box = theatreBox(s);
        view.setClouds(s.showClouds && box ? cloudCells(s.world, s.world.timeS, box) : [], 1);
      }
      if (!last || s.deployment !== last.deployment || s.setup !== last.setup || s.specUnit !== last.specUnit) {
        view.setMovements(movementMarkers(s.deployment, s.setup, s.specUnit, s.world.hauls));
      }
      if (!last || s.world.missions !== last.world.missions || s.draft !== last.draft || s.strike !== last.strike || s.selectedMissionId !== last.selectedMissionId || s.setup !== last.setup
        || Math.floor(s.world.timeS / 60) !== Math.floor(last.world.timeS / 60)) {
        view.setRoutes(missionRoutes(s));
      }
      last = s;
    };
    sync(useUi.getState());
    const unsub = followState(MAP_MS, sync);
    return () => {
      unsub();
      view.dispose();
    };
  }, []);
  return <div className="globe" ref={ref} aria-label="Map" />;
}
