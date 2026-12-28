/**
 * Country outlines from Natural Earth (public domain), 1:50 million scale, via the world-atlas package.
 * Ids are ISO 3166 numeric codes as strings ("364" is Iran). A few areas without a code get an "x-" id.
 */
import { feature, mergeArcs } from "topojson-client";
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Polygon as TopoPolygon, Topology } from "topojson-specification";
import type { MultiPolygon, Polygon as GeoPolygon } from "geojson";
import world from "world-atlas/countries-50m.json";
import { pointInPolygon, ringArea, ringCentroid, type Polygon, type Ring } from "../shared/polygon";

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

type World = Topology<{ countries: GeometryCollection<{ name: string }> }>;

/**
 * Natural Earth draws who holds a place, so it gives Crimea to Russia. The game draws it as part of Ukraine,
 * as the UN General Assembly does (resolution 68/262, 27 March 2014).
 */
function withCrimeaInUkraine(topo: World): World {
  const all = topo.objects.countries.geometries;
  const russia = all.find((g): g is TopoMultiPolygon<{ name: string }> => g.id === "643" && g.type === "MultiPolygon");
  const ukraine = all.find((g): g is TopoMultiPolygon<{ name: string }> => g.id === "804" && g.type === "MultiPolygon");
  const isCrimea = (arcs: number[][]) => {
    const outline = feature(topo, { type: "Polygon", arcs } satisfies TopoPolygon).geometry as GeoPolygon;
    return pointInPolygon(34.1, 44.95, outline.coordinates.map((ring) => ring.map((p) => [p[0]!, p[1]!] as const))); // Simferopol
  };
  const crimea = russia?.arcs.find(isCrimea);
  if (!russia || !ukraine || !crimea) throw new Error("Crimea is not a part of its own in the map data");
  const joined = mergeArcs(topo, [ukraine, { type: "Polygon", arcs: crimea }]);
  const geometries = all.map((g) => (g === russia ? { ...russia, arcs: russia.arcs.filter((a) => a !== crimea) } : g === ukraine ? { ...ukraine, arcs: joined.arcs } : g));
  return { ...topo, objects: { countries: { ...topo.objects.countries, geometries } } };
}

function build(): Country[] {
  const topo = withCrimeaInUkraine(world as unknown as World);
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

/**
 * An outline that crosses the 180th meridian (eastern Russia, Fiji) jumps from 180 to -180 there, and read
 * as it is, that jump is an edge right around the world. For looking up a point its longitudes run on instead
 * (180, 181, 182 ...). Null for every other outline, and for Antarctica's, which goes around the pole.
 */
function acrossDateLine(poly: Polygon): Polygon | null {
  let crosses = false;
  const rings = poly.map((ring) => {
    let shift = 0, jumps = 0;
    const out = ring.map(([lon, lat], i) => {
      const before = i ? ring[i - 1]![0] : lon;
      if (Math.abs(lon - before) > 180) { shift += lon < before ? 360 : -360; jumps++; }
      return [lon + shift, lat] as const;
    });
    if (jumps && shift === 0) crosses = true;
    return shift === 0 ? out : ring;
  });
  return crosses ? rings : null;
}
const DATE_LINE: ReadonlyMap<Polygon, Polygon> = new Map(COUNTRIES.flatMap((c) => c.polygons.flatMap((p) => {
  const q = acrossDateLine(p);
  return q ? [[p, q] as const] : [];
})));

/**
 * Each ring of an outline with its own box, and its edges sorted into bands of one degree of latitude. Whether a
 * point is inside depends only on the edges at its latitude, so a look at one band gives the same answer as a look at
 * them all (pointInRing), many times faster. Ships and submarines ask this for every stretch of water they sail.
 */
interface BandedRing { box: readonly [number, number, number, number]; south: number; bands: readonly Float64Array[] }
function bandsOf(ring: Ring): BandedRing {
  let w = 540, s = 90, e = -540, n = -90;
  for (const [lon, lat] of ring) { w = Math.min(w, lon); e = Math.max(e, lon); s = Math.min(s, lat); n = Math.max(n, lat); }
  const south = Math.floor(s);
  const lists: number[][] = Array.from({ length: Math.max(0, Math.floor(n) - south + 1) }, () => []);
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if (yi === yj) continue;
    for (let k = Math.floor(Math.min(yi, yj)); k <= Math.floor(Math.max(yi, yj)); k++) lists[k - south]!.push(xi, yi, xj, yj);
  }
  return { box: [w, s, e, n], south, bands: lists.map((l) => Float64Array.from(l)) };
}
function inBands(lon: number, lat: number, b: BandedRing): boolean {
  const [w, s, e, n] = b.box;
  if (lon < w || lon > e || lat < s || lat > n) return false;
  const edges = b.bands[Math.floor(lat) - b.south]!;
  let inside = false;
  for (let i = 0; i < edges.length; i += 4) {
    const yi = edges[i + 1]!, yj = edges[i + 3]!;
    if (yi > lat !== yj > lat && lon < ((edges[i + 2]! - edges[i]!) * (lat - yi)) / (yj - yi) + edges[i]!) inside = !inside;
  }
  return inside;
}

/** The rings of an outline in bands, made when first asked for. The first is the outline itself, the others are holes. */
const banded = new Map<Polygon, readonly BandedRing[]>();
function inOutline(lon: number, lat: number, p: Polygon): boolean {
  const straight = DATE_LINE.get(p);
  let rings = banded.get(p);
  if (!rings) banded.set(p, rings = (straight ?? p).map(bandsOf));
  const [outer, ...holes] = rings;
  const inside = (x: number) => !!outer && inBands(x, lat, outer) && !holes.some((h) => inBands(x, lat, h));
  return inside(lon) || (!!straight && (inside(lon + 360) || inside(lon - 360)));
}

/** The country at a point, or undefined for sea. */
export function countryAt(lat: number, lon: number): Country | undefined {
  for (const c of COUNTRIES) {
    const [w, s, e, n] = c.bbox;
    if (lon < w || lon > e || lat < s || lat > n) continue;
    if (c.polygons.some((p) => inOutline(lon, lat, p))) return c;
  }
  return undefined;
}
