# War Sim (working title)

A browser war simulation game: you see what your side believes, and the truth after the battle.
The plan is in `ROADMAP.md` in the project files. Steps 1 and 2 are built: the project foundation, and the theatre map with coalition setup.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install      # once
npm run dev      # starts the game, open the address it prints (usually http://localhost:5173)
```

`npm run dev` also starts the account server, for signing up, logging in and saved games (see "Accounts and saved games").
That part needs Node.js 22.13 or newer; with an older one the game works, without accounts.

## The screen

- **Top bar**: the three things you do in a war, in order: **1 Find targets**, **2 Strike**,
  **3 Results** (with how many targets you found and how many enemy weapons are incoming), then
  **Country forces** (the capability sheets). On the right: the game clock, **▶ Play**, the speed
  and **Skip ahead**, the speaker for sound, and your name: your games, a new game, whether this game is saved, and logging out. ☰ shows or hides the left panel, ⓘ the right one.
- **Left panel**: in a war, "What to do next", your goals, supplies and repairs, your standing orders and the two sides; in free play, the war setup.
- **Right panel**: whatever you clicked on the map (a base, ship, aircraft or country) and the
  planners. It only shows the parts that are in use.
- **Map tools** at the top right of the map: Distance, Range ring, Build base, Clear marks, Map,
  Satellite or 3D (the whole war in 3D, see "The war in 3D"), and Clouds. Messages appear at the top left of the map.
- **Operations list** at the bottom of the map: every flight and missile of yours, with a
  **Cancel mission** (or **Cancel strike**) button on each one that can still be called off. **Hide ▾** folds it down to a
  thin bar, **Show ▴** brings it back; it stays the way you leave it.
- **Dashed rings around aircraft in the air** show how far what they carry reaches, with the name
  and distance written on top. The aircraft stays in the centre and the ring moves with it. White:
  the bomb or missile it still carries (the ring goes once it drops or releases them; yellow for the
  flight you selected). Green: how far its jamming reaches. Cyan: what its radar or sensors see.
  Fighters on patrol have no ring yet, because air-to-air missiles are not in the game. Worked out
  by `flightReach` in `src/sim/reach.ts`.

## Accounts and saved games

The start screen first asks who plays: **Sign up**, **Log in**, or **Play without an account**. After that it shows
your saved games, each with **Continue** (or **Result and replay** for a finished war) and **Delete**, and **New game**.

- **Games save themselves.** A war is kept from the moment it begins, free play once both sides have a country. A save
  follows about a second after an order or a pause, about every half minute while the clock runs, and when you leave the
  game. Your name at the top right shows whether it worked, and has **Save now**.
- **A saved game goes on exactly as it would have.** Kept are the whole world, all orders and the world at every hour, so
  the truth replay works too. Plans you have not launched yet are not kept. "Start again" makes a new game and leaves the old one.
- **Two players**: the screen is covered when the game opens again, so nobody sees the other side's plans.
- **Newer versions**: a game saved with an older engine goes on with today's rules, with a message. If it cannot, the game says so.
- **Without an account** games are kept only in this browser. Sign up in the middle of a game (your name's button) and
  that game goes on in your account. A copy of the game without a server, such as the preview page, works this way too.
- **No email is asked.** So a forgotten password cannot be sent: use `npm run reset-password -- <name>`. The player is logged
  out everywhere, saved games stay.

Where it is kept: one SQLite file, `.war-sim/accounts.db` in your home folder (Windows: `C:\Users\<you>\.war-sim`). It is outside the
game's folder on purpose, so it never gets into Git and stays when the folder is replaced. Copy that folder, with the game closed, to make a
backup. `WARSIM_ACCOUNTS` names another file. At most 100 games for each player; a war of seven days takes about 1 to 1.5 MB.

Safety: passwords are kept only as salted scrypt hashes, of a login only a hash of its key. The login cookie cannot be read by
scripts or used by other websites, and lasts 60 days. After 10 wrong passwords a name waits a quarter of an hour. The server
answers only on your own computer, as Vite does by default. **Before the game opens to the public** it needs a real web address with
HTTPS, a way to delete an account, and email for forgotten passwords.

Code: `server/accounts.ts` (the file), `server/api.ts` (the addresses under `api/`), `server/plugin.ts` (starts it with Vite),
`src/shared/account.ts` (rules both sides use), `src/shared/pack.ts` (packs a game: what many hours share is written once),
`src/ui/savegame.ts` (what a saved game holds), `src/ui/account.ts` (who plays, and saving by itself), `src/ui/gameStore.ts`
(server or browser), `src/ui/AccountScreens.tsx` (the screens). Tests: `tests/accounts.test.ts`, `tests/savegame.test.ts`.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests, including the architecture check |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Makes the production version in `dist/` |
| `npm run check` | All three of the above, in order |
| `npm run reset-password -- <name>` | Gives a player who forgot it a new password, on the computer that runs the game |
| `npm run fetch-streets` | Downloads the street map packs for the built-in cities into `public/streets/` |
| `npm run fetch-cities` | Rebuilds the city list in `src/data/cities.json` from Natural Earth (already included, rarely needed) |
| `npm run fetch-imagery` | Downloads NASA satellite imagery again into `public/imagery/` (already included, rarely needed) |
| `npm run new-photos` | Downloads every chosen photo that is not here yet, from Wikimedia (asks for your contact email) |
| `npm run fetch-ground -- --add` | Adds the ground of new bases to the 3D view. Without `-- --add` it makes all places again |
| `npm run fetch-base-satellite` | Makes the satellite pictures of the bases again (already included, rarely needed) |

## Folders

| Folder | What lives there | May import |
|---|---|---|
| `src/sim` | The simulation engine. Runs in a Web Worker, in tests and later on a server | `shared`, `data`, `zod` |
| `src/render` | The three.js globe and everything drawn on it. The close 3D view of a base is in `base3d/`, that of one aircraft, weapon or ship in `model3d/`, their light and surfaces in `look/` | anything |
| `src/audio` | Sound effects, music, radio voices and the volume settings | nothing from the others |
| `src/ui` | React panels, Zustand interface state | anything |
| `src/data` | Equipment catalogue (`equipment/`), country forces (`countries/`), regions, scenarios, map data and their Zod schemas | `shared`, `zod` |
| `src/shared` | Types and geo math used by both sides; what the page and the account server agree on | nothing from the others |
| `server` | The account server: players, logins, saved games. Runs inside `npm run dev` | `shared`, `zod`, Node |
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
- **External fuel tanks (engine 0.20.0, Jay's choice, 23 Dec 2026):** the armed reconnaissance drones MQ-9A Reaper, Hermes 900, Wing Loong II and Shahed 129 always carry two external fuel tanks and fly 3,000 km in all, so about 1,350 km out and back with the 10% reserve (hours over the point use some of it). Only the MQ-9A is known to carry such tanks; the US Air Force gives 2,593 km for that model, so 3,000 km is a game value. The rule is the same for both sides: it leaves out the Mohajer-6, which cannot stay up long enough to fly 3,000 km, and drones that already flew further. Data: `externalTanks` in `src/data/equipment/drones.ts`; the drawer shows the range with and without the tanks.
- `src/data/countries/<iso3>.ts`: one file per country: bases with positions, units, stocks, strengths, weaknesses, how the computer plays it, and what has happened in the war so far. The example war's numbers describe 20 Dec 2026, ten months into the 2026 Iran war (until 18 Dec 2026 they described 27 Feb 2026, the day before it). Numbers used up in the war, such as interceptor and missile stocks, are our estimates and marked as such.
- In the game: **Country forces** in the top bar (the capability sheets), or click a country and choose **Open capability sheet**. Hover a number to see its source; "est." marks our own estimate.
- `approved` in each country file holds the date Jay approved its sheet, or `null` while waiting.

## Regions: a war anywhere (step 12)

A region is data: `src/data/regions/<name>.ts`, one line in `src/data/regions/index.ts`. The start screen
asks "Where is the war?" and lists every region there. A region file holds:

| Field | What it is |
|---|---|
| `forces` | The country files that fight there. Another region can use another version of a country: `inPlay(USA, ["kadena"], { network, politics, ... })` keeps some bases with their units and replaces whole fields |
| `campaigns` | Its wars: sides, goals, length, briefing. `attacker` says which side must reach the goals |
| `view` | Where the map opens |
| `clouds`, `daylight` | How often the sky is cloudy by latitude, and sunrise and sunset in local sun time |
| `dated`, `sinceHeading` | What the numbers describe, for the equipment drawer and the capability sheets |

A world remembers its region (`World.region`), and the engine reads country files, clouds and daylight from
it (`forceOf(w, iso)`, `regionOf(w)`). A war loads only the countries of its region. The Persian Gulf war gives
exactly the same results as before step 12: three wars of 48 hours were compared number by number.

`tests/regions.test.ts` checks every region: equipment and bases exist, bases stand in the right country,
ports reach each other by sea, command posts are there, goals can be reached, and the computer can play
both sides. Satellite pictures: one line per region in `scripts/fetch-imagery.ts`; the game loads only the
pictures near the middle of the map.

### India and Pakistan (step 12)

Data only: `src/data/regions/south-asia.ts` (two wars), `countries/ind.ts`, `countries/pak.ts`,
`equipment/south-asia.ts` (57 types), loads in `equipment/loadouts.ts`, and lane points along the coast from Makran to
Karwar in `sealanes.ts`. The engine needed one rule for it: a country that answers can also answer with
air strikes, once its side has been struck (`opponent-air.ts`).

- **Dated 20 December 2026.** Squadrons, bases and ships come from the pages listed on both capability
  sheets. How many batteries and launchers stand at which place, and almost all stocks, are estimates and marked so.
  India's units in the south and east are in the file too: they can be brought forward.
- **Left out on purpose:** nuclear weapons and every missile known to carry them (Agni, Prithvi,
  Shaheen, Ghauri, Babur, Ra'ad and others; a test checks this). Cities are never a target. The armies along the border came
  with step 14.
- **Not modelled:** fighters shooting at each other, nuclear submarines, Pakistan's jamming aircraft, Afghanistan's border,
  China. The aircraft goal counts drones too, and most losses are drones and fighters shot down by air defence.
- **The TB2 has no fuel tanks** in the game although it can stay up long enough: its radio link sets its reach.
- **Kashmir** is drawn as Natural Earth has it, by who holds which part. The game takes no side.
- **Goals:** 3 days: 50 of 166 launchers, 4 air bases badly hit, at most 5 own bases and 50 aircraft.
  7 days: 65 launchers, 7 air bases (9 before step 14), at most 11 own bases and 80 aircraft. Limits for ground lost: see "The war on land".
- **Balance, computer against computer:** India wins 7 of 16 three-day wars (seeds 1 to 16) and 6 of 12 seven-day wars
  (seeds 1 to 12). Lost wars end through each of the three ways: aircraft, own bases, time. Nobody has played it by
  hand to the end yet. A script that plays India and leaves out every strike with a flight at more than 20% risk wins 4 of 8
  short wars; the same script taking every strike the game suggests wins none: it loses too many aircraft.

### The Taiwan Strait (step 12)

Data only: `src/data/regions/taiwan.ts` (two wars, and the US forces that fight here), `countries/chn.ts`,
`twn.ts`, `jpn.ts`, `phl.ts`, `aus.ts`, `equipment/taiwan.ts` (84 types), loads in `equipment/loadouts.ts`,
lane points around Taiwan, China's coast, Japan and Luzon in `sealanes.ts`, and a satellite picture of East Asia.
The engine needed two small rules for it, both the same for every country and without effect on the Persian Gulf war:
a missile type can say that only its own launcher fires it (`ownLauncher`), and a goal for naval bases counts
ports on land, not ships hit at sea (`campaign.ts`).

- **A made-up war with today's forces, dated 20 December 2026.** There is no war there. China starts it: it gathers a
  landing fleet in its ports and fires at Taiwan and Okinawa. The coalition (US, Taiwan, Japan, the Philippines,
  Australia) has to hit the ports and find the launchers. Bases, squadrons and ships come from the pages listed on
  each capability sheet. China publishes very little: how many missiles, launchers and aircraft stand at which place, and
  almost all stocks, are estimates and marked so.
- **Left out on purpose:** nuclear weapons (the part of the DF-26 force that carries them is not counted, and a test
  checks the names), attacks on cities, and the landing itself: no troops cross the strait.
- **Not modelled:** sea mines, fighters shooting at each other, a blockade, attacks on satellites and
  computer networks. South Korea is neutral. US carriers are where they are today: none in Asia is ready to sail.
- **Simplified:** all Japanese Type 12 launchers get the longer range of the Type 25; the network of all partners hangs
  on one command post for each side (Yokota, Nanjing, Hengshan for Taiwan), which is a game rule.
- **Japan and the Philippines can leave** when their soil is hit often, and their bases go with them.
- **Goals:** 3 days: 3 naval bases badly hit (4 before step 14) and 20 of 370 launchers, at most 8 own bases (13 against a person) and
  40 aircraft. 7 days: 6 naval bases, 34 launchers (38), at most 15 own bases (20 against a person), 80 aircraft and 1 partner.
- **Balance, computer against computer, seeds 1 to 16:** the coalition wins 8 of 16 three-day wars and 7 of 16
  seven-day wars (9 and 7 before engine 0.34.0 took the strike missiles off carriers and landing ships; over 32 seeds
  three-day wars went from 16 to 17 and seven-day wars from 13 to 11, which is within chance). Lost wars end through too many own bases hit or through time. Nobody has played it by hand to the end yet.

### The Baltic (step 12)

Data only: `src/data/regions/baltic.ts` (two wars), `countries/usa-europe.ts` (the US forces in Europe), `pol.ts`,
`deu.ts`, `swe.ts`, `fin.ts`, `dnk.ts`, `est.ts`, `lva.ts`, `ltu.ts`, `rus.ts`, `blr.ts`, `equipment/baltic.ts` (59 types),
loads in `equipment/loadouts.ts`, lane points from Portugal through the Great Belt to Kronstadt in `sealanes.ts`, and a
satellite picture. The Italian and Belgian fighters at Šiauliai are units of Lithuania, where they stand.

- **A made-up war with today's forces, dated 20 December 2026.** No such war is being fought, and the game leaves open who
  began it. NATO has to find the missile and drone launchers around Kaliningrad, Luga, Smolensk, Oryol and Osipovichi
  and hit the bases they fire from. Russia keeps only the part of its forces that faces the Baltic; what fights in Ukraine is left out.
  Stocks, launchers per place and serviceable aircraft are mostly estimates and marked so.
- **Winter:** cloud 70 to 80% of the time, daylight from 8:45 to 15:15 (local sun time). Radar finds more than cameras.
- **Left out on purpose:** nuclear weapons on both sides (a test checks the names), attacks on cities. The armies came with step 14.
- **Not modelled:** sea mines, fighters shooting at each other, cutting undersea cables, France and
  Britain's own forces (the US aircraft at Lakenheath are in), Norway.
- **Two networks:** NATO's hangs on the air operations centre at Uedem, Russia's and Belarus's on the command post at Pushkin.
  A country whose link is cut keeps its own. That is a game rule.
- **Goals:** 3 days: 4 of 93 launchers and 4 of 6 missile bases, at most 8 own bases badly hit (16 against a person)
  and 45 aircraft. 7 days: 8 launchers (7 before step 14), 5 missile bases, at most 16 own bases (26), 100 aircraft and 1 partner.
- **Balance, seeds 1 to 16, computer against computer:** NATO wins 7 three-day wars and 10 seven-day wars. A simple
  scripted player wins 3 of 10 three-day wars; most of the others end through too many aircraft lost. Nobody has played it
  by hand to the end yet.
- **Shared changes, the same for every region:** a playbook can have `air.supportRisk` (below), and the map now knows
  the right country between 65 and 69 degrees north (before, Lapland and open sea there read as Russia).
- **Crimea** is drawn as part of Ukraine, as the UN General Assembly does (resolution 68/262). Natural Earth draws who
  holds a place and gives it to Russia (`withCrimeaInUkraine` in `src/data/world.ts`).

### Russia and Ukraine (step 12)

`src/data/regions/ukraine.ts` (two wars and the front line), `countries/ukr.ts`, `countries/rus-ukraine.ts` (Russia as it
fights there; `rus.ts` stays the part that faces the Baltic), `equipment/ukraine.ts` (22 types), loads in
`equipment/loadouts.ts`, and lane points in the Black Sea in `sealanes.ts`.

- **The only war in the game that is really being fought**, dated 20 December 2026 and read on 26 December. It starts as
  the first holiday truce ends. Every briefing says that Russia began it by invading Ukraine on 24 February 2022, that the game
  shows only its long-range part, and that it is no prediction.
- **Ukraine is the attacker in the game** (side A): it has to find launchers and hit air bases. Russia strikes too, from the
  first hour. That is about goals, not about who began the war.
- **The map:** Ukraine is drawn as it is in law, with Crimea (UN General Assembly, resolution 68/262). The part that Russia
  holds is shaded, with the front line dashed. We drew the line from the towns in the daily reports of the Institute for the Study
  of War: exact to 10 or 20 km at best. Since step 14 it can move: see "The war on land".
- **Left out on purpose:** nuclear weapons (a test checks the names) and what both sides do to things that
  are not military: homes and power plants in Ukraine, oil refineries and factories in Russia.
- **Not modelled:** sea drones, short-range drones and glide bombs at the front, fighters shooting at each other,
  Oreshnik and Zircon missiles, partisans.
- **Secret things are game positions.** Air bases are where everybody knows they are. Batteries, launch areas and where
  Ukraine's F-16s and Patriots stand are chosen by us, and nearly all stocks are estimates, marked so on the sheets.
- **Goals:** 3 days: 14 of 215 launchers (16 before step 14) and 5 air bases badly hit, at most 8 own bases (14 against a person) and 40
  aircraft, drones included. 7 days: 16 launchers (20), 8 air bases, at most 14 own bases (20) and 65 aircraft.
- **Balance, seeds 1 to 16, computer against computer:** Ukraine wins 9 three-day wars and 9 seven-day wars. A simple
  scripted player wins 7 of 12 three-day wars. Nobody has played it by hand to the end yet.
- **How it compares with the real war** (seeds 1 to 4): Ukraine stops about 70% of the Geran-2, two in three jet
  Gerans, three in four cruise missiles and one in five ballistic missiles. Reported for October 2026: 89% of the propeller drones and 66% of the jets.

What it added to the engine. Each is data that a file can switch on, and the other wars give the same results as before:

- **Held land** (`held` in a region file, `src/data/held.ts`): who holds which part of a country behind a front line. The
  map shades it; only the holder can build a base there; hidden launchers and batteries stay on their own side. Bases on it are
  `occupied` in the country file, and their owner's trucks drive there from home.
- **Jets that fly low** (`lowFlight` in a country file, `hiddenAs` in `src/sim/highflight.ts`): where long-range air defence
  covers everything, fighters and strike aircraft stay under the radar. Ground batteries see them from 40 km, as they see
  cruise missiles. What that costs (fuel, reach of their missiles) is left out, and so is a radar plane guiding the battery.
- **Small drones** (`small` in the catalogue): air defence reaches a Raybird or an Orlan-10 no farther off than an attack drone.
- **Drones with their own crews** (`ownLauncher`, until now only for missiles): FP-1 crews launch
  FP-1s and no other kind from the country's stock.

## Bases and deployment

- Countries in the war show their bases on the map (✈ air base, ⚓ port, M missiles, D air defence, ⛴ group at sea). The number is how many aircraft are there. Enemy bases show, but not what is in them.
- Click a base to see its units and how full it is. Drag a unit onto another base, or press **Move** and click the base. The game says how long the move takes, or why it is not allowed (no room, wrong kind of base, not your side, no transport aircraft, still being built).
- Carrier groups: click the group, press **Sail group…**, click a point at sea. Its aircraft go with it.
- Every ship is its own unit with its own icon. A unit of three destroyers in a country file becomes
  three ships in the game (named when the file gives `names`, otherwise "(1 of 3)"). A group at sea
  shows its carrier in the middle and each other ship around it; clicking any of them opens that
  ship's drawer (photo, specification and orders) and the group's panel. Each ship can then:
  - **Sail alone…** (or **Sail…**): it leaves its group or port and sails as a group of its own. A
    carrier or assault ship takes its aircraft along and the other ships stay where they were.
  - **Sail whole group…**: everything in the group sails together, as before.
  - **Join a group or port…**: then click a group at sea (any of its ships) or a naval base.
  Each carrier and assault ship leads its own group, so two carriers never share one icon.
  The order is `sailShip` (`orderShipSail` in `src/sim/missions.ts`); a group whose last ship has
  left disappears from the map and from the enemy's target list.
- Ships sail through water, never over land: they follow sea lanes through the real straits and canals (Hormuz, Bab el-Mandeb, Suez, Gibraltar, Panama, Malacca and others) and the trip time comes from that route. The route is drawn on the map and named in the move's description. Lanes are in `src/data/sealanes.ts` and the routing in `src/sim/searoute.ts`; a point the ships can't reach (the Caspian Sea) is refused.
- **Build base** in the map tools (top right of the map): a new air, naval, ground forces, artillery or missile base, or an air defence site, on your own or an allied country's land. See "Building new bases".
- The rules (room at bases, speeds, build time) are in `RULES` at the top of `src/sim/deployment.ts`. They are game rules, not real-world figures.

## Clock and missions

- **▶ Play / ❚❚ Pause** at the top right (or the space bar) starts and stops the clock. The speed list next to it: real time, 10× real time, 1 minute a second, 10 minutes a second, 1 hour a second. **Skip ahead** jumps 1 hour, 6 hours, 1 day or to the next arrival. Before the war it also jumps 1 week, or until all your moves have arrived.
- Click a base, then **Mission** on an aircraft or drone unit (strike, patrol or reconnaissance), or **Fire** on a missile unit or warship. Click the target on the map, an enemy base or a target you have found. The clock pauses while you plan.
- A **Strike** mission or a **Fire** order is a real attack with the weapon you choose in the **Weapon** menu (bombs or missiles the aircraft carries and its base has in store, or the missiles and drones a launcher or ship can fire). The plan shows when the weapons hit and how many; it is a strike package of one, so it meets air defence and its result shows in Operations and **3 Results**. Aircraft with no bombs in the game (fighters, tankers, spy planes) start on Patrol.
- The plan shows take-off, time over the target, time home and the lowest fuel. Too far for the fuel: a tanker of your side is added and sent to a refuelling point, or the plan is refused with the reason (out of range, cannot refuel in the air, not enough aircraft ready, no missiles left).
- The **Operations** list at the bottom of the map shows every mission with its status, next waypoint, time to target and fuel. Click one to follow it.
- **New target** (change a mission in flight): click your aircraft or drone on the map (or its icon in Operations), press **New target…** in the drawer on the left, then click the new point. The clock pauses; the drawer on the right shows when it gets there, when it is home, the fuel on landing and known air defence on the new route. **Send to the new point** gives the order. The flight turns from where it is now (or keeps its take-off time if it is still getting ready), watches the new point for the hours you set, then flies home. Fuel is checked from what is left now. A flight with a tanker still waiting meets it again on the way home when it needs to (the tanker stays up to 12 hours on station); otherwise the tanker goes home. Works for reconnaissance, patrol and plain strike flights. Missiles, tankers, cargo flights and flights of a strike package keep their route (a strike package's flights can be called home with **Cancel the strike**, see Strike planning). Code: `planRetarget` / `orderRetarget` in `src/sim/missions.ts`, order kind `"retarget"`, so replays and share links include it.
- Rules (preparation time, turnaround, fuel reserve, fighters per tanker) are in `MISSION_RULES` in `src/sim/missions.ts`. Missions are timetables, so the clock can jump hours at once and stay exact.
- Test hook: `window.__warsimDemo()` in the browser console launches about 50 missions at once.

## Reconnaissance

Each side sees only what its sensors have found (`src/sim/recon.ts`). Enemy bases built before the
war are on the map, but not what is in them. Missile launchers and air defence batteries leave their
base, hide within 40 to 60 km of it and move every 8 to 12 hours, so what you saw gets old.

- **Satellites** (Photo button): a photo on the next pass that can see the point. Optical satellites
  are blind at night and under cloud (the clouds on the map are the game's weather). Radar satellites
  see through both. A photo covers 10 to 30 km.
- **Aircraft**: RC-135 hears air defence radars 400 km away and fixes them to about 5 km. The U-2 sees
  180 km around it by radar and hears radars 280 km away (see "The U-2 Dragon Lady"). AWACS and E-2D show enemy aircraft, drones and cruise missiles around them.
- **Drones**: watch a point for hours and see launchers move, but fly slowly and can be shot down.
- Enemy air defence shoots at reconnaissance flights in its reach; every loss says why, with the numbers.
- **1 Find targets** in the top bar opens the three parts of finding targets (see the next section): what you know, the areas you keep in sight, and looking once.
- **Click enemy equipment** (found launchers and air defence, enemy missiles and aircraft on your radars, or
  the icons of what was seen at an enemy base) to open its photo, specifications and what your side knows
  about it in the drawer on the left. A "?" is not identified yet: its type shows once a sensor has seen it.

Chances and times are in `RECON_RULES`; cloud by latitude is in `src/data/weather.ts`.

## Intelligence, surveillance and reconnaissance (engine 0.29.0)

`src/sim/recon.ts` says what one sensor sees at one moment. `src/sim/isr.ts` is what a side does with
all its sensors together. **1 Find targets** has one tab for each part (`src/ui/Isr.tsx`, `Recon.tsx`).

**Surveillance: keep an area in sight.**
- Press **Watch** next to an area, **Watch this area** in the panel of an enemy base, or **Watch
  another place** and click the map. A watch covers 45 km around its middle, up to 8 watches at once.
- One drone or spy plane is over the area at a time. The next one is sent by itself, so that it
  arrives 10 minutes before the last one leaves. The staff picks the aircraft that sees most of the
  area, stays longest and is there soonest. Satellites photograph the area on every pass.
- Watch flights stay as far back as their sensors allow. They go round air defence the side knows of
  and round places where an aircraft was shot down in the last 24 hours (`FlightOrder.via`, a turning
  point). If the chance of a loss is still above 40%, nobody goes and the watch says why. After two
  losses in 12 hours it waits 6 hours.
- **Moving launchers are followed.** A launcher group that drives to a new place while an aircraft
  has it in sight stays on the map: 85% of the time with a radar that sees moving vehicles (MQ-9A,
  RQ-4B, U-2S), 60% with cameras alone, less through cloud. Such a radar also notices vehicles it did
  not know of, only as "suspected" and within 2 km.
- **Colour the map by what we have seen** paints what your sensors saw now, in the last 2 hours and
  in the last 8 hours. The rest is where you know nothing.

**Reconnaissance: look once.** Satellite photos and single flights, as before. New: **Look closer** on
anything you found plans a flight of the aircraft that can be there soonest.

**Intelligence: what it all means.**
- **Launches seen from space.** The US missile-warning satellites (SBIRS) see the heat of every
  ballistic missile launch. The launchers that fired appear at once, within 5 km (estimate). Drones
  and cruise missiles are too cool to be seen. Launchers that hide move on about 30 minutes after
  they fire, so the map trusts such a find for half an hour and then only 40%.
- **Launchers to check now** lists rough finds of the last 30 minutes: launches seen from space, radio
  traffic heard by a Growler, vehicles seen driving. A flight on watch within reach leaves to look by
  itself (at most 45 minutes away), and another aircraft takes over its watch. An aircraft that knows
  where to look finds a hidden group twice as fast.
- **What your strikes did.** After a strike on a base, the next satellite that can see it takes a
  photo of the damage (this can be turned off). Until then you have only your crews' reports. The
  photo shows how much was hit and what is being repaired, not what the enemy repairs first.
- **How we know** on each find shows every step: heard, seen from space, seen driving, seen clearly.
- Enemy drones and spy planes your radars see are listed with the base they watch.

The same rules hold for both sides. The computer's scouts check tips and its satellites check strikes,
but standing watches are only for countries a person commands. Iran has no missile-warning satellites.

New satellites in the catalogue: Topaz radar satellites and SBIRS (USA), and TEE-01B, a Chinese-built
camera satellite that Iran's Revolutionary Guards bought in orbit (reported on 15 April 2026; whether
they can still use it is not published, so it is an estimate). Sources are in `src/data/equipment/space.ts`.

**Balance.** Measured over 48 test wars of 3 days. With these rules and the old goal of 65 launchers
the attacker won too often: 35 wars with the scripted player (26 before) and 41 computer against
computer (30 before). The goal is now 75 launchers, and the results are back where they were: 26 and
31. The 7-day war did not change (computer against computer 9 of 16, before and after), so its goals stay.

## The U-2 Dragon Lady (engine 0.30.0)

Jay asked for it on 25 Dec 2026, with a description of how the real aircraft flies, sees and lands. The
figures are in the catalogue with their sources (`highFlight`, `swapSensors`, `listening` and `relay` of
`u-2s` in `src/data/equipment/aircraft.ts`); the rules are in `src/sim/highflight.ts`, and how much each
thing matters is a game value in `HIGH_RULES`.

**Flying at the edge of space.**
- It climbs to 15 km in 20 minutes and to 21.3 km (70,000 ft) in an hour (the hour is an estimate). Its
  sensors, receivers and radio relay work from 15 km up.
- Air defence whose ceiling is lower cannot fire at it: Tor-M1 (10 km) and Hawk. S-300, Bavar-373 and
  3rd Khordad can. Up there only a few knots lie between too slow and too fast ("coffin corner"), so it
  cannot dodge: their shots hit 1.25 times as often.
- One pilot in a pressure suit: an hour of pure oxygen before take-off, at most 12 hours in the air, and
  13 to 72 hours of rest after a flight (AFMAN 11-2U-2V3). With 3 pilots for each aircraft (estimate) a
  unit that flies day and night runs out of rested pilots. The planner says how many are left.

**Sensors: one for each flight.** The planner has a choice of three. It takes the camera when the sky
over the point stays clear, else the radar; the player can take another.

| Sensor | Sees | Works | In the game |
| --- | --- | --- | --- |
| ASARS-2 radar | 180 km | always | follows launchers that drive |
| SYERS-2 camera | 120 km | day and night, clear sky | finds hidden groups 1.5 times as often |
| Optical Bar Camera (film) | 59 km (estimate) | by day, clear sky | 2.4 times as often, and sees every dummy, but only 12 hours after landing; lost with the aircraft |

- Its signals receivers fly along with each of them: they hear enemy radars, and sometimes launcher
  crews' radios, within 280 km.
- What film shows counts from the time of the picture. It does not overwrite anything newer.

**Data link in the sky.** With a U-2 within 350 km of the target, strike aircraft (over MADL for the
F-35, IFDL for the F-22, Link 16 for the others) and Tomahawks are sent the new place of a launcher group
that moved up to 80 km, instead of 40 km. Countries of its network keep sharing when their command post
is hit. "Why?" names the link and the U-2. The bridge between F-22 and F-35 was shown in tests in 2021
(Project Hydra); the game treats it as ready for use.

**Take-off and landing.** About 3 in 100 landings are hard ones: twice as many after 9 hours in the air
or in bad weather, five times on a damaged runway. The aircraft then needs 24 hours of repair. After
every flight it stands an hour longer than other aircraft. Only Al Dhafra, Akrotiri and Osan have its
ground team, chase car and special fuel; at another base it can fly 12 hours after it arrives.

**On the screen** (`src/ui/HighFlight.tsx`). Its drawer has four sections: flying, sensors, data link,
take-off and landing. For a flight it says what it is doing now, step by step (oxygen, take-off with the
pogos dropping, climb, coffin corner, descent, landing with the chase car), its height, its sensor, when
the film can be seen, and how it landed. Two rings go with it on the map: its sensor and its receivers.

**Watches.** The pilot's 12 hours cut a U-2 watch over western Iran from 12 to about 9 hours. When the
staff picks an aircraft for a watch, one that also listens counts 1.25 times, and one that is less
likely to be shot down counts more.

**Different from the description Jay gave.** The cockpit was changed on all aircraft by 2013: it is now
kept at 4.6 km (15,000 ft) instead of 9 km. Beale flew its last film mission on 24 Jun 2022; the camera is
still listed for detachments abroad, so it stays in the game.

**Balance.** Unchanged over 48 test wars of 3 days: the scripted player wins 26 (26 before), computer
against computer 30 (31 before). The 7-day war: computer against
computer 10 of 16 (9 before).

## The MQ-4C Triton (engine 0.31.0)

Jay asked for it on 25 Dec 2026, with a description of the drone. The figures are in the catalogue with
their sources (`seaPatrol` and `listening` of `mq-4c` in `src/data/equipment/drones.ts`); the rules are in
`src/sim/seapatrol.ts`, and how much each thing matters is a game value in `SEA_RULES`. Any drone with
these fields gets the same rules.

**Searching the sea from high up.**
- It works at 16 km. Tor (10 km) cannot reach it there. Hawk, S-300, Bavar-373 and 3rd Khordad can.
- Every five minutes its AN/ZPY-3 radar looks for enemy ships at sea out to 500 km all around it, by day and
  night and through cloud (chance 50% each time). Ships it finds stay on the map and move with the real
  ones. They send no AIS signal, so they stand out from merchant ships, which the game does not have.
- Within 200 km (estimate) the radar draws a picture of the ship (ISAR) that tells what it is. Its receivers
  can tell it too, from the ship's own radars, within 300 km (estimate). Until then the map says only
  "Ships without an AIS signal": no name, no contents.
- Tomahawks and strike aircraft on their way to ships that are tracked are sent the new place.
- Over land it hears radars like the U-2, and its radar sees what is within 100 km (estimate).

**Going down for a close look.** "Go down to look" in the planner, or when giving a new target.
- It comes down to 3 km (estimate) over the point, below the clouds; de-icing and a stronger body are what
  allow that. Its MTS-B camera finds hidden groups within 30 km 1.8 times as often, and tells dummies 95
  times in 100.
- Its laser measures the place of a launcher group within 15 km while it drives, so bombs still find it.
- The price: every kind of air defence reaches it, the horizon for ships is only about 245 km away, and it
  burns 1.5 times the fuel.

**Long flights.** 27 hours in the air, up to 24 of them over one place (other aircraft: 12). The crew of
five sits in a ground station and changes shifts. It flies round enemy countries by itself, with a turn
over a base of its own side (`wayRound`): on the way out, to a new target and on the way home (`turnLeg`).

**Where they are.** Sigonella in Sicily (2, estimate), Mayport in Florida (6, estimate) and Guam (2,
estimate). From Sigonella it can stay about 10 hours over the Gulf of Oman; moved to Al Dhafra, all day.

**Watches at sea.** "1 Find targets", Surveillance, suggests a watch off the nearest enemy naval base, and
"Watch another place" works on water. Only such drones, and since engine 0.33.0 the P-8A (next section), keep a
watch at sea; over land the other aircraft do. A computer that has them keeps one out there too, so ships a player
sails for the other side can be found.

**On the screen** (`src/ui/SeaPatrol.tsx`). The drawer has its sensors, the close look, its kit, crew, size
and engine. For a flight it says what it is doing, its height, how far each sensor reaches now, and which
enemy ships are in sight. Rings on the map show ships, land, listening and, low down, the camera.

Not in the game: signals intelligence of radios beyond what the U-2 does (the Pentagon's testers say its
worth is still unknown), and merchant ships.

**Good to know.** Since engine 0.32.0 the computer that commands Iran sends its frigate and its fast boats
out to attack ships (next section), so there is something to find at sea in every war.

**Balance.** Unchanged over 48 test wars of 3 days: the scripted player wins 26 (26 before), computer against
computer 31 (30 before). The 7-day war: computer against computer 12 of 16 (10 before).

## The P-8A Poseidon (engine 0.33.0)

Jay asked for it on 25 Dec 2026, with a specification sheet: a sea patrol aircraft made from the Boeing 737-800,
for hunting submarines and ships and for reconnaissance. The figures are in the catalogue with their sources
(`p-8a` in `src/data/equipment/aircraft.ts`). It searches the sea by the same rules as the Triton
(`src/sim/seapatrol.ts`, the `seaPatrol` field now works for aircraft too); its armed patrols are in
`src/sim/seahunt.ts`, with their game values in `HUNT_RULES`. Any aircraft with these fields and an anti-ship
missile in `loadouts.ts` gets the same rules, on either side.

**Three things to do with it** (Mission, next to the unit at its base):

1. **Search.** Its AN/APY-10 radar finds enemy ships within 463 km (250 nautical miles) from 12.5 km up, and tells
   what they are within 200 km (estimate). Its receivers hear radars within 300 km (estimate). "Go down to look"
   takes it to 1 km (estimate) for its MX-20 camera. It has no laser. A search never fires.
2. **Armed patrol.** It searches and carries 4 AGM-84 Harpoons. The crew works by itself:
   - It goes after enemy ships that are found within 463 km of its patrol point, to a place at sea from which its
     missiles reach them, and goes on searching from there. On the way it keeps 60 km from enemy bases and off enemy land.
   - It fires at warships only once it is sure what they are and while they are being tracked, from up to 124 km:
     2 missiles for each warship, at most 4 at one group. Then it waits to see what they hit.
   - It leaves small, fast boats to helicopters and fighters, but helps to find them (from 150 km).
3. **Attack ships.** Click enemy ships at sea that you have found. It lets the missiles go about 99 km away. The
   strike planner offers P-8As and Harpoons against ships at sea too.

Two hits put a warship out of action, as with every weapon. The Harpoons (300 to 700 in all, an estimate) lie in the
stores of the P-8As' bases; cargo aircraft can bring more.

**How far and how long.** It cruises at 815 km/h. Its published radius of 2,222 km includes four hours over the point,
so the game counts its fuel from its ferry range of 7,500 km instead (`ferryRangeKm`, `fuelRangeKm`): that gives
those four hours with fuel to spare. Longer flights take a tanker along. Over one place it stays 10 hours at
most (estimate), because its crew of nine is on board; the crews rest like others. On its way to a new base it lands to refuel.

**Where they are.** Prince Sultan (4), Diego Garcia (2, seen on 24 Oct 2026), Sigonella (3), Kadena (6), and two new
home bases: Jacksonville (25) and Whidbey Island (20). All but Diego Garcia are estimates. From Sigonella the Persian Gulf is
too far without flying over enemy countries; move them closer first.

**Watches and the computer.** Standing watches at sea use Tritons and P-8As, whichever is there soonest and stays
longest. The game does not send a P-8A over enemy land by itself. A computer that has P-8As keeps one on armed patrol
off an enemy naval base.

**On the screen** (`src/ui/SeaPatrol.tsx`). The drawer has its sensors, weapons, crew and size. For a flight it shows the
Harpoons left, each shot and what it hit. The map draws a ring for the reach of the missiles beside those of the radar.

**Submarines.** Since engine 0.35.0 it hunts them with its 129 sonobuoys and 5 Mk 54 torpedoes: see "The war at sea"
below. Depth charges and naval mines are not in the game. Its own protection (flares,
jammers) does not count: air defence that reaches 12.5 km shoots it down easily.

**Balance.** A little easier for the US side than before. 48 test wars with a computer defender: the attacker wins 22 with the simple test
player (22 before) and 34 as the computer (31 before). In the 7-day war the computer attacker wins 29 of 32 (25 before).

## Fast attack boats (engine 0.32.0)

Jay asked on 25 Dec 2026 to add Iran's fast attack boats. The two types are in
`src/data/equipment/ships.ts` (`boat`, `antiShip`), the flotillas and their ports in
`src/data/countries/irn.ts`, the rules in `src/sim/boats.ts`, and how much each thing matters is a game
value in `BOAT_RULES`. The same rules hold for both sides, and for any ship that gets these fields.

**What Iran has.** Two kinds of boat of the Revolutionary Guard Navy:

| | Peykaap II / Zolfaghar missile boat | Seraj-1 rocket speedboat |
|---|---|---|
| Speed | 52 knots | 46 to 72 knots, sources differ |
| Fires | 2 anti-ship missiles (Nasr-1, 35 km, 150 kg warhead) | 11 unguided 107 mm rockets (8 km) |
| Comes within (estimate) | 24 km | 5 km |
| Goes out by sea (estimate) | 270 km | 220 km |
| In the game | 16: Bandar Abbas 6, Jask 6, Bushehr 4 | 80: Bandar Abbas 30, Jask 20, Bandar Lengeh 30 |

The numbers are estimates. Before the war Iran had about 31 missile boats of these types and thousands of small boats (IISS).
In April 2026 the US said about half of the fast boats were destroyed; the Wall Street Journal reported that more than 60% were left.
Three naval ports are new: Jask, Bushehr naval base and Bandar Lengeh.

**A flotilla is one unit.** It stays together, takes one ship's place in port, and does not stay at sea: the
boats carry little fuel. It can move to another port, but it goes to sea only for an attack.

**An attack** (`orderRaid`): press **Attack** next to a flotilla in port, or **Send fast boats** on enemy ships
at sea, then choose who goes.
- The boats leave half an hour after the order and follow the sea lanes to where their side last saw the
  ships. They keep up 70% of their top speed. Flotillas that go together leave at different times, so that all
  fire at the same moment.
- Once they see the ships and are near enough they fire everything, turn round and run home. Then they rest
  8 hours in port and take on new missiles.
- If the ships are gone they look around for half an hour and go home. They also turn back when 70% of the
  boats are lost, or when the fuel is only enough for the way home. **Call back** does it by hand.
- Their missiles meet the ships' air defence like any other salvo. One rocket in ten hits, and a hit counts
  only 8% of a missile hit, by its 8 kg warhead.
- Warships with anti-ship missiles go out the same way: Iran's frigate fires its 4 Noor missiles from about
  80% of their range.

**How boats are found.** They lie low in the water. Warships see them from about 25 km, their helicopters from
about 60 km, sea patrol drones and aircraft from 150 km (real ships: 460 to 500), the coast watch from 40 km. The other side
sees "Fast attack boats", or "Small boats without an AIS signal", never which flotilla it is.

**How they are stopped**, all by itself, every five minutes:
1. Fighters and strike aircraft on patrol within 100 km: 2 shots each, 60%.
2. Helicopters from the ships: half of them are ready at once, a Hellfire sinks a boat 70 times in 100, and
   they are back with new missiles after about an hour and a half. Destroyers carry one MH-60R with 4 Hellfires, carriers
   8 Seahawks, assault ships 4 AH-1Z Vipers (estimates).
3. The guns of the ships within 8 km: 2 boats each, 50%.

This follows what happened on 4 May 2026, when helicopters sank six boats that went for two US destroyers in
the strait and no ship was hit ([Stars and Stripes](https://www.stripes.com/theaters/middle_east/2026-05-05/destroyers-attacked-iran-persian-gulf-hormuz-21580965.html)).
In port, boats are hit like ships: one hit on the piers sinks one boat.

**The computer** (`src/sim/opponent-boats.ts`, `boats` in the playbook): two hours after Iran was first struck it goes for
the most wanted ships that it saw in the last two hours, with up to 4 flotillas at once, missile boats first, and waits at least 12 hours
before the next attack. The frigate goes out on its own.

**On the screen** (`src/ui/Boats.tsx`). Attacks are listed in Operations with a **Call back** button. The drawer of a
boat says how it fights, how it survives and how it is stopped; the drawer of a warship says whether its
helicopters are ready.

Not in the game: boats that lay mines or stop merchant ships, torpedoes from boats, and drones from boats.

**Balance.** About the same over 48 test wars of 3 days: the scripted player wins 22 (26 before), computer against
computer 31 (31 before). The 7-day war: computer against computer 12 of 16 (12 before). In a typical war the
first attack puts at most two hits on the destroyers in the Gulf of Oman and costs Iran most of the speedboats that
went along; a second attack without speedboats is usually sunk on the way.

## The war at sea: submarines, hunting them, and ship against ship (step 14, engine 0.35.0)

Jay said "yes go ahead" to the sea part of step 14 on 26 Dec 2026. The rules are the same for every country and both
sides, at the same simple level as the rest of the game. How well submarines hide and how far sonar hears is secret in
every navy, so those are game values: `SUB_RULES`, `ASW_RULES`, `SURFACE_RULES` and `SOUND_RULES`.

| Where | What |
|---|---|
| `src/data/equipment/submarines.ts` | 20 types of submarine and 17 torpedoes, with their sources |
| `src/data/equipment/asw.ts` | What each warship and patrol aircraft has against submarines, and missiles against ships in launchers on deck |
| `src/data/equipment/sea-patrol.ts` | Three more patrol aircraft: Kawasaki P-1, P-3C Orion, KQ-200 |
| `src/data/shallows.ts` | Shallow seas, where sonar hears half as far: the Persian Gulf, the Baltic, the Taiwan Strait and others |
| `src/sim/submarines.ts` | What submarines do, and what a torpedo does to a ship |
| `src/sim/asw.ts` | How submarines are heard and attacked |
| `src/sim/surface.ts` | Warships against warships |
| `src/sim/undersea.ts` | What the three share: the record, torpedoes, sound |
| `src/sim/opponent-sea.ts` | How the computer uses submarines and warships |

**Submarines.** Each sails alone and slowly, to stay quiet.
- No radar, satellite or camera ever sees one under water. It hears ships up to 70 km away, and tells what they are within 30 km.
- **Attack ships** (at the start): it goes after enemy warships within 100 km of its station, creeps to about 15 km,
  fires two torpedoes at one ship, and gets away for five hours. **Only listen**: it reports ships and does not fire.
- No air defence stops a torpedo. It hits 55 times in 100, or 75 times in 100 a ship without sonar. One hit counts as two
  missiles, so it puts a destroyer or frigate out of action. A carrier takes more.
- A load of torpedoes takes a day in port. Without torpedoes it goes home by itself.
- Diesel submarines put up a snorkel about once a day to charge their batteries, those with an air-independent engine
  every four days. A radar can see it, and they are easier to hear then. Nuclear ones never have to.
- Submarines with Tomahawk or Kalibr missiles fire them with the strike planner, like destroyers.

**Hunting them.** A side that hears something gets a mark on its map with a circle of doubt. The circle grows by 12 km every
hour, and the mark goes after six hours. It never says which submarine it is, or whose.
- **Patrol aircraft** (P-8A, P-1, P-3C, KQ-200) on a search or an armed patrol drop one sonobuoy every five minutes. The field hears a
  submarine up to 30 km away. An armed patrol flies to a mark by itself and drops its torpedoes.
- **Warships at sea** listen with a towed sonar (30 km) or the one in the bow (7 km). Their helicopters search 40 km around
  them, fly to a mark that is known, and drop a torpedo.
- **Submarines** hear each other within 20 km.
- A light torpedo hits 25 times in 100, a heavy one 40 times, and one hit sinks. After an attack the water is full of noise:
  that side hears nothing of the submarine for 40 minutes.
- Bombs and missiles cannot hit a submarine under water.

**Ship against ship.** Warships fire at enemy warships by themselves, once their side is tracking them and they are within
reach: about four missiles for each ship, at most eight in a salvo. Air defence can shoot these down like any other missile.
**Hold fire** stops that. **Go after** makes a group sail until its missiles reach the enemy ships; it gives up when nobody has seen
them for six hours. Older American destroyers and many others carry their Harpoons or other missiles in launchers on deck, apart from
the cells: they are filled again in port.

**The computer.** It holds the fire of its ships and submarines until its own war has begun: from the start when its posture is
attack, and otherwise some hours after its side was first struck (`submarines` in the playbook). Then its submarines go to where
enemy ships were seen, or wait off an enemy port. More leave port one after the other, up to a limit for each country. Its groups without a
carrier go after enemy ships within 350 km that were seen in the last two hours, when they have at least as many ships and the enemy
is not close to its own coast.

**Where they are.** Navies keep the places of submarines secret. Every submarine at sea stands at a **game position**, and how many are
ready to sail is our estimate. Two corvettes each of Germany and Russia, a Danish frigate, three Pakistani frigates and three Indian
warships now start at sea too, also at game positions: before, no warship was out in the Baltic or off Karachi. The numbers of
ships did not change.

**On the screen** (`src/ui/Undersea.tsx`). A submarine's drawer has its orders, what it has left and what it did. An enemy mark opens
a drawer with who heard it, when, and a button to send a patrol aircraft. All marks are listed under Find targets, Intelligence. A group of
warships has its orders under "Against ships" on its card. The drawer of a patrol aircraft shows the sonobuoys and torpedoes left.

**Not in the game:** sea mines, submarines that carry nuclear missiles, attacks on merchant ships, submarines that land soldiers,
underwater drones, rockets against submarines (ASROC), and layers of warm and cold water that hide a submarine. Coastal missiles and
the war on land have their own chapter below.

**Balance.** Computer against computer, 16 wars of three days each, wins of the attacking side now and before: Persian Gulf 8 (14 before),
Taiwan Strait 6 (8), Baltic 8 (7), India and Pakistan 8 (7), Russia and Ukraine 9 (9); the simple test player in the Persian Gulf 10 (10). Over 48
Persian Gulf wars it is 30 against 34 before, so that drop is mostly chance. Seven-day wars, 8 each: Persian Gulf 7, Taiwan Strait 3, Baltic 5, India and
Pakistan 5, Russia and Ukraine 4. No goal was changed. Between India and Pakistan submarines sink one or two warships in most three-day wars, and Pakistan loses a submarine in about half of
them. In the Persian Gulf the small Iranian submarines are nearly always found first by helicopters and P-8As: in 9 wars they hit one destroyer. A war takes about the same computing time as before in the Persian Gulf and up to twice as long
where many ships are out. The look-up "is this point land?" (`countryAt`) is several times faster now, with the same answers.

## The war on land and coastal missiles (step 14, engine 0.36.0)

Jay said "please do land part" on 26 Dec 2026, after confirming the sea part. The rules are the same for every country and both sides,
and as simple as the rest of the game: army groups that hold or attack, and a line between them that moves. All values are
game rules (`LAND_RULES`, `COAST_RULES`), not a model of real fighting.

| Where | What |
|---|---|
| `src/data/fronts.ts`, `fronts` in a region file | The sectors of a front: which two groups face each other, the line, how strong the ground is, the greatest pace |
| `src/data/armies/*.ts`, `src/data/countries/army.ts` | The army groups and reserves of each country, with sources; `army.ts` turns them into bases and units |
| `src/data/equipment/ground.ts` | 43 types: tanks, armoured vehicles, artillery and infantry teams |
| `src/sim/land.ts` | How strong a group is, how the line moves, losses, bases that fall |
| `src/sim/opponent-land.ts` | How the computer uses its armies (`ground` in a playbook) |
| `src/sim/coast.ts` | Coastal missile batteries |
| `src/ui/Front.tsx`, `frontView.ts`, `GroundEnd` in `War.tsx` | The list of the front, the card of a group, the text for the map, the end of the war |
| `tests/land.test.ts`, `tests/coast.test.ts` | 28 and 10 tests |

**Fronts.** Each is cut into sectors, and in each sector one army group (a base of kind `front`) stands on either side.

| Front | Sectors | How |
|---|---|---|
| Russia and Ukraine | 5, from Kupiansk to Zaporizhzhia | The line of 20 December 2026. The Dnipro and the northern border stand still |
| The Baltic | 6: south-eastern Finland, Narva, Latgale, Vilnius, the Suwałki gap, Kaliningrad | Along the borders |
| India and Pakistan | 4: Kashmir, Jammu and Sialkot, Lahore and Amritsar, the Rajasthan desert | Along the Line of Control and the border |
| Southern Lebanon (in the Persian Gulf war) | 1 | The edge of the zone that Israel holds since 2026 |

A front is there only when its two groups are at war with each other, also in free play and in a scenario of your own.

**How the line moves.** Every hour the attack of one side is held against the defence of the other.
- A tank counts 1.6 in attack and 0.9 in defence, an armoured vehicle 0.7 and 0.5, a gun or rocket launcher 1.3 and 0.9, an infantry team 0.2 and
  0.5; new types count 1.3 times, old ones 0.7 times.
- The ground helps the defender: between 1.5 times (desert) and 3 times (Kashmir's mountains), 1.6 to 2 times in Ukraine for trenches, mines and drones.
  The advantage falls to half once the line is 15 km from where it stood.
- A group without working supply dumps fights at 75% of its strength, without command posts at 80%. That is what strikes on it are for,
  and each hit also destroys vehicles.
- An attack that is stronger than the defence moves the line, at full pace once it is twice as strong: 3 km a day in Kashmir, 5 to 8 in Ukraine,
  8 to 18 around the Baltic, up to 20 in the desert. No line moves more than 40 km in a war.
- Both sides lose vehicles in every hour of fighting, the weaker one more. Luck changes an attack by up to 15%, new every six hours.
- A base that the line passes is lost. Its aircraft fly out when they can; what cannot leave is lost with it.
- Reserves ("army" bases behind the front) drive to a group by road, as launchers do.

In reality the front in Ukraine moves far less: by the counts of independent observers Russia took between 83 and 113 km² in all of 2026.
The game lets a much stronger side move faster, so that three days can matter.

**Orders.** A group holds unless told to attack. The list "The front on land" in the left panel has every sector with **Attack** and **Hold**; the card of
a group also shows both strengths, what the attack would do, and "Why?". The map draws the line, an arrow for each attack, and a solid line where it moved.
Troops see the group opposite, so its strength is known without a drone; reserves behind it are not.

**The computer** attacks where it believes its attack is strong enough (`ground.from`), stops when that is over, and sends reserves first to
sectors in danger, its own and those of its partners. Finland, Sweden, the Baltic states and the US hold their ground.

**Goals and limits.** Three wars have a limit for ground lost by the attacking side in any one sector: 5 km (3 days) and 10 km (7 days) in Ukraine, 15 and 25 around
the Baltic, 15 and 30 between India and Pakistan. In 88 wars between computers it decided 2, both between India and Pakistan.

**Coastal missiles.** Launchers on land whose missiles are made against ships fire by themselves at enemy warships that their side is tracking within
reach. Their own radar sees 40 km out to sea; further out they need the coast watch, a patrol aircraft or a ship. **Hold fire**
under Standing orders stops that. New batteries, each with a source on its country sheet:
- Russia: Bastion-P and Bal in Crimea, near Rezervne, where Ukraine hit launchers on 16 August 2026.
- Ukraine: Harpoon launchers beside the Neptunes, shown in service in July 2026.
- Sweden: the new coastal missile battalion with RBS 15. Finland: Gabriel V (Blue Spear). Pakistan: Zarb.
- The US Marines on Okinawa: NMESIS launchers with the Naval Strike Missile, there since June 2026.

**Not in the game:** landings from the sea, the Dnipro line and Ukraine's northern border, other borders of the Persian Gulf war, helicopters and close air
support over the front, short-range drones as units of their own, prisoners, and civilians. India's first coastal batteries with BrahMos are expected in 2027. Reports that Hezbollah still has
missiles against ships could not be confirmed.

**Faster.** Which ships and bases belong together is worked out once per change now and not at every question: the clock runs about twice as fast as in engine 0.35.0.

**Balance.** Computer against computer, 16 wars of three days, wins of the attacking side now and with engine 0.35.0: Persian Gulf 9 (8), Taiwan Strait 9 (6),
Baltic 9 (8), India and Pakistan 7 (8), Russia and Ukraine 7 (9); the simple test player in the Persian Gulf 10 (10). Seven-day wars, 8 each: Persian Gulf 7 (7), Taiwan Strait 5 (3),
Baltic 5 (5), India and Pakistan 5 (5), Russia and Ukraine 3 (4). Some goals were set again for this; they are in the chapter of each region. Nobody has played these wars by hand to the end yet.

## Strike planning

**2 Strike** in the top bar (or "Strike this" on a contact or enemy base) opens the strike planner
(`src/sim/strike.ts`, `src/ui/StrikePlanner.tsx`).

1. Pick targets: click found launchers, air defence, enemy bases, or any point on the map.
2. The game suggests a package: strike flights from the nearest bases with the right weapons, ship
   missiles against fixed targets, suppression flights against known air defence covering the target,
   escorts when enemy fighters can reach it, and tankers where fuel needs them.
3. Change it in a few clicks: swap the unit, change the number of aircraft or missiles, pick the weapon
   from the menu under each flight (every weapon it can carry that its base has in store, with how
   many are left), add an escort, or remove one.
4. **+ Add to the attack** under each target lists everything of yours that can hit it, grouped:
   aircraft with each weapon they can carry (for example a B-2 with GBU-57 or with GBU-31), ships with
   their missiles, missile launchers and attack drones. Each line says where it is, how many are ready
   and how soon it can be on the target. Code: `attackOptions` and `weaponChoices` in `src/sim/strike.ts`.
5. Every flight and missile is timed to one time on target. Earliest, +15 min, +1 h move it.
6. Read the warnings (known air defence on the way, neutral airspace, old or rough target
   information, low stock) and launch. You can run several operations at once.

Weapons hit only if the target is really where you believed it was: launchers move every few hours,
and a radar-signal fix (about 5 km) mostly misses. Results show in Operations, on the contact and in
both sides' logs. Weapon loads are in `src/data/equipment/loadouts.ts`; rules in `STRIKE_RULES`.
Air defence does not fire at strike aircraft yet (step 8).

### Cancelling a strike (engine 0.18.0)

Changed your mind? Call off a strike on one target while it is on its way:

- Click one of its aircraft or missiles on the map (or its icon in Operations) and press
  **Cancel the strike on …** in the drawer on the left, or
- click the enemy base or the target you found: **Your strikes on the way** lists each operation
  heading there, with a **Cancel…** button, or
- press **Cancel strike** on its row in the Operations list at the bottom, even at 00:00 before you
  press Play.

The game first shows what will happen, with the clock paused; **Yes, cancel it** gives the order.
Flights still on the ground stay there and their weapons go back to the store at once. Flights in the
air that have not dropped or released their weapons turn for home from where they are (meeting their
tanker on the way if they need the fuel) and bring their weapons back to their base's store when they
land; shot down on the way home, the weapons are lost. Escorts come home too; tankers no longer
needed go home. Missiles from ships and launchers not yet fired stay in stock. Missiles, drones and
stand-off weapons already in the air cannot be called back and still arrive. A package with several
targets keeps striking the others. Code: `src/sim/cancel.ts` (`planCancel`, `orderCancel`,
`strikesOnTheWay`), `planHome` in `src/sim/missions.ts`, UI `src/ui/CancelStrike.tsx`; order kind
`"cancel"`, so replays and share links include it.

### Cancelling any mission (engine 0.19.0)

Every mission of yours in the Operations list has a **Cancel mission** button (strikes keep **Cancel
strike**). The drawer on the left has the same: **Cancel this mission…**. The box first shows what
will happen, with the clock paused.

- **Reconnaissance, patrol, jamming and plain flights:** on the ground the aircraft stay and are free
  at once; in the air, or over their point, they turn for home from where they are. What they have
  seen so far is kept. Their tanker goes home, or waits if they need it to get back. The button on
  the tanker's row cancels the flight it refuels.
- **Cargo flights:** weapons not picked up yet stay at the pick-up base and the aircraft fly home
  empty. With the weapons on board they take them back to the pick-up base, unload, and fly home.
- **Missiles and attack drones:** can be taken back until the clock passes their launch time. After
  that the row says "Already fired".
- Flights on their way home have no button. The button on tankers that fly with fighters to a new base
  cancels the move of both (see the next section).

Code: `planMissionCancel` in `src/sim/cancel.ts`, `planCargoBack` in `src/sim/cargo.ts`; the order is
the same kind `"cancel"` with `{ mission }`. Tests: `tests/cancel-mission.test.ts`.

### Cancelling the move of a battery, another unit or missiles (engine 0.38.0)

Jay asked on 29 Dec 2026 to be able to cancel the move of batteries and missiles. Every unit on its way to another
base, and all trucks and cargo aircraft with missiles or bombs, now have a **Cancel** button:

- in the panel of the base they go to and of the base they left (**On the way here**, **On the way from here**,
  **Missiles on the way here**, **Missiles on the way from here**),
- in the **Operations** list, where units on the move now have a row (**Cancel move**),
- in the drawer that opens when you click the unit on the map. Clicking trucks opens the base they go to.

The box first shows what will happen, with the clock paused. Then:

- **Not left yet:** it stays. It is ready again after as long as it has been packing, or getting ready (at once when you
  cancel at once). A battery packs for the 3 hours before it leaves; one that still waits for transport aircraft has
  not packed.
- **On its way:** it turns round and goes back the way it came. That takes as long as it has travelled, plus 3 hours to set
  up again for units on the ground.
- **Missiles** it took along go back into the store of its old base. Trucks bring theirs back too, and cargo aircraft
  as described above.
- **Fighters with tankers:** the tankers fly back with them and then to their own base.
- A part of a unit that comes back is one unit with the rest again.
- It cannot go back to a base that the enemy holds now, or to a group at sea that has sailed on: the box says so.

A unit on the move is now drawn at its old base until it has packed up, and at the new one while it sets up
(`UnitMove.leaveS` and `reachS`). Travel times are as before. The computer does not cancel moves.

Code: `src/sim/moveback.ts` (`planMoveBack`, `orderMoveBack`), `planHaulBack` in `src/sim/magazines.ts`; order kinds
`"moveBack"` and `"haulBack"`. Screen: `src/ui/Moves.tsx`, `src/ui/CancelStrike.tsx`. Tests: `tests/moveback.test.ts`.

### How hard a weapon hits (engine 0.17.0)

A weapon's chance to hit and what it destroys come from its own published figures
(`weaponEffect` in `src/sim/strike.ts`, rules in `STRIKE_RULES`):

- **Chance to hit.** A warhead destroys what lies within `lethalK` × (warhead kg)^(1/3) metres of
  where it lands (blast scales with the cube root of the charge; game estimate, 3 × cbrt(kg), about
  20 m for a 310 kg Tomahawk). Half of the weapons land within the published circular error (CEP), so
  the chance a weapon lands that close is 1 − 0.5^((radius / CEP)²). Guided bombs also have to work
  (`bombWorks`, 95%). A GBU-31 or a JASSM-ER is about 95% or better, a Tomahawk about 94%, a
  PrSM about 72%, a Dezful about 98% with its 10 m accuracy. "Why?" in Results shows the numbers.
- **Weapons with no published accuracy** (ship missiles) and anti-radar missiles keep the game chance
  (`pHit` 90%, `pHitAntiRadar` 75%).
- **What it destroys.** Against a base, each hit counts as (warhead kg / 450)^(2/3) aim points: a
  450 kg warhead is one, a GBU-31 (945 kg) 1.6, a GBU-57 (2,423 kg) 3.1, a PrSM (91 kg) 0.3.
- **The Iran-led side keeps the old game values** (Iran, Yemen, Iraq, Lebanon: `gameValueCountries`):
  every missile and drone of theirs hits 90% (75% anti-radar) and counts as one aim point. Chosen
  by Jay on 20 Dec 2026, so that their missiles stay as they were.

## Air defence and the enemy's answer

Air defence now fights back (`src/sim/defence.ts`, rules in `DEFENCE_RULES`). Patriot, THAAD and
every US and Israeli system use a fixed game chance chosen by Jay; every other system uses its own
catalogue figures.

- Patriot (PAC-3 MSE and PAC-2) and THAAD, whoever owns them (`systemSuccess`), and every US and
  Israeli system, on the ground and on ships (`countrySuccess`: SM-2, SM-3, SM-6, Arrow 2 and 3,
  David's Sling, Iron Dome, Barak 8), destroy 90% of the threats they fire at, whatever the threat.
  Against a ballistic missile they fire two interceptors, each with about 68%, which together make 90%.
  They do worse only when they have just one round left for a threat, for the long-range layers when
  their side has no early-warning radar left, and for point defence under cloud. They still run out
  of rounds and stock, and big salvos still swamp them.
- Every other system fires with its own figures from the catalogue (engine 0.17.0): its chance per
  interceptor against each kind of threat (`pk` in each envelope, a published or estimated figure
  that the system's sheet shows), and how many threats one battery or ship can engage at once
  (`targetsAtOnce`). Published limits: S-300PMU2 6, Bavar-373 6 to 9, 3rd Khordad 4, Tor-M1 2,
  Mersad (HAWK) 2, Pantsir-S1 4, NASAMS 72 (Washington Institute table, CSIS, Kongsberg via Airforce
  Technology). The others have no published figure and keep 6 (`channelsPerBattery`). Kill chances are
  rarely published, so the `pk` values are mostly marked estimates. Fighters keep their own game
  chance (`fighterChance`), and 90% of missiles and drones work all the way (`reliability`).

- Missiles and drones that reach a target meet the defending side's air defence, layer by layer:
  fighters first (against slow drones and cruise missiles, if they can get there in time), then
  long, medium and short range systems, then point defence. Each threat meets one system per layer.
- **Fighters must see the missile, take off and fly there before it hits** (`scramble()` in
  `src/sim/defence.ts`). Cruise missiles and drones fly low, so ground radars see them only about 40 km away
  (the curve of the Earth hides them), 3 minutes before a Tomahawk hits. A radar plane (E-3, E-2D, GlobalEye,
  Eitam) based within its own reach of the target sees them up to 400 km away. Take-off needs 10 minutes
  (`alertMin`), then the fighters fly at their cruise speed. Iran has no radar plane, so its fighters do not
  stop cruise missiles. Fighters at a closed base stay down, and aircraft made only for attacking the ground
  (Su-24MK, Su-25, Tornado IDS: `groundAttackOnly`) never go up.
- Each battery or ship has limited ready rounds, reloads after a while, uses up the interceptors stored at its
  own base (see "Interceptors at each base"), and can only engage so many threats at once, so big salvos get more through.
- Strike aircraft can be shot down on the way; a jamming aircraft nearby halves the chance.
- The computer answers strikes with waves of missiles and drones at military bases and ships, never
  at cities. How each country does it is in the next section.
- **3 Results** in the top bar opens a window over the map: incoming waves and every strike and enemy salvo that
  landed on the left, the damage report and your losses on the right. "Why?" shows every shot with its numbers.
  Close it with ×, Esc, a click beside it, or **3 Results** again. The clock keeps running, and the top bar
  stays free so you can pause it.

**Network-centric warfare** (`src/sim/network.ts`, Jay asked on 24 Dec 2026). Countries that join the same
network share a live picture over data links: what their radar planes, early-warning radars, satellites and drones
see reaches every battery, ship and aircraft of the network at once. Each country file says which network it
joins (`network`), how it is linked, and the source; its capability sheet has a **Network** section.

- **US-led coalition network:** the US, Israel, Saudi Arabia, the UAE, Qatar, Bahrain, Kuwait and Jordan (Link 16,
  CEC, the regional air defence cell at Al Udeid since January 2026). **Iran's air defence network:** Iran only, and
  only partly joined up; no radar planes. Oman, the Houthis, Hezbollah and the Iraqi militias fight with their own
  sensors.
- **Low-flying cruise missiles and drones:** ground radars see them only about 40 km away (the curve of the Earth).
  Air defence farther from the target fires at them only on the track of a radar plane of its network
  (E-3, E-2D, GlobalEye, Eitam); "Why?" says which batteries could not see them. Fighters get there in time
  only with such a radar plane too. Ballistic missiles fly high and are seen anyway.
- **Early warning:** long-range air defence sees ballistic missiles early only with an early-warning radar of its
  own network (AN/TPY-2, Green Pine).
- **Weapons sent a new place in flight:** when a launcher group or battery moves before a strike arrives, and a
  satellite, drone or spy plane of the shooter's network sees it at the new place at least 5 minutes before
  (`NETWORK_RULES`), Tomahawks (two-way satellite link) and aircraft with Link 16 are sent there, up to 40 km.
  The result says so. Other weapons miss a group that has moved.
- **Jamming** over the target cuts the links: no radar plane picture there.
- **Command posts** (Jay asked on 24 Dec 2026): each network runs through a command post, a base of kind
  `command` named in `network.post`. Two hits there (more than `NETWORK_RULES.cutAboveHits` hits' repair work
  left on its command buildings, communications and bunker) cut the network until they are repaired.
  - **Iran's air defence network** runs through the national air defence operations centre of the Khatam
    al-Anbiya air defence HQ ("IRN:ad-hq", a game position in Tehran: where it is has not been published). It
    joins the radar reports of more than seven sector centres, and if it is cut off they and single batteries act
    on their own (Washington Institute, 2017). Cut, each Iranian battery fights alone: only its own radar, no
    early warning, half as many threats at once (`aloneChannels`, a game value), and fighters get no ground
    control, so none go up against missiles and drones.
  - **The US-led coalition network** runs through the Combined Air Operations Center at Al Udeid ("USA:caoc"),
    where the regional air defence cell (MEAD-CDOC) shares warnings since 13 Jan 2026. Cut, the partners stop
    sharing: each country keeps only its own picture. The US keeps its own (its command can run from Shaw Air
    Force Base, first done on 28 Sep 2019); Kuwait, Qatar, Bahrain and Jordan lose the US radar planes and the
    AN/TPY-2's early warning.
  - The strike result says when a network is cut, "Why?" says which batteries fought alone, and the base drawer
    shows how long it stays cut (for an enemy post, as your own crews' reports suggest). The computer wants an
    enemy command post twice as much while it works (`OPPONENT_RULES.postValue`).

**Interceptors on the map** (`src/ui/interceptView.ts`). When missiles or drones come at a base your side
defends, you see the defence: interceptors climb from the battery, ship or fighters that fire, with a trail and
the system's name and number of interceptors, and meet the missiles on their way in. An orange flash is a missile
shot down (it leaves the map there), a grey ring an interceptor that missed, a red flash a missile that landed.

- The counts are the engine's own: `defend()` keeps who fired at which missile in `Mission.intercepts`, the same
  shots that "Why?" lists. Drawing them changes no result.
- The engine decides an attack just after it arrives, so the map steps a copy of the world a few minutes ahead
  to know what to draw, and throws the copy away.
- Two things are drawn bigger than life so they can be seen. Each fight plays for at least about 3 real seconds,
  so on fast clock speeds it runs a little behind the clock. And on a wide map the interceptors meet the missiles
  farther out than they really would; zoom in and they meet them inside the system's real reach.
- Attacks you skip over with **Skip ahead** are not played. The enemy's interceptors against your missiles are
  not shown during a war, because they would give away where its batteries hide; the truth replay shows both sides.

## Interceptors at each base (engine 0.37.0)

Jay asked on 28 Dec 2026 to move air defence, and to bring extra Patriot or THAAD missiles from one base to another
(`src/sim/magazines.ts`, `MAGAZINE_RULES`; screen: `src/ui/AirDefenceStore.tsx`).

- **Each base has its own missiles.** A country's interceptors are shared out over its batteries at the start, and a
  battery fires only what is stored where it stands. Before, all batteries of a country drew from one stock, so a base
  could not run out while another one had plenty. Ships still use their country's stock, except for systems that also
  stand on land (Iron Dome on corvettes): those have a store on the ship. New deliveries go to the site that has the
  fewest per battery.
- **On the screen.** Click a base: **Air defence missiles here** lists each system with its batteries, what is left and
  what is on the way. A base with less than 35% of what its batteries had at the start is marked *running low*, an alert
  says so, and *Supplies and repairs* lists all of them.
- **Bring equipment here…** moves a battery from another base (see "Bringing forces to a base"). It takes its missiles along: its share of the store, at
  most what its launchers hold. On the way it cannot fire. What stays behind can be sent on.
- **Bring more…** and **Send away…** list the other bases, the soonest first, with how many they hold and
  when the missiles are there. They must go to a base with a battery that fires them, or one on its way there.
  An ally's battery of the same system may get them too: they are then the ally's.
- **By truck** where a road leads: 3 h to load, 40 km/h, 2 h to unload. **By C-17 or C-5** where none does, or where that is
  more than 6 hours quicker. A site without a runway uses the nearest air base, and trucks do the rest. The order can be
  cancelled: trucks turn round, aircraft fly back (see "Cancelling the move of a battery").
- **The way by road** (`src/sim/roadroute.ts`) goes round bays and only through countries of the own side: from Kuwait to
  Qatar along the coast of Saudi Arabia, not across the Persian Gulf. Batteries drive such ways too when that is quicker than
  an airlift. The map has no real roads: the line is over land, and times count it 1.3 times as long.
- **A battery that cannot drive there is flown** (Jay asked on 29 Dec 2026, engine 0.39.0). The map, the Operations list and
  the base show the cargo aircraft that carries it, for example a C-17A, until it has landed; after that the battery itself while
  it sets up. The drawer names the aircraft, and "View in 3D" shows it flying. It is the big cargo aircraft (45 t or more,
  `RULES.airliftPayloadKg`) of the country that stands nearest, or else a partner's (`airlifter` in `src/sim/deployment.ts`,
  `UnitMove.byAir`). It flies round enemy countries, and the travel time counts that way. These aircraft are only shown:
  they are not taken from the fleet, and nobody can shoot them down.
- **Cargo aircraft fly round enemy countries** when a way over a friendly base keeps them out (`wayRound` in
  `src/sim/airway.ts`). In a test a C-17 on its way home to the US was shot down over Iran before that.
- **The computer** does the same: it sends its own trucks to a site that runs out, and cargo aircraft to an ally's.
- **Hits on weapon stores** destroy only interceptors beyond what the launchers hold.

**Not in the game:** how many trucks a country has, attacks on trucks, and separate launchers without their radar.

**Balance.** Computer against computer, wins of the attacking side now and with engine 0.36.0. Three days, 16 wars each: Persian Gulf 10 (9),
Taiwan Strait 8 (9), Baltic 9 (9), India and Pakistan 7 (7), Russia and Ukraine 9 (7). Seven days, 8 wars each: Persian Gulf 4 (7), Taiwan
Strait 3 (5), Baltic 5 (5), India and Pakistan 5 (5), Russia and Ukraine 5 (3). No goal was changed for it.

## HIMARS, M270 and their missiles (engine 0.40.0)

Jay asked on 30 Dec 2026 for HIMARS with missiles like ATACMS, and to bring them from other bases to one base. Before, "ATACMS" and "PrSM"
were launchers in the game that fired only themselves. Now the launchers are real (`src/data/equipment/launchers.ts`, kind `launcher`):

| Launcher | Pods | One pod holds |
| --- | --- | --- |
| **M142 HIMARS**, a truck, fits in a C-130 | 1 | 6 GMLRS M31 (70 to 92 km), 6 ER GMLRS (150 km), 6 GLSDB (150 km), 1 ATACMS (300 km) or 2 PrSM (500 km) |
| **M270 MLRS**, on tracks, needs a C-17 or C-5 | 2 | the same |

- **One launcher, many missiles.** You choose the missile when you plan a strike. A salvo is whole pods of one type, and the
  launcher then needs an hour before the next one (`MISSION_RULES.launcherReloadH`, as for all launchers).
- **Missiles are kept at each base**, by the same rules as interceptors (`src/sim/magazines.ts`; `isSiteStore` means both). A launcher
  fires only what lies at its own base. At the start a country's missiles are shared out over the pods of all its launchers.
- **On the screen.** Click a base: **Rocket launcher missiles here** lists each type, what is left and what is on the way.
  **Bring equipment here…** shows the HIMARS and M270 at your other bases, soonest first. They take at most one full pod load of each type along.
  **Bring more…** shows which bases hold ATACMS, PrSM, GMLRS and so on, and when they would arrive by truck or by C-17 or
  C-5. **Send away…** does it the other way round. Missiles may go ahead to a base where no launcher stands yet.
- Launchers go to any air, naval, army or missile base of your side, by road or by air. A flight takes 12 h to arrange and set up, not a
  battery's 30 h (`RULES.airliftSetupLauncherH`): a launcher rolls on and off by itself. Every order can be cancelled, as for batteries.
- **The computer** follows the same rules: a strike uses the missiles of the launcher's own base, and its trucks and cargo aircraft fill up empty stores.
- **Hits on a weapon store** destroy missiles beyond what is loaded in the launchers.

**Who has them.** United States: Kuwait, South Korea, Okinawa, Germany, Poland, and at home Fort Bragg, Fort Sill and Lewis-McChord.
Jordan, the UAE, Bahrain (M270), Poland, Estonia, Lithuania, Taiwan and Ukraine. Each figure has its source in the country file.

**What is known and what is estimated.** How many launchers and missiles were bought is mostly public. How many missiles are left is not:
nearly all US ATACMS and PrSM were fired in the war with Iran in 2026, so their stocks are small now (40 to 200 ATACMS, 10 to 60 PrSM), and GMLRS is
the main missile. The range of ATACMS was 185 km in the game and is now 300 km: the M57 in use today reaches that far.

**Not in the game:** launchers of other countries that buy them (Romania, Australia and others) or have M270 (Finland, Germany, Japan, South Korea and others), South Korean
Chunmoo with American missiles, the training rockets, the anti-ship PrSM, and firing from a ship's deck. Supply trucks are not counted.

**Balance.** Computer against computer, wins of the attacking side now and with engine 0.37.0. Three days, 16 wars each: Persian Gulf 10 (10),
Taiwan Strait 8 (8), Baltic 10 (9), India and Pakistan 7 (7), Russia and Ukraine 8 (9). Seven days, 8 wars each: Persian Gulf 4 (4), Taiwan
Strait 4 (3), Baltic 6 (5), India and Pakistan 5 (5), Russia and Ukraine 5 (5). No goal was changed for it.

## Building new bases (engine 0.41.0)

Jay asked on 30 December 2026 to build an artillery base, an air base, a naval base, a ground forces base "or etc". Before,
**Build base** made only an air base. Now press it, choose the country that builds and the kind, and click on the map:

| Kind | Ready after | What fits | From other bases |
|---|---|---|---|
| Air base | 2 days | 24 aircraft, 20 launchers, 4 air defence batteries | 30 km |
| Naval base | 2 days | 6 ships, 20 launchers, 4 batteries | 20 km |
| Ground forces base | 24 hours | any number of tanks, guns and infantry, 10 launchers, 4 batteries | 15 km |
| Artillery base | 12 hours | any number of guns, 36 launchers (HIMARS, M270 and others), 2 batteries | 10 km |
| Missile base | 24 hours | 40 launchers, 4 batteries | 15 km |
| Air defence site | 12 hours | 8 batteries, and radars | 10 km |

- **These are game values**, not real building times or sizes. An air base took 3 days before, as long as the short wars last.
- The place must be land of your own side: your country, an ally's, or land behind a front line that the builder holds.
  A naval base goes to the coast nearest to your click, at most 25 km away, and only where ships can reach the open sea.
- One country can build 12 bases in a war. **Stop building** in the base panel gives up one that is not ready yet.
- While it is being built nothing can be sent there. When it is ready a message says so: click the base and press
  **Bring equipment here**, as at any other base.
- Ships take on new missiles at a naval base that you built, like in any port.
- The enemy does not know a new base until it finds it. Then it can hit it, part by part, like any other base
  (`BASE_PARTS` in `src/sim/strike.ts`; an artillery base has gun and launcher positions, ammunition stores, a vehicle
  park and a command post). A computer opponent looks for artillery bases as much as for missile bases.
- **Launchers fire from an artillery base; howitzers do not fire on their own.** Guns count in the fighting at a front
  (see "The war on land"); at an artillery or ground forces base they wait in reserve.
- In the scenario builder, **Add a base…** offers the same six kinds. There they are ready from the start.
- In the 3D view a new base stands on plain ground, because there is no satellite picture of it. The coast comes from the
  country outlines of the map, and a new naval base gets two piers.
- **Left out:** the cost and the building troops of a base, making a base larger, and new bases built by the computer.

Code: `RULES.build`, `orderBuildBase` and `orderStopBuilding` in `src/sim/deployment.ts`, `shoreNear` in
`src/sim/searoute.ts`, orders `build` (with `base`, the kind; none means an air base) and `stopBuild`, the panel in
`src/ui/BuildBase.tsx`. Tests: `tests/build-bases.test.ts`.

## The computer opponent, and who commands what

Since engine 0.21.0 (step 10) the computer plays single countries, not a side. `World.ai` lists the
countries it plays; a person can command any mix of the others.

**How a country fights** is data: the `playbook` in its country file (`src/data/countries/playbook.ts`
explains every field). These are game settings, not measured facts, and the capability sheet shows them
as sentences under "How the computer plays it". The engine only reads the playbook and names no country.

- **Waves** (`src/sim/opponent-waves.ts`): a country that answers fires an hour or more after its side was
  struck, then waits. It can send drones first to use up interceptors, and keeps a reserve.
- **Air strikes and scouts** (`src/sim/opponent-air.ts`): a country that attacks keeps drones and spy planes
  over the places where launchers hide, strikes the groups it has found, and hits a missile base now and
  then. It does not send a flight whose chance of being shot down, from what it knows, is too high.
  The United States sends a joint attack (decoys, Growlers, Wild Weasels, F-35s) at targets behind air
  defence it knows of (engine 0.28.0, see "Joint attacks").
- **Escorts stay home when they would be lost** (`air.supportRisk` in the playbook, used in the Baltic and Taiwan wars): cruise
  missiles are fired from far away, so escorts and radar hunters that known air defence would probably shoot down are left out.
- **Targets by value** (`wantedBases` in `src/sim/opponent.ts`): how much it wants that kind of base and that
  country, aircraft seen there, launches seen from there, damage already done, and how much of its fire got
  through before. Never cities, oil or nuclear sites. Ships at sea only while it knows where they are.
- **No cheating**: it uses only what its own side has found, and the same orders and rules as a person.

**Standing orders** (`src/sim/cover.ts`, `COVER_RULES`), for the computer and for you, in the left panel (all your
countries), on a country's card, or per launcher unit in a base's panel:

- **Launchers: Hide.** They stay in tunnels and under nets between launches, about half as easy to find. They
  need an hour to come out before they fire (the game starts that hour when you give the order to fire), and
  those that fired move to a new place afterwards.
- **Interceptors: Save them.** Long-range systems leave drones and rockets to fighters and short-range systems
  when those can take them, and the last 25% are kept for the country's most important bases.
- **Dummy launchers** are set out by countries whose playbook says so (Iran and Yemen in the example war). They look
  real until a closer look sees through them (35% each time a new flight or photo finds them) or a strike hits
  them. Iran's military said in June 2025 that it used decoy launchers (defence-blog.com, 15 Jun 2025,
  unconfirmed), and Houthi mock-ups were documented in Yemen (armamentresearch.com, 7 Jan 2019). How many
  there are, and every other number here, is a game value.

**Who commands what.** The start screen asks: the US-led side, the Iran-led side, only some countries of one side
(the computer plays your allies), or two players. During a war, **Choose** under Sides takes over or hands over a
country of your side. The side that must be found and struck wins by holding out until the time ends, by hitting 13
enemy bases badly, or by destroying 26 aircraft. When a person commands it, the attacker may have 12 of its bases
badly hit instead of 6, because a person fires much more than the computer (`campaignFor` in
`src/data/campaigns.ts`).

**Two players, one computer.** Each plans in secret; the screen is covered while you change places. After both have
pressed **End turn** the clock runs 1, 3, 6 or 12 hours (you choose), and each player first reads what happened to
their side. It also works in free play (**Two players, taking turns** in the setup panel).

Changes of command and standing orders are recorded orders (`control`, `hide`, `fire`), so replays and shared links
include them. Links made before this step still open, but were made with an older engine, so they can end differently.

## Electronic warfare (EA-18G Growler)

Jamming aircraft are simulated in `src/sim/ew.ts` (`EW_RULES`, simple game values). The Growler's own
figures and kit are in the catalogue (`electronicWarfare`: jamming reach 150 km, radar fix 2 km, both
estimates; the ALQ-218 receivers, ALQ-99 and Next Generation Jammer pods, ALQ-227 radio jammer,
HARM/AARGM and AMRAAM, and the crew of two). While a Growler is in the air:

- **Listening.** Its receivers hear enemy air defence radars within 350 km (estimate), name them, fix
  them to about 2 km (a Rivet Joint fixes to 5 km) and say how far they can fire. They also sometimes
  hear a launcher crew's radio, which gives a rough position (10 km) worth a drone's look.
- **Jamming radars.** Enemy air defence within 150 km of it has 50% of its chance against your
  aircraft and 70% against your missiles and drones, and fires one extra interceptor at false targets
  each time it engages.
- **Cutting communications.** Enemy batteries within 150 km can't share a picture over their data
  links, so each handles half as many threats at once, and enemy fighters can't be guided in.
- **Hitting back.** When an enemy battery switches its radar on to track your aircraft, the nearest
  Growler in range with HARMs left fires two at it (from its base's store), and the battery keeps its
  radar off for an hour: it doesn't fire and can't be heard. Only short-range and point defence fire
  at anti-radar missiles, and a HARM that hits destroys the battery's radar, which puts the battery
  out of action. The shots show in **3 Results** like any other strike.

Plan it from **1 Find targets** or a carrier's panel: **Jam and listen** holds over a point (the
green ring shows the jamming reach), **Attack a radar** fires HARMs at a known radar. The equipment
drawer shows what each Growler is jamming, how many radars it heard and how many HARMs it has left.
Air-to-air combat is not in the game yet, so the AMRAAMs are not used.

## Wild Weasels: F-16s that hunt air defence (engine 0.26.0)

Jay asked for them on 24 Dec 2026. The US Air Force's F-16CM Block 50/52 (also called F-16CJ) is a
new catalogue type, `f-16cj`, with its kit under `wildWeasel` (each item with what it does and where
it hangs on the aircraft): the AN/ASQ-213 HTS pod, AGM-88 HARM, Litening or Sniper targeting pod,
ALQ-184 or ALQ-131 jamming pod, GBU-38/GBU-54 JDAM and GBU-39 Small Diameter Bomb (both new in the
catalogue), and AIM-120 and AIM-9X. US forces: the 480th Fighter Squadron at Prince Sultan (split from
the F-16 squadrons there) and the wings at Shaw, Spangdahlem and Misawa are now Wild Weasels; ordinary
F-16s no longer carry HARMs. Rules in `src/sim/weasel.ts` (`WEASEL_RULES`, game values):

- **Listening and fixing.** The HTS pod hears enemy air defence radars that are on, within 200 km
  (estimate). One aircraft alone first fixes a radar to about 8 km; each new bearing as it flies on
  halves that, down to about 200 m. Two or more aircraft (in one flight, or two Wild Weasel flights of
  countries on the same Link 16 network) share bearings and fix it to about 100 m at once: close
  enough for GPS bombs. The intelligence log says when a fix is first made and when it is close enough.
- **Baiting and shooting first.** Fly it at the edge of a battery's reach. Every half hour, before the
  enemy's air defence fires, a battery the side has located that switches its radar on to track your
  aircraft gets two HARMs from the nearest Wild Weasel in HARM range with the fix. The crew switches
  the radar off at once, so that battery does not fire that time, and stays quiet for an hour. The
  HARMs fly on to the fix: within 1 km they still hit the radar (knocked out for 36 h); a rough fix
  misses, but the battery was kept quiet.
- **Destroying the site.** Bombs aimed at the fix destroy batteries for good. Its targeting pod,
  pointed at the fix, finds a battery up to 3 km away and guides bombs dropped over it (GBU-38,
  GBU-31) onto it. Small Diameter Bombs are let go up to 90 km away, so they need a good fix.
- **Self-protection.** Its own jamming pod leaves enemy air defence 70% of its chance against it
  (50% when a Growler is near; the lower one counts).

Plan it from **1 Find targets** or the base panel: **Hunt radars** (a pair by default) holds over a
point, **Strike** bombs or fires at a target, **Patrol** guards a point. The equipment drawer shows the
kit table, how each aircraft fixes radars, the radars heard and the HARMs left. The computer uses Wild
Weasels as HARM escorts in its strikes but not as scouts. Balance (16 seeds, 3-day war): scripted US
player 10 of 16, computer against computer 9 of 16, the same as before.

## Joint attacks: decoys, Growlers, Wild Weasels and F-35s (engine 0.27.0)

Jay asked for joint attacks on 24 Dec 2026. In the Strike planner, **Joint attack** (next to
**Suggest again**) builds the package the way the US flies against strong air defence. For each target:

1. **Decoys** (`role: "decoy"`). F-16s (four each) or a B-52 (sixteen) release ADM-160 MALD-J decoys
   250 km short of the target (game value). New in the catalogue as `mald`, with `decoy` {looksLike,
   enduranceMin}: Mach 0.9, 900 km, over 45 minutes in the air (Wikipedia); four on an F-16 and
   sixteen on a B-52 (USAF, 2012). US stock 1,000 to 3,000 (estimate); wreckage was found in Iran in
   Sep 2026. Eight decoys per known battery that covers the target, at most sixteen.
2. **Jamming** (`role: "jam"`). Two EA-18G Growlers wait at 85% of their jamming range from the
   target, from 15 minutes before the time on target until 30 minutes after. They jam the radars
   there and fire HARMs at radars that switch on.
3. **Wild Weasels** (`role: "hunt"`). Two F-16CMs wait at 70% of HARM range from the target for the
   same time, fix radars by their signals and fire HARMs first at any that switch on.
4. **Strike.** Stealth aircraft first (F-35A), then the usual choice; ship missiles, suppression of
   known batteries and escorts as usual.

What the decoys do (`src/sim/decoys.ts`, `DECOY_RULES`, `JOINT_RULES`, game values):

- They reach the target 30 seconds before the time on target and circle over it until their fuel runs
  out. The air defence takes them for fighters and fires at them as at aircraft, before the rest of
  the attack. Every shot and every engagement used on a decoy is not free for the Tomahawks and other
  weapons arriving in the same five minutes. Results, "Why?", says how many interceptors they drew.
- While decoys fly within a battery's reach, its chance against your aircraft is halved.
- A battery that tracks them switches its radar on, so Wild Weasels and Growlers in HARM range fire at
  it even when none of your aircraft is near.
- A flight given decoys in the planner or "Add to the attack" becomes a decoy flight. The equipment
  drawer of the MALD-J has a Decoy section.

Tried on 12 seeds against Bushehr: the usual package lost 11 of 36 aircraft and got 63 of 84 weapons
through; the joint attack lost 3 of 120 aircraft and got 92 of 96 through, with 118 interceptors
fired at the decoys. Against Isfahan (8 seeds) losses fell from 8 of 24 to 1 of 80; against Tehran
(Mehrabad) from 8 of 24 to 9 of 80, mostly on the way past Isfahan. The cost: three times the
aircraft, and usually about an hour later (the Growlers fly from carriers and must be in place first),
so mobile launchers often move before it arrives. Used for every strike by the scripted player it
wins 6 of 16 wars (10 of 16 with the usual packages). The MALD-J's own jamming is not counted
separately.

### The computer's joint attacks (engine 0.28.0)

Jay asked on 25 Dec 2026 for the computer to use joint attacks too. A country whose playbook has
`air.joint: true` (only the United States in the example war) sends a joint attack, instead of its usual
package, at a target that air defence it knows of can reach (`knownSamsCovering`, at least
`AIR_RULES.jointSites` battery): the base it picked, or a launcher group if the joint attack still gets
there before the launchers are likely to move. Other targets get the usual, quicker package in the
same order. If the joint attack cannot be flown (no decoys, Growlers or Wild Weasels free, or too
risky), it falls back to the usual package. Its note says so: "...; a joint attack on Semnan space and
missile centre: decoys first, jamming aircraft and Wild Weasels waiting." The country sheet says it
under "How the computer plays it".

How often: rarely in the example war, because the bases and launchers the US computer wants most (missile
bases) have no long-range air defence it knows of. In 16 computer-against-computer wars it sent one
(war 13, Day 2: Semnan, covered by the Bavar-373s near Tehran; it lost 2 of 12 aircraft, not counting
tankers). It also sends one when the Iran-led side puts air defence over a missile base it wants, once
it has found those batteries: with 3rd Khordad and Tor batteries moved to five missile bases at the
start, it sent 1 in 8 wars (Tabriz). Tor batteries only reach about 12 km, so spread around a base they
often do not cover it. Balance is unchanged: scripted player 10 of 16, computer against computer
9 of 16.

## Damage report

Every strike and enemy salvo that lands now records exactly what it hit (`resolve` and `damageSummary`
in `src/sim/strike.ts`, `src/ui/Damage.tsx`, engine 0.13.0).

- A base is made of parts, each worth some aim points (`BASE_PARTS`): for an air base the runway and
  taxiways, aircraft shelters and parking, the weapons store, the fuel store, hangars and workshops,
  and command; naval bases, missile bases, air-defence sites, army bases, command centres, nuclear
  sites and oil sites have their own lists. A ship group at sea is just its ships.
- Each weapon that gets through hits one part (picked by its aim points, seeded so a replay gives the
  same answer). Its effect:
  - **Aircraft shelters and parking**: destroys one aircraft on the ground (not one in the air at the
    time) 15% of the time, 40% for weapons that land within 5 m (`groundKill`, `groundKillPrecise`).
  - **Radars**: destroys a radar 70% of the time (`radarKill`).
  - **Piers and ships in port** or a group at sea: 2 hits put a ship out of action, 4 for a carrier.
  - **Weapons store**: 5% of every air weapon kept at that base is lost, from the base store and from
    the country's stock (`storeShare`).
  - Other parts (runway, fuel, workshops, command) count as hits on the base.
- Missile launchers and air-defence batteries spread out from their bases, so they are attacked as
  their own targets; those strikes list how many launchers or batteries were destroyed.
- **3 Results** has a **Damage report**: "Damage you have done" and "Damage done to you", with
  totals (equipment destroyed, weapons lost in stores) and every hit base with its share hit and the
  parts struck. Each landed strike shows its own hits, share before and after, parts, and what was
  destroyed. A base's panel shows the damage to it.
- Aircraft destroyed on the ground count towards the "lose no more than 25 aircraft" limit.
- Damage also stops a base working until it is repaired: see the next section.

### Destroyed equipment leaves the map (engine 0.17.1)

- When your crews report that a strike left nothing of a hidden launcher group or air-defence battery
  (for example a 3rd Khordad battery), the contact is marked destroyed (`Contact.destroyedS`, set in
  `afterStrike` in `src/sim/strike.ts`). Its marker and danger ring come off the map, it no longer
  counts as a threat when planning, and it can't be picked as a target. **1 Find targets** still
  lists it, greyed, as "Destroyed".
- A group partly destroyed shows how many launchers or batteries are left, if the number was known.
- An enemy group of ships at sea whose last ship is put out of action leaves the map the same way.
- Your own bases are never drawn as a unit that has been destroyed (a radar, a ship put out of action);
  the base shows its next unit, or its letter if nothing is left.

## A war over several days: repairs, supplies and partners

Since engine 0.22.0 (step 11). The start screen offers a war of three days (`gulf-1`, the same goals as before) or
seven days (`gulf-7`). The rules below hold in both, and in free play.

**Damage and repairs** (`src/sim/repair.ts`, `REPAIR_RULES`). Every hit on a part of a base that matters gives its
engineers hours of work; a hit by a drone gives less than one by a 900 kg bomb.

| Part hit | Work for one hit | Until it is done |
| --- | --- | --- |
| Runway | 4 h | more than one hit's work left: no take-offs; else 1 h longer to get ready |
| Tunnels of a missile base | 10 h | the same for its launchers |
| Piers | 12 h | ships cannot take on missiles there |
| Fuel store, hangars, workshops | 12 h | twice as long between flights |
| Launch pads | 8 h | reloading takes twice as long |
| Command post | 8 h | 1 h longer to get ready |

- Work on one part never adds up to more than four hits, so a base is never closed for much more than a day.
- **Repair this base first**: each country can name one base, where work goes twice as fast.
- Early-warning radars work again after 48 h, batteries whose radar was hit by an anti-radar missile after 36 h.
  What a bomb destroyed stays destroyed.
- For an enemy base the panel shows an estimate from your own strikes ("Probably closed until ..."), never the truth.
- The share of aim points hit is a record of the war: it is not repaired, and the goals count it.
- The hours are game values. For comparison: US engineers repaired 120 craters in 6.5 hours in a test, and a usual
  repair takes about 4 hours ([migflug.com](https://migflug.com/afterburner/rapid-airfield-damage-repair-radr-explained-how-air-forces-fix-bombed-runway/));
  50 of 69 struck tunnel entrances of Iranian missile bases were open again within about seven weeks
  ([gulfnews.com](https://gulfnews.com/world/mena/underground-arsenal-iran-digs-out-missile-bases-buried-by-us-israel-strikes-1.500558720)),
  much slower than in the game.

**How often aircraft fly** (`src/sim/sorties.ts`). Two hours on the ground between flights, as before. Once a unit has
flown about one flight per aircraft in 24 hours, each aircraft that lands rests 8 hours. So a unit can fly hard for
a day and is slower after that. Drones only need the two hours.

**Supplies** (`src/sim/supply.ts`).

- Each country file lists what comes in a day (`supply`), delivered at 06:00. The figures rest on published
  production, shared out by us, so nearly all are marked "est.": 620 Patriot PAC-3 a year for all buyers
  ([theaviationist.com](https://theaviationist.com/2026/01/06/lockheed-martin-pac-3-mse-production-2000-year/)), 96 THAAD a year ([militarytimes.com](https://www.militarytimes.com/industry/techwatch/2026/06/25/lockheed-martin-wins-over-35-billion-contract-to-quadruple-thaad-production/)), about 50 ballistic missiles
  a month in Iran ([israelhayom.com](https://www.israelhayom.com/2026/11/11/iran-still-builds-50-ballistic-missiles-monthly), 11 Nov 2026). The exact page and date are with each number on the
  capability sheet.
- Only cruisers, destroyers, frigates, corvettes and missile boats carry missiles against land or ships. Since
  engine 0.34.0 carriers and landing ships fire none (`shipCells` in `src/sim/supply.ts`): their own launchers hold
  short-range missiles against aircraft and missiles, and they attack with their aircraft. Before that they could
  wrongly fire Tomahawks, BrahMos or YJ-18s from their country's stock. A carrier type that does have anti-ship
  missiles gets them with `antiShip` in its catalogue entry.
  No goal had to change: 48 three-day Persian Gulf wars with the scripted player (22 won), 48 computer against computer (34)
  and 32 seven-day ones (29) ended the same before and after, because destroyers fired the missiles instead.
- Ships carry a limited number of missiles against land and fill up only in a friendly port (24 h). In reality
  that takes far longer: US ships leave the area for about two weeks
  ([twz.com](https://www.twz.com/news-features/navy-warships-have-to-leave-the-red-sea-fight-for-weeks-to-reload-their-missiles-navy-secretary-says)).
- Interceptors can go from base to base, and to an ally that uses the same system: see "Interceptors at each base".

**Partners** (`src/sim/politics.ts`, `POLITICS_RULES`). Every country except the US, Israel and Iran has a level of support
for the war (`politics` in its file, with the reason). Each hit on its soil lowers it, also on an ally's base it
hosts. Striking oil or nuclear sites lowers it for all partners of the side that strikes. After 12 quiet hours it
slowly recovers. At 0 the country leaves: its forces stop, nobody may attack it, and allies on its soil can start
nothing there and have to move. If you commanded only that country, you take over the rest of the coalition. All
these numbers are game values, not predictions about real countries. In the seven-day war the attacker loses when
more than two partners leave.

**The computer** (`src/sim/opponent-supply.ts`) follows the same rules: it repairs first what it needs most, moves its
aircraft out of a country that left, sends interceptors to a site that is running out, its own or an ally's, strikes a base it thinks is
closed less often, and likes to hit countries that waver.

**On the screen.** *Supplies and repairs* in the left panel sums it up in three lines; click it for the full list:
damaged bases with **Repair first**, stocks with how long they last and the next delivery, missiles left on ships,
and how firm each partner is. A base that is closed has a line through its icon on the map, and its panel lists the
damaged parts and times.

**Balance** (computer against computer, 16 different wars; scripts in the project folder `war-sim-lab`): the attacker
wins 12 of 16 three-day wars and 8 of 16 seven-day wars, which end between day 5 and day 7.

**Simplified:** an airfield that two countries share (such as Ali Al Salem) is repaired by each country for its own
part; fuel and spare parts are not counted; repairs never run out of material; a country that left does not return;
nothing is said about what its people or parliament do.

## The playable war

Open the game and press **Play the war** (`src/data/campaigns.ts`, `src/sim/campaign.ts`, `src/ui/War.tsx`).

- A briefing, the goals and a short "how to play". Then **Get ready first** or **Start the war at once** (see "Before the war").
  During the war the panel on the left shows
  "What to do next", the goals with their progress, the time left and the score.
- Win by meeting every goal (destroy launchers, hit missile bases). Lose by breaking a limit (too many
  of your bases badly hit, too many aircraft lost, in the long war too many partners gone) or when the time runs out. The score shows how
  close it was.
- After the war: the truth replay (both sides in full, with where every hidden enemy group really
  was, next to what you believed), and **Share this war as a link**. The link holds the war's orders
  (`src/sim/orders.ts`); the engine plays them again and gets exactly the same war. Opening it shows
  the result, with "Play this war yourself".
- "Free play" on the start screen has no goals: you pick the sides yourself, from every country in the
  game (see below).

### Before the war: time to get ready (engine 0.42.0)

Press **Get ready first** in the briefing. The clock then shows "Prep day 1", and this time has **no limit**. Moves and
reconnaissance done now use none of the days of the war: those start when you press the red **Start the war** button at the top.
Moves and reconnaissance during the war work as before and do use its time. A move that is still on its way when the war begins goes on.

- **Nobody attacks before the war**, the computer included. Strikes, missiles, boat attacks and attacks on land cannot be ordered.
  Ships, submarines and coastal batteries hold their fire.
- **Both sides use the time.** The computer hides its launchers, moves them and looks around too, but its scouts stay outside the borders.
- **Reconnaissance**: a flight that stays outside the enemy's borders is safe. Over the enemy's land it can be shot at.
- **What is lost before the war does not count in the goals.** Otherwise a war could be won or lost before it begins.
- **No new weapons are delivered** while you wait, so waiting longer gives neither side more. In the war the first delivery comes as in any war.
- **Skip ahead** has two more choices: 1 week, and until all your moves have arrived. It stops by itself when something needs you, and
  Pause stops it too.
- **Two players**: both take turns to get ready. When one of them presses Start the war, it begins at the end of that turn's time.
- **Every way to play has it**: the wars of all regions, scenarios, wars you build yourself and wars from a link. A war can also
  start at once from the briefing.
- **Free play** has no briefing, so it always opens before the war. Pick the sides, move forces and look around, then press Start the war.
  The button works once both sides have a country. **Reset deployment** goes back to before the war. Free play saved with an
  older version goes on as a war that has begun.
- Replays start with the war. A shared link plays the time before the war again first (up to 120 days of it).

Checked: 16 wars for each number, the side that attacks first, wars of three days. In the Persian Gulf a script plays the US-led side; in the
other regions the computer plays both.

| Days before the war | 0 | 1 | 3 | 7 |
|---|---|---|---|---|
| Persian Gulf | 10 | | 8, with every US aircraft, launcher and battery that can move brought over | 9 |
| India and Pakistan | 7 | 5 | 5 | 12 |
| Taiwan Strait | 8 | 8 | 10 | 12 |
| Baltic | 10 | 9 | 11 | 10 |
| Russia and Ukraine | 8 | 6 | 4 | 9 |

With 16 wars, three or four wins more or less can be luck. So preparing makes no war too easy or hopeless; seven days help a little (52 of 80
wins against 43 of 80). Aircraft fight only with the bombs and missiles stored at their base: whoever brings many to one base must bring weapons too.

A day before the war takes about 0.6 seconds to compute in the Persian Gulf war and 1.6 seconds in free play, which has 33 countries.

Code: `src/sim/prewar.ts` (the rules in one place), `World.beganS` (null before the war, the moment it began after it, not set in games
without this time, such as "Start the war at once"), order kind `"begin"`, `beginWar` in `src/ui/store.ts`, `src/ui/clock.ts`. Tests: `tests/prewar.test.ts`.

### Free play: the forces of every country

Free play is not in one region: its world (`src/data/regions/world.ts`) has the forces of all 33
countries of all regions at once (Jay asked 26 Dec 2026), so Poland can fight beside Ukraine, or India
against China. The map starts without bases: a country's bases appear when you put it on a side, and go
when you take it off again (Jay asked 28 Dec 2026; before, they showed in grey). To put a country on a side,
press **Side A** or **Side B** and click it on the map, click it and press A or B on its card, or use
**Add a country…** in the setup panel. **Load an example war…** takes the sides of any region's war.
The scenario builder works the same way.

- A country with one file is taken as it is. The United States and Russia have a file in several
  regions; `together` puts them into one, counts what stands in two files once, and takes the larger
  stock. It is approved when all the sheets it is made of are.
- The US shares one network with its partners in every region. Belarus shares Russia's.
- Clouds and daylight at a place are those of the nearest region (`skyOver`).
- **Leave for free play** in a war goes on with that war and brings in the countries that were not in it
  (`widen` in `src/sim/missions.ts`). The wars themselves still load only their own countries.

### Cuba and Venezuela (free play)

Jay asked for both on 26 December 2026. They are the region `src/data/regions/caribbean.ts`, with
`countries/cub.ts`, `countries/ven.ts`, `countries/usa-caribbean.ts` (Florida, Puerto Rico, Guantánamo Bay) and
`equipment/caribbean.ts` (14 types). The region has no war of its own yet, so it is in `PARTS` of `world.ts` (free
play) but not in `REGIONS` (start screen). To give it one: add campaigns and the line in `index.ts`.

- **Dated 26 December 2026.** How much of Cuba's equipment still works is secret, and what the US raid of 3 January
  2026 destroyed in Venezuela was never listed: most numbers are ranges and marked as estimates.
- **Cuba** has no fighter that flies. It has old air defence, mostly around Havana, Styx missiles on trucks and
  ships, and rockets near Guantánamo Bay. It answers when it is struck. US officials say that it has 300 drones, Cuba says
  it has none: the game gives it about 60, marked as disputed.
- **Venezuela** has Su-30MK2 fighters, S-300VM, Buk and Pechora batteries in a network of their own. Since the raid
  its new government works with the US, so a war between them is made up; the sheet says so.
- **Left out**: Cuba's MiGs, L-39 jets and helicopters, Venezuela's K-8 and Tucano jets, its submarines and the Tor
  batteries that only one source names.

## The scenario builder and sharing (step 13)

**Build your own war** on the start screen opens the builder: a panel on the left, with the map showing how the
war starts. Four parts, in any order:

1. **Sides.** Choose a side and click countries on the map, or start from one of the game's wars. All 33 countries work.
2. **Forces.** Every base of a country with its units: other numbers, another base at the start (Move, then click the
   base, or drag the line), new units from the catalogue, extra bases of six kinds, groups at sea in another place, and the
   stocks of missiles and bombs. "What you changed" lists it all, each with Undo.
3. **Goals.** Who must reach them, in 1 to 10 days. Goals: launchers, a number of bases of a kind, bases chosen on the map,
   aircraft, warships, air defence. Limits: own bases hit, bases to protect, aircraft lost, partners that leave.
   **Let the computer play it** plays the war 6 times in the background and counts who wins; **Use these numbers** sets the
   goals so that both sides win about as often.
4. **Share.** Names, a text for each side, and the link. The whole war is in the link (`#scenario=...`), so no server is needed.

**Scenarios** on the start screen has your own wars (kept in this browser at every change), five picked ones, and a box in
which to paste a link. A finished war made in the builder can be shared like any other (`#war=...`, with the scenario in it).

| File | What it does |
|---|---|
| `src/data/scenario-file.ts` | The format and its limits. A link comes from anybody, so it is read only through this schema |
| `src/data/scenarios/` | The picked scenarios. To add one a player made: paste its content there with their name in `by` |
| `src/sim/scenario.ts` | Turns a scenario into country files (`scenarioFiles`), the start of the war and a campaign, and says what does not fit |
| `src/sim/trial.ts` | Trial wars and fair numbers. A trial keeps every goal's count per hour, so other numbers need no new wars |
| `src/ui/Builder*.tsx`, `Scenarios.tsx`, `WhoPick.tsx` | The panel, the page, the card before a war |
| `src/ui/scenarioEdit.ts`, `share.ts`, `saved.ts`, `trialRunner.ts` | Changes as plain functions, links, your scenarios, background work |

- A scenario holds only what differs from the country files, so most links are under 1,000 characters.
- `World.files` carries the changed country files; the engine reads forces with `forceOf(w, iso)` as before, so a made war
  runs on the same rules as every other. The ready wars give exactly the same results as before this step.
- More launchers or batteries bring more missiles in the same proportion. A new type brings what is usual for the
  countries that have it, unless a stock is set by hand.
- The computer goes for the bases in the goals first, and faster when the war is short. It never strikes cities, oil or
  nuclear sites, also when a goal names one: the builder then says that only a person can reach it.
- A link of another version of the game still opens: what no longer fits is left out and listed.

**Balance of the picked scenarios** (computer against computer): the attacker wins 8 of 16 in One day for Hormuz, and of 8
wars each 5 in Israel and Iran alone, 6 in The Persian Gulf states hold out, 5 in Taiwan stands alone and 5 in Poland joins in.
With the armies and coastal missiles of step 14, of 8 wars each: 3, 5, 6, 5 and 4 (Poland joins in now allows 50 aircraft lost, 45 before).

**Ground:** a scenario can also ask for ground to be taken ("push the front forward in so many sectors") and set a limit for ground lost.
Both are offered only where the chosen sides have a front between them.

**Not in it yet:** own equipment types, and a public page to which players send their wars. That page
needs a public address, a small database and somebody who checks what is sent in.

## The close 3D view, sound and music (step 16)

No engine change: this only shows, and lets you hear, what the war has already decided.

**Ways in.** Press **View in 3D** on any base, yours or the enemy's. Zoom in on a base until the button "3D view of ..."
appears at the top of the map, or just keep scrolling. Or press **Watch in 3D** next to a strike or attack in **3 Results**,
also for one that is still on its way. Esc or **Back to the map** returns.

**What you see.** Drag to look around, scroll to come closer. While ▶ Play runs, take-offs, launches and attacks at that base
are shown as they happen; the war's clock waits while an attack plays and goes on after it. An attack is a film of up to
about a minute that cuts by itself between the base, the air defence, the interceptor, the missile and the impact, with
slow motion, a time bar, and fixed cameras (Base, Missile, Air defence). Engagements elsewhere in the war appear over the
base as they happen, and then the base comes back (see "The war in 3D").

| Real | Made up |
|---|---|
| How many weapons came, broke down, were shot down, got through and hit; by which system and with how many interceptors; which part of the base was hit; what stands at the base | The exact second and the exact spot of each hit |
| Ground pictures, hills, coast, runways, taxiways, aprons, piers and mapped buildings of 501 bases | Buildings where the picture shows some but the map has none; where stores, launchers and batteries stand on the base |
| Lengths and spans of aircraft, ships and missiles (the same drawings as the map icons) | Small details of their shape |
| Time of day, sun, moonlight and the clouds of the game's weather | Wind and waves |

Nothing leaks: an enemy base shows only what your reconnaissance last saw there, the enemy's interceptors come from out of
sight, and in a war for two players at one computer the map gives no alarms and no radio calls, because a sound would tell
the other one something. Army groups at a front and launchers in the open have no ground picture of their own; they get plain fields in
the colour of the satellite view. A strike that found nobody there shows an empty field.

**Sound.** One speaker button in the top bar, with sound on or off and three volumes: sounds and alarms, radio voices, music.
Browsers allow sound only after your first click. An alarm sounds when a new attack on one of your bases is seen; the radio
tells about your own forces (53 calls); far explosions are heard later and duller, 343 metres a second. The music is not a
recording: the game plays it itself and it follows the war (quiet, calm, tension, combat, won, lost).

**Where it is in the code**

- `src/render/base3d/clip.ts` makes the timetable of an attack from the engine's report. Pure, tested, draws nothing.
  `stage.ts` turns it into paths, smoke and camera cuts; `view3d.ts` draws it; `place.ts` builds the base; `models.ts` makes solid
  shapes from the drawings in `icons.ts`; `land.ts`, `sky.ts` and `fx.ts` do ground, light and smoke.
- What stands or flies close to the camera gets the detailed model of the 3D view of one item (`fine.ts`), made one type at a
  time; what is further away keeps the simple shape (`crowd.ts` keeps where each one stands and when it is hit).
  Ships burn where they are hit. The aircraft on a carrier are the ones the player knows to be there.
- `src/audio/` makes the sounds (`effects.ts`, `music.ts`, `sound.ts`). `src/ui/soundCues.ts` decides what is heard and when.
- `src/ui/placeView.ts` decides what the player may see; `src/ui/BaseView3D.tsx` has the buttons.
- Slow computers get a smaller picture before they get fewer frames (see "Light and surfaces in 3D"). The map stands still
  while the 3D view is open.

**Data and licences**

- `npm run fetch-ground` makes `public/ground/` and `src/data/ground-list.ts` again (about 16 MB; needed only for new bases).
  Pictures: Sentinel-2 at 10 metres ("Contains modified Copernicus Sentinel data 2026"). Heights: the open Terrain Tiles
  (Mapzen, SRTM, GMTED2010). Runways, coast and buildings: OpenStreetMap, under the ODbL, which also covers
  `public/ground/land-*.json`. The credit is on the screen.
- `python3 scripts/make-radio.py` speaks the radio calls again with Kokoro-82M, an open speech model (Apache 2.0). No
  person's recording is used.

## The 3D view of one aircraft, weapon or ship

Click any aircraft, launcher, tank, ship or satellite, on the map or in a list, and press **View in 3D** at the top of its
drawer. The item opens beside the drawer, so its figures stay in sight. Drag to turn it, scroll to come closer. It turns by
itself until you touch it. The next item you click opens in 3D at once, until you close the drawer.

- **How it is shown.** Aircraft and drones: in the air or on the ground. Launchers: ready to fire, on the road, or their
  missile. Guns: ready to fire or on the road. Submarines: at the surface or under water. Satellites: in orbit.
- **Weapons.** The list has the weapons that this country has for this aircraft, with the number of a normal load. A flight that
  you click in the air starts with what it really carries. Stealth aircraft carry them inside the body, so nothing hangs outside.
- **Person for size** puts someone of 1.8 m beside it. **Side**, **Front**, **Top** and **Back** look from there.
- **Colours** follow the country that has it: Israeli F-15s are sand and brown, Iranian F-14s too, Ukrainian ones grey and blue.
- An enemy group that is not identified yet has no 3D view, because your side does not know what it is. What an enemy
  flight carries is not told either.
- The view makes way when an order needs a click on the map ("Sail to…", "New target…").

**In action.** The list at the right shows what the item does, not only how it looks. The view opens with the first of these
that there is; **Look at it from all sides** goes back to the model alone.

- **Now.** What it does at this moment: on the way to its target, giving fuel, jamming, on watch, ready to fire, at sea with
  its group. It goes on while you watch, and the war clock keeps running.
- **In this war.** Its engagements so far, newest first: strikes, missiles it shot down, hits it took, losses, refuelling,
  fighting at the front. Each is a short film with the numbers of the war report: how many were fired, shot down, hit, missed
  or failed. Only the exact spots and seconds are made up. The war clock waits while such a film plays.
- **Elsewhere in the war.** The newest engagements of everything else. **All engagements in 3D** opens the whole war in 3D.
- When something is decided while you watch, here or elsewhere, it plays by itself, and afterwards the view goes back to what
  you were looking at (see "The war in 3D", also for how to switch that off).
- **How it fights.** One to five demonstrations for each type, so that an item that has done nothing yet can be seen in action
  too. They say that they are demonstrations and have nothing to do with your war.
- Pause (also the space bar), slow motion, any moment of the film, watch again; drag and scroll move the camera.
- Nothing is given away. Of an enemy group you see only your own strikes on it. An enemy flight is just in the air: where it
  goes and what it carries is not told.

**How real it is.** All shapes are drawn by hand for this game from published lengths, spans and photos: one for each of the 446
types, some shared by versions of the same family. They are close, but they are not scans: small details, markings and paint can differ. Few photos of military satellites
exist, so those follow published drawings.

**How it is made.** No model files are loaded; the shapes are made in the browser when you open one.

- `src/render/model3d/kit.ts` has the building blocks (bodies, wings, wheels, engines). `airframes.ts`, `bigplanes.ts`,
  `drones.ts`, `weapons.ts`, `launchers.ts`, `armour.ts`, `ships.ts` and `space.ts` have the shapes, in metres from the nose back.
- `catalog.ts` says which shape belongs to which equipment, the ways to show it, and where weapons hang. `coats.ts` has the
  colours of each country, `marks.ts` the marks on wings and tails, `paint.ts` the painted skin.
- `scene.ts` makes the sky, sea, ground and space; `view.ts` the camera and the light. They load only when a 3D view is opened.
- `src/ui/modelView.ts` decides what the player may see; `src/ui/ModelView3D.tsx` has the buttons and the list.
- **The films** are in `model3d/film/`. `src/ui/engagements.ts` reads from the war what an item did and does now, as an `Act`:
  who, against what, and the numbers (`film/act.ts`). `film/films.ts` turns an act into cuts, `film/cuts.ts` has the cuts
  (flying, releasing, launching, interception, impact, refuelling and so on), `film/props.ts` what stands around (shelters,
  fuel tanks, runways), `film/demos.ts` the demonstrations, `film/player.ts` draws it. `src/ui/ModelFilm.tsx` has the film buttons.
- `tests/engagements.test.ts` compares the films with the reports of a real war and checks that nothing leaks;
  `tests/film.test.ts` plays the demonstrations of every type.
- New equipment needs an entry here: `tests/model3d.test.ts` fails for a type or a weapon without a model.

## Light and surfaces in 3D

All 3D views (one item, engagements, a base) share the same light and surfaces, in `src/render/look/` and
`src/render/model3d/paint.ts`.

- **Light.** The sun is about five times as strong as the sky, as outdoors. Each picture is drawn with its real range of light;
  fire, flashes and the sun spread a glow, and then it is developed for the screen (`lens.ts`).
- **Shade.** For each item it is worked out once how much of the sky every spot of it sees (`shade.ts`). That gives soft shade
  under wings, between wheels and on the ground below, and mirrors only what is open to the sky.
- **Surfaces.** Paint has plates, rivets, streaks, dust, rust on ships and a wet band at the water. Metal, rubber and glass each
  have their own. All of it is worked out on the graphics card from the place on the model.
- **Ground, sea and sky.** Photos of earth, grass and rock at three sizes, stones and tufts, waves with the sky in them, and
  clouds and smoke that were lit once from every side and then follow the sun of the moment.
- **Speed.** When pictures take longer than 30 ms, the view goes down in five steps: fewer pixels first, then no glow
  (`pace.ts`), and up again when there is time. Measured on 28 Dec 2026 on a GeForce GTX 1050 Ti in 1920 × 1080: 6 to 12 ms for
  one item, 2 to 13 ms in engagements, 5 to 7 ms at a base. Opening takes 0.5 to 2 seconds.
- **The pictures** are in `public/surface/` (14 files, 6.4 MB), made by `scripts/make-surfaces.py`. The photos in them are public
  domain (CC0): Sandstone Cracks, Aerial Grass Rock, Rock 05 and Forrest Ground 03 of Poly Haven, and Metal 009, Metal 035 and
  Plastic of ambientCG. Waves, clouds and smoke are worked out by the script.

## The war in 3D

Press **3D** beside Map and Satellite, then ▶ Play. The whole war is shown in 3D, and every engagement plays by itself as it
happens: missiles against missiles, against aircraft, bases, launchers, ships and boats, and torpedoes. No engine change: this
only shows what the war has already decided.

- **When.** The war works out an attack at the five-minute step after the weapons arrive. At that very step the war's clock
  stops, the engagement is shown from the launch or the approach to the last hit, its result stays for a moment, and the clock
  goes on. Everything that one side fired at one place and that arrived in the same step is one engagement.
- **Between engagements** you see what goes on now, each thing in turn: enemy weapons on their way, your missiles and flights,
  fighting at the front, ships, batteries that are ready to fire.
- **Several at once** are shown one after the other, in the order they happened. When more than four wait, the four greatest
  are shown; the others are in the list, marked **New**.
- **Skip ▸** goes on to the next one or back to the war. The switch **Show engagements by themselves as they happen** turns the
  showing off: the clock then never waits, and new ones are only marked in the list.
- **The list** at the right has what goes on now and the 40 newest engagements. Click one to watch it.
- The same happens in the 3D view of one item and in the 3D view of a base, with the same switch.
- An open window, such as Results, comes first: engagements wait until it is closed. An order that needs a click on the map
  brings the map back. When the war ends, its last engagement is shown before the end screen.
- Nothing is given away: you see what your side fired, what was fired at your side, and what your side saw shot down. Where
  enemy weapons came from is not told, only which weapons they were.
- Free play without two sides has no engagements, so the button is off there.

**Where it is in the code.** `src/ui/warEngagements.ts` finds the engagements of the whole war and what goes on now;
`src/ui/engagements.ts` does so for one item. `src/ui/live.ts` has the rules for the line of engagements that wait,
`src/ui/useScenes.ts` decides what a 3D view plays and when the clock waits, `src/ui/WarView3D.tsx` is the view.
`tests/war-engagements.test.ts` plays a real war and checks that every engagement is found once, at its own step, with the
numbers of the report, and that nothing leaks.

## Satellite imagery

`public/imagery/` holds NASA Blue Marble: Next Generation imagery (public domain), downloaded from
NASA EOSDIS GIBS by `scripts/fetch-imagery.ts`: the whole Earth at about 10 km per pixel and each
region at about 1 km per pixel. The game ships these files itself, so it never depends on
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

## US forces around the world

The United States file now also has its main forces outside the region: bomber, fighter and
tanker bases at home, in Europe and in the Pacific, the Norfolk, San Diego, Pearl Harbor, Rota
and Yokosuka fleets, and every US carrier and amphibious group where it is now. Select the
United States, open **All bases**, click a base to fly there, then press **Move** next to a unit
and click a base in the war area. Aircraft ferry at up to 850 km/h (about 15 h from Virginia
to Qatar); carrier groups take weeks. Most home-base numbers are marked as game estimates.
All 11 carriers and the new John F. Kennedy are placed where the USNI News fleet tracker of
14 Dec 2026 put them: Bush and Roosevelt in the Arabian Sea; the rest in port or in repair, showing
"can sail in …" and unable to sail before then (Nimitz two weeks, Eisenhower a month, Vinson about
six weeks, Ford, George Washington and Reagan two to three months, Lincoln, Stennis, Kennedy and Truman
much longer). Amphibious forces too: the Makin Island group in the Arabian Sea, the Boxer group in
the Indian Ocean, Tripoli at Sasebo, the others at Norfolk, off North Carolina and at San Diego,
and Marine F-35B squadrons at Yuma, Cherry Point and Iwakuni. F-35Bs can fly from amphibious ships
and carriers. Destroyers enforce the blockade of Iran in the Gulf of Oman, and a few sit in the
Red Sea and eastern Mediterranean.

**120 more MQ-9A Reapers (engine 0.42.1, Jay asked on 31 Dec 2026):** 20 at Muwaffaq Salti in Jordan and 20 at Al Dhafra
in the UAE, ready from the first minute, and 80 at home: 40 at Creech, 20 at Holloman and 20 at Cannon (three new bases).
With the 15 in Kuwait that makes 135 in the Persian Gulf war, the number the Air Force gave in May 2026; it has lost more
since, and how many stand at each base is not published, so the split is a game choice. The 80 at home are also in the
Taiwan Strait and Baltic files; free play has all of them, with those on Okinawa and in Puerto Rico. They fly to the war
by themselves in about 42 to 44 hours. In the game Reapers search and watch; they carry no weapons. Sixteen Persian Gulf
wars of three days, computer against computer, gave 10 wins before and after. Tests: `tests/reapers.test.ts`.

## Equipment silhouettes

Bases, units on the move, flights and missiles are drawn as top-down silhouettes of their
equipment (F-35, F-15, B-2, tanker, E-3, MQ-9, Shahed, carrier, destroyer, launcher truck and so
on), pointing along their course. The shapes are drawn for this game in `src/render/icons.ts`
(not copied from any icon set). Each drawing is laid out in metres from the real length and
wingspan, so proportions match the real thing: an F-22 has its diamond wings and twin tails, a
B-52 its eight engines, a Nimitz carrier its angled deck and island. Long, thin things (missiles,
ships, trucks) are widened a little so they still read when small. Details are drawn on top in
darker tones: cockpit glass, intakes, nozzles, engine pods, deck lines, wheels and tracks, and the
missiles or canisters on a launcher. `BY_ID` says which drawing each catalogue entry uses.
`screenshots/icons-all.png` shows them all.

## Bringing forces to a base

Jay asked on 31 Dec 2026 to make this easier, with a search for one piece of equipment. Open one of your bases and press
**Bring equipment here…** at the top of its panel. One window (`src/ui/BringWindow.tsx`) now does what six buttons with lists of
their own did before: aircraft, drones, air defence, launchers, ships, tanks, interceptors, rockets and bombs. The clock waits while it is open.

- **Search** by name ("F-35", "f35"), kind ("tanker", "air defense", "stealth"), country or base ("Qatar", "Lakenheath"). A typing
  mistake ("patroit") gets the nearest names. The buttons under it show one kind only.
- **Pick a type** on the left: a photo, how many are free at how many bases, and when the first can be there.
- **How many, and from where**: the usual number is filled in for the base that is quickest (24 fighters, one battery, 9 launchers).
  Change it, or add some from other bases, then press **Bring**. All parts go with one order, or none. "of 24" takes all.
- **On the way here** lists what is coming, each with Cancel.
- Under an aircraft it says which bombs its country keeps at this base; click one to bring more.
- What cannot come is listed when you search for it, with the reason. So is equipment that none of your countries has.
- With the keyboard: arrows choose a type, Enter goes to the Bring button, Enter again sends, Esc closes.

The list and the search are pure functions in `src/ui/bringView.ts`; `bringable`, `planUnitMoves` (`src/sim/missions.ts`), `bringWay` and
`quickestCargo` do the rules. Cargo aircraft are chosen by the game: the unit that delivers soonest. When too few tankers are
free for a whole squadron, the window offers as many as they can take along. Unit rows also have a number next to **Move** for the same thing.
Part of a unit leaves as a "detachment"; the rest stays.

Aircraft reach about 3 times their combat radius on one tank (`RULES.ferryRangeFactor`). A longer
ferry flight of aircraft that refuel in the air takes tankers along: one tanker for every 4 aircraft
(`RULES.ferryReceiversPerTanker`). The side's tanker unit that can join soonest flies to the start,
goes with them to the new base, and flies home (`ferryTankers` in `src/sim/missions.ts`). The
move waits for the tankers to arrive, and those tankers are busy until they are back. If no tanker
unit has enough free aircraft, the move is refused. Aircraft that cannot refuel in the air, and
cargo aircraft, land on the way instead (2 h per stop). The tankers that fly with fighters stay at
the new base (as a detachment of their unit) and move again only when you order it.

A base's room is a soft limit. A move that would put a base over it opens a box that says how much
room the base has and how full it would be; **Send anyway** goes ahead and the base is over its
limit, **Cancel** (or Esc) stops. Air bases also take missile launchers now, and you may use an
ally's base in a neutral country (only bases in enemy countries are refused).

## Equipment specifications

Click a silhouette and a drawer opens on the left: a photo of the real equipment, what that unit or
mission is doing now (status, next point, target, weapons or cargo, fuel), its specification (each
number with its source and date on hover), strike loads, air defence envelopes, and which countries
in this war have it. Silhouettes are on unit rows in a base, on units moving
on the map, on flights and missiles on the map, and on each row of Operations. Esc or × closes it.
It works the same while the clock runs: icons open on press, so a moving flight or a re-sorting list
can't slip away before the release, and Operations moves aside so its icons stay visible next to it.
Whatever the drawer shows is drawn in yellow wherever its icon appears: the flight or moving unit on
the map, its row in Operations, and its icon in a base's lists. Closing the drawer clears it.
On the map every aircraft, missile and drone has its own silhouette: a flight of 8 Tomahawks shows 8,
flying as a stream two abreast, and a pair of F-15Es flies as a pair (larger groups fly in a V or in rows
of four, up to 24 drawn). A lost aircraft disappears from its formation.

The photos are freely licensed pictures from Wikimedia Commons (public domain, CC BY, CC BY-SA,
OGL): the lead picture of each type's English Wikipedia article (`scripts/photo-articles.json`).
Each shows its author and licence under it. `npm run fetch-photos` rebuilds `public/photos` and
`src/data/photos.ts`; Wikimedia limits requests from cloud servers, so run it on your own computer.
105 of the 116 types have a photo; the rest show their silhouette.

## Everything at a friendly base

Click a friendly base and a drawer on the left shows all of it: a picture of the place, what the base
can do now (strike, guard the sky, defend, warn, refuel...), a photo card for every type of aircraft,
air defence, ship, launcher and stored weapon with its count, what is on its way there, and the parts
of the base with the hits on each. A card opens the equipment drawer; "Everything at ..." goes back.
An airfield two countries share shows both countries' equipment. Orders stay in the panel on the right.

Every base on land has a satellite picture, made by `npm run fetch-base-satellite` from NASA's Harmonized
Landsat Sentinel-2 images (30 m per pixel): four months of passes put together so no clouds are left.
Air defence sites and groups at sea have no fixed place, so they have none. Photos from the ground are
chosen in `scripts/base-photos.json`, each with its caption, author and licence (`src/data/base-photos.ts`).
`npm run new-photos` downloads those that are missing. Wikimedia wants to know who asks, so it first asks
for a contact email; the address goes only into the requests to Wikimedia and is not saved.

## Weapons at each base and cargo flights

Bombs and air-launched missiles (the weapons in the strike loads: GBU-31, GBU-57, JASSM-ER,
AGM-88, Rampage, LORA, Storm Shadow) are kept at bases. An aircraft can only load what its own
base holds, so moving fighters to a new base does not bring their bombs. At the start, each
country's stock is shared over its air bases by the number of aircraft there that can carry each
weapon (`initialDepots` in `src/sim/cargo.ts`). Interceptors are kept at bases too, see "Interceptors at
each base", and so are the missiles of HIMARS and M270. Other ground- and ship-launched missiles stay in the country's stock as before.

Open an air base on land to see **Aircraft weapons here** and what is on the way. **Bring equipment
here…** brings more from the bases that hold them; **Send aircraft weapons away…** sends
this base's weapons elsewhere. The planner suggests the C-17 or C-5 unit that delivers soonest and
how many aircraft the weight needs (payload from the catalogue, `payloadKg`; weapon weights,
`weightKg`). The flight leaves its home base, loads (3 h), flies to the destination, unloads (2 h)
and flies home, with a 2 h fuel stop per long leg (`CARGO_RULES`), round enemy countries where it can. The weapons leave the store when
the flight is ordered and arrive when it lands; a flight shot down on the way loses its share.
US C-17s and C-5s start at Charleston, McChord, Dover and Travis, so a first delivery to the Persian Gulf
takes about a day.
