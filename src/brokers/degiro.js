// DEGIRO "Přehled portfolia" / "Portfolio overview" (PDF): current holdings with quantity,
// closing price and value. It has no purchase prices (those come from the Transactions export),
// so profit/loss stays empty until then. Positions are identified by ISIN → ticker (KNOWN, then
// a lookup on the server via /api/quotes?isin=…), unknown ones keep the statement price.

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const num = (s) => {
  const t = String(s ?? "").replace(/\s| /g, "");
  if (!/\d/.test(t)) return NaN; // "" must not count as 0
  const v = Number(/,\d{1,6}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(v) ? v : NaN;
};

// frequent ISINs → app symbol (the server lookup covers the rest)
const KNOWN = {
  US02079K3059: "GOOGL", US02079K1079: "GOOG", US8740391003: "TSM", NL0010273215: "ASML.NL", US0231351067: "AMZN",
  US67066G1040: "NVDA", US0378331005: "AAPL", US5949181045: "MSFT", US30303M1027: "META", US88160R1014: "TSLA",
  US11135F1012: "AVGO", US0079031078: "AMD", US69608A1088: "PLTR", US64110L1061: "NFLX", US5324571083: "LLY",
  US46625H1005: "JPM", US92826C8394: "V", US57636Q1040: "MA", US0846707026: "BRK.B", US7170811035: "PFE",
  CH0454664001: "ABTC.CH", IE00B5BMR087: "CSPX.UK", IE00BK5BQT80: "VWRA.UK", IE00B4L5Y983: "IWDA.UK",
  IE00B53SZB19: "CNDX.UK", IE00BFMXXD54: "VUAA.UK", IE00B3RBWM25: "VWRL.UK", DE0007164600: "SAP.DE",
  FR0000121014: "MC.FR", DE000PAG9113: "P911.DE",
};

// pdf.js items with their position; the overview is printed rotated (landscape), so rows can run
// along either axis – the axis is found from the ISIN cells (they differ along the row axis).
async function pdfItems(file) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfItemsFrom(pdfjs, new Uint8Array(await file.arrayBuffer()));
}

export async function pdfItemsFrom(pdfjs, data) {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    pages.push(tc.items.map((it) => ({ s: String(it.str || "").trim(), x: it.transform[4], y: it.transform[5] })).filter((i) => i.s));
  }
  return pages;
}

export function parseDegiroItems(pages) {
  const positions = [];
  let reportDate = null, cash = null, accountCurrency = "EUR";
  for (const items of pages) {
    for (const it of items) {
      const m = it.s.match(/(\d{2})-(\d{2})-(\d{4})$/);
      if (m && /portfolio|portfolia/i.test(it.s)) reportDate = `${m[3]}-${m[2]}-${m[1]}`;
      const t = it.s.match(/hodnota v ([A-Z]{3})|value in ([A-Z]{3})/i);
      if (t) accountCurrency = (t[1] || t[2]).toUpperCase();
    }
    const isins = items.filter((i) => ISIN.test(i.s));
    if (!isins.length) continue;
    // row axis: the coordinate that changes between ISIN cells (y on a normal page, x on a rotated one)
    const spreadX = Math.max(...isins.map((i) => i.x)) - Math.min(...isins.map((i) => i.x));
    const spreadY = Math.max(...isins.map((i) => i.y)) - Math.min(...isins.map((i) => i.y));
    const rowAxis = isins.length > 1 && spreadX > spreadY ? "x" : "y";
    const colAxis = rowAxis === "x" ? "y" : "x";
    // reading direction within a row: from the "Produkt" header towards "Symbol/ISIN"
    const hProd = items.find((i) => /^(produkt|product)$/i.test(i.s));
    const hSym = items.find((i) => /^symbol\/isin$/i.test(i.s));
    const dir = hProd && hSym ? Math.sign(hSym[colAxis] - hProd[colAxis]) || 1 : rowAxis === "x" ? 1 : 1;
    const rowOf = (anchor) => items.filter((i) => Math.abs(i[rowAxis] - anchor[rowAxis]) <= 3).sort((a, b) => dir * (a[colAxis] - b[colAxis]));

    for (const isin of isins) {
      const cells = rowOf(isin).map((c) => c.s);
      const k = cells.indexOf(isin.s);
      const name = cells.slice(0, k).join(" ").trim();
      const rest = cells.slice(k + 1);
      const ci = rest.findIndex((c) => /^[A-Z]{3}$/.test(c) || /^[A-Z]{3}\s+[\d\s.,-]+$/.test(c));
      const nums = rest.slice(0, ci < 0 ? rest.length : ci).map(num).filter(Number.isFinite);
      const [qty, close] = nums;
      let ccy = ci >= 0 ? rest[ci].slice(0, 3) : accountCurrency;
      const after = ci >= 0 ? [rest[ci].slice(3), ...rest.slice(ci + 1)].map(num).filter(Number.isFinite) : [];
      const valueLocal = after[0], valueAcc = after[1] ?? after[0];
      if (!(qty > 0) || !Number.isFinite(close)) continue;
      if (/^GBX$/i.test(ccy)) ccy = "GBX";
      positions.push({
        isin: isin.s, name: name.replace(/\.\.\.$/, "").replace(/\s+-\s+[A-Z]$/, ""), qty, currency: ccy === "GBX" ? "GBP" : ccy,
        statementPrice: ccy === "GBX" ? close / 100 : close,
        statementFx: Number.isFinite(valueAcc) && Number.isFinite(valueLocal) && valueLocal ? valueAcc / valueLocal : NaN,
        valueAcc, avgPrice: NaN, investedAcc: NaN, lots: [],
      });
    }
    // cash row ("CASH & CASH FUND & FTX CASH (EUR)")
    const cashCell = items.find((i) => /^cash\s*&/i.test(i.s));
    if (cashCell) {
      const c = (cashCell.s.match(/\(([A-Z]{3})\)/) || [])[1] || accountCurrency;
      const vals = rowOf(cashCell).map((x) => num(x.s.replace(/^[A-Z]{3}\s*/, ""))).filter(Number.isFinite);
      const v = vals[vals.length - 1];
      if (v > 0) cash = { ...(cash || {}), [c]: Math.round(v * 100) / 100 };
    }
  }
  if (!positions.length) throw new Error("DEGIRO: v PDF nebyly nalezeny žádné pozice (čekáme „Přehled portfolia“).");
  return { accountCurrency, positions, reportDate, cash, trades: [] };
}

// ISIN → ticker: built-in list, then the server (Yahoo search). Unknown → a short name.
export async function resolveIsins(positions) {
  const unknown = positions.filter((p) => !KNOWN[p.isin]).map((p) => p.isin);
  let found = {};
  if (unknown.length) {
    try {
      const r = await fetch(`/api/quotes?isin=${encodeURIComponent(unknown.join(","))}`);
      if (r.ok && (r.headers.get("content-type") || "").includes("json")) found = (await r.json()).map || {};
    } catch { /* offline – keep names */ }
  }
  return positions.map((p) => {
    const sym = KNOWN[p.isin] || found[p.isin];
    const fallback = (p.name || p.isin).split(/\s+/)[0].replace(/[^A-Z0-9]/gi, "").slice(0, 6).toUpperCase() || p.isin;
    const ticker = sym || fallback;
    return { ...p, ticker: ticker.replace(/\.US$/, ""), brokerSymbol: sym || p.isin };
  });
}

export async function parseDegiroPdf(file) {
  const res = parseDegiroItems(await pdfItems(file));
  res.positions = await resolveIsins(res.positions);
  return res;
}
