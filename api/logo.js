// Vercel serverless function: GET /api/logo?symbols=AAPL,META
// Returns { logos: { AAPL: "https://..." } } using Twelve Data's /logo endpoint.
// Same env vars as /api/quotes. Without a key → 501 and the app shows letter badges.
// NOTE: written from Twelve Data's public docs, untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  if (!key) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const logos = {};
  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const r = await fetch(`https://api.twelvedata.com/logo?symbol=${encodeURIComponent(toProviderSymbol(sym))}&apikey=${encodeURIComponent(key)}`);
        if (!r.ok) return;
        const d = await r.json();
        const url = d.url || d.logo_base || d.logo_quote;
        if (url && /^https:\/\//.test(url)) logos[sym] = url;
      } catch {
        /* skip */
      }
    })
  );
  // logos rarely change → cache for a week
  res.setHeader("Cache-Control", "s-maxage=604800, stale-while-revalidate=1209600");
  res.status(200).json({ logos });
}
