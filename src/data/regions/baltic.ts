import type { Campaign } from "../campaigns";
import { BLR } from "../countries/blr";
import { DEU } from "../countries/deu";
import { DNK } from "../countries/dnk";
import { EST } from "../countries/est";
import { FIN } from "../countries/fin";
import { LTU } from "../countries/ltu";
import { LVA } from "../countries/lva";
import { POL } from "../countries/pol";
import { RUS } from "../countries/rus";
import { SWE } from "../countries/swe";
import { USA_EUROPE } from "../countries/usa-europe";
import { W } from "../countries/sources";
import { n } from "../sourced";
import { checked, type Region } from "./region";

const READ = "2026-12-25";
const SUNSHINE = W("Kaliningrad");
const SUN = "Hours of sunshine in December (Wikipedia climate tables): Minsk 24, Riga 24, Kaliningrad 26, Stockholm 33, Warsaw 34, Rostock 37. That is 12 to 17% of what a clear sky would give";

/**
 * An example war around the Baltic (Jay asked on 25 Dec 2026): NATO countries against Russia and Belarus.
 * It has not happened. The forces are those of 20 Dec 2026; the war itself, its goals and its limits are
 * made up. Nuclear weapons are left out on both sides, and who began it is left open.
 */
const SIDES: Campaign["setup"] = {
  A: { name: "NATO", countries: ["840", "616", "276", "752", "246", "208", "233", "428", "440"] },
  B: { name: "Russia and Belarus", countries: ["643", "112"] },
  control: { mode: "A" },
};
const MODEL = "The game is a simplified model with game rules. It is not a prediction of a real war. Nuclear weapons are left out for both sides.";

const BALTIC_WAR: Campaign = {
  id: "baltic-1",
  region: "baltic",
  name: "Baltic war game",
  length: "3 days",
  about: "Break the ring of missiles around Kaliningrad and Luga.",
  setup: SIDES,
  attacker: "A",
  player: "A",
  seed: 1,
  lengthH: 72,
  speed: 600,
  playMin: "30 to 45",
  briefing: {
    A: [
      "An invented war in late December 2026. Fighting broke out around the Baltic a day ago, and both sides now have their aircraft and launchers ready. You command NATO's forces here: nine countries, from the US bombers at home to the launchers in Estonia.",
      "The other side is stronger in the air than Iran is in the Gulf war. Russia has modern fighters, bombers that fire cruise missiles from far away, S-400 batteries that reach deep into Poland and the Baltic states, and warships in the Baltic. Your Patriot batteries are few. It is winter: thick cloud hides most targets from cameras, and there are only six and a half hours of daylight, so use radar: satellites, Global Hawks and Rivet Joints. Keep those aircraft well away from Kaliningrad and St Petersburg until the S-400s there are found and hit.",
      "You have three days. Find and destroy the missile and drone launchers, and hit the bases they fire from. Protect your own bases and do not lose too many aircraft.",
      MODEL,
    ],
    B: [
      "An invented war in late December 2026. Fighting broke out around the Baltic a day ago, and both sides now have their aircraft and launchers ready. You command the forces of Russia and Belarus here, from Kaliningrad to the bombers in the Far East.",
      "NATO has more aircraft, more radar planes and stealth, but its bases are near and it has few batteries that stop ballistic missiles. Kaliningrad is cut off and within reach of rockets from Poland: hide the launchers there between launches. Your bombers can fire from deep inside Russia, and drones use up interceptors before the missiles arrive.",
      "You have three days. Hold out until the time runs out, or force the other side to stop: hit so many of its bases, or destroy so many of its aircraft, that it can no longer go on.",
      MODEL,
    ],
  },
  goals: [
    // There are far fewer launchers here than in the Gulf (about 95 against 680), and cloud and S-400s hide them well:
    // the bases count for more. With these goals NATO won 7 of the 16 wars that the computer played against itself.
    { kind: "launchers", count: 4 },
    { kind: "bases", baseKinds: ["missile"], count: 4, share: 0.5 },
    { kind: "defend", count: 8, countVsPerson: 16, share: 0.5 },
    { kind: "aircraft", max: 45 },
  ],
};

const BALTIC_WEEK: Campaign = {
  ...BALTIC_WAR,
  id: "baltic-7",
  name: "Baltic war game, seven days",
  length: "7 days",
  about: "Help comes late, stocks run down and partners can have enough: hold nine countries together.",
  lengthH: 168,
  playMin: "60 to 90",
  briefing: {
    A: [
      BALTIC_WAR.briefing.A[0]!,
      BALTIC_WAR.briefing.A[1]!,
      "You have seven days, and the first strikes will not decide it. Bases you hit are repaired within a day or two and fire again. Crews need rest, and European stocks of missiles are small. Look after your partners too: each hit on their soil makes them doubt, and a country that has had enough leaves the war and takes its bases with it.",
      MODEL,
    ],
    B: [
      BALTIC_WAR.briefing.B[0]!,
      BALTIC_WAR.briefing.B[1]!,
      "You have seven days. Your factories make a few missiles and some dozens of drones a day: spend about what they make, and choose which base to repair first. NATO is nine countries, and not all of them wanted this war. Hit bases on their soil often enough and they leave. Belarus can leave you too.",
      MODEL,
    ],
  },
  goals: [
    // NATO won 10 of the 16 wars that the computer played against itself (6 of 16 with 9 launchers).
    { kind: "launchers", count: 7 },
    { kind: "bases", baseKinds: ["missile"], count: 5, share: 0.5 },
    { kind: "defend", count: 16, countVsPerson: 26, share: 0.5 },
    { kind: "aircraft", max: 100 },
    { kind: "coalition", max: 1 },
  ],
};

export const BALTIC: Region = {
  id: "baltic",
  name: "The Baltic",
  about: "The US and eight NATO partners against Russia and Belarus, in winter: modern air forces on both sides, cloud and short days.",
  view: { lat: 57, lon: 22, altitude: 0.75 },
  forces: [USA_EUROPE, ...[POL, DEU, SWE, FIN, DNK, EST, LVA, LTU, RUS, BLR].map(checked)],
  /**
   * How often it is cloudy at the end of December: game estimates from the hours of sunshine in December
   * (see SUN), set a little lower, because thin cloud that satellites see through costs sunshine too.
   */
  clouds: [
    { fromLat: -90, chance: n(0.5, SUNSHINE, { estimate: true, date: READ, note: "south of the war: a game value" }) },
    { fromLat: 48, chance: n(0.75, SUNSHINE, { estimate: true, date: READ, note: `Southern Germany and Poland. ${SUN}` }) },
    { fromLat: 53, chance: n(0.8, SUNSHINE, { estimate: true, date: READ, note: `Around the southern Baltic. ${SUN}` }) },
    { fromLat: 62, chance: n(0.7, SUNSHINE, { estimate: true, date: READ, note: `Lapland and Karelia: colder and a little clearer. ${SUN}` }) },
  ],
  /** At 57 degrees north at the end of December. */
  daylight: [8.75, 15.25],
  dated: "20 Dec 2026, for a war that has not happened",
  sinceHeading: "What happened before",
  campaigns: [BALTIC_WAR, BALTIC_WEEK],
};
