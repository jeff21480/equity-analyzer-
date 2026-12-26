import { sk } from "./tr.js";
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
  commodities: { cz: "Zlato a komodity", en: "Gold & commodities" },
  etf: { cz: "ETF / fondy", en: "ETFs / funds" },
  bonds: { cz: "Dluhopisy", en: "Bonds" },
  cash: { cz: "Hotovost", en: "Cash" },
  unknown: { cz: "Nezařazeno", en: "Unclassified" },
};

// Keyed by the base ticker (without exchange suffix).
const MAP = {
  // Technology
  SFL: "industrials", ZIM: "industrials", FRO: "energy", MAIN: "financials", "13M": "financials",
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
  // ---- extended list (common holdings at European retail brokers) ----
  PBR: "energy", "PBR.A": "energy", PETR4: "energy", EC: "energy", E: "energy", REP: "energy", OMV: "energy", MOL: "energy",
  SNDK: "tech", WOLF: "tech", COHR: "tech", LITE: "tech", CRDO: "tech", ALAB: "tech", PSTG: "tech", NTAP: "tech",
  NBIS: "tech", APP: "tech", TEAM: "tech", WDAY: "tech", HUBS: "tech", TTD: "tech", U: "tech", PATH: "tech", AI: "tech",
  SOUN: "tech", IONQ: "tech", RGTI: "tech", QBTS: "tech", ASTS: "communication", RKLB: "industrials", CRWV: "tech",
  STX: "tech", WDC: "tech", HPQ: "tech", HPE: "tech", ON: "tech", NXPI: "tech", MRVL: "tech", MCHP: "tech", ADI: "tech",
  IFX: "tech", STM: "tech", NOKIA: "tech", ERIC: "tech", SONY: "tech", INFY: "tech", ACN: "tech", FTNT: "tech", OKTA: "tech",
  SQ: "financials", XYZ: "financials", AFRM: "financials", UPST: "financials", ALLY: "financials", ING: "financials",
  HSBC: "financials", UBS: "financials", DBK: "financials", BNP: "financials", SAN: "financials", ALV: "financials",
  CS: "financials", MUV2: "financials", KOMB: "financials", MONET: "financials", VIG: "financials", ICE: "financials",
  CME: "financials", SPGI: "financials", MCO: "financials", PGR: "financials", CB: "financials", MET: "financials",
  MRNA: "health", BNTX: "health", NOVOB: "health", NOVO: "health", AZN: "health", GSK: "health", SNY: "health",
  ROG: "health", NOVN: "health", BAYN: "health", VRTX: "health", REGN: "health", GILD: "health", BMY: "health",
  CVS: "health", MDT: "health", DHR: "health", SYK: "health", BSX: "health", ELV: "health", CI: "health", HCA: "health",
  ZTS: "health", DXCM: "health", TDOC: "health", OSCR: "health", RXRX: "health", CRSP: "health", BIIB: "health",
  VOW3: "consumerDisc", VOW: "consumerDisc", BMW: "consumerDisc", MBG: "consumerDisc", P911: "consumerDisc",
  POAHY: "consumerDisc", PAH3: "consumerDisc", STLA: "consumerDisc", RIVN: "consumerDisc", LCID: "consumerDisc",
  NIO: "consumerDisc", XPEV: "consumerDisc", LI: "consumerDisc", BYD: "consumerDisc", BYDDY: "consumerDisc",
  ADS: "consumerDisc", PUM: "consumerDisc", MC: "consumerDisc", RMS: "consumerDisc", KER: "consumerDisc",
  DASH: "consumerDisc", ETSY: "consumerDisc", EBAY: "consumerDisc", JD: "consumerDisc", SE: "consumerDisc",
  CPNG: "consumerDisc", DUOL: "consumerDisc", CHWY: "consumerDisc", ROST: "consumerDisc", TJX: "consumerDisc",
  LOW: "consumerDisc", TGT: "consumerStaples", ONON: "consumerDisc", DECK: "consumerDisc", CROX: "consumerDisc",
  NESN: "consumerStaples", ULVR: "consumerStaples", UL: "consumerStaples", BN: "consumerStaples", DGE: "consumerStaples",
  BUD: "consumerStaples", ABI: "consumerStaples", KDP: "consumerStaples", MNST: "consumerStaples", CELH: "consumerStaples",
  KMB: "consumerStaples", GIS: "consumerStaples", HSY: "consumerStaples", STZ: "consumerStaples", BTI: "consumerStaples",
  ENGI: "utilities", EOAN: "utilities", RWE: "utilities", IBE: "utilities", ENEL: "utilities", D: "utilities", AEP: "utilities",
  VST: "utilities", NRG: "utilities", TLN: "utilities", SMR: "energy", NNE: "energy", CCJ: "energy", UEC: "energy",
  LEU: "energy", URA: "etf", TTE: "energy", ENI: "energy", EQNR: "energy", COP: "energy", SLB: "energy", HAL: "energy",
  FSLR: "energy", ENPH: "energy", PLUG: "energy", NEL: "energy", VWS: "industrials", ORSTED: "utilities",
  SIE: "industrials", ENR: "industrials", MTX: "industrials", HAG: "industrials", HENS: "industrials", R3NK: "industrials",
  LDO: "industrials", SAF: "industrials", NOC: "industrials", GD: "industrials", ETN: "industrials",
  MMM: "industrials", UNP: "industrials", FDX: "industrials", DAL: "industrials", UAL: "industrials", AAL: "industrials",
  LHA: "industrials", RYA: "industrials", RYAAY: "industrials", CSG: "industrials", JOBY: "industrials", ACHR: "industrials",
  PWR: "industrials", GEV: "industrials", VRT: "industrials", AXON: "industrials", DHL: "industrials",
  GOLD: "materials", AEM: "materials", KGC: "materials", VALE: "materials", AA: "materials", MP: "materials", ALB: "materials",
  BAS: "materials", SQM: "materials", GLEN: "materials", NUE: "materials", X: "materials", CLF: "materials",
  AMT: "realEstate", PLD: "realEstate", EQIX: "realEstate", SPG: "realEstate", VNA: "realEstate", CTP: "realEstate",
  HUT: "crypto", CIFR: "crypto", WULF: "crypto", BITF: "crypto", CORZ: "crypto", HIVE: "crypto", GLXY: "crypto",
  BTC: "crypto", ETH: "crypto", SOL: "crypto", XRP: "crypto", IBIT: "etf", FBTC: "etf", BITO: "etf",
  VWRL: "etf", VWRA: "etf", VUAA: "etf", SWDA: "etf", EQQQ: "etf", EQEU: "etf", SXRV: "etf", XDWD: "etf", SPPW: "etf",
  IUSQ: "etf", EXSA: "etf", MEUD: "etf", CNDX: "etf", CSNDX: "etf", QDVE: "etf", IS3N: "etf", VFEM: "etf", VHYL: "etf",
  SMH: "etf", SOXX: "etf", XLK: "etf", XLF: "etf", XLE: "etf", XLV: "etf", GLD: "etf", SLV: "etf", IWM: "etf", DIA: "etf",
  TQQQ: "etf", SQQQ: "etf", JEPI: "etf", JEPQ: "etf", VYM: "etf", VGT: "etf", ARKG: "etf", ARKW: "etf", TLT: "etf", "4GLD": "etf",
};

// sector keywords in the company / fund name (used when the ticker is not in the list above)
const NAME_RULES = [
  [/\b(bitcoin|crypto|blockchain|digital mining|ethereum)\b/i, "crypto"],
  [/\b(semiconductor|software|technolog|computing|cloud|cyber|micro systems|electronics|networks?|data|quantum|ai\b|robotics|disk|memory|storage|chips?)/i, "tech"],
  [/\b(bank|bancorp|financial|capital|insurance|assurance|holdings? corp|payments?|credit|invest|asset management|exchange)\b/i, "financials"],
  [/\b(pharma|therapeutics|biotech|bio|medical|health|healthcare|genomics|diagnostics|oncology|clinic|surgical|labs?)\b/i, "health"],
  [/\b(oil|gas|petro\w*|energy|uranium|nuclear|solar|drilling|refin\w*)/i, "energy"],
  [/\b(gold|silver|mining|minerals?|metals?|steel|lithium|copper|chemicals?|materials|resources)\b/i, "materials"],
  [/\b(utilit|electric|power|water)\b/i, "utilities"],
  [/\b(reit|realty|real estate|properties|property)\b/i, "realEstate"],
  [/\b(aerospace|defen[cs]e|airlines?|rail|logistics|industr|machinery|engineering|construction|motors? (?!vehicles)|aviation)\b/i, "industrials"],
  [/\b(media|entertainment|telecom|communications?|music|games?|gaming|streaming|social)\b/i, "communication"],
  [/\b(foods?|beverages?|drinks?|tobacco|brewer|grocery|household|consumer staples|nestl)\b/i, "consumerStaples"],
  [/\b(retail|stores?|apparel|fashion|automotive|auto|cars?|vehicles?|hotels?|resorts?|restaurants?|travel|e-?commerce|luxury|leisure)\b/i, "consumerDisc"],
];

export function baseTicker(ticker) {
  return String(ticker || "").toUpperCase().replace(/\.(US|DE|NL|UK|FR|PL|CZ|IT|ES|CH|L|PA|AS|XETRA|DK|SE|NO|FI|BE|AT|PT|IE|HK|CA|JP|MI|SW|ST|CO|HE|OL)$/i, "");
}

// fund names: "Vanguard FTSE All-World (Acc)", "iShares Core S&P 500 UCITS ETF"…
const FUND_RE = /\b(etf|etc|etn|ucits|index fund|vanguard|ishares|spdr|xtrackers|amundi|invesco|lyxor|wisdomtree|vaneck|global x|ftse|msci|s&p 500|stoxx|nasdaq[- ]?100|eqqq|ark innovation|proshares|direxion)\b/i;

// Finnhub "finnhubIndustry" (e.g. "Semiconductors", "Banking", "Marine") → our sector key
const INDUSTRY_RULES = [
  [/crypto|blockchain|digital asset/i, "crypto"],
  [/reit|real estate/i, "realEstate"],
  [/bank|financ|insurance|capital market|asset management|brokerage|investment/i, "financials"],
  [/semiconductor|software|technology|electronic|hardware|computer|it services|communications equipment/i, "tech"],
  [/media|telecom|communication|entertainment|interactive|publishing|advertising/i, "communication"],
  [/pharma|biotech|health|medical|life science|drug/i, "health"],
  [/utilit/i, "utilities"],
  [/oil|gas|energy|coal|petroleum|refin/i, "energy"],
  [/metal|mining|chemical|material|paper|forest|packaging|steel|gold|silver|aluminum/i, "materials"],
  [/food|beverage|tobacco|household|personal product|grocer|agricultural product/i, "consumerStaples"],
  [/retail|automobile|auto |hotel|restaurant|leisure|textile|apparel|luxury|homebuild|consumer|e-commerce|distributor|education|casino|gaming/i, "consumerDisc"],
  [/aerospace|defense|machinery|industrial|airline|logistic|transport|marine|shipping|road|rail|building|construction|electrical equipment|professional service|commercial service|trading compan|conglomerate/i, "industrials"],
];
export function industryToSector(industry) {
  for (const [re, sec] of INDUSTRY_RULES) if (re.test(String(industry || ""))) return sec;
  return null;
}

export function sectorOf(ticker, overrides = {}, category = "", name = "") {
  const t = String(ticker || "").toUpperCase();
  if (overrides[t]) return overrides[t];
  const b = baseTicker(t);
  if (overrides[b]) return overrides[b];
  const cat = String(category).toUpperCase();
  // XTB CFD categories: CRT = crypto, CMD = commodities
  if (["COMMODITY", "COMMODITIES", "CMD"].includes(cat) || /^X(AU|AG|PT|PD)\//.test(t)) return "commodities";
  if (["CRYPTO", "CRT", "CRYPTOCURRENCY"].includes(cat)) return "crypto";
  if (cat === "BOND") return "bonds";
  if (MAP[b]) return MAP[b];
  const plain = !["STC", "STOCK", "ETF", "FUND"].includes(cat); // a real share / fund named like a metal stays what it is
  if (plain && /^(GOLD|SILVER|PLATINUM|PALLADIUM|OIL|OIL\.WTI|BRENT|NATGAS|COPPER|WHEAT|CORN|SOYBEAN|COFFEE|COCOA|SUGAR|COTTON)$/.test(b)) return "commodities";
  if (plain && (/^(BITCOIN|ETHEREUM|RIPPLE|LITECOIN|DOGECOIN|CARDANO|SOLANA|POLKADOT|CHAINLINK|STELLAR|TRON|AVALANCHE|BITCOINCASH)$/.test(b) || /^(BTC|ETH|SOL|XRP|ADA|DOGE|DOT|LTC|BNB|AVAX|LINK|TRX|XLM|SHIB|POL|ATOM|UNI|BCH)[-/]?(USDT?|USD|EUR)$/.test(t))) return "crypto";
  if (cat === "ETC" && /gold|silver|platin|palladi|commodit|zlat|stříbr|oil|ropa/i.test(String(name))) return "commodities";
  if (["ETF", "ETC", "FUND"].includes(String(category).toUpperCase())) return "etf";
  if (FUND_RE.test(String(name))) return "etf";
  for (const [re, sec] of NAME_RULES) if (re.test(String(name))) return sec;
  if (["VWRL", "VWRA", "VWRP", "VUAA", "VUAG", "VHVE", "VEVE", "VFEM", "VAGF", "SWDA", "CSNDX", "EQQQ", "XDWD", "SPPW", "IUSQ", "EXSA", "MEUD"].includes(b)) return "etf";
  return "unknown";
}

export function sectorLabel(key, lang) {
  const s = SECTORS[key] || SECTORS.unknown;
  return sk(s[lang] || s.cz);
}
