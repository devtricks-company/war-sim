# War Sim (working title)

A strategic coalition war game in the browser. Real countries, real equipment, real capabilities,
but simple enough to start a war within one minute. Phases: setup, deploy, reconnaissance, strike,
defend, then a truth replay. The full plan is `../ROADMAP.md` (in `H:\command-operation`).

## How we work

- **One roadmap step at a time.** Each step ends with something Jay can open and test.
  Start the next step only after Jay confirms the current one. Update the Progress table in
  `ROADMAP.md` when a step is built and when it is confirmed.
- Jay wants Claude to build everything and show the result in detail: what to look at, what
  changed, and how it meets the step's "Done when".
- Write to Jay in plain, simple English. Short sentences. No jargon without a short explanation.
- Keep it simple for players. Every feature is checked against: a new player is in a war within
  one minute and understands it within ten. Prefer defaults and few clicks over options.

## Commands

```bash
npm install          # once
npm run dev          # start the game at http://localhost:5173
npm test             # Vitest, includes the architecture test
npm run typecheck    # tsc --noEmit
npm run build        # production build in dist/
npm run check        # typecheck, test and build, in order. Must pass before a step is "built"
```

Node.js 22.12 or newer. Package versions are pinned exactly (no `^`). Check npm for the current
version before adding a package, and pin it.

## Folders and the architecture rule

| Folder | Contents | May import |
|---|---|---|
| `src/sim` | Simulation engine. Runs in a Web Worker, in tests, later on a server | `shared`, `data`, `zod` |
| `src/render` | three.js globe and everything drawn on it; the close 3D view of a base in `base3d/`, of one aircraft, weapon or ship in `model3d/`, and the films of what it does and of every engagement in `model3d/film/` (only what the war decided, or a marked demonstration); light and surfaces of all 3D views in `look/` | anything |
| `src/audio` | Sound effects, music, radio voices, volume settings | nothing from the other folders |
| `src/ui` | React panels, Zustand interface state | anything |
| `src/data` | Equipment, country, region and scenario data with Zod schemas | `shared`, `zod` |
| `src/shared` | Types and geo math used by both sides | nothing from the other folders |
| `server` | Account server: players, logins, saved games. Runs inside Vite (`npm run dev`) | `shared`, `zod`, Node only |
| `tests` | Vitest tests | anything |
| `scripts` | Project tools such as the architecture check | Node only |

`tests/boundaries.test.ts` fails if `src/sim` imports `render`, `ui`, three.js, React, any package
except Zod, or uses `window`, `document` or other browser globals. Never weaken this test to make
something pass. Move the code instead.

## Rules that protect the project

1. **The simulation never imports the map, the panels or the browser.**
2. **Each side's knowledge is separate from the truth.** The screen gets only what the player's
   side has found. The truth is sent only after the war.
3. **Same war, same seed, same orders gives the same result** in every browser. The engine uses
   its own seeded random generator and its own trig functions, never `Math.random`, and not
   `Math.sin`/`Math.cos` for anything that affects results. Display code may use `Math`.
4. **Every result stores its reasons.** "Why?" shows real numbers from the simulation.
5. **Equipment, countries, regions and scenarios are data, not code.** Adding a ship or a country
   means adding a file that passes its Zod schema. No country names in engine code.
6. **Every real-world number has a source and a date.** See "Realism" below.
7. A shared link stores the scenario, seed, orders and `ENGINE_VERSION`. Bump the version when
   rules change results.
8. **Saved games hold the whole `World` as plain data.** Keep it that way: no classes, Maps, Sets or functions in it.
   New fields of `World` and `War` are optional, so that games saved before still open (`src/ui/savegame.ts`).
9. **Nobody attacks before the war begins.** A new kind of attack asks `tooEarly(w)`, and one that fires by itself
   asks `beforeWar(w)` (`src/sim/prewar.ts`). Times on the screen come from `formatClock` (`src/ui/clock.ts`).

## Realism

- Use only public sources: official statements, reputable reference works, think-tank reports,
  well-sourced encyclopedias. Write our own entries. Never copy tables from copyrighted books.
- Every number stores `source`, `sourceDate` and, where sources disagree, a `range`. Use the middle
  of the range. Never exaggerate or understate either side, and apply the same rules to both.
- Units are groups (a squadron, a battery, a carrier strike group), not single radars or missiles.
- Combat uses chances per threat class (ballistic, hypersonic/manoeuvring, cruise, drone, aircraft)
  with clear modifiers (saturation, jamming, weather, warning time). Check the model against
  published results of real attacks before trusting it.
- Jay approves each country's capability sheet before other work builds on it.

## Code style

- TypeScript strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. No `any`.
- Small pure functions in `sim`, `shared` and `data`, each with tests. Test the simulation by
  numbers, not by eye.
- Distances and positions in metres and degrees, 64-bit on the CPU. Draw relative to the camera
  to avoid 32-bit jitter close to the ground.
- Comments explain why, in plain English.
- The clock makes a new world ten times a second. Panels read the state with `usePanel()` or `usePick()`
  (`src/ui/panel.ts`), never with `useUi()`, so they are drawn again only when something they show changes.
  On the map, write to the page only what changed (`src/render/keep.ts`).
- Never walk through all units (or all missions) for each base: free play has over 500 bases and 1,200
  units. Make one list by base and keep it by `deployment.units`, as `unitsAt` does (`src/sim/deployment.ts`).
- In a 3D view, shaders write linear light and end with `#include <tonemapping_fragment>` and
  `#include <colorspace_fragment>`: the picture is developed at the end (`src/render/look/lens.ts`). Bright things
  are brighter than 1. New equipment gets its surfaces from `paint.ts` by its material name, nothing else to do.

## Checking visual work

After a visual change, build and look at it: run `npm run build`, serve `dist/` with
`npx vite preview`, and take a screenshot (headless Chrome works; a WebGL screenshot is sometimes
blank on the first try, so retake it before assuming a bug). The preview artifact for Jay is
republished from `dist/` after each step.
