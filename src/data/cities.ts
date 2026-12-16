/**
 * Cities and towns for map labels: every place with at least 100,000 people, plus every national
 * capital. Source: Natural Earth 1:10m Populated Places v5.1.2 (public domain), downloaded
 * 16 Dec 2026. Rebuilt by `npm run fetch-cities`.
 */
import { z } from "zod";
import raw from "./cities.json";

export interface City {
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  /** Metropolitan population (Natural Earth pop_max). */
  readonly population: number;
  /** 2 national capital, 1 province capital, 0 neither. */
  readonly capital: 0 | 1 | 2;
  /** Web map zoom (256 px tiles) from which Natural Earth suggests showing the name. */
  readonly minZoom: number;
  /** ISO 3166 two-letter country code ("-99" where Natural Earth has none). */
  readonly iso2: string;
}

const RowSchema = z.tuple([
  z.string().min(1),
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
  z.number().int().nonnegative(),
  z.union([z.literal(0), z.literal(1), z.literal(2)]),
  z.number().min(0).max(12),
  z.string(),
]);
const FileSchema = z.object({ source: z.string(), rows: z.array(RowSchema) });

/** Biggest first. */
export const CITIES: readonly City[] = FileSchema.parse(raw).rows.map(
  ([name, lat, lon, population, capital, minZoom, iso2]) => ({ name, lat, lon, population, capital, minZoom, iso2 }),
);
