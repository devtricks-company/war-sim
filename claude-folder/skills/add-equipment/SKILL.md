---
name: add-equipment
description: Add or change an aircraft, missile, drone, air defence system, ship, sensor or satellite in the equipment catalogue, with sourced real-world figures.
---

# Add equipment to the catalogue

Equipment is data, not code. One entry per type, in `src/data/equipment/`, checked by its Zod schema.

## Steps

1. **Check it is not already there.** Search `src/data/equipment/` for the name and its variants
   (for example "PAC-3", "Patriot PAC-3 MSE"). Change the existing entry instead of adding a twin.
2. **Collect figures from public sources only.** Official manufacturer or government pages,
   reputable reference works, think-tank reports (for example CSIS Missile Threat), well-sourced
   encyclopedias. Search the web; do not rely on memory for numbers.
3. **Write our own entry.** Never copy a table or text from a copyrighted book or database,
   including CMO's.
4. **For every number, store `source` (URL or title), `sourceDate`, and a `range` when sources
   disagree.** Use the middle of the range as the value. If no public figure exists, say so in a
   `note` and use a clearly marked estimate.
5. **Fit the game's level of detail.** What the game needs, depending on the kind:
   - Aircraft: role, speed, combat radius, payload slots, radar cross-section class, sensors.
   - Missiles and drones: threat class (ballistic, hypersonic/manoeuvring, cruise, drone), range,
     speed, warhead class, guidance, whether it can be jammed.
   - Air defence: engagement range and altitude per threat class, chance to hit per threat class,
     launchers per battery, interceptors per launcher, reload time, radar range.
   - Sensors and satellites: what they detect (emitting radars, air picture, ground images),
     range, revisit time, weather limits. Drones and aircraft whose radar follows moving vehicles get
     `movingTargetRadar`; satellites that see missile launches are kind `warning-satellite`.
   Leave out detail the game does not use.
6. **Same rules for every side.** Do not round one country's systems up and another's down.
7. **Give it a 3D model.** Every type and every weapon in a loadout needs a shape in `src/render/model3d/`: often a line in
   `FRAME` (`catalog.ts`) that uses the drawing of its family is enough. `tests/model3d.test.ts` fails without one. Look at it
   in the game (View in 3D in its drawer), also in action: its demonstrations come from `film/demos.ts` by kind and role, and
   `tests/film.test.ts` plays them.
8. **Test.** Run `npx vitest run` (the schema test loads every file). Add a test when the entry
   is used by a combat result, for example a chance-to-hit check.
9. **Report to Jay** in plain words: what was added, the key numbers, and the sources with dates.
