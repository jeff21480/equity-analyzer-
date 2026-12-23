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
  const bySuffix = { US: "USD", DE: "EUR", NL: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", BE: "EUR", FI: "EUR", PT: "EUR", IE: "EUR", AT: "EUR", PL: "PLN", CZ: "CZK", UK: "GBP", CH: "CHF", DK: "DKK", SE: "SEK", NO: "NOK", HK: "HKD", CA: "CAD", JP: "JPY" };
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
  let reportDate = null, cashBal = NaN;
  for (const r of rows.slice(0, 12)) {
    if (norm(r?.[1]) === "open position value" && r?.[3]) accountCurrency = String(r[3]).trim().toUpperCase();
    // free cash on the account, if the summary block has it ("Balance" / "Free margin")
    for (let i = 0; i < (r?.length || 0) - 1; i++) {
      const lab = norm(r[i]);
      if (lab === "balance" || lab === "free margin" || lab === "zustatek") { const v = parseNum(r[i + 1]); if (Number.isFinite(v) && (lab !== "free margin" || !Number.isFinite(cashBal))) cashBal = v; }
    }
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
    openTime: col("open time (utc)"),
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
      // individual purchase (lot)
      if (p) {
        const ot = r[C.openTime];
        (p.lots ||= []).push({
          date: ot instanceof Date ? ot.toISOString() : ot ? String(ot) : null,
          qty: parseNum(r[C.volume]),
          price: parseNum(r[C.open]),
          side: type,
        });
      }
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
        lots: (p.lots || []).filter((l) => Number.isFinite(l.qty) && Number.isFinite(l.price)).sort((a, b) => String(a.date).localeCompare(String(b.date))),
      };
    });

  const xcash = parseXtbCash(sheets);
  return { accountCurrency, positions, reportDate, trades: parseXtbClosed(sheets, accountCurrency), cashSummary: xcash, cash: cashBal > 0.5 ? { [accountCurrency]: Math.round(cashBal * 100) / 100 } : xcash?.balance > 0 ? { [accountCurrency]: xcash.balance } : null };
}

// ---------- closed trades + cash operations ----------

const toIso = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);

/**
 * Closed trades from the "Closed Positions" sheet. Lots closed by one order
 * (same ticker, same close time to the second) are merged into one trade.
 * Profit/Loss in XTB is net of commissions, in the account currency.
 */
export function parseXtbClosed(sheets, accountCurrency = "CZK") {
  const name = Object.keys(sheets).find((n) => norm(n) === "closed positions");
  if (!name) return [];
  const rows = sheets[name];
  const h = findHeader(rows, ["ticker", "profit/loss", "close time (utc)"]);
  if (h < 0) return [];
  const head = rows[h].map(norm);
  const c = (k) => head.indexOf(k);
  const C = {
    name: c("instrument"), ticker: c("ticker"), type: c("type"), volume: c("volume"),
    open: c("open price"), openTime: c("open time (utc)"), close: c("close price"), closeTime: c("close time (utc)"),
    pl: c("profit/loss"), gross: c("gross profit"), comm: c("commission"), swap: c("swap"), rollover: c("rollover"),
    rOpen: c("open conversion rate"), rClose: c("close conversion rate"), purchase: c("purchase value"),
  };
  const groups = new Map();
  for (const r of rows.slice(h + 1)) {
    const ticker = String(r?.[C.ticker] ?? "").trim();
    if (!ticker) continue;
    const closeIso = toIso(r[C.closeTime]);
    const key = `${ticker}|${String(closeIso).slice(0, 19)}`;
    const qty = parseNum(r[C.volume]);
    const g = groups.get(key) || {
      ticker: ticker.replace(/\.US$/i, ""), brokerSymbol: ticker, name: String(r[C.name] ?? ticker).trim(),
      side: String(r[C.type] ?? "BUY").toUpperCase(), closeTime: closeIso, openTime: toIso(r[C.openTime]),
      qty: 0, openValue: 0, closePrice: parseNum(r[C.close]), pl: 0, gross: 0, fees: 0,
      priceEffect: 0, fxEffect: 0, fxOpenW: 0, fxCloseW: 0, fxKnown: true, costAcc: 0,
    };
    g.qty += qty;
    g.openValue += qty * parseNum(r[C.open]);
    const ot = toIso(r[C.openTime]);
    if (ot && (!g.openTime || ot < g.openTime)) g.openTime = ot;
    g.pl += parseNum(r[C.pl]) || 0;
    g.gross += parseNum(r[C.gross]) || 0;
    g.costAcc += Math.abs(parseNum(r[C.purchase]) || 0);
    // split gross P/L into the stock's own move and the currency move (account currency):
    // gross = s·qty·(close·rc − open·ro) = s·qty·(close − open)·ro  +  s·qty·close·(rc − ro)
    const ro = parseNum(r[C.rOpen]), rc = parseNum(r[C.rClose]), op = parseNum(r[C.open]), cp = parseNum(r[C.close]);
    if (C.rOpen >= 0 && Number.isFinite(ro) && Number.isFinite(rc) && Number.isFinite(op) && Number.isFinite(cp)) {
      const sgn = /sell/i.test(String(r[C.type] ?? "")) ? -1 : 1;
      g.priceEffect += sgn * qty * (cp - op) * ro;
      g.fxEffect += sgn * qty * cp * (rc - ro);
      g.fxOpenW += qty * op * ro; g.fxCloseW += qty * cp * rc;
    } else g.fxKnown = false;
    // commission, swap and rollover are costs (negative numbers in the statement)
    g.fees += -((parseNum(r[C.comm]) || 0) + (parseNum(r[C.swap]) || 0) + (parseNum(r[C.rollover]) || 0));
    groups.set(key, g);
  }
  return [...groups.values()].map(({ openValue, fxOpenW, fxCloseW, fxKnown, ...g }) => {
    const openPrice = g.qty ? openValue / g.qty : NaN;
    const fxOpen = fxKnown && openValue ? fxOpenW / openValue : NaN; // instrument → account rate at open
    const fxClose = fxKnown && g.qty && g.closePrice ? fxCloseW / (g.qty * g.closePrice) : NaN;
    const out = { ...g, openPrice, fxOpen, fxClose, currency: guessCurrency(g.brokerSymbol, fxOpen, accountCurrency) };
    if (!fxKnown) { out.priceEffect = NaN; out.fxEffect = NaN; }
    return out;
  });
}

// "YYYY-MM" from an Excel date, ISO text or "dd.mm.yyyy …"
// "YYYY-MM-DD" from the same date formats
export function dayKey(v) {
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const t = String(v ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

export function monthKey(v) {
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 7);
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 7);
  const t = String(v ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}` : null;
}

function toTs(v) {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number" && v > 20000 && v < 80000) return (v - 25569) * 864e5;
  const t = String(v ?? "").trim();
  const m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
  const x = Date.parse(t);
  return Number.isFinite(x) ? x : NaN;
}

// Totals from "Cash Operations" (account currency).
export function parseXtbCash(sheets) {
  const name = Object.keys(sheets).find((n) => norm(n) === "cash operations");
  if (!name) return null;
  const rows = sheets[name];
  const h = findHeader(rows, ["type", "amount"]);
  if (h < 0) return null;
  const head = rows[h].map(norm);
  const iType = head.indexOf("type"), iAmt = head.indexOf("amount");
  const iTime = head.findIndex((x) => x === "time" || x.includes("time") || x.includes("date"));
  const iSym = head.indexOf("symbol"), iCom = head.indexOf("comment");
  const divMap = new Map(); // "day|symbol" → { date, ticker, gross, tax } – one dividend payment (for the tax report)
  const divRow = (r) => {
    const sym = String((iSym >= 0 && r?.[iSym]) || (iCom >= 0 && String(r?.[iCom] || "").match(/\b([A-Z0-9]{1,6}\.[A-Z]{2,3})\b/)?.[1]) || "").trim().toUpperCase();
    const date = dayKey(r?.[iTime]);
    if (!date) return null;
    const k = `${date}|${sym}`;
    if (!divMap.has(k)) divMap.set(k, { date, ticker: sym.replace(/\.[A-Z]{2,3}$/, ""), symbol: sym, gross: 0, tax: 0 });
    return divMap.get(k);
  };
  const s = { fees: 0, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 };
  const byMonth = {}; // "YYYY-MM" → { dep, wd, div } for the "Cesta portfolia" timeline
  let all = 0; const ops = []; // sum of every cash operation → free cash, when the export starts at the account's first deposit
  const bump = (r, key, v) => { const m = monthKey(r?.[iTime]); if (!m) return; const x = (byMonth[m] ||= { dep: 0, wd: 0, div: 0, tax: 0 }); x[key] = (x[key] || 0) + v; };
  for (const r of rows.slice(h + 1)) {
    const type = norm(r?.[iType]);
    const amt = parseNum(r?.[iAmt]);
    if (!type || !Number.isFinite(amt) || type === "total") continue;
    all += amt; ops.push([r?.[iTime], type]);
    if (type === "sec fee" || type === "commission" || type.includes("fee")) {
      s.fees += -amt;
      // each fee as its own item → the tax page lists this year's other fees (date, kind, amount)
      const d = dayKey(r?.[iTime]);
      if (d) (s.feeList ||= []).push({ date: d, type: String(r?.[iType] ?? "").trim(), amount: -amt });
    }
    else if (type.includes("tax")) { s.taxes += -amt; if (!type.includes("interest")) { bump(r, "tax", -amt); const d = divRow(r); if (d) d.tax += -amt; } } // interest tax is not dividend withholding
    else if (type.startsWith("divid")) { s.dividends += amt; bump(r, "div", amt); const d = divRow(r); if (d) d.gross += amt; }
    else if (type.includes("interest")) s.interest += amt;
    else if (type === "deposit") { s.deposits += amt; bump(r, "dep", amt); }
    else if (type.includes("withdraw")) { s.withdrawals += -amt; bump(r, "wd", -amt); }
  }
  if (iTime >= 0 && ops.length) { s.feeList ||= []; s.byMonth = byMonth; s.divs = [...divMap.values()].filter((d) => d.gross > 0); } // may be empty = "statement has no dividends"
  const first = ops.map(([d, ty]) => [toTs(d), ty]).filter(([d]) => Number.isFinite(d)).sort((a, b) => a[0] - b[0])[0];
  if (first && first[1] === "deposit" && all > 0.5) s.balance = Math.round(all * 100) / 100;
  return s;
}
