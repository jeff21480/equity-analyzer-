// ČNB daily exchange rates for one year (kurzy devizového trhu, "rok.txt"): CZK per 1 unit.
// GET /api/history?cnb=2026 (served by history.js – Vercel Hobby allows only 12 functions) → { year, rates: { "2026-01-02": { USD: 20.611, EUR: 24.3, … }, … } }
// Used for the tax summary: foreign trades converted at the rate of the trade day (§ 38 ZDP).

const CACHE = new Map(); // year → { at, data }
const KEEP = ["USD", "EUR", "GBP", "CHF", "PLN", "CAD", "HKD", "DKK", "SEK", "NOK", "JPY", "AUD"];

export function parseCnbYear(text) {
  const rates = {};
  let head = null; // per column: { ccy, amount }
  for (const line of String(text).split(/\r?\n/)) {
    const cells = line.split("|");
    if (/^datum/i.test(cells[0] || "")) {
      head = cells.map((c) => { const m = c.trim().match(/^(\d+)\s+([A-Z]{3})$/); return m ? { amount: Number(m[1]), ccy: m[2] } : null; });
      continue;
    }
    const d = (cells[0] || "").match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (!d || !head) continue;
    const day = `${d[3]}-${d[2]}-${d[1]}`;
    const row = {};
    cells.forEach((c, i) => {
      const h = head[i];
      if (!h || !KEEP.includes(h.ccy)) return;
      const v = Number(String(c).trim().replace(",", "."));
      if (Number.isFinite(v) && v > 0) row[h.ccy] = Math.round((v / h.amount) * 100000) / 100000;
    });
    if (Object.keys(row).length) rates[day] = row;
  }
  return rates;
}

export async function cnbHandler(req, res) {
  const now = new Date();
  const year = Number(req.query.cnb) || now.getFullYear();
  if (year < 1991 || year > now.getFullYear()) { res.status(400).json({ error: "bad_year" }); return; }
  const past = year < now.getFullYear();
  const c = CACHE.get(year);
  if (c && (past || Date.now() - c.at < 3 * 3600_000)) {
    res.setHeader("Cache-Control", past ? "public, s-maxage=2592000, max-age=86400" : "public, s-maxage=10800, max-age=3600");
    res.status(200).json(c.data);
    return;
  }
  try {
    const r = await fetch(`https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/rok.txt?rok=${year}`);
    if (!r.ok) throw new Error(`cnb ${r.status}`);
    const rates = parseCnbYear(await r.text());
    if (!Object.keys(rates).length) throw new Error("cnb empty");
    const data = { year, rates, source: "ČNB – kurzy devizového trhu" };
    CACHE.set(year, { at: Date.now(), data });
    res.setHeader("Cache-Control", past ? "public, s-maxage=2592000, max-age=86400" : "public, s-maxage=10800, max-age=3600");
    res.status(200).json(data);
  } catch (e) {
    if (c) { res.status(200).json(c.data); return; }
    res.status(502).json({ error: "cnb_unavailable" });
  }
}
