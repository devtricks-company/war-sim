import { useEffect, useRef } from "react";
import { mountGlobe } from "../render";

export function GlobeCanvas() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const view = mountGlobe(ref.current);
    return () => view.dispose();
  }, []);
  return <div className="globe" ref={ref} aria-label="Globe" />;
}
