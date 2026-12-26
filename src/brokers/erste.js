// Erste Premier / Česká spořitelna – "Přehled portfolia · Výpis z majetkového účtu" (PDF).
// It lists what is held today: podílové fondy (Sporobond, Universum…), dluhopisy (bank bonds,
// reverse convertibles, autocalls) and possibly akcie. Every product row has
// Produkt / ISIN · Počet CP · Cena + Měna · Investovaná částka · Aktuální hodnota (bonds: incl. AÚV) ·
// Nerealizovaný zisk · Vyplacené dividendy / kupony.
// Funds and bonds have no live market price in the app → they keep the statement value
// (brokerSymbol "#ISIN" = never asked for a quote). Personal data (owner, address, account number)
// is never read.

import { pdfItemsFrom, resolveIsins } from "./degiro.js";

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const NUM = /^-?\d{1,3}( \d{3})*(\.\d+)?$/; // "2 134 123.13", "0.363", "-986.00"
const DATE = /^\d{2}\.\d{2}\.\d{4}$/;
const num = (s) => Number(String(s).replace(/\s/g, ""));
const r2 = (v) => Math.round(v * 100) / 100;

// one item can hold two numbers glued together by the PDF ("1.001 258 790.00" = 1.00 ks × 1 258 790.00)
// → every split where both halves are valid numbers; the one whose qty × price fits the value best wins
function splitPair(s, target) {
  let best = null;
  for (let i = 1; i < s.length; i++) {
    const a = s.slice(0, i).trim(), b = s.slice(i).trim();
    if (!NUM.test(a) || !NUM.test(b)) continue;
    const err = target > 0 ? Math.abs(num(a) * num(b) / target - 1) : 0;
    if (!best || err < best.err) best = { qty: num(a), price: num(b), err };
  }
  return best;
}

// visual lines of a page: items with (almost) the same y, left → right
function linesOf(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => b.y - a.y)) {
    const row = rows.find((r) => Math.abs(r.y - it.y) <= 2);
    if (row) row.cells.push(it); else rows.push({ y: it.y, cells: [it] });
  }
  for (const r of rows) r.cells.sort((a, b) => a.x - b.x);
  return rows;
}

const sectionKind = (s) =>
  /DLUHOPIS|DLUHOV/i.test(s) ? "BOND"
  : /PODÍLOV|KOLEKTIVN|FOND/i.test(s) ? "FUND"
  : /AKCIE|ETF/i.test(s) ? "STOCK"
  : /PRÉMIOV|VKLAD/i.test(s) ? "DEPOSIT"
  : null;

export function parseErsteItems(pages) {
  const text = pages.flat().map((i) => i.s).join(" ");
  if (!/Výpis z majetkového účtu|Přehled portfolia/i.test(text) || !/Česká spořitelna|ERSTE/i.test(text))
    throw new Error("Erste Premier: tohle nevypadá jako „Přehled portfolia – Výpis z majetkového účtu“ od České spořitelny.");
  const dm = text.match(/Výpis ke dni\s+(\d{2})\.(\d{2})\.(\d{4})/);
  const reportDate = dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : null;

  const positions = [];
  const accountFees = [];
  let kind = null, feeSec = false;
  for (const items of pages) {
    const lines = linesOf(items);
    let block = null; // product being read: its lines until the ISIN line
    for (const ln of lines) {
      const left = ln.cells.filter((c) => c.x < 150).map((c) => c.s).join(" ").trim();
      const right = ln.cells.filter((c) => c.x >= 150);
      // section header in capitals ("DLUHOPISY A DLUHOVÉ CENNÉ PAPÍRY")
      if (left && left === left.toUpperCase() && /[A-ZÁ-Ž]{5}/.test(left) && !right.length) {
        if (/SPRÁVA|VYSVĚTLIV|SLOŽENÍ|PODÍLOV|DLUHOPIS|AKCIE/i.test(left)) feeSec = /SPRÁVA/i.test(left);
        const k = sectionKind(left);
        if (k || /SPRÁVA|VYSVĚTLIV|SLOŽENÍ/i.test(left)) { kind = k; block = null; }
        continue;
      }
      // "SPRÁVA MAJETKOVÉHO ÚČTU": 31.03.2026 | 02.04.2026 | Cena za vedení investic | 101.61 | uhrazeno
      if (feeSec) {
        const cs = ln.cells.map((c) => c.s);
        const amt = cs.find((s, i) => i >= 2 && NUM.test(s));
        if (DATE.test(cs[0] || "") && amt) {
          const label = cs.filter((s) => /[a-zá-ž]{3}/i.test(s) && !/uhrazen|neuhrazen/i.test(s)).join(" ");
          accountFees.push({ date: cs[0].split(".").reverse().join("-"), amount: num(amt), ccy: "CZK", label: label || "Poplatek" });
        }
        continue;
      }
      if (!kind) continue;
      if (/^(Produkt|ISIN)$/i.test(left) || /^Celkem/i.test(left)) { block = null; continue; }
      const nums = right.filter((c) => NUM.test(c.s) || /^-?[\d .]+$/.test(c.s)).filter((c) => !DATE.test(c.s));
      // first line of a product: its name on the left and the numbers on the right
      if (left && !ISIN.test(left) && nums.length >= 3) {
        block = { name: [left], nums: nums.map((c) => c.s), ccy: null, maturity: null, kind };
        continue;
      }
      if (!block) continue;
      for (const c of right) {
        if (/^[A-Z]{3}$/.test(c.s)) block.ccy = c.s;
        else if (DATE.test(c.s)) block.maturity = c.s.split(".").reverse().join("-");
      }
      if (ISIN.test(left)) {
        const p = toPosition(block, left);
        if (p) positions.push(p);
        block = null;
      } else if (left) block.name.push(left); // "European Equity", "02/2027" – the rest of the name
    }
  }
  // the same short label twice (two "Prémiový dluhopis…") → told apart by the end of the ISIN
  const seen = {};
  for (const p of positions) if (p.noQuote) seen[p.ticker] = (seen[p.ticker] || 0) + 1;
  for (const p of positions) if (p.noQuote && seen[p.ticker] > 1) p.ticker = `${p.ticker}-${p.isin.slice(-4)}`;
  if (!positions.length) throw new Error("Erste Premier: ve výpisu nebyly nalezeny žádné fondy ani dluhopisy.");
  return { accountCurrency: "CZK", positions, reportDate, cash: null, trades: [], accountFees };
}

function toPosition(b, isin) {
  const v = b.nums;
  // expected order: qty, price, invested, value, profit, profit %, paid (dividends / coupons, may be empty)
  let qty, price, rest;
  if (NUM.test(v[0]) && NUM.test(v[1]) && v.length >= 6) {
    qty = num(v[0]); price = num(v[1]); rest = v.slice(2);
  } else {
    // qty and price glued into one item → value is one column earlier
    const sp = splitPair(v[0], num(v[2]));
    if (!sp) return null;
    qty = sp.qty; price = sp.price; rest = v.slice(1);
  }
  const invested = num(rest[0]), value = num(rest[1]), paid = rest.length >= 5 ? num(rest[4]) : 0;
  if (!(qty > 0) || !Number.isFinite(value)) return null; // sold out / matured (qty 0)
  const ccy = b.ccy || "CZK";
  const name = b.name.join(" ").replace(/\s+/g, " ").trim();
  const category = b.kind === "DEPOSIT" ? "BOND" : b.kind;
  const offline = category !== "STOCK";
  return {
    isin, name, qty, currency: ccy, category,
    // the statement value (bonds: incl. accrued interest AÚV) per piece – what the bank would show
    statementPrice: value / qty,
    marketPrice: price,
    avgPrice: Number.isFinite(invested) ? invested / qty : NaN,
    statementFx: ccy === "CZK" ? 1 : NaN,
    valueAcc: ccy === "CZK" ? value : NaN,
    paidIncome: paid > 0 ? r2(paid) : 0,
    maturity: b.maturity || null,
    lots: [],
    ...(offline ? { ticker: shortTicker(name, isin), brokerSymbol: `#${isin}`, noQuote: true } : {}),
  };
}

// readable short label for the ticker pill: "Sporobond" → SPOROBOND, "Podřízený dluhopis ČS / 2035" → PODRIZENY…
function shortTicker(name, isin) {
  const w = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const t = (w[0] || "").slice(0, 10);
  return t.length >= 3 ? t : isin;
}

async function pdfItems(file) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfItemsFrom(pdfjs, new Uint8Array(await file.arrayBuffer()));
}

export async function parseErstePdf(file) {
  const res = parseErsteItems(await pdfItems(file));
  const stocks = res.positions.filter((p) => !p.noQuote);
  if (stocks.length) {
    const done = await resolveIsins(stocks);
    res.positions = res.positions.map((p) => (p.noQuote ? p : done.find((d) => d.isin === p.isin) || p));
  }
  return res;
}
