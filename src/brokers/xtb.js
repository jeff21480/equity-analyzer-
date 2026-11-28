// XTB statement parser (xStation "Account statement" export, .xlsx).
// Uses the "Open Positions" sheet: one summary row per instrument
// (Category = STOCK/ETF) followed by detail rows (Type = BUY) for each lot.

import { parseNum } from "../lib/format.js";

const norm = (v) => String(v ?? "").trim().toLowerCase();

function findHeader(rows, mustHave) {
  for (let i = 0; i < rows.length; i++) {
    const cells = (rows[i] || []).map(norm);
    if (mustHave.every((h) => cells.includes(h))) return i;
  }
  return -1;
}

// Guess the instrument currency from the implied FX rate (account value / local value)
function guessCurrency(ticker, impliedFx, accountCcy) {
  const suffix = (String(ticker).split(".")[1] || "").toUpperCase();
  const bySuffix = { US: "USD", DE: "EUR", NL: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", PL: "PLN", CZ: "CZK", UK: "GBP", CH: "CHF" };
  if (accountCcy === "CZK" && Number.isFinite(impliedFx)) {
    // rough CZK bands; fall back to suffix when ambiguous
    if (impliedFx > 17 && impliedFx < 23) return "USD";
    if (impliedFx >= 23 && impliedFx < 26.5) return "EUR";
    if (impliedFx >= 26.5 && impliedFx < 32) return "GBP";
    if (impliedFx > 0.9 && impliedFx < 1.1) return "CZK";
  }
  return bySuffix[suffix] || accountCcy;
}

export function accountCurrencyFromFileName(name) {
  const m = String(name || "").match(/^(CZK|EUR|USD|PLN|GBP)_/i);
  return m ? m[1].toUpperCase() : null;
}

/**
 * @param sheets {Record<string, any[][]>} sheet name -> rows (arrays)
 * @param fileName {string}
 * @returns {{ accountCurrency, positions, reportDate }}
 */
export function parseXtb(sheets, fileName = "") {
  const sheetName = Object.keys(sheets).find((n) => norm(n) === "open positions");
  if (!sheetName) throw new Error("XTB: list „Open Positions“ nebyl nalezen.");
  const rows = sheets[sheetName];

  // Account currency: summary block "Open position value | <amount> | CZK"
  let accountCurrency = accountCurrencyFromFileName(fileName);
  let reportDate = null;
  for (const r of rows.slice(0, 12)) {
    if (norm(r?.[1]) === "open position value" && r?.[3]) accountCurrency = String(r[3]).trim().toUpperCase();
    if (norm(r?.[0]).startsWith("data as of")) reportDate = r?.[1] instanceof Date ? r[1].toISOString() : String(r?.[1] ?? "");
  }
  accountCurrency = accountCurrency || "CZK";

  const h = findHeader(rows, ["ticker", "volume", "open price"]);
  if (h < 0) throw new Error("XTB: hlavička tabulky otevřených pozic nebyla nalezena.");
  const head = rows[h].map(norm);
  const col = (name) => head.indexOf(name);
  const C = {
    name: col("instrument/position"),
    ticker: col("ticker"),
    category: col("category"),
    type: col("type"),
    volume: col("volume"),
    value: col("value"),
    current: col("current price"),
    open: col("open price"),
    netProfit: col("net profit"),
  };

  const byTicker = new Map();
  let current = null;
  for (const r of rows.slice(h + 1)) {
    if (!r || r.every((c) => c == null || c === "")) continue;
    const ticker = String(r[C.ticker] ?? "").trim();
    if (!ticker) continue;
    const category = String(r[C.category] ?? "").trim();
    const type = String(r[C.type] ?? "").trim().toUpperCase();

    if (category) {
      // summary row for an instrument
      current = {
        brokerSymbol: ticker,
        name: String(r[C.name] ?? ticker).trim(),
        category: category.toUpperCase(),
        qty: parseNum(r[C.volume]),
        avgPrice: parseNum(r[C.open]),
        valueAcc: parseNum(r[C.value]),
        profitAcc: parseNum(r[C.netProfit]),
        lastPrice: NaN,
      };
      byTicker.set(ticker, current);
    } else if (type === "BUY" || type === "SELL") {
      // detail lot – take the current price from it
      const p = byTicker.get(ticker) || current;
      const cp = parseNum(r[C.current]);
      if (p && Number.isFinite(cp)) p.lastPrice = cp;
    }
  }

  const positions = [...byTicker.values()]
    .filter((p) => Number.isFinite(p.qty) && p.qty !== 0)
    .map((p) => {
      const localValue = p.qty * p.lastPrice;
      const impliedFx = Number.isFinite(localValue) && localValue !== 0 ? p.valueAcc / localValue : NaN;
      return {
        ticker: p.brokerSymbol.replace(/\.US$/i, ""),
        brokerSymbol: p.brokerSymbol,
        name: p.name,
        category: p.category,
        qty: p.qty,
        avgPrice: p.avgPrice,
        currency: guessCurrency(p.brokerSymbol, impliedFx, accountCurrency),
        statementPrice: p.lastPrice,
        statementFx: impliedFx, // instrument currency -> account currency at report time
        valueAcc: p.valueAcc,
        investedAcc: p.valueAcc - p.profitAcc,
        profitAcc: p.profitAcc,
      };
    });

  return { accountCurrency, positions, reportDate };
}
