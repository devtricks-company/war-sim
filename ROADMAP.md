# War simulator roadmap

*"Command Operation" is only the folder name for now. See [The name](#the-name).*

**Goal:** an original war simulation game that runs in the browser and competes with Command: Modern Operations (CMO). Not a copy of it.

**How we work:** one step at a time. Each step ends with something you can open and test. The next step starts only after you confirm the current one.

Last updated: 16 December 2026.

## Progress

| Step | Name | Size | Status |
|---|---|---|---|
| 0 | Research and roadmap | S | Waiting for your confirmation |
| | **Phase A: prove the idea** | | |
| 1 | Project foundation | S | Not started |
| 2 | Globe and our own visual style | M | Not started |
| 3 | Simulation engine with a timeline | L | Not started |
| 4 | Units and orders | M | Not started |
| 5 | Detection and belief | L | Not started |
| 6 | Weapons and combat | L | Not started |
| 7 | First playable battle | M | Not started |
| | *Decision point: real players test it* | | |
| | **Phase B: build the game** | | |
| 8 | Enemy commander and missions | L | Not started |
| 9 | Learning and "Why?" | M | Not started |
| 10 | Air operations and more equipment | L | Not started |
| 11 | Submarine warfare | L | Not started |
| 12 | Campaign | L | Not started |
| | *Public alpha in the browser* | | |
| | **Phase C: compete** | | |
| 13 | Battle builder and sharing | L | Not started |
| 14 | Multiplayer | L | Not started |
| 15 | Land, terrain and weather | L | Not started |
| 16 | 3D battle view, sound and music | L | Not started |
| 17 | Release | L | Not started |

Sizes are relative to each other (S, M, L), not time estimates.

---

## The game

> **You never see the battlefield. You see what your side believes. When the battle ends, you see the truth.**

### Three things that make it ours

**1. Belief against truth**
- An enemy is not a symbol with a question mark. It is an area on the map that shows where it could be. The area grows while you are blind and shrinks when a sensor finds something.
- You decide with incomplete information, and you can be wrong. You can also make the enemy wrong, with decoys, silence and false signals.
- After the battle, the game plays it again with both sides visible: what you believed next to what was real. This is the moment players will talk about and share.

**2. Rewind, branch and share**
- Go back to any moment of a battle, change one decision, and compare the two results.
- Any battle, replay or challenge is a link. "I lost this fleet in 12 minutes. Can you save it?" The other person clicks and plays, with nothing to install.

**3. Deep, but understandable**
- Every result answers "Why?": why this missile missed, why this ship was not detected, what would change it.
- You give intentions ("protect this ship", "find the submarine, stay silent") and can control details when you want to.
- A new player should be in a battle within one minute and understand it within ten.

### What we will not do
- Compete on the number of units. CMO has years of work in its database.
- Copy CMO's database, scenarios, texts, screen layout or icons.
- Sell basic features separately.

---

## The market

Prices and platforms are from Steam on 16 December 2026.

| Game | Position | Opening for us |
|---|---|---|
| Command: Modern Operations | The deepest simulation. $79.99 plus 27 add-ons, Windows only, 40 GB | Hard to learn, dated interface, expensive |
| Sea Power | Beautiful 3D naval battles. $49.99, early access since 2024 | Players complain most about bugs and weak AI, and want a dynamic campaign |
| Modern Naval Warfare | Submarine simulator. $59.99, early access since May 2026 | You command one submarine, not a whole force |
| Battlespace Command | Announced by MicroProse: land, air and sea strategy | Not judged yet. Watch it |
| OpenFront | Simple browser strategy game. Its developer claims 1 million monthly web players | Proves browser strategy can reach many people. It is not a simulation |

**What CMO players complain about most**, from one [AI-made summary of Steam reviews](https://vaporlens.app/app/1076160/command_modern_operations): steep learning curve, expensive add-ons, outdated tutorials, dated interface, and needing a separate paid program for the 3D view. They praise the realism, the editors and the community scenarios, so we need our own answer to those too.

**Multiplayer is not a gap.** CMO released [real-time multiplayer](https://store.steampowered.com/news/app/1076160/view/667252228600367253) on 6 October 2026. Our advantage must be joining by link, not just having it.

**The expert audience is small.** On one quiet-hour check (07:07 UTC), Steam showed 48 people in CMO, 819 in Sea Power and 449 in WARNO. One check proves little, but it suggests that taking CMO's players is not enough. We also need people who find CMO too hard or too expensive.

**Main risk:** the scope is very large. This is why step 7 is a small, complete game that real players test before we build the rest.

---

## Technical decisions

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict mode | A large simulation needs strong types |
| Build | Vite | Fast, simple, good Web Worker support |
| 3D | three.js with `WebGLRenderer` | You asked for WebGL. Sources disagree on whether three.js's WebGPU renderer is ready for production |
| Interface | React and Zustand | Many panels, tables and forms |
| Simulation | Plain TypeScript in a Web Worker | The map stays smooth while the simulation works hard |
| Unit symbols | Our own design, with NATO symbols ([milsymbol](https://www.npmjs.com/package/milsymbol), MIT) as an option | Our own look for new players, a familiar one for experts |
| Detailed terrain (step 15) | [3d-tiles-renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache 2.0) | Streams map and elevation tiles in three.js |
| Tests | Vitest | The simulation must be proven by tests, not by eye |
| Data checking | Zod | Catches mistakes in equipment and battle files |
| Saves | IndexedDB | Works without a server |
| Desktop version (step 17) | Electron | The same game on Steam, with the same browser engine for every player |

Current versions on npm: three 0.187.0, 3d-tiles-renderer 0.5.5, milsymbol 3.0.6, TypeScript 7.0.2, Vite 8.4.4, Vitest 5.1.2, React 19.3.1, Zustand 5.1.0. We pin exact versions in step 1.

### Architecture

```
Main thread                              Web Worker
+---------------------------+            +------------------------------+
| React panels              |  orders -> | Simulation engine            |
| three.js globe, symbols   |            |  truth: the real battle      |
| Input (mouse, keyboard)   | <- belief  |  belief: what each side knows|
+---------------------------+            |  timeline: snapshots, orders |
              \                          +------------------------------+
               \                                /
                shared: types, equipment, geo math
```

Rules that protect the project:

1. **The simulation never imports three.js, React or anything from the browser page.** It can then run in tests and on a server.
2. **Truth and belief are separate from the first day.** The screen receives only what the player's side believes. The truth is sent only after the battle.
3. **Same battle, same seed, same orders gives the same result, in every browser.** Rewind and share links depend on this. `Math.sin` and `Math.cos` can differ between browsers ([example](https://codeberg.org/perplexdotgg/bounce/issues/8)), so the engine uses its own versions.
4. **A shared link stores the battle, the seed, the orders and the engine version.** When we change the rules, old links must still play on the version that made them.
5. **Every result stores its reasons.** "Why?" reads real numbers from the simulation, never a guessed explanation.
6. **Equipment is data, not code.** Adding a ship means adding a file.

### Known hard problems

| Problem | Plan |
|---|---|
| Rewinding a long battle | Save a snapshot every few minutes, then replay the orders from the nearest one |
| Fast weapons skip past targets in large time steps. [CMO had this problem too](https://www.slitherine.com/news/command-war-planner-general-improvements-and-user-interface) | Longer steps in quiet periods, 1 s or shorter in combat, and calculate the closest point inside each step |
| Showing belief areas that are correct and easy to read | Try two or three versions early in step 5 and keep the clearest |
| Graphics cards use 32-bit numbers, only accurate to about 0.5 m at Earth's radius, so close objects shake | Keep positions in 64-bit on the CPU and draw relative to the camera |
| Every sensor against every target becomes slow | Spatial grid, and sensors scan at their own interval |
| Cheating in multiplayer | The server runs the battle. A browser that holds the truth could be read |

### Data sources and licences

| Need | Source | Licence status |
|---|---|---|
| Coastlines, borders, base map | [Natural Earth](https://www.naturalearthdata.com/about/) | Public domain |
| Elevation and sea depth | [GEBCO 2026](https://www.gebco.net/news/release-gebco2026-grid) | Free, including commercial use, with credit. Not for navigation |
| Detailed terrain tiles | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles) | Open, credit required. Check each source before selling the game |
| Equipment figures | Public encyclopedias and manufacturer pages | We write our own entries with approximate values |

We host the map files ourselves. In 2023 CMO [lost its detailed satellite imagery](https://www.matrixgames.com/news/command-modern-operations-satellite-imagery-removal) when the provider put it behind a paywall.

---

## The steps

### Phase A: prove the idea

#### Step 1: Project foundation
- Vite, TypeScript, React, three.js, Vitest, Git repository
- Folders: `sim` (engine), `render` (globe), `ui` (panels), `data` (equipment), `shared`
- A check that fails if `sim` imports anything from `render` or `ui`
- A first page with a rotating sphere and an empty panel layout

**Done when:** one command starts the game, the sphere shows in your browser, and tests and the production build pass.

#### Step 2: Globe and our own visual style
- Earth with coastlines, borders and a latitude/longitude grid
- Rotate, zoom from the whole Earth down to about 10 km, fly to a place
- Distance and bearing tool, day and night
- Two or three visual styles for you to choose from

**Done when:** zooming is smooth, measured distances match true great-circle distances, and you have chosen a style that does not look like CMO.

#### Step 3: Simulation engine with a timeline
- Engine in a Web Worker, with pause and speeds from 1x to maximum
- Units move on great-circle routes with turn, climb and acceleration limits
- Timeline bar: rewind to any moment, continue, or branch
- Our own sine and cosine functions, and a seeded random generator

**Done when:** 500 units move while the map stays at 60 frames per second on your PC, rewinding works, and the same battle gives the same result in Chrome and Firefox.

#### Step 4: Units and orders
- Our own unit symbols, with NATO symbols as an option
- Select, group and inspect units
- Intentions ("go there quietly", "follow", "protect") and direct control (course, speed, altitude)
- Fuel and range rings

**Done when:** you can control a small fleet comfortably with the mouse.

#### Step 5: Detection and belief
- A small equipment set: about six platforms with their radars and signatures
- Radar with Earth curvature, target size and altitude, plus visual detection and passive listening
- Radar on or silent, per unit or group
- Contacts as belief areas that grow, shrink, merge, and can be wrong

Core rule, radar horizon in km with heights in metres: `4.12 x (sqrt(radar height) + sqrt(target height))`. A ship radar at 20 m sees an aircraft at 10,000 m from about 430 km, but a missile flying at 5 m from only about 28 km.

**Done when:** flying low hides an aircraft, using radar gives you away, and you can read the belief map without an explanation.

#### Step 6: Weapons and combat
- Anti-ship and anti-air missiles, guns and close-in defence
- Weapons are real objects that fly, search and run out of fuel
- Decoys, jamming, and damage to sensors, weapons and speed
- Every hit and miss stores its reasons

**Done when:** two fleets can fight, and each result can be explained with numbers from the simulation.

#### Step 7: First playable battle
- One naval battle, about 15 minutes long, against a simple opponent
- Short briefing, victory and defeat
- **The truth replay:** your belief next to reality
- Share the battle as a link

**Done when:** someone who has never seen the game can open a link and finish the battle without your help.

**Decision point:** 5 to 10 people outside the project play it. We look at who finishes, who plays again, and who shares a link. Then we continue, change the idea, or stop before spending more.

### Phase B: build the game

#### Step 8: Enemy commander and missions
Patrol, strike, escort, intercept and support missions. Standing rules for a side, a mission or a unit. An enemy that uses its own belief map, makes mistakes, tries to deceive you, and does not cheat.

#### Step 9: Learning and "Why?"
A "Why?" button on every result and every failed order. A staff officer who warns and suggests. Playable lessons instead of a manual. Save and load.

#### Step 10: Air operations and more equipment
Airbases and carriers, loadouts, rearming, refuelling, planned strikes. Equipment grows to about 40 platforms, with an in-game viewer.

#### Step 11: Submarine warfare
Sonar, sound layers, noise, torpedoes, sonobuoys and helicopters. Submarines suit this game best, because everything about them is belief.

#### Step 12: Campaign
A connected war where losses, ammunition and experience carry over. The enemy remembers how you fight. Each campaign plays differently.

**Public alpha:** the game opens to everyone in the browser, with a feedback form.

### Phase C: compete

#### Step 13: Battle builder and sharing
Build battles in the browser and publish them as links. Events from simple rules, with scripting for experts. A page with the best community battles.

#### Step 14: Multiplayer
Challenge a friend by link, play one against one or together, and watch matches with a delay. Needs a server and has hosting costs.

#### Step 15: Land, terrain and weather
Mountains that block radar, mobile air defence, coastal missiles, ground targets, storms.

#### Step 16: 3D battle view, sound and music
A close 3D view that shows what your side believes is happening, then the real event in the truth replay. Radio, alarms and music.

#### Step 17: Release
Final name, website, payment, Steam version, languages, credits and licence check.

---

## Default choices

I will use these unless you change them:

- **Single player first**, with links for sharing. Live multiplayer in step 14.
- **Modern era**, with real equipment and approximate public figures.
- **Naval and air combat first.** Submarines in step 11, land units in step 15.
- **Desktop browsers first.** Phones are too small for this interface.
- **3D models later**, in step 16. The belief map is our visual identity.

## Decisions for later

### The name
"Command Operation" is too close to "Command: Modern Operations". It could cause legal trouble and would make us look like a copy. We need an original name before the public alpha (step 12).

### How the game earns money
My suggestion: lessons, some battles and every shared link are free in the browser. One purchase unlocks the full game in the browser and on Steam. Large expansions can be sold later. Decide before the public alpha.

### Real equipment names
A US court [allowed Humvees in Call of Duty](https://www.pcgamer.com/judge-rules-that-call-of-duty-can-have-humvees-in-it-because-games-are-art/) without a licence. That is one US case, not a rule for every country. Ask a lawyer before selling the game.

## Not verified yet

- **Player complaints** come from one AI-made summary. Steam did not allow direct access to the reviews. The test in step 7 matters more.
- **Originality of our features.** I have not confirmed that no other game has a truth replay or battle links. CMO has recording features that should be checked by playing it.
- **The three.js page on WebGPU** was unavailable. This does not affect the WebGL choice.
- **3d-tiles-renderer** for our globe. We test it at the start of step 15.
- **CMO's professional manual** was not read. CMO facts here come from its store page, news posts and general knowledge.
