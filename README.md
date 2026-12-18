# War Sim (working title)

A browser war simulation game: you see what your side believes, and the truth after the battle.
The plan is in `ROADMAP.md` in the project files. Steps 1 and 2 are built: the project foundation, and the theatre map with coalition setup.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install      # once
npm run dev      # starts the game, open the address it prints (usually http://localhost:5173)
```

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests, including the architecture check |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Makes the production version in `dist/` |
| `npm run check` | All three of the above, in order |
| `npm run fetch-streets` | Downloads the street map packs for the built-in cities into `public/streets/` |
| `npm run fetch-cities` | Rebuilds the city list in `src/data/cities.json` from Natural Earth (already included, rarely needed) |
| `npm run fetch-imagery` | Downloads NASA satellite imagery again into `public/imagery/` (already included, rarely needed) |

## Folders

| Folder | What lives there | May import |
|---|---|---|
| `src/sim` | The simulation engine. Runs in a Web Worker, in tests and later on a server | `shared`, `data`, `zod` |
| `src/render` | The three.js globe and everything drawn on it | anything |
| `src/ui` | React panels, Zustand interface state | anything |
| `src/data` | Equipment catalogue (`equipment/`), country forces (`countries/`), map data and their Zod schemas | `shared`, `zod` |
| `src/shared` | Types and geo math used by both sides | nothing from the others |
| `tests` | Vitest tests | anything |
| `scripts` | Project tools, such as the architecture check | Node only |

`tests/boundaries.test.ts` fails if anything in `src/sim` imports from `render` or `ui`, imports
three.js, React or any other package except Zod, or uses `window`, `document` or other browser globals.

## Pinned versions

TypeScript 7.0.2, Vite 8.4.4, Vitest 5.1.2, React 19.3.1, three 0.187.0, Zustand 5.1.0, Zod 4.6.7,
world-atlas 2.0.2 (Natural Earth country outlines, public domain), topojson-client 3.1.0.
Exact versions, no `^`, so every install is the same. `package-lock.json` pins the rest.

## Equipment and countries

- `src/data/equipment/`: about 100 weapon types (aircraft, drones, missiles, rockets, air defence, ships, satellites, radars). Every real-world number stores its source, the date it was read, and a range when sources disagree (the game uses the middle).
- `src/data/countries/<iso3>.ts`: one file per country: bases with positions, units, stocks, strengths, weaknesses, how the computer plays it, and what changed since. The example war's numbers describe 27 Feb 2026, the day before the 2026 Iran war.
- In the game: **Capability sheets** in the top bar, or click a country and choose **Open capability sheet**. Hover a number to see its source; "est." marks our own estimate.
- `approved` in each country file holds the date Jay approved its sheet, or `null` while waiting.

## Bases and deployment

- Countries in the war show their bases on the map (✈ air base, ⚓ port, M missiles, D air defence, ⛴ group at sea). The number is how many aircraft are there. Enemy bases show, but not what is in them.
- Click a base to see its units and how full it is. Drag a unit onto another base, or press **Move** and click the base. The game says how long the move takes, or why it is not allowed (no room, wrong kind of base, not your side, no transport aircraft, still being built).
- Carrier groups: click the group, press **Sail group…**, click a point at sea. Its aircraft go with it.
- **Build base** in the top bar: a forward air base on your own or an allied country's land, ready after 3 days.
- The rules (room at bases, speeds, build time) are in `RULES` at the top of `src/sim/deployment.ts`. They are game rules, not real-world figures.

## Clock and missions

- **▶ / ❚❚** (or the space bar) starts and stops the clock. Speeds: real time, 10×, 1 game minute per second, 10 minutes per second, 1 hour per second. **+1 h / +6 h / +1 day** jump ahead.
- Click a base, then **Mission** on an aircraft or drone unit (strike, patrol or reconnaissance), or **Fire** on a missile unit or warship. Click the target on the map or on an enemy base. The clock pauses while you plan.
- The plan shows take-off, time over the target, time home and the lowest fuel. Too far for the fuel: a tanker of your side is added and sent to a refuelling point, or the plan is refused with the reason (out of range, cannot refuel in the air, not enough aircraft ready, no missiles left).
- The **Operations** list at the bottom shows every mission with its status, next waypoint, time to target and fuel. Click one to follow it.
- Rules (preparation time, turnaround, fuel reserve, fighters per tanker) are in `MISSION_RULES` in `src/sim/missions.ts`. Missions are timetables, so the clock can jump hours at once and stay exact.
- Test hook: `window.__warsimDemo()` in the browser console launches about 50 missions at once.

## Reconnaissance

Each side sees only what its sensors have found (`src/sim/recon.ts`). Enemy bases built before the
war are on the map, but not what is in them. Missile launchers and air defence batteries leave their
base, hide within 40 to 60 km of it and move every 8 to 12 hours, so what you saw gets old.

- **Satellites** (Photo button): a photo on the next pass that can see the point. Optical satellites
  are blind at night and under cloud (the clouds on the map are the game's weather). Radar satellites
  see through both. A photo covers 10 to 30 km.
- **Aircraft**: RC-135 hears air defence radars 400 km away and fixes them to about 5 km. U-2 sees
  160 km wide. AWACS and E-2D show enemy aircraft, drones and cruise missiles around them.
- **Drones**: watch a point for hours and see launchers move, but fly slowly and can be shot down.
- Enemy air defence shoots at reconnaissance flights in its reach; every loss says why, with the numbers.
- The Reconnaissance button opens the list of what you found, how sure you are, how old it is, and the log.

Chances and times are in `RECON_RULES`; cloud by latitude is in `src/data/weather.ts`.

## Strike planning

The Strike button (or "Strike this" on a contact or enemy base) opens the strike planner
(`src/sim/strike.ts`, `src/ui/StrikePlanner.tsx`).

1. Pick targets: click found launchers, air defence, enemy bases, or any point on the map.
2. The game suggests a package: strike flights from the nearest bases with the right weapons, ship
   missiles against fixed targets, suppression flights against known air defence covering the target,
   escorts when enemy fighters can reach it, and tankers where fuel needs them.
3. Change it in a few clicks: swap the unit, change the number of aircraft or the weapon, add a flight
   (for example from a carrier) or an escort, or remove one.
4. Every flight and missile is timed to one time on target. Earliest, +15 min, +1 h move it.
5. Read the warnings (known air defence on the way, neutral airspace, old or rough target
   information, low stock) and launch. You can run several operations at once.

Weapons hit only if the target is really where you believed it was: launchers move every few hours,
and a radar-signal fix (about 5 km) mostly misses. Results show in Operations, on the contact and in
both sides' logs. Weapon loads are in `src/data/equipment/loadouts.ts`; rules in `STRIKE_RULES`.
Air defence does not fire at strike aircraft yet (step 8).

## Air defence and the enemy's answer

Air defence now fights back (`src/sim/defence.ts`). The chances are simple, rounded game values in
`DEFENCE_RULES`, the same for every country. They are not tuned to match any real attack.

- Missiles and drones that reach a target meet the defending side's air defence, layer by layer:
  fighters first (against slow drones and cruise missiles, if there was time to scramble), then
  long, medium and short range systems, then point defence. Each threat meets one system per layer.
- Each battery or ship has limited ready rounds, reloads after a while, uses up its country's stock,
  and can only engage so many threats at once, so big salvos get more through.
- Strike aircraft can be shot down on the way; a jamming aircraft nearby halves the chance.
- The computer answers strikes (`src/sim/opponent.ts`, `OPPONENT_RULES`): an hour or more after it is
  struck, it fires a wave of missiles and drones at your military bases and ships, timed to arrive
  together, then waits a few hours. It never targets cities.
- The Results button lists incoming waves, every strike and enemy salvo that landed, and your losses.
  "Why?" shows every shot with its numbers.

## Satellite imagery

`public/imagery/` holds NASA Blue Marble: Next Generation imagery (public domain), downloaded from
NASA EOSDIS GIBS by `scripts/fetch-imagery.ts`: the whole Earth at about 10 km per pixel and the
Middle East at about 1 km per pixel. The game ships these files itself, so it never depends on
another company's map server. Credit is shown on screen in satellite view.

## Street map

Zoom in below about 300 km and the globe shows an OpenStreetMap street map: roads, buildings,
water, parks, airports and names. Doha and Abu Dhabi with Al Dhafra Air Base ship with the game in
`public/streets/` (plain .json packs), so they work offline and in the preview link. Everywhere else, the game loads
tiles from OpenFreeMap (free, no account) while it runs, so it needs internet there.
Data © OpenStreetMap contributors (ODbL); credit is shown on screen.

## Close-up satellite photos (Esri, optional)

On the Satellite view, below about 300 km, the game can stream real photos sharp enough to see
houses, from Esri World Imagery. You need your own free key; without one, the game simply uses
the NASA imagery and street map above.

1. Create a free account at https://location.arcgis.com/ and make an API key with access to
   **Basemaps** (Location services). Optionally restrict the key to `http://localhost:5173`.
2. Copy `.env.example` to `.env.local` in this folder and put the key after `VITE_ESRI_KEY=`.
   `.env.local` stays on your computer: git ignores it. Never put the key in any other file.
3. Restart `npm run dev`, choose Satellite, and zoom in.

Cost: 2 million tiles a month are free, then $0.15 per 1,000 (https://location.arcgis.com/pricing/,
checked 16 Dec 2026). One screen is about 49 tiles, and tiles load only when the view stops
moving. Keep an eye on usage in your ArcGIS dashboard.

Rules: the "Powered by Esri" credit stays on screen, and photos are not saved to disk. A build
made with a key has the key inside it, so never publish a `dist/` folder built on your computer.
The preview link is built without a key and cannot show these photos.
