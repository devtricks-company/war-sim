---
name: add-region
description: Add a new region with its own war (for example the Taiwan Strait), made only of data files.
---

# Add a region

A region is `src/data/regions/<name>.ts` and one line in `src/data/regions/index.ts`. The engine never
names a region or a country: if you need new engine code for a region, stop and ask why.

## Steps

1. **Country files** for everyone who fights, with the `add-country` skill. Reuse a file that exists with
   `inPlay(COUNTRY, [base ids], { fields that differ in this war })` instead of copying it.
2. **Missing equipment** with the `add-equipment` skill. Search the catalogue first.
3. **The region file**: name and one sentence for the start screen, map view, cloud chance by latitude with
   a source, daylight for the season, and `dated` (what the numbers describe).
4. **The wars**: one of 3 days and one of 7. Two attack goals the attacker can reach against the computer in
   about half of the wars, and the limits. Briefings for both sides: neutral, a hypothetical war, no cities.
5. **Map**: sea lane points for its ports (`sealanes.ts`), ISO codes (`iso.ts`), a satellite picture
   (`scripts/fetch-imagery.ts`).
   Land that one country holds inside another: `held` in the region file (who holds which part of a country, the
   front line, the date and sources) and `occupied: true` on the bases that stand there. See `ukraine.ts`.
   Armies that face each other: `fronts` in the region file (sectors, `src/data/fronts.ts`) and a base of kind
   `front` on either side of each sector in the country files. See `baltic.ts` and `src/data/armies/`.
6. **Free play**: add the region to `PARTS` in `src/data/regions/world.ts`. A country that already has a file in
   another region needs `together` there, so that nothing is counted twice.
   A region can be in free play only, without a war: see `caribbean.ts`.
7. **Test**: `npx vitest run tests/regions.test.ts tests/free-play.test.ts`. Then let the computer play both sides over 16 seeds and
   set the goals from that. Check that the Persian Gulf war still gives the same results.
