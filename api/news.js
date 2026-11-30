// Vercel serverless function: GET /api/news?symbols=AAPL,META
// Latest company headlines with links. Uses Finnhub "company-news".
// Env: NEWS_API_KEY (Finnhub token). Without it → 501 and the app shows only
// quick links (Yahoo Finance, Google News).
// NOTE: written from Finnhub's public docs, untested until a key is configured.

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
      res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=1800");
      res.status(200).json({
        market: (Array.isArray(items) ? items : []).slice(0, 12).map((n) => ({ headline: n.headline, summary: n.summary || "", url: n.url, source: n.source, related: n.related || "", time: n.datetime * 1000 })),
      });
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
  res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=1800");
  res.status(200).json({ news: out });
}
