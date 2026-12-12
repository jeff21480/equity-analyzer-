import { sectorOf, sectorLabel } from "./sectors.js";
import { sk } from "./tr.js";

const PAYMENTS = new Set(["V", "MA", "PYPL", "AXP", "SQ", "XYZ", "COIN", "HOOD", "SOFI", "NU", "AFRM", "UPST", "KSPI", "ICE", "CME", "SPGI", "MCO", "MELI"]);
// well-known companies with an obvious best model (used before any numbers)
const KNOWN = {
  dcf: "MSFT NVDA GOOGL GOOG META AMZN AVGO 1YD TSM ASML NOW CRM ADBE ORCL NFLX SPOT UBER PLTR CRWD PANW NET DDOG SNOW SHOP MELI ANET AMD MU HY9H LLY NVO NOVOB ISRG HIMS NU KSPI SOFI HOOD COIN AFRM".split(" "),
  pe: "AAPL V MA COST WMT HD MCD NKE SBUX DIS BKNG ABNB AXP PYPL SPGI MCO ICE CME".split(" "),
  ddm: "KO PEP PG JNJ PM MO MDLZ CL KMB GIS T VZ O ABBV MRK PFE CVX XOM NEE DUK SO CEZ ULVR NESN BTI ENB AGNC".split(" "),
  revenue: "RIVN LCID NIO XPEV RKLB JOBY ACHR IONQ RGTI QBTS SOUN AI PATH NBIS CRWV ASTS OKLO SMR NNE MRNA".split(" "),
  graham: "BRK.B BRKB INTC F GM STLA VOW3 BAS BAYN".split(" "),
};
const KNOWN_BY = Object.fromEntries(Object.entries(KNOWN).flatMap(([m, l]) => l.map((t) => [t, m])));
const TYPE_OF = { dcf: "growthProfitable", pe: "mature", ddm: "dividend", revenue: "growthUnprofitable", graham: "value", pb: "bank" };
const CYCLICAL = new Set(["materials", "energy", "industrials", "consumerDisc"]);
const AUTOS = new Set(["TSLA", "F", "GM", "STLA", "VOW3", "BMW", "MBG", "P911", "PAH3", "RIVN", "LCID", "NIO", "TM", "HMC"]);

/**
 * Recommends a fair-value model for a stock.
 * stats: { netMargin, revGrowth, pe, ... } (may be demo); fund: { dividendYield }.
 * Returns { model | null, type, reasons: [text], sector, demo }.
 */
export function recommendModel(ticker, { name = "", category = "", stats = null, fund = null, lang = "cz" } = {}) {
  const T = lang === "en" ? EN : sk(CZ);
  const base = String(ticker || "").toUpperCase().replace(/\.[A-Z]+$/, "");
  const sector = sectorOf(ticker, {}, category, name);
  const sl = sectorLabel(sector, lang);
  // demo numbers are made up – never base the advice on them
  const real = stats && !stats.demo;
  const m = real ? Number(stats.netMargin) : NaN, g = real ? Number(stats.revGrowth) : NaN, pe = real ? Number(stats.pe) : NaN;
  const y = fund && !fund.demo ? Number(fund.dividendYield) || 0 : 0;
  const r = [];
  r.push(sector === "unknown" ? T.unknownSector : T.sector(sl));
  if (sector === "etf") return { model: null, type: "etf", sector, reasons: [T.etf], demo: stats?.demo };
  if (KNOWN_BY[base]) {
    const km = KNOWN_BY[base];
    return { model: km, type: TYPE_OF[km], sector, reasons: [...r, T.known[km]], demo: false };
  }
  if (sector === "crypto" && !(m > 0)) return { model: "revenue", type: "growthUnprofitable", sector, reasons: [...r, T.crypto], demo: stats?.demo };
  // banks & insurers (not payment / broker platforms) → price-to-book
  if (sector === "financials" && !PAYMENTS.has(base)) return { model: "pb", type: "bank", sector, reasons: [...r, T.bank], demo: stats?.demo };
  if (Number.isFinite(m)) r.push(m >= 0 ? T.margin(m.toFixed(0)) : T.loss(m.toFixed(0)));
  if (Number.isFinite(g)) r.push(T.growth(g.toFixed(0)));
  if (y > 0) r.push(T.yieldTxt(y.toFixed(1)));
  if (Number.isFinite(m) && m < 0) return { model: "revenue", type: "growthUnprofitable", sector, reasons: [...r, T.whyRevenue], demo: stats?.demo };
  if (y >= 3 || (["utilities", "realEstate"].includes(sector) && y >= 2)) return { model: "ddm", type: "dividend", sector, reasons: [...r, T.whyDdm], demo: stats?.demo };
  if (Number.isFinite(g) && g >= 12) return { model: "dcf", type: "growthProfitable", sector, reasons: [...r, T.whyDcf], demo: stats?.demo };
  if (CYCLICAL.has(sector) || AUTOS.has(base)) return { model: "dcf", type: "cyclical", sector, reasons: [...r, T.whyCyclical], demo: stats?.demo };
  if (Number.isFinite(pe) && pe > 0 && pe < 16 && Number.isFinite(g) && g < 8) return { model: "graham", type: "value", sector, reasons: [...r, T.whyGraham], demo: stats?.demo };
  // without real numbers: decide by sector
  if (!real) {
    if (["tech", "communication", "health"].includes(sector)) return { model: "dcf", type: "growthProfitable", sector, reasons: [...r, T.bySector, T.whyDcf], demo: true };
    if (["consumerStaples", "utilities", "realEstate"].includes(sector)) return { model: "ddm", type: "dividend", sector, reasons: [...r, T.bySector, T.whyDdm], demo: true };
  }
  return { model: "pe", type: "mature", sector, reasons: [...r, T.whyPe], demo: stats?.demo };
}

const CZ = {
  sector: (s) => sk`Sektor: ${s}`,
  unknownSector: "Sektor firmy neznáme – doporučení je jen orientační.",
  margin: (v) => sk`ziskovost (čistá marže) ${v} %`,
  loss: (v) => sk`firma je ve ztrátě (marže ${v} %)`,
  growth: (v) => sk`růst tržeb ${v} % ročně`,
  yieldTxt: (v) => sk`dividenda ${v.replace(".", ",")} %`,
  bySector: "Podle typu odvětví (přesná čísla firmy se načtou po připojení dat).",
  known: {
    dcf: "Ziskově rostoucí firma se silným volným cash flow – nejvhodnější je DCF.",
    pe: "Zralá, velmi zisková firma se stabilním růstem – rychle a spolehlivě ji ocení násobek zisku (P/E).",
    ddm: "Stabilní firma, která dlouhodobě vyplácí a zvyšuje dividendu – nejlépe sedí dividendový model.",
    revenue: "Rychle rostoucí firma, která zatím nevydělává (nebo jen málo) – oceňuje se podle budoucích tržeb a cílové marže.",
    graham: "Hodnotová / cyklická firma s nízkým oceněním – vhodný je konzervativní Grahamův vzorec.",
  },
  etf: "Jde o ETF / fond – ten nemá vlastní zisky ani cash flow, proto se odhad hodnoty nepočítá. Cena fondu odpovídá hodnotě akcií uvnitř.",
  crypto: "Krypto těžaři a firmy s bitcoinem nemají stabilní zisk – použijte model podle tržeb a počítejte s velkou nejistotou.",
  bank: "Banky a pojišťovny se oceňují podle účetní hodnoty (P/B) – jejich cash flow tvoří vklady a úvěry, takže DCF nedává smysl.",
  whyRevenue: "Firma zatím nevydělává, proto se oceňuje podle budoucích tržeb a cílové marže.",
  whyDdm: "Vyplácí vysokou a stabilní dividendu – nejlépe sedí dividendový model.",
  whyDcf: "Ziskově roste – nejpřesnější je DCF z volného cash flow.",
  whyCyclical: "Cyklická firma – DCF, ale počítejte s průměrným cash flow za 3–5 let, ne s jedním rekordním rokem.",
  whyGraham: "Levná a stabilní firma bez velkého růstu – vhodný je konzervativní Grahamův vzorec.",
  whyPe: "Zralá zisková firma – rychlé ocenění přes násobek zisku (P/E).",
};
const EN = {
  sector: (s) => `Sector: ${s}`,
  unknownSector: "We don't know the sector – the advice is only indicative.",
  margin: (v) => `net margin ${v} %`,
  loss: (v) => `the company is loss-making (margin ${v} %)`,
  growth: (v) => `revenue growth ${v} % a year`,
  yieldTxt: (v) => `dividend ${v} %`,
  bySector: "Based on the industry (exact company numbers load once data is connected).",
  known: {
    dcf: "Profitably growing company with strong free cash flow – DCF fits best.",
    pe: "Mature, highly profitable company with steady growth – the earnings multiple (P/E) values it quickly and reliably.",
    ddm: "Stable company that has paid and raised its dividend for years – the dividend model fits best.",
    revenue: "Fast-growing company that is not (or barely) profitable yet – valued on future revenue and a target margin.",
    graham: "Value / cyclical company on a low valuation – the conservative Graham formula fits.",
  },
  etf: "This is an ETF / fund – it has no earnings or cash flow of its own, so a fair value is not calculated. Its price reflects the stocks inside.",
  crypto: "Crypto miners and bitcoin-holding companies have no stable profit – use the revenue model and expect high uncertainty.",
  bank: "Banks and insurers are valued on book value (P/B) – deposits and loans make their cash flow meaningless for DCF.",
  whyRevenue: "Not profitable yet, so it is valued on future revenue and a target margin.",
  whyDdm: "Pays a high, stable dividend – the dividend model fits best.",
  whyDcf: "Growing profitably – DCF on free cash flow is the most accurate.",
  whyCyclical: "Cyclical business – use DCF with average cash flow over 3–5 years, not one record year.",
  whyGraham: "Cheap, stable company without much growth – the conservative Graham formula fits.",
  whyPe: "Mature profitable company – a quick valuation via the earnings multiple (P/E).",
};
