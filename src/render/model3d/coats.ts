import type { Scheme } from "./paint";

/** Colours: of a type where it has its own, otherwise of the country that uses it. From photos, so close to the real paint but not exact. */
const s = (main: number, o: Omit<Scheme, "main"> = {}): Scheme => ({ main, ...o });
const GREY = s(0x8b949a, { belly: 0xa3abaf });
/** Iran's and Israel's desert patches, and other well-known coats. */
const PERSIA = s(0xbca57e, { second: [0x7c6548, 0.42], third: [0x66704f, 0.3], belly: 0xaeb9bd, patch: 3.4, soft: 0.05 });
const NEGEV = s(0xb7a47e, { second: [0x8d7452, 0.4], third: [0x7c8660, 0.34], belly: 0xa9bac3, patch: 3.6, soft: 0.05 });
const DIGITAL = s(0x9daab0, { second: [0x6d7f8b, 0.5], third: [0x4a5d6c, 0.32], belly: 0xb2c0c7, patch: 1.7, soft: 0, pixel: 0.16 });

const AIR: Record<string, Scheme> = {
  f35: s(0x6d757b, { rough: 0.6, metal: 0.22 }), f22: s(0x727b82, { second: [0x5c656c, 0.42], patch: 4.5, soft: 0.5, rough: 0.42, metal: 0.45 }), b2: s(0x474d53, { rough: 0.62 }), b1: s(0x5a5f63), b52: s(0x565b5d), f15e: s(0x5c6166), u2: s(0x1d1f21, { rough: 0.7 }), rq4: s(0x9ba3a7, { belly: 0xb9bfc1 }), f14: PERSIA,
  c17: s(0x8d969b), c5: s(0x8d969b), c130: s(0x858d91), kc135: s(0x8b9499), kc46: s(0x949da2), e3: s(0xa6adb0), rc135: s(0xd3d6d6, { belly: 0xb2b8ba }), e2: s(0xaab1b4), p8: s(0x949c9f), a330: s(0xb4babc), e7: s(0xa6adb0), p3: s(0x9aa1a4), globaleye: s(0xadb4b7), g550: s(0xb7bdbf), erj145: s(0xa7afb3), saab2000: s(0xb0b7ba), saab340: s(0xa7aeb1),
  su57: s(0x98a2a8, { second: [0x59636b, 0.46], belly: 0x8fa2ae, patch: 5, soft: 0 }), su34: s(0x5f7f90, { second: [0x3c5767, 0.42], belly: 0x93b6c8, patch: 5, soft: 0.2 }), flanker: s(0x5a6970, { second: [0x46545c, 0.4], belly: 0x8aa3b0, patch: 5, soft: 0.3 }), mig31: s(0x7d8689, { belly: 0x8b9497 }), su24: s(0x7a868b, { belly: 0xc9cdcb }), su25: s(0x6c7049, { second: [0x7f6b4a, 0.42], third: [0x4b5539, 0.28], belly: 0x8eadbd, patch: 3, soft: 0.05 }), mig29: s(0x8c969a, { second: [0x6e7d80, 0.42], belly: 0xa5b0b4, patch: 3.6, soft: 0.2 }),
  tu22m: s(0x858f95, { belly: 0xd8dbd9 }), tu160: s(0xdadddc, { rough: 0.45 }), tu95: s(0xa3a9ab, { metal: 0.4, rough: 0.42 }), il76: s(0xa2aaad, { belly: 0xb6bcbd }), il78: s(0xa2aaad, { belly: 0xb6bcbd }), a50: s(0xa8b0b3, { belly: 0xb6bcbd }), il18: s(0xaeb4b6), an26: s(0x8f999d), an12: s(0x8c9698),
  j20: s(0x575f65, { second: [0x474f55, 0.4], patch: 4.5, soft: 0, rough: 0.48, metal: 0.3 }), j10: s(0x77828a, { belly: 0x97a1a6 }), h6: s(0x6f787c), y20: s(0x7b858a), y20tanker: s(0x7b858a), kj500: s(0xb2b9bb), y9jz: s(0xaab1b4), kq200: s(0x9ba3a6), jh7: s(0x7d888f, { belly: 0xa7afb2 }), jf17: s(0x8d979b, { second: [0x6e797f, 0.4], belly: 0xa3abaf, patch: 3.2, soft: 0.2 }), f7: s(0x9aa2a5),
  mirage3: s(0x8b969b, { second: [0x67747b, 0.42], belly: 0xa9b1b4, patch: 3.2 }), jaguar: s(0x66735f, { second: [0x505a5e, 0.42], belly: 0x9aa4a8, patch: 3.2 }), rafale: s(0x7b8489), typhoon: s(0x8b9499), gripen: s(0x858e92), tornado: s(0x848d91), mirage2000: s(0x8395a1, { belly: 0xa3b0b7 }), tejas: s(0x7f8b92), fck1: s(0x89939a), p1: s(0x9fadb6),
  shahed136: s(0x2b2e30, { rough: 0.85 }), shahed238: s(0x26292b, { rough: 0.8 }), geran5: s(0xb9bdba), fp1: s(0xc9ccc8), liutyi: s(0x9ea6a4), orlan: s(0xaab1b2), harop: s(0xb4bab8), samad: s(0xc7bfa8), shahed129: s(0xc2bfae), mohajer: s(0xc4c0ae), yiha: s(0xb9bfbd), skystriker: s(0xa8afac), raybird: s(0xc5c9c6),
};
/** A type in the colours of one country. */
const AIR_OF: Record<string, Scheme> = {
  "f-15e:ISR": NEGEV, "f-15c:ISR": s(0x8f989d), "f-16:ISR": NEGEV, "f-4e:IRN": PERSIA, "su-24mk:IRN": PERSIA, "su-24mk:UKR": DIGITAL, "su-27:UKR": DIGITAL, "mig-29:UKR": DIGITAL, "su-25:UKR": DIGITAL, "su-25:IRN": PERSIA, "f-2a:JPN": s(0x41597a, { second: [0x5d7c9a, 0.44], belly: 0x8e9ca6, patch: 4, soft: 0.05 }), "f-15j:JPN": s(0x969fa3), "su-30mki:IND": s(0x848f96, { belly: 0x9aa4a9 }), "c-130:IRN": PERSIA, "shahed-136:IRN": s(0xc3baa1), "shahed-136:YEM": s(0xc3baa1), "shahed-238:IRN": s(0x2c2f31), "su-30mk2:VEN": s(0x7e8b92, { second: [0x5f7078, 0.4], belly: 0x9fb0b8, patch: 4 }), "u-2s:USA": AIR["u2"]!, "e-2d:USA": s(0xa3aaad), "kc-46a:JPN": s(0xb0b6b8), "il-76:IRN": s(0xc3c7c7),
};
const SAND = s(0xb5a27f, { rough: 0.86 }), GREEN = s(0x545d42, { rough: 0.86 }), NATO = s(0x4b5a3d, { second: [0x5c4835, 0.38], third: [0x24272a, 0.28], patch: 2.4, soft: 0.05, rough: 0.86 });
const LAND: Record<string, Scheme> = {
  USA: SAND, ISR: s(0x8f8c72, { rough: 0.86 }), SAU: SAND, ARE: SAND, KWT: SAND, QAT: SAND, BHR: SAND, OMN: SAND, JOR: SAND, IRN: s(0xb5a076, { second: [0x7b6547, 0.4], third: [0x5f6a48, 0.28], patch: 2.2, soft: 0.08, rough: 0.86 }), YEM: s(0xb39d73, { second: [0x7f6a4a, 0.38], patch: 2.2, rough: 0.86 }), IRQ: SAND, LBN: s(0x68704e, { second: [0x8a7a55, 0.36], patch: 2, rough: 0.86 }),
  RUS: GREEN, BLR: s(0x5a6643, { second: [0x3a4530, 0.36], patch: 2.4, rough: 0.86 }), UKR: s(0x6b7552, { second: [0x949874, 0.42], third: [0x3f4a35, 0.32], patch: 1.1, soft: 0, rough: 0.86 }), PRK: s(0x65714f, { rough: 0.86 }), CUB: s(0x58633e, { rough: 0.86 }), VEN: s(0x5d6845, { rough: 0.86 }),
  CHN: s(0x6b7650, { second: [0x929468, 0.42], third: [0x3f4b35, 0.32], patch: 1.4, soft: 0, rough: 0.86 }), TWN: s(0x4c5839, { second: [0x7b6647, 0.4], third: [0x26292a, 0.26], patch: 2, soft: 0.05, rough: 0.86 }), JPN: s(0x566044, { second: [0x6e5a41, 0.42], patch: 2.2, soft: 0.1, rough: 0.86 }), IND: s(0x9f8c62, { second: [0x5f6846, 0.42], patch: 2.4, soft: 0.1, rough: 0.86 }), PAK: s(0xa39367, { second: [0x676b48, 0.4], patch: 2.4, soft: 0.1, rough: 0.86 }), KOR: s(0x4f5b3e, { second: [0x6b5841, 0.36], third: [0x2a2d2c, 0.26], patch: 2, rough: 0.86 }),
  SWE: s(0x55644a, { second: [0x2e3a32, 0.4], third: [0x8b946e, 0.26], patch: 2, soft: 0, rough: 0.86 }), GBR: s(0x555e43, { rough: 0.86 }),
};
const SEA: Record<string, Scheme> = {
  USA: s(0x8a9499), RUS: s(0x79848a), CHN: s(0x9ea8ac), JPN: s(0x747e83), IND: s(0x8c979c), PAK: s(0x929da2), IRN: s(0x8c9da6), ISR: s(0x7b868b), TWN: s(0x87929a), SWE: s(0x7c8688, { second: [0x5d696d, 0.42], third: [0x949d9b, 0.24], patch: 9, soft: 0 }), DEU: s(0x868f93), DNK: s(0x7d868a), POL: s(0x858f95), AUS: s(0x8d979a), CUB: s(0x8a9599), VEN: s(0x8f999d),
};
const SHIP_OWN: Record<string, Scheme> = { hamina: s(0x66735f, { second: [0x3d4a40, 0.42], third: [0x8b9482, 0.24], patch: 6, soft: 0 }), peykaap: s(0x86a2b0, { second: [0x587684, 0.4], patch: 3, soft: 0.05 }), seraj: s(0x8aa6b3, { second: [0x5b7886, 0.42], patch: 1.8, soft: 0.05 }), "type-022": s(0x8d9fa9, { second: [0x5c7280, 0.44], third: [0xc2ccd0, 0.28], patch: 5, soft: 0 }), "lewis-puller": s(0x868f93) };
const SUB: Record<string, Scheme> = { ghadir: s(0x47706c, { rough: 0.7 }) };

export const airCoat = (id: string, frame: string, country: string): Scheme => AIR_OF[`${id}:${country}`] ?? (/^flanker/.test(frame) ? AIR["flanker"]! : AIR[/^f35/.test(frame) ? "f35" : /^f18|^f16|^fa50|^f15$/.test(frame) ? "" : frame] ?? GREY);
export const landCoat = (country: string): Scheme => LAND[country] ?? NATO;
export const shipCoat = (id: string, country: string): Scheme => SHIP_OWN[id] ?? SEA[country] ?? s(0x868f94);
export const subCoat = (id: string): Scheme => SUB[id] ?? s(0x25292c, { rough: 0.72, metal: 0.05 });
/** Sand or grass under a vehicle: where that army is at home. */
const DESERT = new Set(["USA", "ISR", "SAU", "ARE", "KWT", "QAT", "BHR", "OMN", "JOR", "IRN", "YEM", "IRQ", "PAK", "IND"]);
export const onSand = (country: string): boolean => DESERT.has(country);
