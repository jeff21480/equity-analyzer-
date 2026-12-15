// "⚖️ Rozložení portfolia": is too much money in one stock or one sector?
// The same stock at several brokers counts once. Broad ETFs / funds are already spread, so they never
// trigger a warning themselves (but they do count in the total). Informational only – not advice.
export const LIMITS = { stock: 25, stockHigh: 40, sector: 40, sectorHigh: 60 };

export function concentration(rows) {
  const by = new Map(), sec = new Map();
  let total = 0;
  for (const r of rows || []) {
    if (!(Number.isFinite(r.valueAcc) && r.valueAcc > 0)) continue;
    total += r.valueAcc;
    const k = String(r.ticker || "").toUpperCase().replace(/\.[A-Z]{1,3}$/, "");
    const o = by.get(k) || { ticker: k, name: r.name, sector: r.sector, value: 0 };
    o.value += r.valueAcc; by.set(k, o);
    const s = r.sector || "unknown";
    sec.set(s, (sec.get(s) || 0) + r.valueAcc);
  }
  if (!total || by.size < 2) return null;
  const stocks = [...by.values()].map((x) => ({ ...x, pct: (x.value / total) * 100 })).sort((a, b) => b.pct - a.pct);
  const sectors = [...sec.entries()].map(([key, v]) => ({ key, pct: (v / total) * 100 })).sort((a, b) => b.pct - a.pct);
  const issues = [];
  for (const x of stocks) {
    if (x.sector === "etf" || x.pct < LIMITS.stock) continue;
    issues.push({ kind: "stock", id: x.ticker, pct: x.pct, high: x.pct >= LIMITS.stockHigh, name: x.name });
  }
  for (const s of sectors) {
    if (["etf", "unknown", "cash"].includes(s.key) || s.pct < LIMITS.sector) continue;
    issues.push({ kind: "sector", id: s.key, pct: s.pct, high: s.pct >= LIMITS.sectorHigh });
  }
  const level = issues.some((i) => i.high) ? "high" : issues.length ? "mid" : "ok";
  const top3 = stocks.slice(0, 3).reduce((s, x) => s + x.pct, 0);
  return { stocks, sectors, issues, level, top3, n: stocks.length, key: issues.map((i) => `${i.kind}:${i.id}:${i.high ? "h" : "m"}`).join(",") };
}
