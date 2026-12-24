// ČNB daily exchange rates (CZK per 1 unit) for the tax summary. Loaded per year from
// /api/history?cnb=YEAR and kept in the browser (past years for good, this year for 3 hours).

const KEY = (y) => `ea_cnb_${y}`;
const mem = {};

export async function loadCnbYear(year) {
  if (mem[year]) return mem[year];
  const thisYear = new Date().getFullYear();
  try {
    const c = JSON.parse(localStorage.getItem(KEY(year)) || "null");
    if (c?.rates && (year < thisYear || Date.now() - c.at < 3 * 3600_000)) return (mem[year] = c.rates);
  } catch { /* private mode */ }
  try {
    const r = await fetch(`/api/history?cnb=${year}`);
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    const rates = (await r.json())?.rates;
    if (!rates || !Object.keys(rates).length) return null;
    try { localStorage.setItem(KEY(year), JSON.stringify({ at: Date.now(), rates })); } catch { /* full */ }
    return (mem[year] = rates);
  } catch { return null; }
}

/** { [year]: rates } → rateOn(ccy, date): the rate valid on that day (weekend/holiday → last working day before). */
export function makeRateOn(byYear) {
  return (ccy, date) => {
    if (!ccy || ccy === "CZK") return 1;
    const d0 = new Date(String(date).slice(0, 10) + "T12:00:00Z");
    if (isNaN(d0)) return NaN;
    for (let i = 0; i < 12; i++) {
      const d = new Date(d0.getTime() - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const v = byYear[d.getUTCFullYear()]?.[iso]?.[ccy];
      if (v > 0) return v;
    }
    return NaN;
  };
}
