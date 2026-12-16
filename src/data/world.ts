/**
 * Country outlines from Natural Earth (public domain), 1:50 million scale, via the world-atlas package.
 * Ids are ISO 3166 numeric codes as strings ("364" is Iran). A few areas without a code get an "x-" id.
 */
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { MultiPolygon, Polygon as GeoPolygon } from "geojson";
import world from "world-atlas/countries-50m.json";
import { pointInPolygon, ringArea, ringCentroid, type Polygon } from "../shared/polygon";

export interface Country {
  readonly id: string;
  readonly name: string;
  readonly polygons: readonly Polygon[];
  /** [west, south, east, north] in degrees. */
  readonly bbox: readonly [number, number, number, number];
  /** Where to put the name: centre of the largest part. [lon, lat]. */
  readonly labelAt: readonly [number, number];
  /** Area of the largest part in square degrees, used to decide when a name fits on screen. */
  readonly labelArea: number;
}

/** Short names for long Natural Earth names, so labels fit. */
const SHORT_NAMES: Record<string, string> = {
  "United States of America": "United States",
  "United Arab Emirates": "UAE",
  "Dem. Rep. Congo": "DR Congo",
  "Central African Rep.": "Central African Rep.",
  "Bosnia and Herz.": "Bosnia and Herzegovina",
};

function slug(name: string): string {
  return "x-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function build(): Country[] {
  const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const fc = feature(topo, topo.objects.countries);
  const out: Country[] = [];
  const used = new Set<string>();
  for (const f of fc.features) {
    const g = f.geometry as GeoPolygon | MultiPolygon | null;
    if (!g) continue;
    const raw = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    const polygons: Polygon[] = raw.map((poly) => poly.map((ring) => ring.map((p) => [p[0]!, p[1]!] as const)));
    let w = 180, s = 90, e = -180, n = -90;
    let best: Polygon | undefined, bestArea = -1;
    for (const poly of polygons) {
      for (const [lon, lat] of poly[0] ?? []) {
        w = Math.min(w, lon); e = Math.max(e, lon); s = Math.min(s, lat); n = Math.max(n, lat);
      }
      const a = Math.abs(ringArea(poly[0] ?? []));
      if (a > bestArea) { bestArea = a; best = poly; }
    }
    const name = f.properties?.name ?? "Unknown";
    // Natural Earth gives Australia's code to a few small islands too; those get a name-based id.
    const iso = f.id !== undefined ? String(f.id) : undefined;
    const id = iso !== undefined && !used.has(iso) ? iso : slug(name);
    used.add(id);
    out.push({
      id,
      name: SHORT_NAMES[name] ?? name,
      polygons,
      bbox: [w, s, e, n],
      labelAt: ringCentroid(best?.[0] ?? []),
      labelArea: bestArea,
    });
  }
  return out;
}

export const COUNTRIES: readonly Country[] = build();
export const COUNTRY_BY_ID: ReadonlyMap<string, Country> = new Map(COUNTRIES.map((c) => [c.id, c]));

/** The country at a point, or undefined for sea. */
export function countryAt(lat: number, lon: number): Country | undefined {
  for (const c of COUNTRIES) {
    const [w, s, e, n] = c.bbox;
    if (lon < w || lon > e || lat < s || lat > n) continue;
    if (c.polygons.some((p) => pointInPolygon(lon, lat, p))) return c;
  }
  return undefined;
}
