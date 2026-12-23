import type { Photo } from "./photos";
import { BASE_PHOTO_LIST } from "./base-photo-list";
import { BASE_SATELLITE_FROM, BASE_SATELLITE_LIST, BASE_SATELLITE_TO } from "./base-satellite-list";

/**
 * Photos for the base drawer: the base itself, equipment photographed at that base, and equipment in a
 * country's own colours. The list is written by `npm run fetch-base-photos` from the choices in
 * scripts/base-photos.json; every picture is freely licensed and keeps its author and licence.
 * Each base on land also has a satellite picture, made by `npm run fetch-base-satellite`.
 */
export interface BasePhoto extends Photo {
  /** What the picture shows, where and when, in our own words. */
  caption: string;
}

/** The base id without its country: Al Udeid is one place, whether the US or Qatar owns the unit there. */
const place = (baseId: string) => baseId.slice(baseId.indexOf(":") + 1);

const SATELLITE = new Set(BASE_SATELLITE_LIST);
const month = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });

/** The place from above, about 7.5 by 5 km. Air defence sites and groups at sea have none: they have no fixed place. */
function satellitePhoto(p: string): BasePhoto | undefined {
  if (!SATELLITE.has(p)) return undefined;
  return {
    file: `photos/bases/sat-${p}.jpg`,
    title: "Harmonized Landsat Sentinel-2, 30 m per pixel",
    author: "NASA EOSDIS GIBS, with changed Copernicus Sentinel data 2025",
    license: "Free to use",
    licenseUrl: null,
    page: "https://www.earthdata.nasa.gov/data/projects/hls",
    caption: `From space, about 7.5 km across. Clear days from ${month(BASE_SATELLITE_FROM)} to ${month(BASE_SATELLITE_TO)} ${BASE_SATELLITE_TO.slice(0, 4)} put together.`,
  };
}

/**
 * Pictures of the base itself, those from the ground first. Keys: "al-udeid", "al-udeid#2". Where two countries
 * use one short name for different places ("ISR:ad-south", "SAU:ad-south"), the key is the whole id.
 */
export function basePhotos(baseId: string): readonly BasePhoto[] {
  const p = BASE_PHOTO_LIST[baseId] ? baseId : place(baseId);
  return [BASE_PHOTO_LIST[p], BASE_PHOTO_LIST[`${p}#2`], BASE_PHOTO_LIST[`${p}#3`], satellitePhoto(place(baseId))].filter((x): x is BasePhoto => !!x);
}

/** This type of equipment photographed at this base, by the country that keeps it there. Key: "USA:al-udeid|f-15e". */
export function photoAtBase(baseId: string, equipment: string): BasePhoto | undefined {
  return BASE_PHOTO_LIST[`${baseId}|${equipment}`];
}

/** This type of equipment in this country's service. Key: "SAU|typhoon". */
export function photoOfCountry(iso3: string, equipment: string): BasePhoto | undefined {
  return BASE_PHOTO_LIST[`${iso3}|${equipment}`];
}
