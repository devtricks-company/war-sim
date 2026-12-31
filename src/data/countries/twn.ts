import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/**
 * Taiwan on 20 Dec 2026, for the war around the Taiwan Strait (roadmap step 12). This war is made up:
 * there is no fighting there today. Totals are published; how many aircraft and batteries are at each
 * place mostly is not, so the split is our estimate and marked as one.
 */
const D = "2026-12-25";
const ROCAF = W("Republic_of_China_Air_Force");
const AIR_LIST = W("List_of_equipment_of_the_Republic_of_China_Air_Force");
const ARMY_LIST = W("List_of_equipment_of_the_Republic_of_China_Army");
const NAVY = "https://aerocorner.com/blog/taiwan-navy/";
const HF_PLAN = "https://www.taipeitimes.com/News/front/archives/2026/03/11/2003853607";
const COAST = "https://taiwansecuritymonitor.substack.com/p/everything-to-know-about-taiwans";
const PATRIOT = "https://news.usni.org/2026/09/02/patriots-at-the-park";
const SITES = "https://www.globalsecurity.org/military/world/taiwan/skybow-3.htm";
const NETWORK = "https://www.taiwannews.com.tw/en/news/6391226";
const SPLIT = "Game estimate: this base's part of the published total";
const BATTERY = "Game estimate: 9 Patriot batteries in all, three of them around Taipei; where the others are is not fully published";
const BOW = "Game estimate: 12 or more Sky Bow III batteries in all; sites reported around Taipei, on Penghu and near the large cities and bases";
const COAST_SPLIT = "Game estimate: trucks of this group of the coastal command. How many launchers there are is not published; more than 1,000 Hsiung Feng II and III missiles were planned by the end of 2026";
const ROCKETS = "https://www.taipeitimes.com/News/taiwan/archives/2025/06/17/2003838750";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

export const TWN: CountryForces = {
  id: "TWN",
  mapId: "158",
  name: "Taiwan",
  forces: "Armed forces of the Republic of China (Taiwan): air force, navy, army and the coastal missile command",
  asOf: TODAY,
  summary:
    "An island 160 km from China with a modern air force of some 330 fighters, a dense air defence " +
    "(Patriot and its own Sky Bow) and about a thousand anti-ship missiles on trucks and ships. It cannot match " +
    "China in numbers: its plan is to survive the first strikes, hide what matters and sink the ships that come.",
  bases: [
    { id: "hsinchu", name: "Hsinchu Air Base", lat: 24.818, lon: 120.939, kind: "air", source: OA("RCPO") },
    { id: "ching-chuan-kang", name: "Ching Chuan Kang Air Base (Taichung)", lat: 24.2647, lon: 120.621, kind: "air", source: OA("RCMQ") },
    { id: "chiayi", name: "Chiayi Air Base", lat: 23.4626, lon: 120.3905, kind: "air", source: OA("RCKU") },
    { id: "tainan", name: "Tainan Air Base", lat: 22.9504, lon: 120.206, kind: "air", source: OA("RCNN") },
    { id: "pingtung", name: "Pingtung Air Base", lat: 22.6726, lon: 120.4617, kind: "air", source: OA("RCDC") },
    { id: "hualien", name: "Hualien and Chiashan Air Bases", lat: 24.0232, lon: 121.618, kind: "air", source: OA("RCYU"), note: "Chiashan is the hangar cut into the mountain next to it, with room for about 200 aircraft." },
    { id: "chihhang", name: "Chihhang Air Base (Taitung)", lat: 22.7931, lon: 121.182, kind: "air", source: OA("RCQS") },
    { id: "zuoying", name: "Zuoying naval base (Kaohsiung)", lat: 22.7044, lon: 120.28, kind: "naval", source: W("Zuoying_Naval_Base") },
    { id: "suao", name: "Su'ao naval base", lat: 24.5961, lon: 121.8511, kind: "naval", source: W("Su'ao,_Yilan") },
    { id: "keelung", name: "Keelung naval base", lat: 25.131, lon: 121.743, kind: "naval", source: W("Port_of_Keelung") },
    { id: "magong", name: "Magong naval base (Penghu)", lat: 23.5667, lon: 119.5833, kind: "naval", source: W("Magong") },
    { id: "taipei-ad", name: "Air defence sites, Taipei", lat: 25.02, lon: 121.47, kind: "air-defence", source: PATRIOT, note: "Game position in the south-west of the city, where batteries stand by the rivers." },
    { id: "taichung-ad", name: "Air defence sites, central Taiwan", lat: 24.12, lon: 120.55, kind: "air-defence", source: SITES, note: "Game position." },
    { id: "kaohsiung-ad", name: "Air defence sites, Kaohsiung and Tainan", lat: 22.78, lon: 120.3, kind: "air-defence", source: SITES, note: "Game position near Gangshan." },
    { id: "east-ad", name: "Air defence sites, east coast", lat: 23.95, lon: 121.55, kind: "air-defence", source: SITES, note: "Game position near Hualien." },
    { id: "leshan", name: "Leshan warning radar", lat: 24.499, lon: 121.072, kind: "air-defence", source: W("PAVE_PAWS") },
    { id: "coast-north", name: "Coastal missiles, north", lat: 25.05, lon: 121.15, kind: "army", source: COAST, note: "Game position: the trucks move along the coast." },
    { id: "coast-centre", name: "Coastal missile command (Huwei)", lat: 23.71, lon: 120.43, kind: "army", source: COAST, note: "Headquarters of the Littoral Combat Command. Position of the town." },
    { id: "coast-south", name: "Coastal missiles, south", lat: 22.5, lon: 120.6, kind: "army", source: COAST, note: "Game position: the trucks move along the coast." },
    { id: "sanxia", name: "Long-range missile sites, hills south of Taipei", lat: 24.88, lon: 121.37, kind: "missile", source: W("Hsiung_Feng_IIE"), note: "Where the trucks are is secret: a game position in the hills." },
    { id: "hengshan", name: "Hengshan command centre, Taipei", lat: 25.085, lon: 121.55, kind: "command", source: "https://www.taipeitimes.com/News/taiwan/archives/2023/07/26/2003803767", note: "In a mountain in the north of the city. Position approximate." },
  ],
  units: [
    { id: "f16-chiayi", name: "F-16V wing, Chiayi (4th)", equipment: "f-16v", base: "chiayi", count: est(55, 68, AIR_LIST, `${SPLIT}: 138 F-16V`) },
    { id: "f16-hualien", name: "F-16V wing, Hualien (5th)", equipment: "f-16v", base: "hualien", count: est(55, 68, AIR_LIST, `${SPLIT}: 138 F-16V`) },
    { id: "f16-chihhang", name: "F-16V squadron, Chihhang (7th)", equipment: "f-16v", base: "chihhang", count: est(6, 16, ROCAF, `${SPLIT}. The first of 66 new Block 70 aircraft come here`) },
    { id: "fck1-tainan", name: "F-CK-1 wing, Tainan (1st)", equipment: "f-ck-1", base: "tainan", count: est(50, 64, AIR_LIST, `${SPLIT}: 129 F-CK-1`) },
    { id: "fck1-cck", name: "F-CK-1 wing, Ching Chuan Kang (3rd)", equipment: "f-ck-1", base: "ching-chuan-kang", count: est(45, 60, AIR_LIST, `${SPLIT}: 129 F-CK-1`) },
    { id: "mirage", name: "Mirage 2000-5 wing, Hsinchu (2nd)", equipment: "mirage-2000-5", base: "hsinchu", count: est(35, 52, AIR_LIST, "52 in all, 9 of them two-seaters; spare parts are short, so fewer fly") },
    { id: "e2k", name: "E-2K radar planes", equipment: "e-2k", base: "pingtung", count: n(5, AIR_LIST, { date: D, estimate: true, note: "6 bought, not all can fly" }) },
    // Air defence.
    { id: "patriot-taipei", name: "Patriot batteries, Taipei", equipment: "patriot-pac3", base: "taipei-ad", count: n(3, PATRIOT, { date: D, estimate: true, note: BATTERY }) },
    { id: "patriot-taichung", name: "Patriot batteries, central Taiwan", equipment: "patriot-pac3", base: "taichung-ad", count: n(2, PATRIOT, { date: D, estimate: true, note: BATTERY }) },
    { id: "patriot-kaohsiung", name: "Patriot batteries, Kaohsiung", equipment: "patriot-pac3", base: "kaohsiung-ad", count: n(2, PATRIOT, { date: D, estimate: true, note: BATTERY }) },
    { id: "patriot-east", name: "Patriot batteries, east coast", equipment: "patriot-pac3", base: "east-ad", count: n(2, PATRIOT, { date: D, estimate: true, note: BATTERY }) },
    { id: "bow-taipei", name: "Sky Bow III batteries, Taipei", equipment: "sky-bow-3", base: "taipei-ad", count: est(3, 5, PATRIOT, BOW) },
    { id: "bow-taichung", name: "Sky Bow III batteries, central Taiwan", equipment: "sky-bow-3", base: "taichung-ad", count: est(2, 4, SITES, BOW) },
    { id: "bow-kaohsiung", name: "Sky Bow III batteries, Kaohsiung", equipment: "sky-bow-3", base: "kaohsiung-ad", count: est(2, 4, SITES, BOW) },
    { id: "bow-magong", name: "Sky Bow III battery, Penghu", equipment: "sky-bow-3", base: "magong", count: n(1, SITES, { date: D, estimate: true, note: BOW }) },
    { id: "bow-hualien", name: "Sky Bow III battery, east coast", equipment: "sky-bow-3", base: "east-ad", count: est(1, 2, SITES, BOW) },
    { id: "leshan-radar", name: "Leshan radar", equipment: "leshan-radar", base: "leshan", count: n(1, W("PAVE_PAWS"), { date: D }) },
    // Missiles that strike back, on land and at sea.
    { id: "hf2e", name: "Hsiung Feng IIE missile command", equipment: "hsiung-feng-2e", base: "sanxia", count: est(12, 30, W("Hsiung_Feng_IIE"), "Game estimate: launch trucks; about 300 missiles are thought to exist, how many trucks is not published") },
    { id: "himars", name: "HIMARS battalion", equipment: "himars", base: "taichung-ad", count: n(11, ARMY_LIST, { date: D, note: "11 delivered, 18 more expected at the end of 2026, and 82 more approved on 17 Dec 2025" }) },
    { id: "hf3-north", name: "Coastal missiles, north", equipment: "hsiung-feng-3", base: "coast-north", count: est(6, 14, COAST, COAST_SPLIT) },
    { id: "hf3-centre", name: "Coastal missiles, centre", equipment: "hsiung-feng-3", base: "coast-centre", count: est(6, 14, COAST, COAST_SPLIT) },
    { id: "hf3-south", name: "Coastal missiles, south", equipment: "hsiung-feng-3", base: "coast-south", count: est(6, 14, COAST, COAST_SPLIT) },
    // Navy. Each warship is its own unit, the missile boats are flotillas.
    { id: "kidd", name: "Kee Lung-class destroyers", names: ["Kee Lung (1801)", "Su Ao (1802)", "Tso Ying (1803)", "Ma Kong (1805)"], equipment: "kee-lung", base: "suao", count: n(4, NAVY, { date: D }) },
    { id: "perry-magong", name: "Cheng Kung-class frigates, Penghu", equipment: "cheng-kung", base: "magong", count: est(3, 5, NAVY, "Game estimate: 10 in all, split between two bases; one or two in repair") },
    { id: "perry-zuoying", name: "Cheng Kung-class frigates, Zuoying", equipment: "cheng-kung", base: "zuoying", count: est(3, 5, NAVY, "Game estimate: 10 in all, split between two bases; one or two in repair") },
    { id: "kangding", name: "Kang Ding-class frigates", equipment: "kang-ding", base: "zuoying", count: est(4, 6, NAVY, "Game estimate: 6 in all; one or two in repair") },
    { id: "tuochiang", name: "Tuo Chiang-class corvettes", equipment: "tuo-chiang", base: "suao", count: est(6, 10, NAVY, "Game estimate: 9 or 10 built") },
    { id: "boats-keelung", name: "Missile boat flotilla, Keelung", equipment: "kuang-hua-6", base: "keelung", count: est(8, 12, NAVY, "Game estimate: 30 in all, in flotillas at several ports") },
    { id: "boats-zuoying", name: "Missile boat flotilla, Zuoying", equipment: "kuang-hua-6", base: "zuoying", count: est(8, 12, NAVY, "Game estimate: 30 in all, in flotillas at several ports") },
    { id: "hailung", name: "Hai Lung-class submarines", names: ["Hai Lung (793)", "Hai Hu (794)"], equipment: "hai-lung", base: "zuoying", count: n(2, W("Hai_Lung-class_submarine"), { date: D, estimate: true, note: "Its only submarines fit for war. The first one it built itself, Hai Kun, is still being tested" }) },
    { id: "p3c", name: "P-3C Orion sea patrol, Pingtung", equipment: "p-3c", base: "pingtung", count: est(8, 12, W("Lockheed_P-3_Orion"), "12 delivered between 2013 and 2017; how many are ready is not published") },
    { id: "formosat", name: "Formosat-8 camera satellite", equipment: "formosat-8", base: "hengshan", count: n(1, W("Formosat-8"), { date: D }) },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: est(400, 600, PATRIOT, "Game estimate: about 380 PAC-3 and 200 older GEM missiles were bought; 102 of the new MSE type are arriving") },
    { equipment: "sky-bow-3", count: est(400, 700, "https://armyrecognition.com/news/army-news/2023/taiwan-to-build-12-new-domestic-tien-kung-iii-sky-bow-iii-missile-sites-by-2026", "Game estimate: 400 or more; up to 96 a year can be built") },
    { equipment: "hsiung-feng-2e", count: est(200, 350, W("Hsiung_Feng_IIE"), "Game estimate: about 300 are thought to exist") },
    { equipment: "atacms", count: est(60, 90, ARMY_LIST, "Game estimate: 84 ordered in all, 64 of them due by early 2025; more approved") },
    { equipment: "gmlrs", count: r(300, 860, ROCKETS, { estimate: true, date: "2026-12-30", note: "864 ordered; how many have come is not published" }) },
    { equipment: "hsiung-feng-3", count: est(180, 320, HF_PLAN, "Game estimate: more than 1,000 Hsiung Feng II and III were planned by the end of 2026, most of them of the older type") },
    { equipment: "hsiung-feng-2-ship", count: est(500, 800, HF_PLAN, "Game estimate: more than 1,000 Hsiung Feng II and III were planned by the end of 2026, most of them of the older type") },
    { equipment: "wan-chien", count: est(150, 300, W("Wan_Chien"), "Game estimate: more than 150 built") },
    { equipment: "harpoon", count: est(100, 250, ARMY_LIST, "Game estimate: for the F-16s; the launchers on trucks that are arriving are not in the game") },
    { equipment: "agm-88", count: est(100, 150, AIR_LIST, "Game estimate: 150 ordered") },
    { equipment: "gbu-31", count: est(300, 900, AIR_LIST, "Game estimate: the number is not published") },
    { equipment: "sm-2", count: est(250, 450, NAVY, "Game estimate: loads for the Kee Lung and Cheng Kung classes, and some in store") },
  ],
  supply: [
    { equipment: "sky-bow-3", perDay: n(0.26, PATRIOT, { date: D, estimate: true, note: "Up to 96 a year can be built" }) },
    { equipment: "hsiung-feng-2-ship", perDay: n(0.36, HF_PLAN, { date: D, estimate: true, note: "131 a year (Mar 2026)" }) },
    { equipment: "hsiung-feng-3", perDay: n(0.19, HF_PLAN, { date: D, estimate: true, note: "70 a year (Mar 2026)" }) },
  ],
  strengths: [
    "Nine Patriot batteries and a dozen or more of its own Sky Bow III, on an island only 380 km long.",
    "About a thousand anti-ship missiles on trucks, frigates and fast boats: any ship in the strait is within reach.",
    "Hsiung Feng IIE cruise missiles and ATACMS reach ports, airfields and missile bases on the other side.",
    "Aircraft can hide in the mountain at Hualien, and the large Leshan radar sees missiles far inside China.",
  ],
  weaknesses: [
    "Everything it has lies within reach of hundreds of missiles, and warning is a few minutes.",
    "Its stock of interceptors is small next to the number of missiles that face it.",
    "An island: what it loses can only be replaced by sea or air.",
    "New F-16s come late: 2 of 66 had arrived by autumn 2026.",
  ],
  doctrine: [
    "Protects first: the command centre, the air bases and the ports.",
    "Saves interceptors for what matters most, and moves its missile trucks all the time.",
    "Strikes back at the missile bases, airfields and ports that attack it. It never aims at cities.",
    "Sinks ships in the strait with missiles from trucks, boats and aircraft.",
  ],
  playbook: {
    posture: "answer", submarines: { answerH: 1, gapH: 12, most: 2 }, joins: true, scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 2, saveBelow: 0.7,
    waves: { answerH: 2, gapH: 10, share: 0.3, targets: 2, dronesFirstMin: 0, reserve: 0.25 },
    air: { gapH: 6, baseGapH: 10, groups: 2, maxRisk: 0.35, supportRisk: 0.35, joint: false },
    boats: { answerH: 3, gapH: 12, flotillas: 2 },
    wants: { missile: 2, naval: 3, "air-defence": 1.5, air: 1.5, ships: 2.5, command: 0.5, army: 1.5 },
    guards: ["command", "air", "naval"],
  },
  politics: { stays: true, support: 100, why: "It fights for its own survival." },
  network: {
    joins: "US-led coalition network", aircraftLink: true,
    how: "Its F-16s, radar planes and Patriots use Link 16, the same data link as the US. That it would share its live picture with the US in a war is our assumption: there is no alliance.",
    source: NETWORK, estimate: true,
    post: { base: "TWN:hengshan", what: "The Hengshan command centre in Taipei leads all of Taiwan's forces in a war. A new network that joins army, navy and air force is being built and is due in 2027.", ifCut: "alone", source: NETWORK, estimate: true },
  },
  sinceThen: [
    "Chinese aircraft and ships are around the island every day: 17 flights and 6 warships in the day to 23 Dec 2026.",
    "Taiwan built its first coastal missile command in 2026, which puts all anti-ship missiles on trucks under one roof.",
    "In the exercise Han Kuang 42 in August 2026 Patriots and Sky Bow stood ready in the parks of Taipei.",
    "The US war with Iran used up many Patriot missiles, and Taiwan's orders wait.",
  ],
  sources: [
    { title: "Equipment of Taiwan's air force (Wikipedia)", url: AIR_LIST, date: D },
    { title: "Republic of China Air Force: wings and bases (Wikipedia)", url: ROCAF, date: D },
    { title: "Equipment of Taiwan's army (Wikipedia)", url: ARMY_LIST, date: D },
    { title: "Aerocorner, 2026: ships of Taiwan's navy", url: NAVY, date: D },
    { title: "USNI News, 2 Sep 2026: Patriot and Sky Bow batteries in Taipei", url: PATRIOT, date: D },
    { title: "Taipei Times, 11 Mar 2026: how many Hsiung Feng missiles are built", url: HF_PLAN, date: D },
    { title: "Taiwan Security Monitor, 2026: the new coastal missile command", url: COAST, date: D },
    { title: "Taiwan News, 29 Jun 2026: a new command network", url: NETWORK, date: D },
    { title: "GlobalSecurity: Sky Bow sites", url: SITES, date: D },
    { title: "Taiwan's Ministry of National Defense, 23 Dec 2026: aircraft and ships around Taiwan", url: "https://air.mnd.gov.tw/EN/News/News_Detail.aspx?CID=214&ID=59488", date: D },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/TW/", date: D },
  ],
  airlift: false,
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};
