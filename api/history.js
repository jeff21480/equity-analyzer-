// Vercel serverless function: GET /api/history?symbols=AAPL,META
// Daily closes for the last ~month (oldest → newest) for sparklines.
// Same env vars as /api/quotes. Untested until a key is configured.
import { toProviderSymbol } from "./_lib/symbols.js";

export default async function handler(req, res) {
  const key = process.env.DATA_API_KEY;
  if (!key) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const days = Math.min(1300, Math.max(5, Number(req.query.days) || 23));
  const history = {};
  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const r = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(toProviderSymbol(sym))}&interval=1day&outputsize=${days}&apikey=${encodeURIComponent(key)}`);
        if (!r.ok) return;
        const d = await r.json();
        if (!Array.isArray(d.values)) return;
        history[sym] = d.values.map((v) => Number(v.close)).filter(Number.isFinite).reverse();
      } catch {
        /* skip */
      }
    })
  );
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=7200");
  res.status(200).json({ history });
}
