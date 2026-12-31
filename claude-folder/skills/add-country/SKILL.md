---
name: add-country
description: Add or update a country's forces, bases and stocks (its order of battle), and produce the capability sheet Jay approves.
---

# Add a country

A country is a data file in `src/data/countries/<iso3>.ts` (for example `irn.ts`, `are.ts`).
It uses only equipment that exists in the catalogue. Add missing equipment first with the
`add-equipment` skill.

## Steps

1. **Collect the order of battle from public sources**: squadrons and aircraft counts by type,
   air defence batteries by type, missile and drone forces, navy ships that matter (carriers,
   missile ships), and published stock estimates for missiles and interceptors. Search the web.
2. **Bases**: real name, position (latitude/longitude to 3 decimals, from a public map or
   encyclopedia), type (air, naval, missile, air defence site), and which units are there.
   Include foreign forces hosted there (for example US units at Al Dhafra in the UAE) in the
   file of the country that owns the units, with the host base id. A base on land it occupies in a
   war gets `host` and `occupied: true`. Army groups at a front and their reserves go in `src/data/armies/`
   (use `army.ts`): only what really stands there or can come within a day or two.
3. **Every number has `source`, `sourceDate` and a `range` when sources disagree.** Use the middle.
   Never exaggerate or understate. Recent public reporting can be months out of date; say so.
4. **Doctrine notes** for the computer opponent: what it protects first, how it answers attacks,
   which weapons it saves. Then turn them into the `playbook` (fields explained in
   `src/data/countries/playbook.ts`): posture, waves, air strikes, scouts, hiding, dummies, when it
   saves interceptors, which kinds of base it wants. These are game settings: say so to Jay. Never
   give a value to cities, oil or nuclear sites. Play a few wars against it before you call it done.
   Also fill in `supply` (what comes in a day, with sources) and `politics` (does it stay to the end,
   its support for the war at the start, and why): both show on the sheet.
5. **Validate**: run `npx vitest run`. The schema test checks unknown equipment ids, bases outside
   the country without a host agreement, and missing sources.
6. **Capability sheet**: produce a short readable summary (forces by type, bases, stocks, main
   strengths and weaknesses, the sources list) and show it to Jay. **The country is not used by
   other work until Jay approves the sheet.** Record the approval date in the file.
