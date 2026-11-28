// Revolut trading "Account Statement" (PDF) parser.
// Reads "<CCY> Portfolio breakdown" (current holdings) and "<CCY> Transactions".
// The statement has no average cost, so it is reconstructed from the period's
// transactions when they fully explain the holding; otherwise left empty
// (the user can fill it in manually).

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const CCY_BY_SYMBOL = [["US$", "USD"], ["€", "EUR"], ["£", "GBP"], ["CHF", "CHF"], ["CZK", "CZK"], ["$", "USD"]];

// English-formatted amounts: "US$9,908.74", "-US$300", "€0", "12.21%"
export function money(s) {
  if (s == null) return NaN;
  let str = String(s).trim();
  const neg = str.startsWith("-");
  for (const [sym] of CCY_BY_SYMBOL) str = str.replace(sym, "");
  str = str.replace(/[,%\s-]/g, "");
  const n = Number(str);
  return Number.isFinite(n) ? (neg ? -n : n) : NaN;
}

function ccyOf(s) {
  const str = String(s || "");
  for (const [sym, ccy] of CCY_BY_SYMBOL) if (str.includes(sym)) return ccy;
  return null;
}

/**
 * @param lines {string[][]} text lines from the PDF (see pdfLines.js)
 */
export function parseRevolutLines(lines) {
  const holdings = [];
  const trades = {}; // symbol -> [{side, qty, value}]
  let section = null, sectionCcy = null;
  let cashByCcy = {};
  let reportDate = null;

  for (const l of lines) {
    const first = l[0] || "";
    const head = first.match(/^([A-Z]{3}) (Account summary|Portfolio breakdown|Transactions)$/);
    if (head) { sectionCcy = head[1]; section = head[2]; continue; }
    const gen = first.match(/^Generated on the (.+)$/);
    if (gen && !reportDate) { const d = new Date(gen[1]); if (!isNaN(d)) reportDate = d.toISOString(); }
    if (first === "Glossary" || first === "Account Statement") { section = null; continue; }

    if (section === "Portfolio breakdown") {
      if (first === "Cash value") cashByCcy[sectionCcy] = money(l[1]);
      const iIsin = l.findIndex((c) => ISIN.test(c));
      if (iIsin >= 1 && l.length >= iIsin + 4) {
        holdings.push({
          ticker: l[0],
          name: l.slice(1, iIsin).join(" ") || l[0],
          isin: l[iIsin],
          qty: money(l[iIsin + 1]),
          price: money(l[iIsin + 2]),
          value: money(l[iIsin + 3]),
          currency: ccyOf(l[iIsin + 2]) || sectionCcy,
        });
      }
    } else if (section === "Transactions") {
      // Date | Symbol | Type | Quantity | Price | Side | Value | Fees | Commission
      const iSide = l.findIndex((c) => c === "Buy" || c === "Sell");
      if (iSide >= 4 && /^Trade/.test(l[2] || "")) {
        const sym = l[1];
        (trades[sym] ||= []).push({ side: l[iSide], qty: money(l[3]), value: money(l[iSide + 1]) });
      }
    }
  }

  // average cost from the period's trades (average-cost method)
  const positions = holdings.map((h) => {
    let qty = 0, cost = 0;
    for (const t of trades[h.ticker] || []) {
      if (!Number.isFinite(t.qty)) continue;
      if (t.side === "Buy") { qty += t.qty; cost += t.value; }
      else if (qty > 0) { const avg = cost / qty; qty -= t.qty; cost -= avg * t.qty; if (qty < 1e-9) { qty = 0; cost = 0; } }
    }
    const matches = Math.abs(qty - h.qty) <= Math.max(1e-6, h.qty * 1e-6);
    return {
      ticker: h.ticker,
      brokerSymbol: h.ticker,
      name: h.name,
      isin: h.isin,
      category: "STOCK",
      qty: h.qty,
      avgPrice: matches && qty > 0 ? cost / qty : NaN,
      avgFromTrades: matches,
      currency: h.currency,
      statementPrice: h.price,
    };
  });

  const ccys = [...new Set(positions.map((p) => p.currency))];
  const accountCurrency = ccys.length === 1 ? ccys[0] : "USD";
  return { accountCurrency, positions, reportDate, cash: cashByCcy };
}

export async function parseRevolutPdf(file) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const { pdfToLines } = await import("./pdfLines.js");
  const lines = await pdfToLines(pdfjs, new Uint8Array(await file.arrayBuffer()));
  if (!lines.some((l) => /Portfolio breakdown$/.test(l[0] || ""))) {
    throw new Error("Revolut: v PDF nebyla nalezena sekce „Portfolio breakdown“.");
  }
  return parseRevolutLines(lines);
}
