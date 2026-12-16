# War simulator roadmap (version 2)

*"Command Operation" is only the folder name for now. See [The name](#the-name). The first version of this roadmap is kept in `ROADMAP-v1.md`.*

**Goal:** an original strategic war game in the browser. Real countries, real equipment and real capabilities, but a game anyone can understand in minutes. You form coalitions, place forces on the map, find targets, strike them and defend against the answer.

**How we work:** one step at a time. Each step ends with something you can open and test. The next step starts only after you confirm the current one.

Last updated: 16 December 2026.

## What changed from version 1

| Version 1 | Version 2 |
|---|---|
| A deep naval simulator to compete with CMO | A strategic coalition war game that is realistic but simple |
| Detail at the level of one radar or one missile's flight | Detail at the level of a squadron, a battery, a strike package |
| Naval and air combat first, submarines next | Air power, missiles and air defence first. Ships as carriers and missile platforms. Submarines and land war later |
| One fixed battle | Any coalition of real countries, in any region, built from the same pieces |
| Detection was a physics problem for the player | Reconnaissance is its own phase that the player plays |

**What we keep:** "you see what your side believes" (now the reconnaissance phase), the replay of the truth after the battle, the "Why?" button on every result, sharing a battle as a link, the browser, and the step 1 foundation.

## Progress

| Step | Name | Size | Status |
|---|---|---|---|
| 0 | Research and roadmap | S | Done. Redesigned 16 Dec 2026, waiting for your edits |
| 1 | Project foundation | S | Built, waiting for your confirmation |
| | **Phase A: prove the core loop with one war** | | |
| 2 | Theatre map and coalition setup | M | Not started |
| 3 | Equipment catalogue and the first 13 countries | L | Not started |
| 4 | Bases and deployment | M | Not started |
| 5 | Simulation clock and missions | L | Not started |
| 6 | Reconnaissance phase | M | Not started |
| 7 | Strike planning and execution | L | Not started |
| 8 | Air defence and the enemy's answer | L | Not started |
| 9 | First playable war | M | Not started |
| | *Decision point: real players test it* | | |
| | **Phase B: build the game** | | |
| 10 | Smarter enemy, and control of any country | L | Not started |
| 11 | Damage, stocks and a war over several days | M | Not started |
| 12 | A second region | M | Not started |
| 13 | Scenario builder and sharing | L | Not started |
| | *Public alpha in the browser* | | |
| | **Phase C: grow** | | |
| 14 | Naval war, submarines and land forces | L | Not started |
| 15 | Multiplayer | L | Not started |
| 16 | Close 3D view, sound and music | L | Not started |
| 17 | Release | L | Not started |

Sizes are relative to each other (S, M, L), not time estimates.

---

## The game

> **Choose your side. Place your forces. Find the targets. Strike. Survive the answer.**

### One war, five phases

The phases are not locked turns. The clock pauses whenever you plan, and runs when you press play. You can plan a new strike while your drones are still searching and the enemy's missiles are still in the air.

**1. Setup: choose the war**
- Click countries on the map to put them in coalition A or coalition B. Countries you leave out stay neutral. Their airspace is closed unless they give permission.
- Choose what you control: one coalition, both, or single countries. The computer runs everything else.
- Example: the United States, Israel, the UAE, Qatar, Bahrain, Oman, Kuwait, Saudi Arabia and Jordan against Iran, Yemen, Iraq and Lebanon.

**2. Deploy: put forces where they belong**
- Each country starts with its real forces at its real bases. Example: Al Dhafra in the UAE, with aircraft of named types in real numbers and named air defence such as Patriot or THAAD.
- Drag squadrons, batteries and ships between bases. Build a new base on your own or allied ground. Move a carrier strike group with its air wing and escorts.
- Simple rules keep it honest: a base has limited space, moving takes time, a country can only use what it owns, and a host country must allow foreign forces.

**3. Reconnaissance: find the targets**
- Targets are hidden until you find them. Fixed targets (bases, factories) are easy to find. Mobile missile launchers and air defence move, and your information about them gets old.
- **Satellites** pass over at set times and cannot see through cloud.
- **Aircraft** such as the RC-135 Rivet Joint find radars that are switched on. AWACS shows everything in the air around it. Both must stay out of reach of the enemy's air defence.
- **Drones** go anywhere you send them, but they can be shot down.
- Each target shows how sure you are and how old the information is.

**4. Strike: plan and launch operations**
- Pick one or more targets. The game suggests a strike package. You change what you want: aircraft, weapons, starting base or carrier, escorts, aircraft to suppress air defence, tankers.
- Launch several operations at the same time, from several bases and carriers, against targets in different regions. Set one time on target so the strikes arrive together.
- The map warns you before launch: out of range without a tanker, flying through a strong air defence zone, crossing neutral airspace.

**5. Defend: survive the answer**
- The enemy answers with ballistic missiles, cruise missiles and drones against your bases, ships and cities.
- Your air defence fights automatically by its real abilities. You decide what each battery protects and how many interceptors to keep. Running out of interceptors is the main strategic pressure, as in real wars.
- The same rules apply to the other side. Your strikes meet their air defence.

**After the war:** the truth replay shows both sides fully, what you believed next to what was real. Every hit, miss and interception has a "Why?" with the real numbers behind it.

### How results are decided

Simple enough to explain, real enough to trust:

- Every weapon belongs to a **threat class**: ballistic missile, hypersonic or manoeuvring missile, cruise missile, drone, aircraft.
- Every defence system has a **chance to hit each threat class**, a range, a number of launchers, an interceptor stock and a reload time. These come from public sources (see below).
- The chance changes with clear modifiers: many threats at once, jamming, bad weather, whether the radar was already suppressed, whether the battery was warned in time.
- The game rolls the dice and stores every number. "Why?" shows them: *"Intercepted. Patriot PAC-3 against a ballistic missile: 75%. Three missiles at once: -10%. Roll 41. Hit."*

### Keeping it simple

- **No more than three clicks** from "I want to hit this" to a launched strike, with sensible defaults. Experts can open details.
- **Units are groups**, not single items: a squadron of 12 F-35As, a Patriot battery, a carrier strike group.
- **One screen.** The map in the middle, your forces on the left, the selected thing on the right, the clock and operations at the bottom.
- **Plain words.** "Out of range" instead of a formula. Numbers when you ask "Why?".
- A new player starts a war within one minute and understands it within ten.

### Realistic capabilities: how we do it honestly

Exact numbers for real forces are partly secret, and public sources disagree. So:

- Every number in the game comes from a **public source**, and stores that source and its date. Examples: published reference books, official government statements, think-tank reports and well-sourced encyclopedias.
- Where sources disagree, we use the middle of the range and show the range in the game.
- Recent wars give real-world checks. For example, published figures on how many Iranian missiles and drones were intercepted in the attacks on Israel in April and October 2024 and June 2025 let us test our air defence model against reality.
- You see a **capability sheet** for each country before we build on it, and you approve it.
- We write our own entries. We do not copy reference books' tables, which are copyrighted.

### Reusable for any region

Nothing about the Gulf is in the code. A war is data:

- **Equipment catalogue:** each aircraft, missile, defence system, ship and sensor once, with its abilities.
- **Country file:** what the country owns, where it is based, and its doctrine (for the computer opponent).
- **Region file:** map area, weather pattern, important cities and infrastructure.
- **Scenario file:** coalitions, starting situation, goals.

A new region means new data files, not new code. Step 12 proves this with a second region.

### What we will not do

- Turn it into a detailed military simulator that takes weeks to learn.
- Show exaggerated or understated forces to favour any side. Both sides follow the same rules.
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

**Multiplayer is not a gap for CMO.** CMO released [real-time multiplayer](https://store.steampowered.com/news/app/1076160/view/667252228600367253) on 6 October 2026. Our advantage must be joining by link, not just having it.

**The expert audience is small.** On one quiet-hour check (07:07 UTC), Steam showed 48 people in CMO, 819 in Sea Power and 449 in WARNO. One check proves little, but it suggests that taking CMO's players is not enough. We also need people who find CMO too hard or too expensive.

**Main risk:** the scope is very large. This is why step 9 is a small, complete game that real players test before we build the rest.


**What changes with version 2:** we no longer try to out-simulate CMO. We aim at the larger group of players who want real countries and real equipment, but in a game they can play tonight. CMO, Sea Power and Modern Naval Warfare stay deep and slow. OpenFront shows that a simple browser strategy game can reach many people.


---

## Technical decisions

These stay as in version 1 and are already set up in step 1:

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict mode | A large game needs strong types |
| Build | Vite | Fast, simple, good Web Worker support |
| Map | three.js globe, opening zoomed in on the region | One map from the whole world down to a single base, and other regions come for free |
| Interface | React and Zustand | Many panels, tables and forms |
| Simulation | Plain TypeScript in a Web Worker | The map stays smooth while many operations run |
| Tests | Vitest | Results must be proven by tests, not by eye |
| Data checking | Zod | Catches mistakes in equipment, country and scenario files |
| Saves | IndexedDB | Works without a server |

Rules that protect the project:

1. **The simulation never imports the map, the panels or the browser.** The step 1 test enforces this.
2. **Each side's knowledge is separate from the truth.** The screen gets only what your side has found. The truth is shown after the war.
3. **Same war, same seed, same orders gives the same result.** Replays and share links depend on this.
4. **Every result stores its reasons.** "Why?" reads real numbers, never a guessed explanation.
5. **Equipment, countries, regions and scenarios are data, not code.**
6. **Every real-world number has a source and a date.**

### Known hard problems

| Problem | Plan |
|---|---|
| Real capabilities are partly secret and sources disagree | Middle of the published range, range shown, source stored, your approval per country |
| Hundreds of missiles and drones at once | Simulate in groups (a salvo) where possible, one by one only near defences |
| Many operations in different regions at the same time | An event-based clock that jumps between important moments, and an operations list so the player never loses track |
| The computer opponent must be good without cheating | It uses only what its own reconnaissance found, like the player |
| Keeping it simple as features grow | Every step is tested against "new player in a war within one minute" |

---

## The steps

### Phase A: prove the core loop with one war

#### Step 1: Project foundation (built)
Vite, TypeScript, React, three.js and Vitest. Folders `sim`, `render`, `ui`, `data`, `shared`. A test that stops the simulation from importing the map or the panels. A rotating globe with the empty panel layout.

#### Step 2: Theatre map and coalition setup
- Countries with borders and names on the globe. The map opens on the Middle East
- Click a country to put it in coalition A, coalition B or neutral
- Choose what you control: one side, both, or single countries
- Distance tool and range rings

**Done when:** you can set up the example war in under a minute, and measured distances match real ones.

#### Step 3: Equipment catalogue and the first 13 countries
- About 60 to 80 equipment types: combat aircraft, reconnaissance aircraft and drones, tankers, ballistic and cruise missiles, attack drones, air defence systems, carriers and missile ships, satellites
- Country files for the 13 countries of the example: forces, real bases and their positions, interceptor and missile stocks as published ranges
- Every number with its source and date
- A capability sheet per country to read in the game

**Done when:** you have read and approved the capability sheet of each country.

#### Step 4: Bases and deployment
- Real bases on the map with what is stationed there, such as Al Dhafra
- Drag squadrons, batteries and ships between bases. Moving takes time
- Build a new base. Base space limits, host country permission
- Carrier strike groups with their air wing and escorts, moved at sea

**Done when:** you can rebuild a realistic deployment by hand, and the game refuses moves that break the rules, with a clear reason.

#### Step 5: Simulation clock and missions
- Play, pause and speeds from real time to one hour per second
- Aircraft, drones, missiles and ships move along their routes with real speeds and ranges, including fuel and tankers
- Many missions in many regions at once, and an operations list at the bottom of the screen

**Done when:** 50 missions run at the same time and the map stays smooth.

#### Step 6: Reconnaissance phase
- Hidden targets: fixed and mobile, with your certainty and the age of your information
- Satellite passes and cloud cover, RC-135 and AWACS orbits, drones sent to any point
- Reconnaissance aircraft and drones can be shot down

**Done when:** you can find a target near Shiraz with a satellite, an aircraft or a drone, and each way has a clear trade-off.

#### Step 7: Strike planning and execution
- Select targets, get a suggested strike package, change it in a few clicks
- Choose aircraft, weapons, base or carrier, escorts, air defence suppression, tankers
- Several operations from several bases at once, with one time on target
- Warnings before launch: range, air defence danger, neutral airspace

**Done when:** you can launch strikes from three bases and a carrier against targets in two regions in under two minutes.

#### Step 8: Air defence and the enemy's answer
- Air defence for both sides with chances per threat class, ranges, stocks and reloads
- Modifiers for many threats at once, jamming, weather and warning time
- A first computer opponent that answers with ballistic missiles, cruise missiles and drones against bases, ships and cities
- "Why?" on every interception and every miss
- The model is checked against published results of the 2024 and 2025 attacks on Israel

**Done when:** a large missile and drone attack gives results close to the published real ones, and every result explains itself.

#### Step 9: First playable war
- The full example war against the computer, about 30 to 45 minutes
- Short briefing, goals, victory and defeat
- The truth replay after the war
- Share the war as a link

**Done when:** someone who has never seen the game can open a link and finish a war without your help.

**Decision point:** 5 to 10 people outside the project play it. We look at who finishes, who plays again and who shares a link. Then we continue, change the idea or stop before spending more.

### Phase B: build the game

#### Step 10: Smarter enemy, and control of any country
A computer opponent with doctrine per country: it hides launchers, saves interceptors, uses decoys, picks targets by value. Control any mix of countries, or two players on one computer taking turns.

#### Step 11: Damage, stocks and a war over several days
Damaged runways and radars, repair times, sortie rates, ammunition and interceptor stocks that run out, resupply. Escalation and political limits, such as a country that leaves the coalition if it is hit too often.

#### Step 12: A second region
A different war made only with new data files, to prove that the design is reusable. You choose the region. Options include the Taiwan Strait, India and Pakistan, or the Baltic.

#### Step 13: Scenario builder and sharing
Build any war in the browser: pick countries, change forces, set goals, publish as a link. A page with the best community scenarios.

**Public alpha:** the game opens to everyone in the browser, with a feedback form.

### Phase C: grow

#### Step 14: Naval war, submarines and land forces
Ship against ship, submarines and anti-submarine warfare, ground forces and coastal missiles, at the same simple level as the rest.

#### Step 15: Multiplayer
Challenge a friend by link, one against one or as allies in a coalition. The server runs the war so nobody can see the other side's secrets.

#### Step 16: Close 3D view, sound and music
Zoom down to a base to watch a strike or an interception in 3D. Alarms, radio and music.

#### Step 17: Release
Final name, website, payment, Steam version, languages, credits and licence check.

---

## Default choices

I will use these unless you change them:

- **Real time with pause**, which pauses itself while you plan. Not turn-based.
- **Single player first**, with links for sharing. Multiplayer in step 15.
- **Present-day forces**, from public sources dated 2025 and 2026.
- **Air power, missiles and air defence first.** Naval and land war in step 14.
- **The globe stays**, opening zoomed in on the region.
- **Desktop browsers first.** Phones are too small for this interface.

## Decisions for later

### The name
"Command Operation" is too close to "Command: Modern Operations". We need an original name before the public alpha.

### Real wars and where the game can be sold
A game about a real war between real countries that are in conflict today may be refused by some stores or blocked in some countries, and players from those countries may react strongly. Many published games do this, and it is a choice we make on purpose. Before the public alpha we decide how scenarios are framed, for example "a hypothetical war" with a clear note, and check the rules of Steam and of the main markets.

### How the game earns money
My suggestion: the first war, lessons and every shared link are free in the browser. One purchase unlocks all regions and the scenario builder, in the browser and on Steam. Decide before the public alpha.

### Real equipment names
A US court [allowed Humvees in Call of Duty](https://www.pcgamer.com/judge-rules-that-call-of-duty-can-have-humvees-in-it-because-games-are-art/) without a licence. That is one US case, not a rule for every country. Ask a lawyer before selling the game.

## Not verified yet

- **Player complaints** about CMO come from one AI-made summary of Steam reviews.
- **Real-world capability figures** are not collected yet. That is step 3, and each country waits for your approval.
- **Whether simple chances per threat class match real results.** Step 8 tests this against published figures from 2024 and 2025.
