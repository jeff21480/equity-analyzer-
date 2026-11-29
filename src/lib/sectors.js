// Sector classification. A built-in table covers common tickers; the user can
// override / fill in any ticker manually (stored in localStorage).

export const SECTORS = {
  tech: { cz: "Technologie", en: "Technology" },
  communication: { cz: "Komunikace a média", en: "Communication" },
  consumerDisc: { cz: "Spotřební zboží (cyklické)", en: "Consumer discretionary" },
  consumerStaples: { cz: "Základní spotřeba", en: "Consumer staples" },
  health: { cz: "Zdravotnictví", en: "Health care" },
  financials: { cz: "Finance", en: "Financials" },
  industrials: { cz: "Průmysl", en: "Industrials" },
  energy: { cz: "Energie", en: "Energy" },
  materials: { cz: "Materiály a suroviny", en: "Materials" },
  utilities: { cz: "Utility", en: "Utilities" },
  realEstate: { cz: "Nemovitosti", en: "Real estate" },
  crypto: { cz: "Krypto a těžba", en: "Crypto & mining" },
  etf: { cz: "ETF / fondy", en: "ETFs / funds" },
  cash: { cz: "Hotovost", en: "Cash" },
  unknown: { cz: "Nezařazeno", en: "Unclassified" },
};

// Keyed by the base ticker (without exchange suffix).
const MAP = {
  // Technology
  AAPL: "tech", MSFT: "tech", NVDA: "tech", AVGO: "tech", "1YD": "tech", AMD: "tech", INTC: "tech",
  TSM: "tech", ASML: "tech", ORCL: "tech", CRM: "tech", ADBE: "tech", NOW: "tech", CSCO: "tech",
  ANET: "tech", QCOM: "tech", TXN: "tech", MU: "tech", HY9H: "tech", PLTR: "tech", SNOW: "tech",
  SHOP: "tech", IBM: "tech", AMAT: "tech", LRCX: "tech", KLAC: "tech", ARM: "tech", SMCI: "tech",
  DELL: "tech", W9C: "tech", CSU: "tech", SAP: "tech", CRWD: "tech", PANW: "tech", NET: "tech",
  DDOG: "tech", ZS: "tech", MDB: "tech", SNPS: "tech", CDNS: "tech", ADSK: "tech", INTU: "tech",
  // Communication
  GOOGL: "communication", GOOG: "communication", META: "communication", NFLX: "communication",
  DIS: "communication", T: "communication", VZ: "communication", TMUS: "communication",
  SPOT: "communication", RDDT: "communication", PINS: "communication", SNAP: "communication",
  // Consumer discretionary
  AMZN: "consumerDisc", TSLA: "consumerDisc", HD: "consumerDisc", MCD: "consumerDisc", NKE: "consumerDisc",
  SBUX: "consumerDisc", MELI: "consumerDisc", CVNA: "consumerDisc", HTZ: "consumerDisc", HTZ1: "consumerDisc",
  BKNG: "consumerDisc", ABNB: "consumerDisc", UBER: "consumerDisc", LULU: "consumerDisc", RACE: "consumerDisc",
  GM: "consumerDisc", F: "consumerDisc", BABA: "consumerDisc", PDD: "consumerDisc", CMG: "consumerDisc",
  // Consumer staples
  KO: "consumerStaples", PEP: "consumerStaples", PG: "consumerStaples", WMT: "consumerStaples",
  COST: "consumerStaples", PM: "consumerStaples", MO: "consumerStaples", MDLZ: "consumerStaples",
  CL: "consumerStaples", KHC: "consumerStaples",
  // Health care
  JNJ: "health", UNH: "health", LLY: "health", PFE: "health", MRK: "health", ABBV: "health",
  NVO: "health", TMO: "health", ABT: "health", AMGN: "health", ISRG: "health", HIMS: "health",
  // Financials
  JPM: "financials", BAC: "financials", WFC: "financials", GS: "financials", MS: "financials",
  V: "financials", MA: "financials", PYPL: "financials", SOFI: "financials", HOOD: "financials",
  NU: "financials", KSPI: "financials", AGNC: "financials", "BRK.B": "financials", BRKB: "financials",
  AXP: "financials", BLK: "financials", SCHW: "financials", C: "financials", COIN: "financials",
  O: "realEstate",
  // Industrials
  RRU: "industrials", RR: "industrials", BA: "industrials", CAT: "industrials", GE: "industrials",
  HON: "industrials", LMT: "industrials", RTX: "industrials", UPS: "industrials", DE: "industrials",
  RHM: "industrials", AIR: "industrials",
  // Energy
  XOM: "energy", CVX: "energy", SHEL: "energy", BP: "energy", OXY: "energy", OKLO: "energy", CEG: "utilities",
  // Materials
  AMR: "materials", LIN: "materials", FCX: "materials", NEM: "materials", RIO: "materials", BHP: "materials",
  // Utilities
  NEE: "utilities", DUK: "utilities", SO: "utilities", CEZ: "utilities",
  // Crypto & miners
  MSTR: "crypto", BMNR: "crypto", IREN: "crypto", MARA: "crypto", RIOT: "crypto", CLSK: "crypto",
  // ETFs
  ARKK: "etf", SPY: "etf", VOO: "etf", QQQ: "etf", VWCE: "etf", CSPX: "etf", IWDA: "etf", VUSA: "etf",
  EUNL: "etf", SXR8: "etf", VTI: "etf", SCHD: "etf",
};

export function baseTicker(ticker) {
  return String(ticker || "").toUpperCase().replace(/\.(US|DE|NL|UK|FR|PL|CZ|IT|ES|CH|L|PA|AS|XETRA)$/i, "");
}

// fund names: "Vanguard FTSE All-World (Acc)", "iShares Core S&P 500 UCITS ETF"…
const FUND_RE = /\b(etf|etc|etn|ucits|index fund|vanguard|ishares|spdr|xtrackers|amundi|invesco|lyxor|wisdomtree|vaneck|global x|ftse|msci|s&p 500|stoxx|nasdaq[- ]100)\b/i;

export function sectorOf(ticker, overrides = {}, category = "", name = "") {
  const t = String(ticker || "").toUpperCase();
  if (overrides[t]) return overrides[t];
  const b = baseTicker(t);
  if (overrides[b]) return overrides[b];
  if (MAP[b]) return MAP[b];
  if (["ETF", "ETC", "FUND"].includes(String(category).toUpperCase())) return "etf";
  if (FUND_RE.test(String(name))) return "etf";
  if (["VWRL", "VWRA", "VWRP", "VUAA", "VUAG", "VHVE", "VEVE", "VFEM", "VAGF", "SWDA", "CSNDX", "EQQQ", "XDWD", "SPPW", "IUSQ", "EXSA", "MEUD"].includes(b)) return "etf";
  return "unknown";
}

export function sectorLabel(key, lang) {
  const s = SECTORS[key] || SECTORS.unknown;
  return s[lang] || s.cz;
}
