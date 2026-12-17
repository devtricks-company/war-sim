import { useEffect, useRef } from "react";
import { COUNTRY_BY_ID } from "../data";
import { mountGlobe } from "../render";
import { countryFills, labelClasses } from "./colors";
import { baseMarkers, movementMarkers } from "./deployView";
import { launchDemoMissions } from "./demo";
import { missionDots, missionRoutes } from "./missionView";
import { useUi } from "./store";

export function GlobeCanvas() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const view = mountGlobe(ref.current, {
      onHover: (p, c) => useUi.getState().hoverEarth(p, c?.id ?? null),
      onClick: (p, c) => useUi.getState().clickEarth(p, c?.id ?? null),
      onBaseClick: (id) => useUi.getState().selectBase(id),
      onFrame: () => view.setMissionDots(missionDots(useUi.getState(), performance.now())),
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
    // Test hook: lets automated browser checks move the camera. Not used by the game itself.
    (window as unknown as { __warsimFlyTo?: unknown }).__warsimFlyTo = (lat: number, lon: number, altitude: number) =>
      view.flyTo({ lat, lon }, altitude);

    let last: ReturnType<typeof useUi.getState> | null = null;
    const sync = (s: ReturnType<typeof useUi.getState>) => {
      if (!last || s.setup !== last.setup || s.selectedId !== last.selectedId || s.hover.countryId !== last.hover.countryId) {
        view.paint({
          fills: countryFills(s.setup),
          hoveredId: s.hover.countryId && COUNTRY_BY_ID.has(s.hover.countryId) ? s.hover.countryId : null,
          selectedId: s.selectedId,
          labelClasses: labelClasses(s.setup),
        });
      }
      if (!last || s.measure !== last.measure || s.rings !== last.rings) view.setOverlays({ measure: s.measure, rings: s.rings });
      if (s.flyTo && s.flyTo !== last?.flyTo) view.flyTo(s.flyTo.target, s.flyTo.altitude);
      if (!last || s.mapStyle !== last.mapStyle) view.setStyle(s.mapStyle);
      if (!last || s.tool !== last.tool) view.setCursor(s.tool === "select" ? "default" : "crosshair");
      if (!last || s.deployment !== last.deployment || s.setup !== last.setup || s.selectedBaseId !== last.selectedBaseId) {
        view.setBases(baseMarkers(s.deployment, s.setup, s.selectedBaseId));
      }
      if (!last || s.deployment !== last.deployment || s.setup !== last.setup) view.setMovements(movementMarkers(s.deployment, s.setup));
      if (!last || s.world.missions !== last.world.missions || s.draft !== last.draft || s.selectedMissionId !== last.selectedMissionId || s.setup !== last.setup
        || Math.floor(s.world.timeS / 60) !== Math.floor(last.world.timeS / 60)) {
        view.setRoutes(missionRoutes(s));
      }
      last = s;
    };
    sync(useUi.getState());
    const unsub = useUi.subscribe(sync);
    return () => {
      unsub();
      view.dispose();
    };
  }, []);
  return <div className="globe" ref={ref} aria-label="Map" />;
}
