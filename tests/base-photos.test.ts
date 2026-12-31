import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, basePhotos, sideOf } from "../src/data";
import { BASE_PHOTO_LIST } from "../src/data/base-photo-list";
import { BASE_SATELLITE_LIST } from "../src/data/base-satellite-list";
import { createGame } from "../src/sim";

const d = createGame(1, FORCES).deployment;
const ids = Object.keys(d.bases);

describe("base photos", () => {
  it("are saved under public/, freely licensed and credited", () => {
    for (const [key, p] of Object.entries(BASE_PHOTO_LIST)) {
      expect(existsSync(`public/${p.file}`), p.file).toBe(true);
      expect(p.license, key).toMatch(/^(public domain|pd|cc0|cc by|attribution|ogl)/i);
      expect(p.page, key).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(p.caption.length, key).toBeGreaterThan(10);
    }
    const listed = new Set([...Object.values(BASE_PHOTO_LIST).map((p) => p.file), ...BASE_SATELLITE_LIST.map((p) => `photos/bases/sat-${p}.jpg`)]);
    expect(readdirSync("public/photos/bases").map((f) => `photos/bases/${f}`).sort()).toEqual([...listed].sort());
  });

  it("show every friendly base on land from above, except air defence sites and armies at the front, which have no one place", () => {
    for (const b of Object.values(d.bases)) {
      const side = sideOf(GULF_EXAMPLE, d.countries[b.country]!.mapId);
      const fixed = !b.atSea && b.kind !== "air-defence" && b.kind !== "front";
      if (side === "A") expect(basePhotos(b.id).some((p) => p.file.includes("/sat-")), b.id).toBe(fixed);
    }
  });

  it("belong to a real base, or to a country, and to equipment that is really there", () => {
    for (const key of Object.keys(BASE_PHOTO_LIST)) {
      const [where, equipment] = key.split("|") as [string, string | undefined];
      if (!equipment) {
        const place = where.replace(/#\d$/, "");
        expect(ids.some((id) => id === place || id.endsWith(`:${place}`)), key).toBe(true);
        continue;
      }
      expect(EQUIPMENT_BY_ID.has(equipment), key).toBe(true);
      const units = Object.values(d.units).filter((u) => u.equipment === equipment);
      if (where.includes(":")) expect(units.some((u) => u.base === where), key).toBe(true);
      else expect(units.some((u) => u.country === where), key).toBe(true);
    }
  });

  it("never show one country's site for another's with the same short name", () => {
    expect(BASE_PHOTO_LIST["ad-south"]).toBeUndefined();
    expect(basePhotos("SAU:ad-south").map((p) => p.title)).not.toContain(BASE_PHOTO_LIST["ISR:ad-south"]?.title);
  });
});
