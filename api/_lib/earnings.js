// Quarterly results report for one US company (free sources):
//  • SEC XBRL "company concept" API – revenue, net income, diluted EPS per quarter (from 10-Q / 10-K)
//  • Finnhub /stock/earnings – EPS actual vs analysts' estimate (last 4 quarters)
//  • SEC submissions – links to the latest earnings press release (8-K item 2.02), 10-Q and 10-K
import { secHeaders, secJson, pad10, archiveBase } from "./sec.js";
import { fh, finnhubKey, usBase } from "./finnhub.js";

let tickers = null;
async function cikOf(sym) {
  if (!tickers) {
    const d = await secJson("https://www.sec.gov/files/company_tickers.json");
    tickers = {};
    for (const v of Object.values(d)) tickers[String(v.ticker).toUpperCase()] = { cik: v.cik_str, name: v.title };
  }
  const b = usBase(sym).replace(".", "-");
  return tickers[b] || tickers[usBase(sym)] || null;
}

// quarterly values of the first tag that exists; Q4 = full year − Q1..Q3 when not reported separately
async function concept(cik, tags, unit) {
  for (const tag of tags) {
    let d;
    try { d = await secJson(`https://data.sec.gov/api/xbrl/companyconcept/CIK${pad10(cik)}/us-gaap/${tag}.json`); } catch { continue; }
    const rows = d?.units?.[unit];
    if (!Array.isArray(rows) || !rows.length) continue;
    const q = {}, fy = {};
    for (const r of rows) {
      if (!r.frame) continue;
      const m = /^CY(\d{4})(Q[1-4])?$/.exec(r.frame);
      if (!m) continue;
      if (m[2]) q[`${m[1]}${m[2]}`] = { v: r.val, end: r.end };
      else fy[m[1]] = { v: r.val, end: r.end };
    }
    for (const [y, f] of Object.entries(fy)) {
      const k = `${y}Q4`;
      if (!q[k] && q[`${y}Q1`] && q[`${y}Q2`] && q[`${y}Q3`] && unit === "USD") q[k] = { v: f.v - q[`${y}Q1`].v - q[`${y}Q2`].v - q[`${y}Q3`].v, end: f.end };
    }
    if (Object.keys(q).length) return q;
  }
  return {};
}

const CACHE = new Map(); // symbol -> { at, data }

export async function earningsReport(symbol) {
  const sym = usBase(symbol);
  const c = CACHE.get(sym);
  if (c && Date.now() - c.at < 6 * 3_600_000) return c.data;
  if (!secHeaders()) return { error: "not_configured" };
  const who = await cikOf(sym);
  if (!who) return { error: "not_found" };
  const [rev, ni, eps, sub, fhEarn] = await Promise.all([
    concept(who.cik, ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax"], "USD"),
    concept(who.cik, ["NetIncomeLoss", "ProfitLoss"], "USD"),
    concept(who.cik, ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares"),
    secJson(`https://data.sec.gov/submissions/CIK${pad10(who.cik)}.json`).catch(() => null),
    finnhubKey() ? fh(`/stock/earnings?symbol=${encodeURIComponent(sym)}`).catch(() => null) : null,
  ]);
  const keys = [...new Set([...Object.keys(rev), ...Object.keys(ni), ...Object.keys(eps)])].sort().slice(-9);
  const quarters = keys.map((k) => ({ q: k, end: (rev[k] || ni[k] || eps[k]).end, revenue: rev[k]?.v ?? null, netIncome: ni[k]?.v ?? null, eps: eps[k]?.v ?? null }));
  // latest filings
  const links = {};
  const r = sub?.filings?.recent || {};
  for (let i = 0; i < (r.form || []).length; i++) {
    const form = r.form[i], url = `${archiveBase(who.cik, r.accessionNumber[i])}/${r.primaryDocument[i]}`;
    if (!links.release && form === "8-K" && /2\.02/.test(r.items?.[i] || "")) links.release = { url, date: r.filingDate[i] };
    if (!links.q10 && form === "10-Q") links.q10 = { url, date: r.filingDate[i], period: r.reportDate[i] };
    if (!links.k10 && form === "10-K") links.k10 = { url, date: r.filingDate[i], period: r.reportDate[i] };
    if (links.release && links.q10 && links.k10) break;
  }
  const surprises = (Array.isArray(fhEarn) ? fhEarn : []).slice(0, 4).map((e) => ({ period: e.period, actual: e.actual, estimate: e.estimate, surprisePct: e.surprisePercent }));
  const data = { symbol: sym, name: sub?.name || who.name, quarters, surprises, links };
  CACHE.set(sym, { at: Date.now(), data });
  return data;
}
