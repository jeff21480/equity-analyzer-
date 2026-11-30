// GET /api/fresh?ciks=0001067983,0001336528
// Fast-filed trades of the tracked investors (between their quarterly 13F reports):
//  - Schedule 13D / 13G (+ amendments): a stake above 5 % of a company (13D within days)
//  - Form 4 filed by the investor as a >10 % owner: buys / sells within 2 business days
// Data: SEC EDGAR (needs env SEC_CONTACT_EMAIL).
import { archiveBase, blocks, pad10, secHeaders, secJson, secText, val } from "./_lib/sec.js";

const STAKE = /^(SC 13[DG]|SCHEDULE 13[DG])(\/A)?$/;
const DAYS = 120;

let byCik = null; // company CIK -> ticker
async function tickerOfCik(cik) {
  if (!byCik) {
    const d = await secJson("https://www.sec.gov/files/company_tickers.json");
    byCik = {};
    for (const v of Object.values(d)) if (!byCik[v.cik_str]) byCik[v.cik_str] = String(v.ticker).toUpperCase();
  }
  return byCik[Number(cik)] || null;
}

// subject company of a 13D/13G from the filing's SGML header
async function stakeFiling(cik, f) {
  const base = archiveBase(cik, f.accession);
  const head = await secText(`${base}/${f.accession}-index-headers.html`);
  const txt = head.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
  const subj = txt.split(/SUBJECT COMPANY:/i)[1] || "";
  const name = (subj.match(/COMPANY CONFORMED NAME:\s*(.+)/i) || [])[1]?.trim() || "";
  const subjCik = (subj.match(/CENTRAL INDEX KEY:\s*(\d+)/i) || [])[1];
  if (!name || (subjCik && Number(subjCik) === Number(cik))) return []; // filed about the investor itself
  return [{
    kind: "stake", form: f.form, amended: /\/A$/.test(f.form), date: f.filed,
    company: name, ticker: subjCik ? await tickerOfCik(subjCik) : null,
    url: `${base}/${f.primary}`,
  }];
}

// Form 4 filed by the investor (as a >10 % owner): open-market buys / sells
async function form4(cik, f) {
  const base = archiveBase(cik, f.accession);
  const xml = await secText(`${base}/${f.primary.split("/").pop()}`);
  if (Number(val(xml, "issuer/issuerCik")) === Number(cik)) return []; // insiders of the investor's own company
  const company = val(xml, "issuer/issuerName");
  const ticker = val(xml, "issuer/issuerTradingSymbol").toUpperCase() || null;
  let shares = 0, value = 0, type = null, date = f.filed;
  for (const t of blocks(xml, "nonDerivativeTransaction")) {
    const code = val(t, "transactionCoding/transactionCode");
    if (code !== "P" && code !== "S") continue;
    const sh = Number(val(t, "transactionAmounts/transactionShares")) || 0;
    const px = Number(val(t, "transactionAmounts/transactionPricePerShare")) || 0;
    const sign = code === "P" ? 1 : -1;
    shares += sign * sh; value += sign * sh * px;
    date = val(t, "transactionDate") || date;
  }
  if (!shares) return [];
  type = shares > 0 ? "buy" : "sell";
  return [{ kind: "trade", form: "4", type, date, company, ticker, shares: Math.abs(shares), value: Math.abs(value), url: `${base}/${f.primary}` }];
}

async function forInvestor(cik) {
  const sub = await secJson(`https://data.sec.gov/submissions/CIK${pad10(cik)}.json`);
  const r = sub.filings?.recent || {};
  const since = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10);
  const picks = [];
  for (let i = 0; i < (r.form || []).length && picks.length < 8; i++) {
    if (r.filingDate[i] < since) break;
    const form = r.form[i];
    if (STAKE.test(form) || form === "4") picks.push({ form, accession: r.accessionNumber[i], filed: r.filingDate[i], primary: r.primaryDocument[i] });
  }
  const out = [];
  for (const f of picks) {
    try { out.push(...(f.form === "4" ? await form4(cik, f) : await stakeFiling(cik, f))); } catch { /* skip one filing */ }
  }
  return out;
}

export default async function handler(req, res) {
  if (!secHeaders()) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const ciks = String(req.query.ciks || "").split(",").map((s) => s.replace(/\D/g, "")).filter(Boolean).slice(0, 5);
  const fresh = {};
  for (const cik of ciks) {
    try { fresh[cik] = await forInvestor(cik); } catch { fresh[cik] = []; }
  }
  res.setHeader("Cache-Control", "s-maxage=10800, stale-while-revalidate=21600");
  res.status(200).json({ fresh });
}
