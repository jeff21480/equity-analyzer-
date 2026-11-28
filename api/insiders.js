// GET /api/insiders?tickers=META,NVDA
// Recent insider transactions (SEC Form 4) per ticker: open-market purchases (P)
// and sales (S). Needs env SEC_CONTACT_EMAIL. Untested until deployed.
import { archiveBase, blocks, recentFilings, secHeaders, secJson, secText, val } from "./_lib/sec.js";

let tickerMap = null;
async function cikFor(ticker) {
  if (!tickerMap) {
    const d = await secJson("https://www.sec.gov/files/company_tickers.json");
    tickerMap = {};
    for (const v of Object.values(d)) tickerMap[String(v.ticker).toUpperCase()] = v.cik_str;
  }
  return tickerMap[ticker.toUpperCase().replace(/\..*$/, "")] || null;
}

async function form4(cik, filing) {
  // primaryDocument is the XSL-rendered path ("xslF345X05/doc.xml"); raw XML is the file name
  const file = filing.primary.split("/").pop();
  const xml = await secText(`${archiveBase(cik, filing.accession)}/${file}`);
  const owner = val(xml, "reportingOwner/reportingOwnerId/rptOwnerName");
  const title = val(xml, "reportingOwner/reportingOwnerRelationship/officerTitle");
  const isDir = val(xml, "reportingOwner/reportingOwnerRelationship/isDirector") === "1";
  const out = [];
  for (const t of blocks(xml, "nonDerivativeTransaction")) {
    const code = val(t, "transactionCoding/transactionCode");
    if (code !== "P" && code !== "S") continue; // only open-market buys / sells
    const shares = Number(val(t, "transactionAmounts/transactionShares")) || 0;
    const price = Number(val(t, "transactionAmounts/transactionPricePerShare")) || 0;
    out.push({
      owner,
      role: title || (isDir ? "Director" : ""),
      type: code === "P" ? "buy" : "sell",
      date: val(t, "transactionDate") || filing.filed,
      shares,
      price,
      value: shares * price,
      after: Number(val(t, "postTransactionAmounts/sharesOwnedFollowingTransaction")) || null,
      url: `${archiveBase(cik, filing.accession)}/${filing.primary}`,
    });
  }
  return out;
}

export default async function handler(req, res) {
  if (!secHeaders()) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const list = String(req.query.tickers || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const out = {};
  try {
    for (const tk of list) {
      const cik = await cikFor(tk);
      if (!cik) continue;
      const { filings } = await recentFilings(cik, "4", 8);
      const tx = [];
      for (const f of filings) {
        try { tx.push(...(await form4(cik, f))); } catch { /* skip one filing */ }
      }
      out[tk] = tx.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    }
    res.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=43200");
    res.status(200).json({ insiders: out });
  } catch (e) {
    res.status(502).json({ error: "sec_failed", detail: String(e.message || e) });
  }
}
