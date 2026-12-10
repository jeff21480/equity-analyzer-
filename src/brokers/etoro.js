// eToro – Account Statement (XLSX: "Closed Positions", "Dividends", "Account Activity" …)
// or just the closed positions. Written from the publicly known layout; column names
// are matched loosely because eToro renames them between versions.
import { parseNum } from "../lib/format.js";
import { monthKey, dayKey } from "./xtb.js";

const norm = (v) => String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// column aliases – English and Czech exports (diacritics removed before matching)
const A = {
  closeDate: ["close date", "datum uzavreni", "datum zavreni", "uzavreno"],
  openDate: ["open date", "datum otevreni", "otevreno"],
  profit: ["profit", "zisk"],
  action: ["action", "akce"],
  dir: ["long / short", "long/short", "direction", "smer"],
  amount: ["amount", "invested", "castka", "investovano"],
  units: ["units", "jednotky", "pocet jednotek"],
  open: ["open rate", "oteviraci kurz", "kurz otevreni", "otevreny kurz"],
  close: ["close rate", "uzaviraci kurz", "kurz uzavreni", "zavreny kurz"],
  spread: ["spread fees", "spread", "poplatky za spread"],
  overnight: ["overnight fees", "rollover fees", "poplatky za drzeni", "poplatky pres noc"],
  type: ["type", "typ"],
  ticker: ["ticker", "symbol"],
  name: ["instrument", "name", "nazev"],
};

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

// mustHave: list of alias lists – every group must match some header cell
function findTable(sheets, mustHave) {
  for (const [name, rows] of Object.entries(sheets)) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const cells = (rows[i] || []).map(norm);
      const groups = mustHave.map((g) => (Array.isArray(g) ? g : [g]));
      if (groups.every((g) => cells.some((c) => g.some((k) => c.startsWith(k))))) return { name, rows, hi: i, head: cells };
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
  const T = findTable(sheets, [A.closeDate, A.profit]) || findTable(sheets, [A.closeDate, A.open]);
  if (!T) {
    // tell the user what we saw, so the format can be added
    const seen = Object.entries(sheets).map(([n, rows]) => `${n}: ${(rows.find((r) => (r || []).filter((c) => String(c ?? "").trim()).length >= 3) || []).slice(0, 6).join(", ")}`).join(" | ");
    throw new Error(`v souboru nejsou uzavřené pozice eToro. Listy a sloupce: ${seen.slice(0, 300)}`);
  }
  const { rows, hi, head } = T;
  const col = (...names) => { for (const n of names.flat()) { const i = head.findIndex((h) => h === n || h.startsWith(n)); if (i >= 0) return i; } return -1; };
  const C = {
    action: col(A.action), dir: col(A.dir), amount: col(A.amount), units: col(A.units),
    open: col(A.open), close: col(A.close), openDate: col(A.openDate), closeDate: col(A.closeDate),
    profit: col(A.profit), spread: col(A.spread), overnight: col(A.overnight), type: col(A.type),
    ticker: col(A.ticker), name: col(A.name),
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
    const isShort = /short|kratk/i.test(norm(r[C.dir])) || /^(sell|prodej|prodat)\b/i.test(norm(action));
    const name = String((C.name >= 0 && r[C.name]) || action.replace(/^(buy|sell|koupit|prodat|nakup|prodej)\s+/i, "")).trim() || "?";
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
      gross: profit, pl, fees, type: String(r[C.type] ?? ""), costAcc: Math.abs(num(r, C.amount)),
      // positions are held in USD; with a USD account there is no currency effect
      priceEffect: accountCurrency === "USD" ? profit : NaN, fxEffect: accountCurrency === "USD" ? 0 : NaN,
    });
  }

  // dividends & cash operations (other sheets, optional)
  const cash = { fees: trades.reduce((s, t) => s + t.fees, 0), taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0 };
  const byMonth = {};
  const bump = (d, key, v) => { const m = monthKey(d); if (!m || !Number.isFinite(v)) return; const x = (byMonth[m] ||= { dep: 0, wd: 0, div: 0, tax: 0 }); x[key] += v; };
  const D = findTable(sheets, [["net dividend received", "cista prijata dividenda", "cista dividenda"]]);
  if (D) {
    const iNet = D.head.findIndex((h) => /^(net dividend received|cista)/.test(h)), iTax = D.head.findIndex((h) => /^(withholding tax amount|srazkov)/.test(h));
    const iDate = D.head.findIndex((h) => /^(date of payment|datum)/.test(h));
    const iName = D.head.findIndex((h) => /^(instrument name|nazev|instrument)/.test(h)), iIsin = D.head.findIndex((h) => h === "isin" || h.startsWith("isin"));
    cash.divs = [];
    for (const r of D.rows.slice(D.hi + 1)) {
      const net = z(parseNum(r?.[iNet])), tax = iTax >= 0 ? Math.abs(z(parseNum(r?.[iTax]))) : 0;
      cash.dividends += net; cash.taxes += tax;
      bump(iDate >= 0 ? r?.[iDate] : null, "div", net + tax); bump(iDate >= 0 ? r?.[iDate] : null, "tax", tax);
      const day = iDate >= 0 ? dayKey(r?.[iDate]) : null;
      if (day && net > 0) cash.divs.push({ date: day, ticker: String((iName >= 0 && r?.[iName]) || "").trim(), isin: iIsin >= 0 ? String(r?.[iIsin] || "").trim() : "", gross: net + tax, tax });
    }
  }
  const AC = findTable(sheets, [A.type, A.amount, ["date", "datum"]]);
  if (AC && AC.name !== T.name) {
    const iType = AC.head.findIndex((h) => A.type.some((k) => h.startsWith(k))), iAmt = AC.head.findIndex((h) => A.amount.some((k) => h.startsWith(k)));
    const iDate = AC.head.findIndex((h) => h === "date" || h === "datum" || h.startsWith("date") || h.startsWith("datum"));
    for (const r of AC.rows.slice(AC.hi + 1)) {
      const ty = norm(r?.[iType]), amt = parseNum(r?.[iAmt]);
      if (!Number.isFinite(amt)) continue;
      if (ty.startsWith("deposit") || ty.startsWith("vklad")) { cash.deposits += Math.abs(amt); bump(iDate >= 0 ? r?.[iDate] : null, "dep", Math.abs(amt)); }
      else if ((ty.includes("withdraw") && !ty.includes("request")) || ty.startsWith("vyber")) { cash.withdrawals += Math.abs(amt); bump(iDate >= 0 ? r?.[iDate] : null, "wd", Math.abs(amt)); }
      else if (ty.includes("interest") || ty.includes("urok")) cash.interest += amt;
    }
  }
  if (Object.keys(byMonth).length) cash.byMonth = byMonth;
  trades.sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime)));
  return { accountCurrency, positions: [], reportDate, trades, cashSummary: cash };
}
