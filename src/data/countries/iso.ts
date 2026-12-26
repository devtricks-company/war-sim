/**
 * ISO 3166 alpha-3 to the numeric ids the map uses, for countries in and around the theatre.
 * Base hosts are written in alpha-3 in the country files; the map and the war setup use numeric.
 */
export const ISO3_TO_NUMERIC: Readonly<Record<string, string>> = {
  AFG: "004", ARE: "784", AUS: "036", BHR: "048", BLR: "112", CHN: "156", CUB: "192", CYP: "196", DEU: "276", DJI: "262", DNK: "208", EGY: "818", ERI: "232", ESP: "724", EST: "233", FIN: "246", FRA: "250",
  GBR: "826", IND: "356", IOT: "086", IRN: "364", IRQ: "368", ISR: "376", ITA: "380", JOR: "400", JPN: "392", KOR: "410", KWT: "414", LBN: "422", LTU: "440", LVA: "428", NLD: "528", NOR: "578",
  OMN: "512", PAK: "586", PHL: "608", POL: "616", PRI: "630", PSE: "275", QAT: "634", RUS: "643", SAU: "682", SDN: "729", SWE: "752", SYR: "760", TUR: "792", TWN: "158", UKR: "804",
  USA: "840", VEN: "862", YEM: "887",
};
