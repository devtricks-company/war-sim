import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/**
 * China on 20 Dec 2026, for the war around the Taiwan Strait (roadmap step 12). This war is made up: there
 * is no fighting there today. The file holds the forces of the Eastern Theater, which faces Taiwan and Japan,
 * and those of the Southern and Central Theaters that would join it. China publishes almost nothing about
 * where its forces are, so most numbers per base are our estimates, split from published totals, and marked.
 */
const D = "2026-12-25";
/** How many launchers and missiles China has, from the Pentagon's report of Dec 2025. */
const PENTAGON = "https://www.newsweek.com/chinas-growing-missile-forces-11271250";
/** Launchers in a brigade, May 2026. */
const BRIGADE = "https://www.business-standard.com/blueprint-defence-magazine/opinion/china-s-expanding-rocket-force-126050600569_1.html";
/** Which brigade is where, and with what. */
const ORBAT = "https://nonproliferation.org/wp-content/uploads/2023/07/peoples_liberation_army_rocket_force_order_of_battle_2023.pdf";
const PLARF = W("People's_Liberation_Army_Rocket_Force");
const ROCKETS = "https://www.taipeitimes.com/News/taiwan/archives/2026/09/06/2003863771";
const FUJIAN_BASES = "https://globaltaiwan.org/2026/01/fujians-strategic-role-in-a-taiwan-contingency/";
const PLAAF = W("List_of_active_People's_Liberation_Army_Air_Force_aircraft");
const AIRFIELDS = "https://www.heritage.org/tidalwave/appendices/appendix-e-plaaf-top-tier-bases-taiwan-contingency";
const NAVY = "https://aerocorner.com/blog/chinese-navy/";
const TYPE055 = "https://news.usni.org/2026/03/11/chinese-navys-new-type-055-destroyers-join-taiwan-focused-command";
const LIAONING = "https://www.stripes.com/theaters/asia_pacific/2026-12-22/liaoning-china-carrier-miyako-taiwan-23830300.html";
const CARRIER_BASES = "https://newsweek.com/satellites-capture-all-chinese-aircraft-carriers-naval-bases-11313861";
const EAST_FLEET = W("East_Sea_Fleet");
const SPACE = "https://www.csis.org/analysis/no-place-hide-look-chinas-geosynchronous-surveillance-capabilities";
const WARNING = "https://ordersandobservations.substack.com/p/chinas-nuclear-early-warning-architecture";
const HERE = "The brigade is based here (Middlebury Institute order of battle, 2023); the position is that of the city, so approximate";
const LAUNCH = "27 to 36 launchers in a short-range brigade, 24 to 36 in a medium or intermediate one (May 2026)";
const MEDIUM = "Game estimate: this brigade's share of about 300 medium-range launchers (Pentagon, Dec 2025)";
const AIR = "Game estimate: a fighter brigade has about 24 to 36 aircraft; which type is here comes from satellite pictures, how many are ready is not published";
const FORWARD = "Game estimate: aircraft of other bases take turns at this airfield close to the strait";
const SHIPS = "Game estimate: this port's part of the ships in service (35 Type 052D, 46 Type 054A, 8 Type 071, 4 Type 075), not counting those in repair";
const STOCK = "Game estimate: this type's part of the totals the Pentagon published in Dec 2025 (900 short-range, 1,300 medium-range, 550 intermediate-range and 300 ground-launched cruise missiles), less those that stay with forces elsewhere";
const SUBS = W("People's_Liberation_Army_Navy_Submarine_Force");
const IN_ALL = "Game estimate of those ready to sail. In all: 21 Yuan, 13 Song, 10 Kilo and about 8 Shang";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

export const CHN: CountryForces = {
  id: "CHN",
  mapId: "156",
  name: "China",
  forces: "People's Liberation Army: Eastern Theater Command, and the parts of the Southern and Central Theaters and of the Rocket Force that would join it",
  asOf: TODAY,
  summary:
    "A very large missile force, most of it within reach of Taiwan: some 250 short-range, " +
    "300 medium-range and 300 intermediate-range launchers. Hundreds of modern fighters fly from bases a few minutes " +
    "from the strait, and its navy has more ships than any other. It has not fought a major war since 1979, and its ports and airfields lie within reach of missiles too.",
  bases: [
    // Air bases, from the coast of the strait inland.
    { id: "longtian", name: "Longtian Air Base (Fuqing)", lat: 25.5728, lon: 119.46, kind: "air", source: OA("CN-0158"), note: "The air base closest to Taiwan, about 170 km from Taipei. Enlarged since 2020." },
    { id: "huian", name: "Huian Air Base (Quanzhou)", lat: 25.0261, lon: 118.807, kind: "air", source: FUJIAN_BASES },
    { id: "shuimen", name: "Shuimen Air Base (Xiapu)", lat: 26.9416, lon: 120.0774, kind: "air", source: FUJIAN_BASES },
    { id: "shantou", name: "Shantou Air Base (Waisha)", lat: 23.4269, lon: 116.762, kind: "air", source: OA("CN-0036") },
    { id: "wuyishan", name: "Wuyishan Air Base", lat: 27.7019, lon: 118.001, kind: "air", source: OA("ZSWY") },
    { id: "quzhou", name: "Quzhou Air Base", lat: 28.9661, lon: 118.8988, kind: "air", source: OA("ZSJU") },
    { id: "nanchang", name: "Nanchang Xiangtang Air Base", lat: 28.4212, lon: 115.9234, kind: "air", source: AIRFIELDS },
    { id: "wuhu", name: "Wuhu Air Base", lat: 31.3906, lon: 118.409, kind: "air", source: OA("ZSWU") },
    { id: "changxing", name: "Changxing Air Base", lat: 30.9686, lon: 119.731, kind: "air", source: AIRFIELDS },
    { id: "jiaxing", name: "Jiaxing Air Base", lat: 30.6981, lon: 120.6631, kind: "air", source: AIRFIELDS },
    { id: "rugao", name: "Rugao Air Base", lat: 32.2583, lon: 120.5011, kind: "air", source: OA("ZSRG") },
    { id: "jianqiao", name: "Hangzhou Jianqiao Air Base", lat: 30.3353, lon: 120.241, kind: "air", source: AIRFIELDS },
    { id: "foshan", name: "Foshan Shadi Air Base", lat: 23.0825, lon: 113.0708, kind: "air", source: OA("ZGFS") },
    { id: "huizhou", name: "Huizhou Pingtan Air Base", lat: 23.05, lon: 114.6, kind: "air", source: OA("ZGHZ") },
    { id: "suixi", name: "Suixi Air Base (Zhanjiang)", lat: 21.3958, lon: 110.2, kind: "air", source: W("Southern_Theater_Command_Air_Force") },
    { id: "leiyang", name: "Leiyang Air Base (bombers)", lat: 26.5872, lon: 112.892, kind: "air", source: W("Southern_Theater_Command_Air_Force") },
    { id: "anqing", name: "Anqing Air Base (bombers)", lat: 30.5822, lon: 117.05, kind: "air", source: OA("ZSAQ") },
    { id: "lushan", name: "Lushan Air Base (radar planes)", lat: 29.4769, lon: 115.8011, kind: "air", source: OA("ZSJJ") },
    { id: "wuxi", name: "Wuxi Shuofang Air Base", lat: 31.497, lon: 120.4304, kind: "air", source: OA("ZSWX") },
    { id: "daishan", name: "Daishan Air Base (drones)", lat: 30.2876, lon: 122.1444, kind: "air", source: W("Harbin_BZK-005") },
    { id: "dongyang", name: "Dongyang drone base", lat: 29.1226, lon: 120.2429, kind: "air", source: W("Tengden_TB-001") },
    { id: "lingshui", name: "Lingshui Air Base (Hainan)", lat: 18.4944, lon: 109.988, kind: "air", source: W("People's_Liberation_Army_Navy_Air_Force") },
    // The Rocket Force: Base 61 in the east, Base 62 in the south, and brigades of others in reach.
    { id: "chizhou", name: "611 Brigade, Chizhou (DF-26)", lat: 30.665, lon: 117.492, kind: "missile", source: NE, note: HERE },
    { id: "shangrao", name: "613 Brigade, Shangrao (DF-15B)", lat: 28.455, lon: 117.943, kind: "missile", source: NE, note: HERE },
    { id: "yongan", name: "614 Brigade, Yong'an (DF-17)", lat: 25.942, lon: 117.365, kind: "missile", source: NE, note: HERE },
    { id: "meizhou", name: "615 Brigade, Meizhou (DF-11A)", lat: 24.289, lon: 116.122, kind: "missile", source: NE, note: HERE },
    { id: "ganzhou", name: "616 Brigade, Ganzhou (DF-17)", lat: 25.831, lon: 114.933, kind: "missile", source: NE, note: HERE },
    { id: "jinhua", name: "617 Brigade, Jinhua (DF-16)", lat: 29.079, lon: 119.647, kind: "missile", source: NE, note: HERE },
    { id: "liuzhou", name: "623 Brigade, Liuzhou (cruise missiles)", lat: 24.328, lon: 109.428, kind: "missile", source: NE, note: HERE },
    { id: "danzhou", name: "624 Brigade, Danzhou (DF-21D)", lat: 19.521, lon: 109.581, kind: "missile", source: NE, note: HERE },
    { id: "qingyuan", name: "626 Brigade, Qingyuan (DF-26)", lat: 23.682, lon: 113.056, kind: "missile", source: NE, note: HERE },
    { id: "puning", name: "627 Brigade, Puning (DF-17)", lat: 23.298, lon: 116.166, kind: "missile", source: NE, note: HERE },
    { id: "yichun", name: "635 Brigade, Yichun (cruise missiles)", lat: 27.816, lon: 114.417, kind: "missile", source: NE, note: HERE },
    { id: "shaoguan", name: "636 Brigade, Shaoguan (DF-16)", lat: 24.811, lon: 113.597, kind: "missile", source: NE, note: HERE },
    // Rocket artillery of the army on the coast, and coastal missiles.
    { id: "pingtan", name: "Rocket artillery, Pingtan Island", lat: 25.547, lon: 119.777, kind: "army", source: ROCKETS, note: "The part of China closest to Taiwan. Position approximate." },
    { id: "shishi", name: "Rocket artillery, Shishi (Quanzhou)", lat: 24.717, lon: 118.7, kind: "army", source: ROCKETS, note: "Position approximate." },
    // Ports: where the navy lies, and where a landing fleet would gather.
    { id: "zhoushan", name: "Zhoushan naval base", lat: 30.0106, lon: 122.0656, kind: "naval", source: "https://www.globalmilitary.net/naval_bases/zhoushan-naval-base/" },
    { id: "xiangshan", name: "Xiangshan naval base (Ningbo)", lat: 29.475, lon: 121.866, kind: "naval", source: EAST_FLEET, note: "Position of the town; the harbour is close by." },
    { id: "sanduao", name: "Sandu'ao naval base (Ningde)", lat: 26.62, lon: 119.72, kind: "naval", source: EAST_FLEET, note: "Deep bay north of Fuzhou. Position approximate." },
    { id: "xiamen", name: "Xiamen naval base", lat: 24.502, lon: 118.085, kind: "naval", source: FUJIAN_BASES },
    { id: "zhanjiang", name: "Zhanjiang naval base", lat: 21.27, lon: 110.358, kind: "naval", source: W("South_Sea_Fleet") },
    { id: "yulin", name: "Yulin naval base (Hainan)", lat: 18.225, lon: 109.529, kind: "naval", source: W("Yulin_Naval_Base") },
    { id: "qingdao", name: "Qingdao naval base", lat: 36.111, lon: 120.576, kind: "naval", source: W("North_Sea_Fleet"), note: "Home of the Liaoning. The other ships of the Northern Theater are not in this war." },
    // Submarines at sea (step 14).
    { id: "ssk-bashi", name: "Submarine south of Taiwan", lat: 21.0, lon: 120.9, kind: "naval", atSea: true, source: SUBS, note: "Game position: where submarines are is secret." },
    { id: "ssn-philsea", name: "Nuclear submarine in the Philippine Sea", lat: 22.9, lon: 125.3, kind: "naval", atSea: true, source: SUBS, note: "Game position: where submarines are is secret." },
    // Air defence and command.
    { id: "fuzhou-ad", name: "Air defence sites, Fuzhou", lat: 25.98, lon: 119.3, kind: "air-defence", source: NE, note: "Game position near the city." },
    { id: "xiamen-ad", name: "Air defence sites, Xiamen and Zhangzhou", lat: 24.5615, lon: 117.6564, kind: "air-defence", source: OA("CN-0183"), note: "Position of the Zhangzhou airfield." },
    { id: "shantou-ad", name: "Air defence sites, Shantou", lat: 23.35, lon: 116.65, kind: "air-defence", source: NE, note: "Game position near the city." },
    { id: "ningbo-ad", name: "Air defence sites, Ningbo and Zhoushan", lat: 29.87, lon: 121.55, kind: "air-defence", source: NE, note: "Game position near the city." },
    { id: "sheyang", name: "Large warning radar, Sheyang", lat: 33.787, lon: 120.258, kind: "air-defence", source: WARNING, note: "Position approximate." },
    { id: "nanjing", name: "Eastern Theater joint command centre, Nanjing", lat: 32.061, lon: 118.779, kind: "command", source: W("PLA_Eastern_Theater_Joint_Operations_Command_Center"), note: "In Nanjing; where exactly is not published. Position of the city." },
  ],
  units: [
    // Fighters and strike aircraft.
    { id: "j16-longtian", name: "J-16 rotation, Longtian", equipment: "j-16", base: "longtian", count: est(8, 16, AIRFIELDS, FORWARD) },
    { id: "j10-huian", name: "J-10C rotation, Huian", equipment: "j-10c", base: "huian", count: est(8, 16, AIRFIELDS, FORWARD) },
    { id: "j11-shuimen", name: "J-11B rotation, Shuimen", equipment: "j-11b", base: "shuimen", count: est(8, 16, AIRFIELDS, FORWARD) },
    { id: "j10-shantou", name: "J-10C brigade, Shantou", equipment: "j-10c", base: "shantou", count: est(24, 32, PLAAF, AIR) },
    { id: "j20-wuyishan", name: "J-20A brigade, Wuyishan (41st)", equipment: "j-20a", base: "wuyishan", count: est(16, 28, PLAAF, `${AIR}. The brigade is changing from the J-11 to the J-20`) },
    { id: "su30-quzhou", name: "Su-30MKK brigade, Quzhou", equipment: "su-30mkk", base: "quzhou", count: est(20, 28, W("Sukhoi_Su-30MKK"), AIR) },
    { id: "j16-nanchang", name: "J-16 brigades, Nanchang", equipment: "j-16", base: "nanchang", count: est(36, 60, AIRFIELDS, `${AIR}. About 70 have been seen here at once`) },
    { id: "j20-wuhu", name: "J-20A brigade, Wuhu (9th)", equipment: "j-20a", base: "wuhu", count: est(28, 40, W("Chengdu_J-20"), AIR) },
    { id: "j20-changxing", name: "J-20A brigade, Changxing", equipment: "j-20a", base: "changxing", count: est(24, 32, AIRFIELDS, AIR) },
    { id: "j16-jiaxing", name: "J-16 brigade, Jiaxing", equipment: "j-16", base: "jiaxing", count: est(20, 28, AIRFIELDS, AIR) },
    { id: "j16-rugao", name: "J-16 brigade, Rugao", equipment: "j-16", base: "rugao", count: est(20, 28, AIRFIELDS, AIR) },
    { id: "jh7-jianqiao", name: "JH-7A brigade, Hangzhou", equipment: "jh-7a", base: "jianqiao", count: est(20, 28, W("Xi'an_JH-7"), AIR) },
    { id: "j20-foshan", name: "J-20A brigade, Foshan", equipment: "j-20a", base: "foshan", count: est(20, 32, PLAAF, AIR) },
    { id: "j16-huizhou", name: "J-16 brigade, Huizhou", equipment: "j-16", base: "huizhou", count: est(20, 28, PLAAF, AIR) },
    { id: "j16d-huizhou", name: "J-16D jamming aircraft, Huizhou", equipment: "j-16d", base: "huizhou", count: est(6, 10, W("Shenyang_J-16"), "Game estimate: about 20 are in service") },
    { id: "su35-suixi", name: "Su-35 brigade, Suixi", equipment: "su-35s", base: "suixi", count: n(24, W("Sukhoi_Su-35"), { date: D, note: "24 bought from Russia, all with the brigade at Suixi" }) },
    // Bombers.
    { id: "h6-anqing", name: "H-6K regiment, Anqing", equipment: "h-6k", base: "anqing", count: est(16, 24, W("Xi'an_H-6"), "Game estimate: about 110 H-6K are in service, in several regiments") },
    { id: "h6-leiyang", name: "H-6K regiment, Leiyang", equipment: "h-6k", base: "leiyang", count: est(16, 24, W("Xi'an_H-6"), "Game estimate: about 110 H-6K are in service, in several regiments") },
    // Support aircraft and drones.
    { id: "kj500-lushan", name: "KJ-500 radar planes, Lushan", equipment: "kj-500", base: "lushan", count: est(6, 10, W("Shaanxi_KJ-500"), "Game estimate: about 40 with the air force and 20 with the navy") },
    { id: "kj500-lingshui", name: "Navy KJ-500 radar planes, Lingshui", equipment: "kj-500", base: "lingshui", count: est(3, 6, W("Shaanxi_KJ-500"), "Game estimate: about 20 with the navy") },
    { id: "y9-lingshui", name: "Y-9JZ listening aircraft, Lingshui", equipment: "y-9jz", base: "lingshui", count: est(2, 4, W("Shaanxi_Y-9"), "Game estimate: seen here on satellite pictures; the number is not published") },
    { id: "yy20", name: "YY-20A tankers", equipment: "yy-20a", base: "wuxi", count: est(10, 20, W("Xi'an_Y-20"), "Game estimate: about 40 are in service. Their home is further inland; that they would fly from Wuxi is a game choice") },
    { id: "y20", name: "Y-20A cargo planes", equipment: "y-20a", base: "wuxi", count: est(15, 25, W("Xi'an_Y-20"), "Game estimate: about 55 are in service. Their home is further inland; that they would fly from Wuxi is a game choice") },
    { id: "wz7", name: "WZ-7 high-flying drones", equipment: "wz-7", base: "lingshui", count: est(3, 6, W("Guizhou_WZ-7_Soaring_Dragon"), "Game estimate: 24 or more are in service") },
    { id: "bzk005", name: "BZK-005 drones, Daishan", equipment: "bzk-005", base: "daishan", count: est(6, 14, W("Harbin_BZK-005"), "Game estimate: seen here on satellite pictures; the number is not published") },
    { id: "tb001", name: "TB-001 armed drones, Dongyang", equipment: "tb-001", base: "dongyang", count: est(6, 14, W("Tengden_TB-001"), "Game estimate: Japan often reports them near Yonaguni, last on 3 and 4 Dec 2026; the number is not published") },
    // The Rocket Force.
    { id: "b611", name: "611 Brigade (DF-26)", equipment: "df-26", base: "chizhou", count: est(24, 36, BRIGADE, LAUNCH) },
    { id: "b613", name: "613 Brigade (DF-15B)", equipment: "df-15b", base: "shangrao", count: est(27, 36, BRIGADE, LAUNCH) },
    { id: "b614", name: "614 Brigade (DF-17)", equipment: "df-17", base: "yongan", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "b615", name: "615 Brigade (DF-11A)", equipment: "df-11a", base: "meizhou", count: est(27, 36, BRIGADE, LAUNCH) },
    { id: "b616", name: "616 Brigade (DF-17)", equipment: "df-17", base: "ganzhou", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "b617", name: "617 Brigade (DF-16)", equipment: "df-16", base: "jinhua", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "b623", name: "623 Brigade (CJ-10 cruise missiles)", equipment: "cj-10", base: "liuzhou", count: est(18, 30, ORBAT, "Game estimate: this brigade's share of about 150 launchers for ground-launched cruise missiles (Pentagon, Dec 2025)") },
    { id: "b624", name: "624 Brigade (DF-21D)", equipment: "df-21d", base: "danzhou", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "b626", name: "626 Brigade (DF-26)", equipment: "df-26", base: "qingyuan", count: est(24, 36, BRIGADE, LAUNCH) },
    { id: "b627", name: "627 Brigade (DF-17)", equipment: "df-17", base: "puning", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "b635", name: "635 Brigade (CJ-10 cruise missiles)", equipment: "cj-10", base: "yichun", count: est(18, 30, ORBAT, "Game estimate: this brigade's share of about 150 launchers for ground-launched cruise missiles (Pentagon, Dec 2025)") },
    { id: "b636", name: "636 Brigade (DF-16)", equipment: "df-16", base: "shaoguan", count: est(18, 30, ORBAT, MEDIUM) },
    { id: "phl-pingtan", name: "PHL-16 rocket launchers, Pingtan and Changle", equipment: "phl-16", base: "pingtan", count: n(24, ROCKETS, { date: D, estimate: true, note: "Two battalions of 12, one at Changle on the shore across from the island (Sep 2026)" }) },
    { id: "phl-shishi", name: "PHL-16 rocket launchers, Shishi", equipment: "phl-16", base: "shishi", count: n(12, ROCKETS, { date: D, estimate: true, note: "A battalion of 12 (Sep 2026)" }) },
    { id: "yj12-xiamen", name: "YJ-12B coastal missiles, Fujian", equipment: "yj-12b", base: "xiamen", count: est(6, 12, W("YJ-12"), "Game estimate: launchers; the number is not published") },
    { id: "yj12-zhoushan", name: "YJ-12B coastal missiles, Zhejiang", equipment: "yj-12b", base: "zhoushan", count: est(6, 12, W("YJ-12"), "Game estimate: launchers; the number is not published") },
    // Air defence. China has 216 launchers of the S-300PMU family, 32 of the S-400, 292 or more of the HQ-9 and 130 or more of the HQ-22.
    { id: "s400-fuzhou", name: "S-400 batteries, Fuzhou", equipment: "s-400", base: "fuzhou-ad", count: est(1, 3, W("S-400_missile_system"), "Game estimate: 32 launchers in service, 4 batteries; which are here is not certain") },
    { id: "hq9-fuzhou", name: "HQ-9B batteries, Fuzhou", equipment: "hq-9b", base: "fuzhou-ad", count: est(1, 3, W("HQ-9"), "Game estimate: at least 292 HQ-9 launchers in service, about 36 batteries for the whole country") },
    { id: "hq9-xiamen", name: "HQ-9B batteries, Xiamen", equipment: "hq-9b", base: "xiamen-ad", count: est(1, 3, W("HQ-9"), "Game estimate: at least 292 HQ-9 launchers in service, about 36 batteries for the whole country") },
    { id: "hq9-ningbo", name: "HQ-9B batteries, Ningbo", equipment: "hq-9b", base: "ningbo-ad", count: est(2, 4, W("HQ-9"), "Game estimate: at least 292 HQ-9 launchers in service, about 36 batteries for the whole country") },
    { id: "hq9-yulin", name: "HQ-9B battery, Hainan", equipment: "hq-9b", base: "yulin", count: est(1, 2, W("HQ-9"), "Game estimate: at least 292 HQ-9 launchers in service, about 36 batteries for the whole country") },
    { id: "hq22-shantou", name: "HQ-22 batteries, Shantou", equipment: "hq-22", base: "shantou-ad", count: est(1, 3, W("HQ-22"), "Game estimate: at least 130 HQ-22 launchers in service") },
    { id: "hq22-nanchang", name: "HQ-22 batteries, Jiangxi", equipment: "hq-22", base: "nanchang", count: est(1, 3, W("HQ-22"), "Game estimate: at least 130 HQ-22 launchers in service") },
    { id: "hq16-pingtan", name: "HQ-16 batteries with the coastal artillery", equipment: "hq-16", base: "pingtan", count: est(1, 3, W("HQ-16"), "Game estimate: the army's own air defence") },
    { id: "hq16-shangrao", name: "HQ-16 battery with the missile brigades", equipment: "hq-16", base: "shangrao", count: est(1, 2, W("HQ-16"), "Game estimate: the army's own air defence") },
    { id: "hq17-longtian", name: "HQ-17 vehicles, Longtian", equipment: "hq-17", base: "longtian", count: est(2, 6, W("HQ-17"), "Game estimate: short-range air defence of the airfield") },
    { id: "lpar", name: "Large warning radar", equipment: "china-lpar", base: "sheyang", count: n(1, WARNING, { date: D, note: "One of about seven in the country" }) },
    // Ships. Each is its own unit.
    { id: "cv-fujian", name: "Fujian", names: ["Fujian (18)"], equipment: "fujian", base: "yulin", count: n(1, CARRIER_BASES, { date: D }) },
    { id: "cv-shandong", name: "Shandong", names: ["Shandong (17)"], equipment: "shandong", base: "yulin", count: n(1, CARRIER_BASES, { date: D }) },
    { id: "cv-liaoning", name: "Liaoning", names: ["Liaoning (16)"], equipment: "shandong", base: "qingdao", count: n(1, LIAONING, { date: D, note: "Back in Qingdao on 21 Dec 2026 after more than two months at sea. Counted as the same type as the Shandong, which was built from its design" }) },
    { id: "j15-yulin", name: "J-15 fighters of the carriers (ashore, Hainan)", equipment: "j-15", base: "lingshui", count: est(24, 40, W("Shenyang_J-15"), "Game estimate: about 60 J-15 and 50 or more J-15T are in service") },
    { id: "t055-zhoushan", name: "Type 055 destroyers, Zhoushan", names: ["Dongguan (109)", "Anqing (110)"], equipment: "type-055", base: "zhoushan", count: n(2, TYPE055, { date: D, note: "Joined the Eastern Theater in 2026" }) },
    { id: "t052-zhoushan", name: "Type 052D destroyers, Zhoushan", equipment: "type-052d", base: "zhoushan", count: est(5, 9, NAVY, SHIPS) },
    { id: "t054-zhoushan", name: "Type 054A frigates, Zhoushan", equipment: "type-054a", base: "zhoushan", count: est(6, 10, NAVY, SHIPS) },
    { id: "t075-xiangshan", name: "Type 075 assault ships, Xiangshan", equipment: "type-075", base: "xiangshan", count: est(1, 3, NAVY, SHIPS) },
    { id: "t071-xiangshan", name: "Type 071 transport docks, Xiangshan", equipment: "type-071", base: "xiangshan", count: est(2, 4, NAVY, SHIPS) },
    { id: "t022-sanduao", name: "Missile boat flotilla, Sandu'ao", equipment: "type-022", base: "sanduao", count: est(10, 18, W("Type_22_missile_boat"), "Game estimate: about 60 are left in service, several squadrons of them with the Eastern Theater") },
    { id: "t022-xiamen", name: "Missile boat flotilla, Xiamen", equipment: "type-022", base: "xiamen", count: est(6, 12, W("Type_22_missile_boat"), "Game estimate: about 60 are left in service, several squadrons of them with the Eastern Theater") },
    { id: "t055-yulin", name: "Type 055 destroyers, Hainan", equipment: "type-055", base: "yulin", count: est(2, 4, NAVY, "Game estimate: 10 or 11 in service, about four of them in the south") },
    { id: "t052-yulin", name: "Type 052D destroyers, Hainan", equipment: "type-052d", base: "yulin", count: est(2, 4, NAVY, SHIPS) },
    { id: "t052-zhanjiang", name: "Type 052D destroyers, Zhanjiang", equipment: "type-052d", base: "zhanjiang", count: est(2, 5, NAVY, SHIPS) },
    { id: "t054-zhanjiang", name: "Type 054A frigates, Zhanjiang", equipment: "type-054a", base: "zhanjiang", count: est(3, 6, NAVY, SHIPS) },
    { id: "t071-zhanjiang", name: "Type 071 transport docks, Zhanjiang", equipment: "type-071", base: "zhanjiang", count: est(2, 4, NAVY, SHIPS) },
    // Submarines.
    { id: "ssk-bashi", name: "Yuan-class submarine at sea", equipment: "yuan", base: "ssk-bashi", count: n(1, SUBS, { date: D, estimate: true, note: IN_ALL }) },
    { id: "ssn-philsea", name: "Shang-class submarine at sea", equipment: "type-093", base: "ssn-philsea", count: n(1, SUBS, { date: D, estimate: true, note: IN_ALL }) },
    { id: "yuan-xiangshan", name: "Yuan-class submarines, Ningbo", equipment: "yuan", base: "xiangshan", count: est(3, 5, SUBS, `${IN_ALL}. Their port is on Daxie Island, 50 km away`) },
    { id: "kilo-xiangshan", name: "Kilo-class submarines, Ningbo", equipment: "kilo", base: "xiangshan", count: est(1, 3, SUBS, `${IN_ALL}. Their port is on Daxie Island, 50 km away`) },
    { id: "yuan-yulin", name: "Yuan-class submarines, Hainan", equipment: "yuan", base: "yulin", count: est(1, 3, SUBS, IN_ALL) },
    { id: "song-yulin", name: "Song-class submarines, Hainan", equipment: "song", base: "yulin", count: est(1, 3, SUBS, IN_ALL) },
    { id: "shang-yulin", name: "Shang-class nuclear submarines, Hainan", equipment: "type-093", base: "yulin", count: est(1, 3, SUBS, IN_ALL) },
    // Sea patrol.
    { id: "kq200-lingshui", name: "KQ-200 sea patrol, Lingshui", equipment: "kq-200", base: "lingshui", count: est(4, 8, W("Shaanxi_KQ-200"), "Game estimate: more than 20 in all by 2023, in four regiments") },
    { id: "kq200-ningbo", name: "KQ-200 sea patrol, Ningbo", equipment: "kq-200", base: "jiaxing", count: est(3, 6, W("Shaanxi_KQ-200"), "Game estimate: more than 20 in all by 2023. At home at Zhuangqiao near Ningbo, 120 km away; put here to keep the map simple") },
    // Space.
    { id: "yaogan-o", name: "Yaogan camera satellites", equipment: "yaogan-optical", base: "nanjing", count: est(8, 16, SPACE, "Game estimate: 144 Yaogan satellites launched since 2006 and some 300 others that watch the ground; how many sharp cameras work today is not published") },
    { id: "yaogan-r", name: "Yaogan radar satellites", equipment: "yaogan-radar", base: "nanjing", count: est(5, 10, SPACE, "Game estimate: 144 Yaogan satellites launched since 2006; how many carry radar and work today is not published") },
    { id: "huoyan", name: "Huoyan missile-warning satellites", equipment: "huoyan", base: "nanjing", count: n(5, WARNING, { date: D }) },
  ],
  stocks: [
    { equipment: "df-11a", count: est(300, 450, PENTAGON, STOCK) },
    { equipment: "df-15b", count: est(300, 450, PENTAGON, STOCK) },
    { equipment: "df-16", count: est(150, 300, PENTAGON, STOCK) },
    { equipment: "df-17", count: est(200, 400, PENTAGON, STOCK) },
    { equipment: "df-21d", count: est(80, 200, PENTAGON, STOCK) },
    { equipment: "df-26", count: est(150, 300, PENTAGON, `${STOCK}. Part of the DF-26 force carries nuclear warheads and is left out`) },
    { equipment: "cj-10", count: est(150, 280, PENTAGON, STOCK) },
    { equipment: "phl-16", count: est(400, 1200, W("PHL-16"), "Game estimate: large rockets for 36 launchers; the number is not published") },
    { equipment: "yj-12b", count: est(60, 160, W("YJ-12"), "Game estimate: a few loads for each launcher") },
    { equipment: "yj-83", count: est(300, 800, W("YJ-83"), "Game estimate: loads for the missile boats and frigates") },
    { equipment: "yj-18", count: est(200, 500, W("YJ-18"), "Game estimate: loads for the destroyers") },
    { equipment: "yj-83k", count: est(200, 600, W("YJ-83"), "Game estimate") },
    { equipment: "yj-12", count: est(150, 400, W("YJ-12"), "Game estimate") },
    { equipment: "cj-20", count: est(200, 500, W("CJ-10_(missile)"), "Game estimate: a few loads for the H-6K bombers in this war") },
    { equipment: "kd-88", count: est(300, 900, W("KD-88"), "Game estimate") },
    { equipment: "yj-91", count: est(300, 900, W("YJ-91"), "Game estimate") },
    { equipment: "ls-6", count: est(2000, 8000, W("LS_PGB"), "Game estimate: cheap and made in large numbers") },
    { equipment: "hq-9b", count: est(250, 600, W("HQ-9"), "Game estimate: interceptors with the batteries in this war") },
    { equipment: "s-400", count: est(60, 130, W("S-400_missile_system"), "Game estimate: interceptors with the batteries in this war") },
    { equipment: "hq-22", count: est(100, 300, W("HQ-22"), "Game estimate: interceptors with the batteries in this war") },
    { equipment: "hq-16", count: est(150, 400, W("HQ-16"), "Game estimate: interceptors with the batteries in this war") },
    { equipment: "hq-17", count: est(80, 200, W("HQ-17"), "Game estimate: interceptors with the batteries in this war") },
    { equipment: "hhq-9", count: est(600, 1500, W("HQ-9"), "Game estimate: loads for the destroyers, and some in store") },
    { equipment: "hhq-16", count: est(500, 1200, W("HQ-16"), "Game estimate: loads for the frigates, and some in store") },
  ],
  /** China does not publish what it builds. Between 2020 and 2025 the Pentagon's count of missiles grew by a few hundred a year. */
  supply: [
    { equipment: "df-11a", perDay: est(0.1, 0.5, PENTAGON, "Game estimate: China builds a few hundred ballistic missiles a year in all; the split by type is not published") },
    { equipment: "df-15b", perDay: est(0.1, 0.5, PENTAGON, "Game estimate: China builds a few hundred ballistic missiles a year in all; the split by type is not published") },
    { equipment: "df-17", perDay: est(0.1, 0.5, PENTAGON, "Game estimate: China builds a few hundred ballistic missiles a year in all; the split by type is not published") },
    { equipment: "cj-10", perDay: est(0.1, 0.5, PENTAGON, "Game estimate: the rate is not published") },
    { equipment: "phl-16", perDay: est(1, 5, W("PHL-16"), "Game estimate: the rate is not published") },
    { equipment: "hq-9b", perDay: est(0.5, 1.5, W("HQ-9"), "Game estimate: the rate is not published") },
  ],
  strengths: [
    "Some 850 launchers for short, medium and intermediate-range ballistic missiles, and about 2,750 missiles for them (Pentagon, Dec 2025). Most can reach Taiwan, many Okinawa, and the DF-26 reaches Guam.",
    "Close to home: its fighters reach Taiwan in minutes, those of the US need tankers.",
    "Hundreds of J-20 and J-16 fighters, and KJ-500 radar planes to lead them.",
    "The largest navy in the world by number of ships, with three aircraft carriers.",
    "Ballistic missiles that can hit ships: the DF-21D and the DF-26.",
    "Hundreds of satellites that watch the ground and the sea.",
  ],
  weaknesses: [
    "A landing needs ports full of ships, and those lie within reach of missiles from Taiwan, from aircraft and from ships.",
    "It has not fought a major war since 1979: how well its forces work together is not known.",
    "Fewer tankers than the US: its fighters cannot stay far from the coast for long.",
    "Its big ships have to pass narrow straits between islands that Japan, Taiwan and the Philippines hold.",
    "It fights without allies here.",
  ],
  doctrine: [
    "Protects first: the missile brigades, the ports where a landing fleet gathers, and the air bases on the coast.",
    "Strikes first and hard: missiles at runways, air defence and command posts, then aircraft.",
    "Keeps outside forces away: long-range missiles at the bases in Okinawa and at ships at sea.",
    "Moves its launchers after they fire, and keeps part of its missiles back.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 0, gapH: 6, most: 8 }, scouts: 4, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 4, saveBelow: 0.6,
    waves: { answerH: 1, gapH: 8, share: 0.15, targets: 3, dronesFirstMin: 0, reserve: 0.3 },
    air: { gapH: 10, baseGapH: 14, groups: 1, maxRisk: 0.3, supportRisk: 0.35, joint: false },
    boats: { answerH: 2, gapH: 12, flotillas: 3 },
    wants: { air: 3, "air-defence": 2.5, naval: 2, ships: 2.5, command: 1, missile: 1.5, army: 0.5 },
    against: { TWN: 1.4, USA: 1.2, JPN: 0.8, PHL: 0.5, AUS: 0.4 }, guards: ["missile", "naval", "command"],
  },
  politics: { stays: true, support: 100, why: "It started this war, and it fights alone." },
  network: {
    joins: "China's theater command network", aircraftLink: true,
    how: "KJ-500 radar planes, warships, satellites and air defence report to one joint command centre for the theater. How well this works under fire is not known: it has never been tested in a war.",
    source: W("Shaanxi_KJ-500"), estimate: true,
    post: { base: "CHN:nanjing", what: "The joint operations command centre of the Eastern Theater in Nanjing leads all forces that face Taiwan. That everything would fall apart without it is a game rule: a real one has reserves nobody publishes.", ifCut: "alone", source: W("PLA_Eastern_Theater_Joint_Operations_Command_Center"), estimate: true },
  },
  sinceThen: [
    "Chinese aircraft and ships are around Taiwan every day: 17 flights and 6 warships in the day to 23 Dec 2026.",
    "In Dec 2025 China practised a blockade of Taiwan in a large exercise, \"Justice Mission 2025\", with rockets fired from Pingtan.",
    "The carrier Liaoning came home to Qingdao on 21 Dec 2026 after more than two months in the Pacific.",
    "Two new Type 055 destroyers joined the Eastern Theater in 2026, and new battalions of PHL-16 rocket launchers stand on the coast.",
  ],
  sources: [
    { title: "Newsweek on the Pentagon's report of Dec 2025: China's launchers and missiles", url: PENTAGON, date: D },
    { title: "Business Standard, May 2026: brigades and launchers of the Rocket Force", url: BRIGADE, date: D },
    { title: "Middlebury Institute, 2023: which missile brigade is where", url: ORBAT, date: D },
    { title: "People's Liberation Army Rocket Force (Wikipedia)", url: PLARF, date: D },
    { title: "Taipei Times, 6 Sep 2026: rocket launchers on the coast of Fujian", url: ROCKETS, date: D },
    { title: "Global Taiwan Institute, Jan 2026: Fujian's bases", url: FUJIAN_BASES, date: D },
    { title: "Aircraft of the Chinese air force (Wikipedia)", url: PLAAF, date: D },
    { title: "Heritage Foundation, 2026: air bases in a war over Taiwan", url: AIRFIELDS, date: D },
    { title: "Aerocorner, 2026: ships of the Chinese navy", url: NAVY, date: D },
    { title: "USNI News, 11 Mar 2026: new destroyers for the Eastern Theater", url: TYPE055, date: D },
    { title: "Stars and Stripes, 22 Dec 2026: the Liaoning goes home", url: LIAONING, date: D },
    { title: "Newsweek, Jan 2026: the three carriers in their ports on satellite pictures", url: CARRIER_BASES, date: D },
    { title: "Taiwan's Ministry of National Defense, 23 Dec 2026: aircraft and ships around Taiwan", url: "https://air.mnd.gov.tw/EN/News/News_Detail.aspx?CID=214&ID=59488", date: D },
    { title: "Exercise Justice Mission 2025 (Wikipedia)", url: W("Justice_Mission_2025"), date: D },
    { title: "CSIS: China's surveillance satellites", url: SPACE, date: D },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/CN/", date: D },
  ],
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};
