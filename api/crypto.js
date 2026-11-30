// GET /api/crypto            → top 10 coins by market cap (price, 24h/7d change, 7-day sparkline)
// GET /api/crypto?id=bitcoin&days=30 → price history for one coin (detail chart)
// Data: CoinGecko public API (free). Optional env COINGECKO_API_KEY (free "Demo" key) for higher limits.
const CACHE = new Map(); // url -> { at, data }

async function cg(path, ttl) {
  const c = CACHE.get(path);
  if (c && Date.now() - c.at < ttl) return c.data;
  const key = process.env.COINGECKO_API_KEY;
  const r = await fetch(`https://api.coingecko.com/api/v3${path}`, { headers: { accept: "application/json", ...(key ? { "x-cg-demo-api-key": key } : {}) } });
  if (!r.ok) {
    if (c) return c.data; // rate limited → serve the last good answer
    throw new Error(`CoinGecko ${r.status}`);
  }
  const data = await r.json();
  CACHE.set(path, { at: Date.now(), data });
  return data;
}

export default async function handler(req, res) {
  try {
    const id = String(req.query.id || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (id) {
      const days = [1, 7, 30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
      const d = await cg(`/coins/${id}/market_chart?vs_currency=usd&days=${days}`, 5 * 60_000);
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
      res.status(200).json({ id, days, prices: (d.prices || []).map(([t, p]) => [t, p]) });
      return;
    }
    const list = await cg("/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1&sparkline=true&price_change_percentage=1h,24h,7d", 60_000);
    const coins = (Array.isArray(list) ? list : []).map((c) => ({
      id: c.id, symbol: String(c.symbol || "").toUpperCase(), name: c.name, image: c.image,
      price: c.current_price, change24h: c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h,
      change7d: c.price_change_percentage_7d_in_currency, change1h: c.price_change_percentage_1h_in_currency,
      marketCap: c.market_cap, rank: c.market_cap_rank, volume: c.total_volume,
      high24h: c.high_24h, low24h: c.low_24h, ath: c.ath, athDate: c.ath_date, athChange: c.ath_change_percentage,
      supply: c.circulating_supply, spark: (c.sparkline_in_7d?.price || []).filter((_, i, a) => i % 4 === 0 || i === a.length - 1),
    }));
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    res.status(200).json({ coins, updated: Date.now() });
  } catch (e) {
    res.status(502).json({ error: "provider_failed", detail: String(e.message || e) });
  }
}
