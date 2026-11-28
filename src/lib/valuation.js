// Fair-value models. Every model returns per-share values { bear, base, bull }.
// Inputs are plain numbers; percentages are passed as decimals (0.09 = 9 %).

function dcfFromCashflows(cfs, r, gT, years) {
  let pv = 0;
  for (let t = 1; t <= years; t++) pv += cfs[t - 1] / Math.pow(1 + r, t);
  const tv = (cfs[years - 1] * (1 + gT)) / (r - gT);
  return pv + tv / Math.pow(1 + r, years);
}

// 1) Classic DCF on free cash flow
export function dcfFcf({ fcf, g, r, gT, years, shares, cash = 0, debt = 0 }) {
  const cfs = Array.from({ length: years }, (_, i) => fcf * Math.pow(1 + g, i + 1));
  return (dcfFromCashflows(cfs, r, gT, years) + cash - debt) / shares;
}

// 2) Revenue DCF: revenue grows at g, FCF margin moves linearly from m0 to m1
export function dcfRevenue({ revenue, g, m0, m1, r, gT, years, shares, cash = 0, debt = 0 }) {
  const cfs = Array.from({ length: years }, (_, i) => {
    const t = i + 1;
    const margin = m0 + ((m1 - m0) * t) / years;
    return revenue * Math.pow(1 + g, t) * margin;
  });
  return (dcfFromCashflows(cfs, r, gT, years) + cash - debt) / shares;
}

// 3) Two-stage dividend discount model
export function ddm({ d0, g1, years, gT, r }) {
  let pv = 0, d = d0;
  for (let t = 1; t <= years; t++) {
    d *= 1 + g1;
    pv += d / Math.pow(1 + r, t);
  }
  const tv = (d * (1 + gT)) / (r - gT);
  return pv + tv / Math.pow(1 + r, years);
}

// 4) Earnings multiple: next-year EPS × fair P/E
export function peMultiple({ eps, g, pe }) {
  return eps * (1 + g) * pe;
}

// 5) Benjamin Graham's revised formula: V = EPS × (8.5 + 2g) × 4.4 / Y   (g, Y in %)
export function graham({ eps, gPct, yPct }) {
  return (eps * (8.5 + 2 * gPct) * 4.4) / yPct;
}

// 6) Banks / insurers: justified P/B = (ROE − g) / (r − g); value = BVPS × P/B
export function bookValue({ bvps, roe, g, r }) {
  return bvps * ((roe - g) / (r - g));
}

export const MODELS = ["dcf", "revenue", "ddm", "pe", "graham", "pb"];

// Which model suits which company type (used by the "which model?" helper).
export const TYPE_TO_MODEL = {
  growthProfitable: "dcf",
  growthUnprofitable: "revenue",
  mature: "pe",
  dividend: "ddm",
  bank: "pb",
  value: "graham",
  cyclical: "dcf",
};
