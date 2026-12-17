// Revolut crypto account statement (PDF, "Výpis z účtu s kryptoměnami" / "Crypto account statement").
// Holdings come from "Rozpis portfolia" (values in CZK); purchase prices and realised results are
// rebuilt from "Transakce" + "Odměny ze stakingu" with FIFO lots, everything converted to CZK.
// Amounts in EUR/USD are converted with the year's unified rate (jednotný kurz) when known,
// otherwise with today's rate.
import { yearRate } from "../lib/tax.js";

// Czech-formatted amounts: "1 380 956,45 CZK", "94 600,16€", "0,00$", "325 001,094792"
const CCY = [["CZK", "CZK"], ["€", "EUR"], ["$", "USD"], ["£", "GBP"], ["EUR", "EUR"], ["USD", "USD"]];
export function czNum(s) {
  if (s == null) return NaN;
  let str = String(s).replace(/[\s  ]/g, "");
  for (const [sym] of CCY) str = str.replace(sym, "");
  str = str.replace(/[A-Z]+$/, "");
  // "1,234.56" (English statement) vs "1234,56" (Czech)
  if (/,\d{3}(\.|$)/.test(str) && str.includes(".")) str = str.replace(/,/g, "");
  else str = str.replace(",", ".");
  const n = Number(str);
  return Number.isFinite(n) ? n : NaN;
}
const ccyOf = (s) => { const str = String(s || ""); for (const [sym, c] of CCY) if (str.includes(sym)) return c; return null; };

// "17. 1. 2025 13:25:15" or "Jan 17, 2025, 1:25:15 PM" → ISO
export function czDate(s) {
  const m = String(s || "").match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0))).toISOString();
  const d = new Date(String(s || ""));
  return isNaN(d) ? null : d.toISOString();
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}/.test(String(s || "")) || /\d{1,2}\.\s*\d{1,2}\.\s*\d{4}/.test(String(s || "")) || /\b(19|20)\d{2}\b.*\d{1,2}:\d{2}/.test(String(s || ""));

// text without diacritics, lower case, no trailing colon → "Rozpis portfólia:" = "rozpis portfolia"
export const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s:]+$/, "").replace(/\s+/g, " ").trim();

const TYPES = [
  [/^(nakup|buy|kupa|bought)$/, "buy"],
  [/^(prodej|sell|predaj|sold)$/, "sell"],
  [/(odmen|reward|airdrop|cashback|bonus)/, "reward"],
  [/^(prijem|receive|received|prijatie|deposit|transfer in|vklad|prichozi prevod)$/, "receive"],
  [/^(odeslani|send|sent|odoslanie|withdrawal|transfer out|vyber|odchozi prevod)$/, "send"],
  [/^(staking|stake|unstake|unstaking|zruseni stakingu|zrusenie stakingu)$/, "move"], // stays in the account
];
const typeOf = (s) => { const p = plain(s); for (const [re, t] of TYPES) if (re.test(p)) return t; return null; };
const SYM = /^[A-Z0-9]{1,12}$/;

/**
 * @param lines {string[][]} text lines from the PDF (see pdfLines.js)
 * @param rate (ccy, year) → CZK per unit
 */
export function parseRevolutCryptoLines(lines, rate = (ccy, year) => yearRate(ccy, year).k) {
  const names = {};
  const holdings = [];
  const events = [];
  let section = null, reportDate = null;
  for (const l of lines) {
    const first = String(l[0] ?? "").trim();
    const pf = plain(first);
    const gen = first.match(/^(?:Vygenerováno dne|Vygenerované dňa|Generated on(?: the)?)\s+(.+)$/i);
    if (gen && !reportDate) reportDate = czDate(gen[1]);
    if (/^(prehled uctu|account summary|prehlad uctu)$/.test(pf)) { section = "summary"; continue; }
    if (/^(rozpis portfolia|portfolio breakdown|prehled portfolia|vypis portfolia|portfolio|portfolio statement|portfolio overview|drzena aktiva|aktiva|holdings|assets|zustatky|balances)$/.test(pf)) { section = "holdings"; continue; }
    if (/^(transakce|transactions|transakcie)$/.test(pf)) { section = "tx"; continue; }
    if (/^(odmeny ze stakingu|staking rewards|odmeny zo stakingu)$/.test(pf)) { section = "tx"; continue; }
    if (/^(vypis|statement)\s+[a-z]{3}$/.test(pf)) { section = null; continue; } // the cash accounts after the crypto part
    if (/^Symbol$/i.test(first)) continue;
    if (section === "summary" && SYM.test(first) && l.length >= 3 && !/\d/.test(l[1] || "")) names[first] = l[1];
    if (section === "holdings" && SYM.test(first) && l.length >= 4) {
      // with a name column: Symbol, Název, Množství, Cena, Hodnota; portfolio statement without it: Symbol, Množství, Cena, Hodnota
      const o = Number.isFinite(czNum(l[1])) && !/[a-z]{3,}/i.test(String(l[1]).replace(/CZK|EUR|USD/g, "")) ? 0 : 1;
      if (l.length >= 4 + o) {
        const qty = czNum(l[1 + o]), value = czNum(l[3 + o]);
        if (Number.isFinite(qty) && qty > 0) holdings.push({ sym: first, name: o ? l[1] : first, qty, price: czNum(l[2 + o]), value, ccy: ccyOf(l[3 + o]) || "CZK" });
      }
    }
    // transaction rows are recognised by their shape (Symbol, Typ, …, Datum) anywhere, not only under a "Transakce" heading
    if (section !== "holdings" && SYM.test(first) && l.length >= 4 && typeOf(l[1])) {
      const type = typeOf(l[1]);
      const last = l[l.length - 1] instanceof Date ? l[l.length - 1].toISOString() : l[l.length - 1];
      const date = czDate(last);
      if (!type || !date || !isDate(last)) continue;
      const qty = czNum(l[2]);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (type === "reward") { events.push({ sym: first, type, qty, date, value: 0, fee: 0 }); continue; }
      if (l.length < 7) continue;
      const year = Number(date.slice(0, 4));
      const toCzk = (cell) => { const v = czNum(cell); const c = ccyOf(cell) || "CZK"; return v * (c === "CZK" ? 1 : rate(c, year)); };
      events.push({ sym: first, type, qty, date, value: toCzk(l[4]), fee: toCzk(l[5]) || 0, ccy: ccyOf(l[4]) || "CZK" });
    }
  }

  // FIFO lots per coin (CZK cost incl. purchase fees); sales give realised results
  events.sort((a, b) => a.date.localeCompare(b.date));
  const lots = {}, closed = [], lastPx = {};
  let fees = 0;
  const take = (sym, qty) => { // removes qty from the oldest lots → { cost, opened (latest lot date used), known }
    const q = lots[sym] || [];
    let left = qty, cost = 0, opened = null;
    while (left > 1e-12 && q.length) {
      const l = q[0], t = Math.min(l.qty, left);
      cost += l.cost * (t / l.qty);
      if (!opened || l.date > opened) opened = l.date;
      l.cost -= l.cost * (t / l.qty); l.qty -= t; left -= t;
      if (l.qty <= 1e-12) q.shift();
    }
    // fees are sometimes taken from the coins, sometimes not → a small shortfall still counts as known
    return { cost, opened, known: left <= Math.max(1e-9, qty * 0.03) };
  };
  for (const e of events) {
    const q = (lots[e.sym] ||= []);
    if ((e.type === "buy" || e.type === "sell") && e.value > 0) lastPx[e.sym] = { px: e.value / e.qty, date: e.date };
    // the value is what was paid, fee included; the fee is taken out of the coins bought
    if (e.type === "buy") { q.push({ qty: e.value > 0 ? e.qty * Math.max(0, 1 - e.fee / e.value) : e.qty, cost: e.value, date: e.date }); fees += e.fee; }
    else if (e.type === "receive") q.push({ qty: e.qty, cost: e.value, date: e.date });
    else if (e.type === "reward") q.push({ qty: e.qty, cost: 0, date: e.date, reward: true });
    else if (e.type === "send") take(e.sym, e.qty);
    else if (e.type === "sell") {
      fees += e.fee;
      const r = take(e.sym, e.qty);
      const pl = r.known ? e.value - e.fee - r.cost : NaN;
      closed.push({
        ticker: e.sym, brokerSymbol: `${e.sym}-USD`, name: names[e.sym] || e.sym, side: "BUY", dir: "long", crypto: true,
        openTime: r.known ? r.opened : null, closeTime: e.date, qty: e.qty,
        openPrice: r.known ? r.cost / e.qty : NaN, closePrice: e.value / e.qty, currency: "CZK",
        pl, gross: r.known ? e.value - r.cost : NaN, fees: e.fee, costAcc: r.known ? r.cost : NaN,
        priceEffect: r.known ? e.value - r.cost : NaN, fxEffect: 0,
      });
    }
  }

  // no "Rozpis portfolia" (Excel/CSV export, or a statement without it) → holdings are what the lots leave
  if (!holdings.length) {
    for (const [sym, q] of Object.entries(lots)) {
      const qty = q.reduce((s, l) => s + l.qty, 0);
      if (!(qty > 1e-9)) continue;
      const px = lastPx[sym]?.px;
      holdings.push({ sym, name: names[sym] || sym, qty, price: px, value: Number.isFinite(px) ? px * qty : NaN, ccy: "CZK" });
      if (!reportDate || (lastPx[sym]?.date && lastPx[sym].date > reportDate)) reportDate = lastPx[sym]?.date || reportDate;
    }
  }
  if (!reportDate && events.length) reportDate = events[events.length - 1].date;

  // holdings worth less than 1 CZK are leftovers after a sale ("dust") → left out
  const positions = holdings.filter((h) => !(Number.isFinite(h.value) && h.value < 1)).map((h) => {
    let q = lots[h.sym] || [];
    const lotQty = q.reduce((s, l) => s + l.qty, 0);
    // small differences (fees sometimes paid in coins, rounding) → lots scaled to the real holding
    const matches = lotQty > 0 && Math.abs(lotQty - h.qty) <= Math.max(1e-6, h.qty * 0.03);
    if (matches) q = q.map((l) => ({ ...l, qty: l.qty * (h.qty / lotQty) }));
    const cost = q.reduce((s, l) => s + l.cost, 0);
    const price = Number.isFinite(h.value) && h.qty > 0 ? h.value / h.qty : h.price;
    return {
      ticker: h.sym, brokerSymbol: `${h.sym}-USD`, name: names[h.sym] || h.name || h.sym, category: "CRYPTO",
      qty: h.qty, avgPrice: matches && h.qty > 0 ? cost / h.qty : NaN, avgFromTrades: matches,
      currency: "CZK", statementPrice: price,
      lots: matches ? q.map((l) => ({ date: l.date, qty: l.qty, price: l.qty > 0 ? l.cost / l.qty : 0, side: "BUY" })) : [],
    };
  });
  const cashSummary = { fees, taxes: 0, dividends: 0, interest: 0, deposits: 0, withdrawals: 0, byMonth: {} }; // crypto pays no dividends
  return { accountCurrency: "CZK", positions, reportDate, cash: null, trades: closed, cashSummary };
}

export async function parseRevolutCryptoPdf(file) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const { pdfToLines } = await import("./pdfLines.js");
  const hard = (msg) => Object.assign(new Error(msg), { hard: true }); // shown as is, also when uploaded under "Revolut"
  let lines;
  try { lines = await pdfToLines(pdfjs, new Uint8Array(await file.arrayBuffer())); }
  catch (e) {
    if (/password/i.test(e?.name || e?.message || "")) throw hard("PDF je zamčené heslem – v Revolutu ho stáhněte znovu bez hesla, nebo ho otevřete a uložte (vytiskněte) jako nové PDF");
    throw hard("PDF se nepodařilo otevřít – je možná poškozené nebo nedostažené. Stáhněte ho z Revolutu prosím znovu");
  }
  // a photo / scan / screenshot saved as PDF has no text to read
  if (lines.filter((l) => l.join("").trim()).length < 3) throw hard("V tomhle PDF není žádný text – je to nejspíš obrázek (fotka, snímek obrazovky nebo „tisk“ jako obrázek). Stáhněte v Revolutu přímo výpis: Krypto → … → Výpisy → Výpis z účtu → PDF, nebo zvolte Excel");
  const all = plain(lines.map((l) => l.join(" ")).join("\n"));
  const hasSection = lines.some((l) => /^(rozpis portfolia|portfolio breakdown|prehled portfolia|vypis portfolia|portfolio|portfolio statement|portfolio overview|drzena aktiva|aktiva|holdings|assets|zustatky|balances|transakce|transactions|transakcie)$/.test(plain(l[0])));
  const top = plain(lines.slice(0, 15).map((l) => l.join(" ")).join("\n")); // the title ("Výpis z účtu s kryptoměnami", "Crypto account statement")
  let isCrypto = /krypto|crypto/.test(top) && hasSection;
  // no recognised title/heading → still crypto when the rows look like crypto transactions (Symbol, Nákup/Buy, …, datum)
  if (!isCrypto && !/portfolio breakdown/.test(all)) {
    const r = parseRevolutCryptoLines(lines);
    if (r.positions.length || r.trades.length) return r;
  }
  if (!isCrypto) {
    if (/portfolio breakdown/.test(all)) throw new Error("Tohle je výpis akcií z Revolutu – nahrajte ho u „Revolut“, ne u „Revolut Krypto“");
    throw new Error("Revolut Krypto: v PDF nebyl nalezen výpis z účtu s kryptoměnami");
  }
  const r = parseRevolutCryptoLines(lines);
  if (!r.positions.length && !r.trades.length) throw new Error("Revolut Krypto: ve výpisu jsme nenašli žádné kryptoměny ani obchody – zkuste výpis za delší období (od prvního nákupu)");
  return r;
}

const FIAT = new Set(["CZK", "EUR", "USD", "GBP", "PLN", "CHF", "HUF", "RON", "SEK", "NOK", "DKK", "BGN", "JPY", "AUD", "CAD"]);
const numOf = (v) => (typeof v === "number" ? v : czNum(v));

// Revolut crypto Excel / CSV export → the same line layout as the PDF ("Transactions" table).
// New export: Symbol, Type, Quantity, Price, Value, Fees, Date (also Czech / Slovak headers).
// Older Revolut account export: Type, Product, Started Date, Completed Date, Description, Amount, Currency, Fiat amount, …
export function parseRevolutCryptoSheets(sheets) {
  for (const rows of Object.values(sheets || {})) {
    const hi = rows.findIndex((r) => { const c = (r || []).map(plain); return c.includes("symbol") && c.some((h) => /^(type|typ)$/.test(h)) && c.some((h) => /^(quantity|mnozstvi|mnozstvo|amount)$/.test(h)); });
    if (hi >= 0) {
      const h = rows[hi].map(plain);
      const col = (re) => h.findIndex((x) => re.test(x));
      const C = { sym: col(/^symbol$/), type: col(/^(type|typ)$/), qty: col(/^(quantity|mnozstvi|mnozstvo|amount)$/), price: col(/^(price|cena)/), value: col(/^(value|hodnota)/),
        fee: col(/^(fees?|poplatk)/), date: col(/^(date|datum)/), ccy: col(/^(currency|mena)$/) };
      const cell = (r, i) => { const v = i >= 0 ? r[i] : ""; if (C.ccy >= 0 && typeof v === "number") return `${v} ${String(r[C.ccy] || "").trim()}`; return v instanceof Date ? v.toISOString() : String(v ?? ""); };
      const lines = [["Transactions"]];
      for (const r of rows.slice(hi + 1)) {
        if (!r || !String(r[C.sym] ?? "").trim()) continue;
        lines.push([String(r[C.sym]).trim().toUpperCase(), String(r[C.type] ?? ""), String(Math.abs(numOf(r[C.qty]))), cell(r, C.price), cell(r, C.value), cell(r, C.fee) || "0", cell(r, C.date)]);
      }
      return finish(parseRevolutCryptoLines(lines));
    }
    const ho = rows.findIndex((r) => { const c = (r || []).map(plain); return c.includes("product") && c.includes("currency") && c.includes("amount") && c.some((x) => x.startsWith("fiat amount")); });
    if (ho >= 0) {
      const h = rows[ho].map(plain);
      const C = { type: h.indexOf("type"), date: h.indexOf("completed date") >= 0 ? h.indexOf("completed date") : h.indexOf("started date"), amt: h.indexOf("amount"), ccy: h.indexOf("currency"),
        fiat: h.indexOf("fiat amount (inc. fees)") >= 0 ? h.indexOf("fiat amount (inc. fees)") : h.indexOf("fiat amount"), base: h.indexOf("base currency"), state: h.indexOf("state") };
      const lines = [["Transactions"]];
      for (const r of rows.slice(ho + 1)) {
        const sym = String(r?.[C.ccy] ?? "").trim().toUpperCase();
        if (!sym || FIAT.has(sym)) continue;
        if (C.state >= 0 && r[C.state] && !/completed|dokonc/.test(plain(r[C.state]))) continue;
        const amt = numOf(r[C.amt]); if (!Number.isFinite(amt) || !amt) continue;
        const ty = plain(r[C.type]);
        const kind = /exchange|smena|buy|sell/.test(ty) ? (amt > 0 ? "Buy" : "Sell") : /reward|cashback|odmen|bonus/.test(ty) ? "Reward" : amt > 0 ? "Receive" : "Send";
        const fiat = Math.abs(numOf(r[C.fiat]) || 0), base = String(r[C.base] ?? "").trim().toUpperCase() || "CZK";
        const d = r[C.date] instanceof Date ? r[C.date].toISOString() : String(r[C.date] ?? "");
        lines.push([sym, kind, String(Math.abs(amt)), "", `${fiat} ${base}`, `0 ${base}`, d]);
      }
      return finish(parseRevolutCryptoLines(lines));
    }
  }
  throw new Error("Revolut Krypto: v souboru nejsou sloupce Symbol / Type / Quantity – stáhněte v Revolutu u Krypta výpis transakcí (Excel/CSV), nebo výpis z účtu v PDF");
}
function finish(r) {
  if (!r.positions.length && !r.trades.length) throw new Error("Revolut Krypto: v souboru jsme nenašli žádné nákupy kryptoměn – zkuste výpis za delší období (od prvního nákupu)");
  return r;
}
