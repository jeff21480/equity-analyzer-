// GET /api/stats?symbol=AAPL – key statistics for the stock detail.
// Twelve Data /statistics (may require a paid plan). Same env vars as /api/quotes.
// Written from the provider's public docs; untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";
import { finnhubKey, isUsSymbol, fhStats, fh, usBase } from "./_lib/finnhub.js";
import { isPaidPlan } from "./quotes.js";
import { earningsReport } from "./_lib/earnings.js";
import { companyAbout } from "./_lib/about.js";
import { aboutKey, analysisKey, ANALYSIS_DAYS, cacheGet, cachePut } from "./_lib/aiCache.js";
import { companyAnalysis, askAboutCompany } from "./_lib/analysis.js";
import { aiAccess, addDeepCredits, claimDeepPayment, claimPremiumPayment, deepPriceFor, planConfig, logAiUse, sb } from "./_lib/push.js";
import { deepData, deepPart, deepFinal } from "./_lib/deep.js";

// Claude + web search can take a while
export const config = { maxDuration: 180 }; // the deep analysis parts can take 1–2 minutes

const num = (v) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const pct = (v) => (num(v) == null ? null : Math.abs(num(v)) <= 5 ? num(v) * 100 : num(v)); // ratios → %

const REC = new Map();
// company name → its US share symbol (Yahoo search), or null when it has none
const US_EX = new Set(["NMS", "NYQ", "NGM", "NCM", "ASE", "PCX", "BTS", "NAS", "NYS"]);
const US_LISTING = new Map();
async function usListing(name) {
  const k = name.toLowerCase();
  if (US_LISTING.has(k)) return US_LISTING.get(k);
  const opts = { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } };
  const url = (h) => `https://${h}.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(name)}&quotesCount=10&newsCount=0`;
  let r = await fetch(url("query2"), opts).catch(() => null);
  if (!r || !r.ok) r = await fetch(url("query1"), opts).catch(() => null);
  if (!r || !r.ok) return null; // try again next time
  const list = (await r.json())?.quotes || [];
  const hit = list.find((q) => q.quoteType === "EQUITY" && US_EX.has(q.exchange) && q.symbol && !q.symbol.includes("."));
  const sym = hit ? hit.symbol : null;
  US_LISTING.set(k, sym);
  return sym;
} // symbol → { at, v }

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  // ?rec=1&symbols=A,B → analysts' recommendations (Finnhub, monthly counts of buy / hold / sell), US stocks only
  if (req.query.rec) {
    const all = String(req.query.symbols || "").split(",").map((x) => x.trim()).filter(Boolean);
    const syms = all.filter(isUsSymbol).slice(0, 30);
    const out = {};
    // one European listing of a US company (Main Street Capital "13M.DE" in Frankfurt) + its name →
    // the analysts follow the US share (MAIN): find it by the name and answer with its numbers
    const via = {};
    const name = String(req.query.name || "").trim().slice(0, 80);
    if (all.length === 1 && !syms.length && name) {
      const us = await usListing(name).catch(() => null);
      if (us) { syms.push(us); via[us] = all[0]; }
    }
    await Promise.all(syms.map(async (sym) => {
      const c = REC.get(sym);
      if (c && Date.now() - c.at < 86_400_000) { if (c.v) out[sym] = c.v; return; }
      try {
        const d = await fh(`/stock/recommendation?symbol=${encodeURIComponent(usBase(sym))}`);
        const one = (r) => ({ strongBuy: r.strongBuy || 0, buy: r.buy || 0, hold: r.hold || 0, sell: r.sell || 0, strongSell: r.strongSell || 0, period: r.period });
        const r = Array.isArray(d) ? d[0] : null;
        // + the previous months (newest first) → the detail shows how the view changed
        const v = r ? { ...one(r), hist: d.slice(0, 4).map(one) } : null;
        if (d) REC.set(sym, { at: Date.now(), v });
        if (v) out[sym] = v;
      } catch { /* skip */ }
    }));
    for (const [us, orig] of Object.entries(via)) if (out[us]) { out[orig] = { ...out[us], via: us }; delete out[us]; }
    res.setHeader("Cache-Control", "s-maxage=43200, stale-while-revalidate=86400");
    res.status(200).json({ rec: out });
    return;
  }
  const symbol = String(req.query.symbol || "").trim();
  if (!symbol) {
    res.status(400).json({ error: "no_symbol" });
    return;
  }
  // ?access=1 → may this user use the AI features? (administrator + people the administrator allowed)
  // ?analysis=1 → in-depth AI analysis for the "Analýzy" tab; ?about=1 → "O firmě a výhled"
  // ?ask=1 (POST {question, context, name, prev}) → follow-up question about a saved analysis
  // ?deep=data|part|final → "Hloubková analýza" in steps (see api/_lib/deep.js)
  if (req.query.about || req.query.analysis || req.query.access || req.query.ask || req.query.deep || req.query.premium) {
    res.setHeader("Cache-Control", "no-store");
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const acc = token ? await aiAccess(token) : null;
    if (!acc) { res.status(401).json({ error: "login" }); return; }
    if (req.query.access) {
      // payment details for the paid deep analysis (set by the administrator in Vercel; shown only to signed-in users)
      const account = String(process.env.DEEP_PAY_ACCOUNT || "").trim().slice(0, 40);
      const price = deepPriceFor(acc.premium);
      const cfg = planConfig();
      const code = String(acc.user.id || "").replace(/-/g, "").slice(0, 8);
      // how many new members came through this person's invitation (+5 free valuations each)
      const invited = /^[0-9a-f]{8}$/.test(code) ? ((await sb(`user_data?select=user_id&data->>referredBy=eq.${code}&user_id=neq.${acc.user.id}`).catch(() => null)) || []).length : 0;
      const refPaid = Array.isArray(acc.user.app_metadata?.ref_rewards) ? acc.user.app_metadata.ref_rewards.length : 0; // invited people who paid Premium (+1 month each)
      res.status(200).json({ allowed: acc.allowed, admin: acc.admin, trial: acc.trial, invited, refPaid, deep: acc.admin ? -1 : acc.deep, pay: { account, price, code, auto: Boolean(String(process.env.FIO_TOKEN || "").trim()) },
        premium: { ...acc.premium, month: cfg.month, year: cfg.year, deep: cfg.deep, deepPro: cfg.deepPro, aiMonth: cfg.aiMonth, aiUsed: acc.aiUsed } });
      return;
    }
    if (req.query.deep === "claim") {
      // "Zaplatil jsem – ověřit platbu": look for this user's payment on the bank account
      try {
        res.status(200).json(await claimDeepPayment(acc.user, deepPriceFor(acc.premium)));
      } catch (e) {
        res.status(502).json({ error: "bank_failed", detail: String(e?.message || e).slice(0, 120) });
      }
      return;
    }
    if (req.query.premium === "claim") {
      // "Zaplatil jsem" for Premium: payment with the message EAP-<code>
      try {
        res.status(200).json(await claimPremiumPayment(acc.user));
      } catch (e) {
        res.status(502).json({ error: "bank_failed", detail: String(e?.message || e).slice(0, 120) });
      }
      return;
    }
    if (req.query.premium) { res.status(400).json({ error: "bad_step" }); return; }
    if (req.query.deep) {
      // paid: only the administrator, or someone with a credit the administrator added
      if (!acc.admin && !(acc.deep > 0)) { res.status(403).json({ error: "no_credit" }); return; }
      try {
        const sym = symbol.toUpperCase().replace(/\.US$/, "").slice(0, 20);
        const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
        let d;
        if (req.query.deep === "data") d = await deepData(sym);
        else if (req.query.deep === "part" && req.method === "POST") d = await deepPart(String(b.part || ""), sym, b.data || {}, req.query.lang);
        else if (req.query.deep === "final" && req.method === "POST") {
          d = await deepFinal(sym, String(b.name || "").slice(0, 80), (Array.isArray(b.parts) ? b.parts : []).slice(0, 3).map(String), req.query.lang);
          // one credit is used when the analysis is finished
          if (!d.error && !acc.admin) d.left = await addDeepCredits(acc.user.id, -1).catch(() => Math.max(0, acc.deep - 1));
          if (!d.error) await logAiUse(acc.user.id, "deep", sym);
        }
        else d = { error: "bad_step" };
        res.status(200).json(d);
      } catch (e) {
        res.status(502).json({ error: "failed", detail: String(e?.message || e).slice(0, 160) });
      }
      return;
    }
    const trialRun = !acc.allowed && acc.trial && Boolean(req.query.analysis);
    if (!acc.allowed && !trialRun) { res.status(403).json({ error: "not_allowed" }); return; }
    // Premium includes a limited number of analyses a month
    if (acc.capped && req.query.analysis) { res.status(403).json({ error: "month_limit", limit: planConfig().aiMonth }); return; }
    if (req.query.ask) {
      try {
        const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
        const q = String(b.question || "").trim().slice(0, 500);
        if (req.method !== "POST" || q.length < 3) { res.status(400).json({ error: "bad_question" }); return; }
        const prev = (Array.isArray(b.prev) ? b.prev : []).slice(-4).map((x) => ({ q: String(x?.q || "").slice(0, 500), a: String(x?.a || "").slice(0, 2500) }));
        const d = await askAboutCompany(symbol.toUpperCase().slice(0, 20), String(b.name || "").slice(0, 80), String(b.context || "").slice(0, 30000), q, prev, req.query.lang);
        if (d?.a) await logAiUse(acc.user.id, "ask", symbol.toUpperCase());
        res.status(200).json(d);
      } catch (e) {
        res.status(502).json({ error: "failed", detail: String(e?.message || e).slice(0, 160) });
      }
      return;
    }
    try {
      const nm = String(req.query.name || "").slice(0, 80);
      // "O firmě a výhled": already prepared for this company and period → served from the shared store, no AI cost
      const ck = req.query.analysis ? analysisKey(symbol, req.query.lang) : aboutKey(symbol, req.query.lang, req.query.v);
      const stored = ck ? await cacheGet(ck, req.query.analysis ? ANALYSIS_DAYS * 864e5 : 0) : null;
      if (stored?.text) {
        // the customer still uses up an analysis from their plan (or the free trial) – only the AI is not paid again
        if (req.query.analysis) await logAiUse(acc.user.id, "analysis", symbol.toUpperCase(), { ...(trialRun ? { ai_trial_used: true } : {}) });
        res.status(200).json({ ...stored, shared: true, ...(trialRun ? { trialUsed: true } : {}) });
        return;
      }
      const d = req.query.analysis ? await companyAnalysis(symbol.toUpperCase().slice(0, 20), nm, req.query.lang) : await companyAbout(symbol, nm, req.query.lang);
      if (d && !d.error && d.text) {
        await logAiUse(acc.user.id, req.query.analysis ? "analysis" : "about", symbol.toUpperCase(), trialRun ? { ai_trial_used: true } : {});
        if (trialRun) d.trialUsed = true;
        // shared only when the web search worked (a weaker write-up is not handed to everyone)
        if (ck && !d.searchErr?.length) { const { trialUsed, ...keep } = d; void trialUsed; await cachePut(ck, keep); }
      }
      // not cached by the CDN (it does not look at who is asking) – the app keeps the result itself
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
  // free source first: Finnhub key metrics for US stocks; a European listing of a US company
  // ("NVD.DE" + its name) → the numbers of its US share, so both show the same company health
  let statSym = symbol, via = null;
  if (finnhubKey() && !isUsSymbol(symbol) && req.query.name) {
    const us = await usListing(String(req.query.name).trim().slice(0, 80)).catch(() => null);
    if (us) { statSym = us; via = us; }
  }
  if (finnhubKey() && isUsSymbol(statSym)) {
    try {
      const st0 = await fhStats(statSym);
      const st = st0 && via ? { ...st0, symbol, via } : st0;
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
