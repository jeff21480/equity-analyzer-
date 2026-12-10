// GET /api/stats?symbol=AAPL – key statistics for the stock detail.
// Twelve Data /statistics (may require a paid plan). Same env vars as /api/quotes.
// Written from the provider's public docs; untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { finnhubKey, isUsSymbol, fhStats } from "./_lib/finnhub.js";
import { isPaidPlan } from "./quotes.js";
import { earningsReport } from "./_lib/earnings.js";
import { companyAbout } from "./_lib/about.js";
import { companyAnalysis } from "./_lib/analysis.js";

// Claude + web search can take a while
export const config = { maxDuration: 60 };

const num = (v) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const pct = (v) => (num(v) == null ? null : Math.abs(num(v)) <= 5 ? num(v) * 100 : num(v)); // ratios → %

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  const symbol = String(req.query.symbol || "").trim();
  if (!symbol) {
    res.status(400).json({ error: "no_symbol" });
    return;
  }
  // ?about=1 → AI write-up "O firmě a výhled" (signed-in users only; costs money per call)
  // ?analysis=1 → in-depth AI analysis for the "Analýzy" tab (same rules as ?about=1)
  if (req.query.about || req.query.analysis) {
    // same fallbacks as api/push.js (the project URL / publishable key are public; the app has them built in)
    const sbUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "https://pzodqiwslqkjpduhaplx.supabase.co";
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_DJZqCIvSu4NDFhzbGoAGOw_PrhcSaPK";
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!sbUrl || !sbKey || !token) { res.setHeader("Cache-Control", "no-store"); res.status(401).json({ error: "login" }); return; }
    const who = await fetch(`${sbUrl}/auth/v1/user`, { headers: { apikey: sbKey, Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!who?.ok) { res.setHeader("Cache-Control", "no-store"); res.status(401).json({ error: "login" }); return; }
    try {
      const nm = String(req.query.name || "").slice(0, 80);
      const d = req.query.analysis ? await companyAnalysis(symbol.toUpperCase().slice(0, 20), nm) : await companyAbout(symbol, nm);
      // same symbol + version → served from the CDN, no new AI call
      res.setHeader("Cache-Control", d.error ? "no-store" : req.query.analysis ? "s-maxage=86400, stale-while-revalidate=3600" : "s-maxage=2592000, stale-while-revalidate=86400");
      res.status(200).json(d);
    } catch (e) {
      res.setHeader("Cache-Control", "no-store");
      res.status(502).json({ error: "failed", detail: String(e?.message || e).slice(0, 160) });
    }
    return;
  }
  // ?report=1 → quarterly results report (SEC + Finnhub), US companies only
  if (req.query.report) {
    if (!isUsSymbol(symbol)) { res.status(200).json({ error: "not_us" }); return; }
    try {
      const d = await earningsReport(symbol);
      res.setHeader("Cache-Control", d.error ? "no-store" : "s-maxage=21600, stale-while-revalidate=43200");
      res.status(200).json(d);
    } catch (e) {
      res.status(502).json({ error: "failed", detail: String(e.message || e).slice(0, 160) });
    }
    return;
  }
  // free source first: Finnhub key metrics for US stocks
  if (finnhubKey() && isUsSymbol(symbol)) {
    try {
      const st = await fhStats(symbol);
      if (st) {
        res.setHeader("Cache-Control", "s-maxage=43200, stale-while-revalidate=86400");
        res.status(200).json(st);
        return;
      }
    } catch { /* fall through */ }
  }
  // Twelve Data /statistics is not on the free plan (and costs many credits) → only on a paid plan
  if (!key || !isPaidPlan()) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  try {
    const r = await fetch(`https://api.twelvedata.com/statistics?symbol=${encodeURIComponent(toProviderSymbol(symbol))}&apikey=${encodeURIComponent(key)}`);
    const d = await r.json();
    const s = d.statistics;
    if (!s) throw new Error(d.message || "no statistics");
    const v = s.valuations_metrics || {}, f = s.financials || {}, inc = f.income_statement || {}, bs = f.balance_sheet || {}, cf = f.cash_flow || {}, st = s.stock_statistics || {};
    const revenue = num(inc.revenue_ttm), shares = num(st.shares_outstanding), fcf = num(cf.levered_free_cash_flow_ttm);
    res.setHeader("Cache-Control", "s-maxage=43200, stale-while-revalidate=86400");
    res.status(200).json({
      symbol,
      name: d.meta?.name,
      marketCap: num(v.market_capitalization),
      pe: num(v.trailing_pe), fpe: num(v.forward_pe), peg: num(v.peg_ratio),
      ps: num(v.price_to_sales_ttm), pb: num(v.price_to_book_mrq),
      evEbitda: num(v.enterprise_to_ebitda), evSales: num(v.enterprise_to_revenue),
      roe: pct(f.return_on_equity_ttm), netMargin: pct(f.profit_margin),
      grossMargin: revenue && num(inc.gross_profit_ttm) != null ? (num(inc.gross_profit_ttm) / revenue) * 100 : pct(f.gross_margin),
      fcfMargin: revenue && fcf != null ? (fcf / revenue) * 100 : null,
      eps: num(inc.diluted_eps_ttm), fcfPerShare: shares && fcf != null ? fcf / shares : null,
      revGrowth: pct(inc.quarterly_revenue_growth), epsGrowth: pct(inc.quarterly_earnings_growth_yoy),
      debtToEquity: num(bs.total_debt_to_equity_mrq), currentRatio: num(bs.current_ratio_mrq),
    });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
