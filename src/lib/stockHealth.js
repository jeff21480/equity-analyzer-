// Company health 0–10 from key statistics. Higher = better.
// Orientation heuristic only – not investment advice.
const clamp = (x) => Math.max(0, Math.min(10, x));
const avg = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
// linear map: value at `bad` → 0, at `good` → 10
const lin = (v, bad, good) => (Number.isFinite(v) ? clamp(((v - bad) / (good - bad)) * 10) : NaN);

// Approximate sector medians (for "better / worse than sector").
export const SECTOR_MEDIANS = {
  tech: { pe: 30, ps: 6, evEbitda: 20, roe: 18, netMargin: 15, grossMargin: 55, fcfMargin: 15 },
  communication: { pe: 22, ps: 3.5, evEbitda: 12, roe: 14, netMargin: 12, grossMargin: 50, fcfMargin: 12 },
  consumerDisc: { pe: 24, ps: 1.8, evEbitda: 14, roe: 16, netMargin: 7, grossMargin: 38, fcfMargin: 7 },
  consumerStaples: { pe: 22, ps: 1.6, evEbitda: 15, roe: 20, netMargin: 8, grossMargin: 35, fcfMargin: 8 },
  health: { pe: 24, ps: 4, evEbitda: 16, roe: 15, netMargin: 10, grossMargin: 60, fcfMargin: 12 },
  financials: { pe: 15, ps: 3, evEbitda: 12, roe: 12, netMargin: 20, grossMargin: 60, fcfMargin: 15 },
  industrials: { pe: 22, ps: 2.2, evEbitda: 15, roe: 16, netMargin: 9, grossMargin: 30, fcfMargin: 8 },
  energy: { pe: 13, ps: 1.3, evEbitda: 6, roe: 14, netMargin: 9, grossMargin: 35, fcfMargin: 9 },
  materials: { pe: 18, ps: 2, evEbitda: 10, roe: 12, netMargin: 9, grossMargin: 28, fcfMargin: 7 },
  utilities: { pe: 18, ps: 2.5, evEbitda: 12, roe: 10, netMargin: 12, grossMargin: 40, fcfMargin: 2 },
  realEstate: { pe: 35, ps: 7, evEbitda: 20, roe: 7, netMargin: 20, grossMargin: 60, fcfMargin: 25 },
  crypto: { pe: 30, ps: 6, evEbitda: 20, roe: 10, netMargin: 10, grossMargin: 40, fcfMargin: 5 },
  etf: {}, unknown: { pe: 22, ps: 3, evEbitda: 14, roe: 14, netMargin: 10, grossMargin: 40, fcfMargin: 10 },
};

export function stockHealth(s, sector = "unknown") {
  if (!s) return null;
  const m = SECTOR_MEDIANS[sector] || SECTOR_MEDIANS.unknown;
  const profitability = avg([lin(s.roe, 0, 30), lin(s.netMargin, 0, 25), lin(s.fcfMargin, 0, 25)]);
  const growth = avg([lin(s.revGrowth, -5, 25), lin(s.epsGrowth, -10, 30)]);
  const lowDebt = avg([Number.isFinite(s.debtToEquity) ? lin(s.debtToEquity, 250, 0) : NaN, lin(s.currentRatio, 0.5, 2)]);
  const rel = (v, med) => (Number.isFinite(v) && v > 0 && med ? lin(v / med, 2, 0.6) : Number.isFinite(v) && v <= 0 ? 2 : NaN);
  const valuation = avg([rel(s.pe, m.pe), rel(s.evEbitda, m.evEbitda), Number.isFinite(s.peg) && s.peg > 0 ? lin(s.peg, 3.5, 0.8) : NaN]);
  const parts = { profitability, growth, lowDebt, valuation };
  const total = avg(Object.values(parts));
  return { total, parts };
}

// "better" | "worse" | null versus the sector median; lowerIsBetter for valuation ratios
export function vsSector(value, key, sector, lowerIsBetter) {
  const med = (SECTOR_MEDIANS[sector] || SECTOR_MEDIANS.unknown)[key];
  if (!Number.isFinite(value) || !med) return null;
  const ratio = value / med;
  if (ratio > 0.9 && ratio < 1.1) return { label: "same", ratio };
  const better = lowerIsBetter ? ratio < 1 : ratio > 1;
  return { label: better ? "better" : "worse", ratio };
}
