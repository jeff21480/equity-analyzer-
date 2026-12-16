// Risk scoring – an ORIENTATION heuristic, not investment advice.
// Stock risk 1 (low) – 5 (very high): built-in table → sector default → user override.
// Portfolio health 1–10: penalises high weighted risk, concentration in one
// stock / one sector and too few positions.
// Once a data provider is connected, volatility / beta can refine this.

const STOCK_RISK = {
  // 1 – broad funds, defensive blue chips
  VOO: 1, SPY: 1, VTI: 1, VWCE: 1, IWDA: 1, CSPX: 1, VUSA: 1, EUNL: 1, SXR8: 1, SCHD: 1,
  KO: 1, PG: 1, PEP: 1, JNJ: 1, WMT: 1, MCD: 1, CL: 1, DUK: 1, SO: 1,
  // 2 – large, profitable companies
  AAPL: 2, MSFT: 2, GOOGL: 2, GOOG: 2, AMZN: 2, META: 2, V: 2, MA: 2, BRKB: 2, "BRK.B": 2,
  JPM: 2, COST: 2, UNH: 2, LLY: 2, ABBV: 2, MRK: 2, HD: 2, ORCL: 2, AVGO: 2, "1YD": 2, TSM: 2,
  ASML: 2, SAP: 2, XOM: 2, CVX: 2, LIN: 2, NEE: 2, QQQ: 2,
  // 3 – growth / cyclical large caps
  NVDA: 3, AMD: 3, NOW: 3, CRM: 3, ADBE: 3, NFLX: 3, ANET: 3, RRU: 3, RR: 3, HY9H: 3, MU: 3,
  MELI: 3, NU: 3, KSPI: 3, BA: 3, NKE: 3, SBUX: 3, UBER: 3, SHOP: 3, AGNC: 3, PYPL: 3, CSU: 3, W9C: 3,
  // 4 – volatile / speculative growth
  TSLA: 4, PLTR: 4, HOOD: 4, SOFI: 4, CVNA: 4, AMR: 4, ARKK: 4, COIN: 4, SNOW: 4, RDDT: 4, HIMS: 4,
  OKLO: 4, SMCI: 4,
  // 5 – crypto-linked, distressed, very small
  MSTR: 5, BMNR: 5, IREN: 5, MARA: 5, RIOT: 5, CLSK: 5, HTZ: 5, HTZ1: 5,
};

const SECTOR_RISK = {
  utilities: 2, consumerStaples: 2, health: 2, etf: 2,
  tech: 3, communication: 3, consumerDisc: 3, financials: 3, industrials: 3, energy: 3, realEstate: 3,
  materials: 4, crypto: 5, commodities: 2, unknown: 3,
};

export const RISK_LABELS = {
  cz: { 1: "Nízké", 2: "Mírné", 3: "Střední", 4: "Vysoké", 5: "Velmi vysoké" },
  en: { 1: "Low", 2: "Moderate", 3: "Medium", 4: "High", 5: "Very high" },
};

export function stockRisk(row, overrides = {}) {
  const sym = String(row.brokerSymbol || row.ticker || "").toUpperCase();
  const base = sym.replace(/\.(US|DE|NL|UK|FR|PL|CZ)$/, "");
  if (overrides[sym]) return overrides[sym];
  if (overrides[base]) return overrides[base];
  if (STOCK_RISK[base]) return STOCK_RISK[base];
  return SECTOR_RISK[row.sector] ?? 3;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * @param rows rows with valueAcc, weight (%), sector, risk
 * @param sectors [{key, pct}] from sectorBreakdown
 */
// one row per stock: the same ticker held at several brokers counts as one position
export function mergeByTicker(rows = []) {
  const m = new Map();
  const add = (a, b) => (Number.isFinite(a) ? a : 0) + (Number.isFinite(b) ? b : 0);
  for (const r of rows) {
    const k = String(r.ticker || r.symbol || "").toUpperCase();
    const o = m.get(k);
    if (!o) { m.set(k, { ...r }); continue; }
    o.valueAcc = add(o.valueAcc, r.valueAcc);
    if (Number.isFinite(o.investedAcc) || Number.isFinite(r.investedAcc)) o.investedAcc = add(o.investedAcc, r.investedAcc);
    if (Number.isFinite(o.plAcc) || Number.isFinite(r.plAcc)) o.plAcc = add(o.plAcc, r.plAcc);
    o.risk = Math.max(o.risk || 0, r.risk || 0);
  }
  return [...m.values()];
}

export function portfolioHealth(rows, sectors) {
  const valid = mergeByTicker(rows).filter((r) => Number.isFinite(r.valueAcc) && r.valueAcc > 0);
  if (!valid.length) return null;
  const total = valid.reduce((s, r) => s + r.valueAcc, 0);
  const weightedRisk = valid.reduce((s, r) => s + r.risk * r.valueAcc, 0) / total;
  const sorted = [...valid].sort((a, b) => b.valueAcc - a.valueAcc);
  const top1 = (sorted[0].valueAcc / total) * 100;
  const top1Ticker = sorted[0].ticker;
  const maxSector = sectors[0] || { key: "unknown", pct: 0 };
  const n = valid.length;
  const highRiskPct = (valid.filter((r) => r.risk >= 4).reduce((s, r) => s + r.valueAcc, 0) / total) * 100;

  const factors = [
    { id: "risk", penalty: clamp((weightedRisk - 1.5) * 2, 0, 5), value: weightedRisk },
    { id: "single", penalty: clamp((top1 - 15) / 8, 0, 2), value: top1, ticker: top1Ticker },
    { id: "sector", penalty: clamp((maxSector.pct - 35) / 15, 0, 1.5), value: maxSector.pct, sector: maxSector.key },
    { id: "count", penalty: n < 5 ? 1.5 : n < 10 ? 0.7 : n > 40 ? 0.3 : 0, value: n },
    { id: "highRisk", penalty: clamp((highRiskPct - 15) / 20, 0, 1.5), value: highRiskPct },
  ];
  const score = clamp(10 - factors.reduce((s, f) => s + f.penalty, 0), 1, 10);
  return { score: Math.round(score * 10) / 10, weightedRisk, factors, highRiskPct };
}
