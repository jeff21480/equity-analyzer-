// Vercel serverless function: GET /api/fundamentals?symbols=KO,META
// Returns next earnings date and dividend info per symbol.
// Same env vars as /api/quotes (DATA_PROVIDER, DATA_API_KEY).
// NOTE: the Twelve Data endpoints used here (/statistics, /earnings) may require
// a higher plan; written from public docs, untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";

async function td(path, key) {
  const r = await fetch(`https://api.twelvedata.com${path}${path.includes("?") ? "&" : "?"}apikey=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`provider HTTP ${r.status}`);
  return r.json();
}

async function oneSymbol(sym, key) {
  const pSym = encodeURIComponent(toProviderSymbol(sym));
  const today = new Date().toISOString().slice(0, 10);
  const [stats, earn] = await Promise.allSettled([td(`/statistics?symbol=${pSym}`, key), td(`/earnings?symbol=${pSym}`, key)]);
  const out = { symbol: sym };
  if (stats.status === "fulfilled") {
    const d = stats.value?.statistics?.dividends_and_splits || {};
    const y = Number(d.forward_annual_dividend_yield);
    out.dividendYield = Number.isFinite(y) ? (y < 1 ? y * 100 : y) : 0;
    out.dividendAnnual = Number(d.forward_annual_dividend_rate);
    out.exDate = d.ex_dividend_date || null;
    out.payDate = d.dividend_date || null;
    out.frequency = out.dividendAnnual > 0 ? 4 : 0;
    out.dividendPerPayment = out.frequency ? out.dividendAnnual / out.frequency : NaN;
  }
  if (earn.status === "fulfilled" && Array.isArray(earn.value?.earnings)) {
    const next = earn.value.earnings.map((e) => e.date).filter((d) => d >= today).sort()[0];
    out.nextEarnings = next || null;
  }
  return out;
}

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  if (!key) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 40);
  try {
    const results = await Promise.all(symbols.map((s) => oneSymbol(s, key).catch(() => ({ symbol: s }))));
    // fundamentals change slowly → cache 12 h on Vercel's edge
    res.setHeader("Cache-Control", "s-maxage=43200, stale-while-revalidate=86400");
    res.status(200).json({ data: Object.fromEntries(results.map((r) => [r.symbol, r])) });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
