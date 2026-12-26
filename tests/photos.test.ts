import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, PHOTOS } from "../src/data";

describe("equipment photos", () => {
  it("are for equipment in the catalogue, saved under public/, with a free licence and a credit", () => {
    for (const [id, p] of Object.entries(PHOTOS)) {
      expect(EQUIPMENT_BY_ID.has(id), id).toBe(true);
      expect(existsSync(`public/${p.file}`), p.file).toBe(true);
      expect(p.license, id).toMatch(/^(public domain|pd|cc0|cc by|attribution|ogl|godl-india)/i);
      expect(p.page, id).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    }
  });
});
