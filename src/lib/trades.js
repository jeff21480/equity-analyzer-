// Closed-trade statistics.

// unique key so re-uploading an overlapping statement does not double count
export const tradeKey = (t) => `${t.brokerSymbol || t.ticker}|${String(t.closeTime).slice(0, 19)}|${Number(t.qty).toFixed(6)}`;

export function mergeTrades(oldList = [], newList = []) {
  const m = new Map(oldList.map((t) => [tradeKey(t), t]));
  for (const t of newList) m.set(tradeKey(t), t);
  return [...m.values()].sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));
}

export const yearOf = (t) => String(t.closeTime || "").slice(0, 4);
export const monthOf = (t) => String(t.closeTime || "").slice(0, 7); // YYYY-MM

export function filterTrades(trades, period) {
  if (!period || period.kind === "all") return trades;
  if (period.kind === "year") return trades.filter((t) => yearOf(t) === period.value);
  if (period.kind === "month") return trades.filter((t) => monthOf(t) === period.value);
  return trades;
}

export function tradeStats(trades) {
  const known = trades.filter((t) => Number.isFinite(t.pl));
  const wins = known.filter((t) => t.pl > 0);
  const losses = known.filter((t) => t.pl < 0);
  const sum = (a, f) => a.reduce((s, x) => s + (Number.isFinite(f(x)) ? f(x) : 0), 0);
  const profit = sum(wins, (t) => t.pl);
  const loss = sum(losses, (t) => t.pl);
  return {
    count: trades.length,
    known: known.length,
    unknown: trades.length - known.length,
    wins: wins.length,
    losses: losses.length,
    profit,
    loss,
    net: profit + loss,
    fees: sum(trades, (t) => t.fees),
    winRate: known.length ? (wins.length / known.length) * 100 : NaN,
    avgWin: wins.length ? profit / wins.length : NaN,
    avgLoss: losses.length ? loss / losses.length : NaN,
    profitFactor: loss < 0 ? profit / Math.abs(loss) : NaN,
    payoff: wins.length && losses.length ? (profit / wins.length) / Math.abs(loss / losses.length) : NaN,
    avgHoldDays: (() => {
      const d = trades
        .map((t) => (t.openTime && t.closeTime ? (new Date(t.closeTime) - new Date(t.openTime)) / 86400000 : NaN))
        .filter((x) => Number.isFinite(x) && x >= 0);
      return d.length ? d.reduce((a, b) => a + b, 0) / d.length : NaN;
    })(),
    best: known.reduce((b, t) => (!b || t.pl > b.pl ? t : b), null),
    worst: known.reduce((w, t) => (!w || t.pl < w.pl ? t : w), null),
  };
}

// [{ month: "2026-11", ...stats }] newest first
export function monthlyBreakdown(trades) {
  const m = new Map();
  for (const t of trades) {
    const k = monthOf(t);
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(t);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, list]) => ({ month, ...tradeStats(list) }));
}

// Per-stock summary: [{ ticker, name, ...stats }] sorted by net result
export function byTicker(trades) {
  const m = new Map();
  for (const t of trades) {
    if (!m.has(t.ticker)) m.set(t.ticker, []);
    m.get(t.ticker).push(t);
  }
  return [...m.entries()]
    .map(([ticker, list]) => ({ ticker, name: list[0].name, ...tradeStats(list) }))
    .sort((a, b) => b.net - a.net);
}
