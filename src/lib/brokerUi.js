// Broker presentation helpers (accent colours, statement period).
const BK_COLORS = { xtb: "#e0313b", revolut: "#3b7bff", revolut_crypto: "#f7931a", trading212: "#1aa3e8", ibkr: "#d6282e", tastytrade: "#f05a28", etoro: "#13c636", degiro: "#2a9df4", fio: "#1f5fbf", erste: "#2870ed", portu: "#00b386", manual: "#8b7cf6" };
export function brokerColor(id) { return BK_COLORS[id] || "#8b7cf6"; }
// statement period from a file name like ..._2026-10-05_2026-11-05.xlsx
export function periodOf(name) {
  const m = String(name || "").match(/(\d{4})-(\d{2})-(\d{2})_(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${+m[3]}. ${+m[2]}. ${m[1]} – ${+m[6]}. ${+m[5]}. ${m[4]}` : "";
}

// Instrument currency of a trade: stored value, else guessed from the exchange suffix (NVDA.US, RHM.DE…)
const SUFFIX_CCY = { US: "USD", DE: "EUR", NL: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", BE: "EUR", FI: "EUR", PT: "EUR", IE: "EUR", AT: "EUR", PL: "PLN", CZ: "CZK", UK: "GBP", CH: "CHF", DK: "DKK", SE: "SEK", NO: "NOK" };
export function tradeCurrency(t) {
  if (t.currency) return t.currency;
  const suf = (String(t.brokerSymbol || t.ticker || "").split(".")[1] || "").toUpperCase();
  return SUFFIX_CCY[suf] || null;
}

// brokers ordered by number of positions (most first); ties keep the order they were added in
export function brokerOrder(brokers) {
  return Object.entries(brokers || {}).map(([id, a], i) => [id, (a?.positions || []).length, i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map((x) => x[0]);
}
