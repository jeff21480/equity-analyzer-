// Vercel serverless function: GET /api/logo?symbols=AAPL,META
// Returns { logos: { AAPL: "https://..." } }. US stocks: Finnhub /stock/profile2 (free),
// others: Twelve Data /logo (1 credit). Cached per symbol in memory for a week.
import { toProviderSymbol } from "./_lib/symbols.js";
import { finnhubKey, isUsSymbol, usBase, fh } from "./_lib/finnhub.js";
import { isPaidPlan, tdBudget } from "./quotes.js";

const CACHE = new Map(); // symbol -> { at, url, industry }
const WEEK = 7 * 86_400_000;

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  const fhOn = !!finnhubKey();
  if (!key && !fhOn) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const logos = {};
  const industries = {};
  const now = Date.now();
  await Promise.all(
    symbols.map(async (sym) => {
      const c = CACHE.get(sym);
      if (c && now - c.at < (c.url ? WEEK : 3_600_000)) { if (c.url) logos[sym] = c.url; if (c.industry) industries[sym] = c.industry; return; }
      let url = null, industry = null, asked = false; // asked = the provider really answered (not rate-limited)
      try {
        if (fhOn && isUsSymbol(sym)) {
          const d = await fh(`/stock/profile2?symbol=${encodeURIComponent(usBase(sym))}`);
          asked = !!d;
          url = d?.logo || null;
          industry = d?.finnhubIndustry || null;
        } else if (key && (isPaidPlan() || tdBudget(1) === 1)) {
          const r = await fetch(`https://api.twelvedata.com/logo?symbol=${encodeURIComponent(toProviderSymbol(sym))}&apikey=${encodeURIComponent(key)}`);
          if (r.ok) { const d = await r.json(); asked = !d.status || d.status === "ok"; url = d.url || d.logo_base || d.logo_quote || null; }
        }
      } catch { /* skip */ }
      if (url && !/^https:\/\//.test(url)) url = null;
      // don't remember "no logo" when we were only out of API budget
      if (url || asked) CACHE.set(sym, { at: now, url, industry });
      if (url) logos[sym] = url;
      if (industry) industries[sym] = industry;
    })
  );
  // cache long only when every logo was found – otherwise retry soon
  res.setHeader("Cache-Control", Object.keys(logos).length === symbols.length ? "s-maxage=604800, stale-while-revalidate=1209600" : "s-maxage=600");
  res.status(200).json(req.query.sectors ? { logos, industries } : { logos });
}
