// Vercel serverless function: GET /api/news?symbols=AAPL,META
// Latest company headlines with links. Uses Finnhub "company-news".
// Env: NEWS_API_KEY (Finnhub token). Without it → 501 and the app shows only
// quick links (Yahoo Finance, Google News).
// Each headline also gets a tone for investors (pos / neg / neu) – see _lib/sentiment.js.
// NOTE: written from Finnhub's public docs, untested until a key is configured.

import { addSentiment, toneStatus } from "./_lib/sentiment.js";

// the tone rating (one Claude call) can take several seconds
export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  const key = process.env.FINNHUB_API_KEY || process.env.NEWS_API_KEY;
  if (!key) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  // ?market=1 → general market headlines of the day
  if (req.query.market) {
    try {
      const r = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(key)}`);
      const items = r.ok ? await r.json() : [];
      const market = await addSentiment((Array.isArray(items) ? items : []).slice(0, 12).map((n) => ({ headline: n.headline, summary: n.summary || "", url: n.url, source: n.source, related: n.related || "", time: n.datetime * 1000 })));
      // without tones (failed rating) cache briefly so the next visitor gets a new try
      res.setHeader("Cache-Control", market.some((n) => n.sentiment) ? "s-maxage=900, stale-while-revalidate=1800" : "s-maxage=60");
      res.status(200).json({ market, tone: toneStatus.last });
    } catch (e) {
      res.status(502).json({ error: "provider_failed" });
    }
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 25);
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 86400000);
  const d = (x) => x.toISOString().slice(0, 10);
  const out = {};
  await Promise.all(
    symbols.map(async (sym) => {
      const base = sym.split(".")[0]; // Finnhub company news covers US tickers
      try {
        const r = await fetch(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(base)}&from=${d(from)}&to=${d(to)}&token=${encodeURIComponent(key)}`);
        if (!r.ok) return;
        const items = await r.json();
        out[sym] = (Array.isArray(items) ? items : [])
          .sort((a, b) => b.datetime - a.datetime)
          .slice(0, 5)
          .map((n) => ({ headline: n.headline, summary: n.summary || "", image: n.image || "", url: n.url, source: n.source, related: n.related || "", time: n.datetime * 1000 }));
      } catch {
        /* skip symbol */
      }
    })
  );
  // tone of every headline in one batch (each judged for its own stock)
  const flat = Object.entries(out).flatMap(([sym, list]) => list.map((n) => ({ ...n, ticker: sym.split(".")[0] })));
  const rated = await addSentiment(flat);
  let i = 0;
  for (const sym of Object.keys(out)) out[sym] = out[sym].map((n) => { const r = rated[i++]; return r.sentiment ? { ...n, sentiment: r.sentiment, ...(r.cs ? { cs: r.cs } : {}) } : n; });
  res.setHeader("Cache-Control", flat.length && !rated.some((n) => n.sentiment) ? "s-maxage=60" : "s-maxage=900, stale-while-revalidate=1800");
  res.status(200).json({ news: out, tone: toneStatus.last });
}
