// eToro – Account Statement (XLSX: "Closed Positions", "Dividends", "Account Activity" …)
// or just the closed positions. Written from the publicly known layout; column names
// are matched loosely because eToro renames them between versions.
import { parseNum } from "../lib/format.js";

const norm = (v) => String(v ?? "").trim().toLowerCase();

function toIso(v) {
  if (v instanceof Date) return v.toISOString();
  const s = String(v ?? "").trim();
  if (!s) return null;
  // eToro: "31/12/2025 14:05:33" (day first)
  const m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))).toISOString();
  const d = new Date(s);
  return isNaN(d) ? null : d.toISOString();
}

function findTable(sheets, mustHave) {
  for (const [name, rows] of Object.entries(sheets)) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const cells = (rows[i] || []).map(norm);
      if (mustHave.every((k) => cells.some((c) => c.startsWith(k)))) return { name, rows, hi: i, head: cells };
    }
  }
  return null;
}

// eToro often names the instrument instead of giving a ticker
const NAME_TICKER = { apple: "AAPL", tesla: "TSLA", microsoft: "MSFT", nvidia: "NVDA", amazon: "AMZN", alphabet: "GOOGL", google: "GOOGL", meta: "META", facebook: "META",
  netflix: "NFLX", amd: "AMD", "advanced micro": "AMD", intel: "INTC", palantir: "PLTR", coinbase: "COIN", paypal: "PYPL", disney: "DIS", "coca-cola": "KO", "coca cola": "KO",
  visa: "V", mastercard: "MA", berkshire: "BRK.B", "jpmorgan": "JPM", sofi: "SOFI", shopify: "SHOP", uber: "UBER", spotify: "SPOT", bitcoin: "BTC", ethereum: "ETH" };
const tickerFromName = (n) => { const l = n.toLowerCase(); for (const [k, v] of Object.entries(NAME_TICKER)) if (l.startsWith(k)) return v; return null; };

export function parseEtoro(sheets) {
  const T = findTable(sheets, ["close date", "profit"]) || findTable(sheets, ["close date", "open rate"]);
  if (!T) throw new Error("nejde o výpis z eToro (chybí uzavřené pozice – Close Date / Profit)");
  const { rows, hi, head } = T;
  const col = (...names) => { for (const n of names) { const i = head.findIndex((h) => h === n || h.startsWith(n)); if (i >= 0) return i; } return -1; };
  const C = {
    action: col("action"), dir: col("long / short", "long/short", "direction"), amount: col("amount", "invested"), units: col("units"),
    open: col("open rate"), close: col("close rate"), openDate: col("open date"), closeDate: col("close date"),
    profit: col("profit"), spread: col("spread fees", "spread"), overnight: col("overnight fees", "rollover fees"), type: col("type"),
    ticker: col("ticker", "symbol"), name: col("instrument", "name"), fxOpen: col("fx rate at open"), fxClose: col("fx rate at close"),
  };
  const num = (r, i) => (i >= 0 ? parseNum(r[i]) : NaN);
  const z = (v) => (Number.isFinite(v) ? v : 0);
  const accountCurrency = ((head[C.profit] || "").match(/\(([a-z]{3})\)/) || [])[1]?.toUpperCase() || "USD";

  const trades = [];
  let reportDate = null;
  for (const r of rows.slice(hi + 1)) {
    if (!r || !r.some((c) => String(c ?? "").trim())) continue;
    const closeTime = toIso(r[C.closeDate]);
    if (!closeTime) continue;
    if (!reportDate || closeTime > reportDate) reportDate = closeTime;
    const action = String(r[C.action] ?? "").trim(); // "Buy Apple" / "Sell Tesla"
    const isShort = /short/i.test(String(r[C.dir] ?? "")) || /^sell\b/i.test(action);
    const name = String((C.name >= 0 && r[C.name]) || action.replace(/^(buy|sell)\s+/i, "")).trim() || "?";
    const tickerRaw = String((C.ticker >= 0 && r[C.ticker]) || "").trim();
    const ticker = (tickerRaw || (/^[A-Z0-9.]{1,8}(\/[A-Z]{3})?$/.test(name) ? name : tickerFromName(name) || name.split(/[\s,]+/)[0])).replace(/\/USD$/i, "").toUpperCase();
    const units = Math.abs(num(r, C.units));
    const openPrice = num(r, C.open), closePrice = num(r, C.close);
    const qty = Number.isFinite(units) && units > 0 ? units : Number.isFinite(num(r, C.amount)) && openPrice > 0 ? num(r, C.amount) / openPrice : NaN;
    const fees = Math.abs(z(num(r, C.spread))) + Math.max(0, -z(num(r, C.overnight)));
    const profit = num(r, C.profit); // eToro profit already includes spread; overnight fees shown separately
    const pl = Number.isFinite(profit) ? profit + Math.min(0, z(num(r, C.overnight))) : NaN;
    trades.push({
      ticker, brokerSymbol: ticker, name, side: isShort ? "SELL" : "BUY", dir: isShort ? "short" : "long",
      openTime: toIso(r[C.openDate]), closeTime, qty, openPrice, closePrice, currency: "USD",
      gross: profit, pl, fees, type: String(r[C.type] ?? ""),
      // positions are held in USD; with a USD account there is no currency effect
      priceEffect: accountCurrency === "USD" ? profit : NaN, fxEffect: accountCurrency === "USD" ? 0 : NaN,
    });
  }

  // dividends & cash operations (other sheets, optional)
  const cash = { fees: trades.reduce((s, t) => s + t.fees, 0), taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 };
  const D = findTable(sheets, ["net dividend received"]);
  if (D) {
    const iNet = D.head.findIndex((h) => h.startsWith("net dividend received")), iTax = D.head.findIndex((h) => h.startsWith("withholding tax amount"));
    for (const r of D.rows.slice(D.hi + 1)) { cash.dividends += z(parseNum(r?.[iNet])); if (iTax >= 0) cash.taxes += Math.abs(z(parseNum(r?.[iTax]))); }
  }
  const A = findTable(sheets, ["type", "amount", "date"]);
  if (A && A.name !== T.name) {
    const iType = A.head.indexOf("type"), iAmt = A.head.findIndex((h) => h.startsWith("amount"));
    for (const r of A.rows.slice(A.hi + 1)) {
      const ty = norm(r?.[iType]), amt = parseNum(r?.[iAmt]);
      if (!Number.isFinite(amt)) continue;
      if (ty.startsWith("deposit")) cash.deposits += Math.abs(amt);
      else if (ty.includes("withdraw") && !ty.includes("request")) cash.withdrawals += Math.abs(amt);
      else if (ty.includes("interest")) cash.interest += amt;
    }
  }
  trades.sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));
  return { accountCurrency, positions: [], reportDate, trades, cashSummary: cash };
}
