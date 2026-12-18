// US pre-market (4:00–9:30 New York time) and after-hours (16:00–20:00) prices.
// Finnhub / Twelve Data give only the regular session; Yahoo's chart with includePrePost has the rest.

/** "pre" | "post" | null – is New York in an extended session right now (weekdays only) */
export function usExtSession(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday === "Sat" || p.weekday === "Sun") return null;
  const m = (Number(p.hour) % 24) * 60 + Number(p.minute);
  if (m >= 240 && m < 570) return "pre";
  if (m >= 960 && m < 1200) return "post";
  return null;
}

/** Yahoo chart JSON → { session, price, base, changePct, time } for the running extended session, or null */
export function parseExt(json, now = Date.now()) {
  const r = json?.chart?.result?.[0];
  const m = r?.meta, ts = r?.timestamp, cl = r?.indicators?.quote?.[0]?.close, per = m?.currentTradingPeriod;
  if (!m || !Array.isArray(ts) || !Array.isArray(cl) || !per) return null;
  const s = now / 1000;
  let session = null, from = 0;
  if (per.pre && s >= per.pre.start && s < per.pre.end) { session = "pre"; from = per.pre.start; }
  else if (per.post && s >= per.post.start && s < per.post.end) { session = "post"; from = per.post.start; }
  if (!session) return null;
  const base = Number(m.regularMarketPrice); // before the open: yesterday's close; after the close: today's close
  for (let i = ts.length - 1; i >= 0 && ts[i] >= from; i--) {
    const c = Number(cl[i]);
    if (Number.isFinite(c) && c > 0) return { session, price: c, base, changePct: base > 0 ? (c / base - 1) * 100 : NaN, time: ts[i] * 1000 };
  }
  return null;
}

export async function yahooExt(ys) {
  const url = (h) => `https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ys)}?range=1d&interval=5m&includePrePost=true`;
  const opts = { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } };
  let r = await fetch(url("query1"), opts).catch(() => null);
  if (!r || !r.ok) r = await fetch(url("query2"), opts).catch(() => null);
  if (!r || !r.ok) return null;
  return parseExt(await r.json().catch(() => null));
}

/** many symbols at once (Yahoo spark, 20 per call) → { ys: ext } ; symbols it did not return are simply missing */
export async function yahooExtMany(list) {
  const out = {};
  const opts = { headers: { "User-Agent": "Mozilla/5.0", accept: "application/json" } };
  const chunks = [];
  for (let i = 0; i < list.length; i += 20) chunks.push(list.slice(i, i + 20));
  await Promise.all(chunks.map(async (ch) => {
    const url = (h) => `https://${h}.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(ch.join(","))}&range=1d&interval=5m&includePrePost=true`;
    let r = await fetch(url("query1"), opts).catch(() => null);
    if (!r || !r.ok) r = await fetch(url("query2"), opts).catch(() => null);
    if (!r || !r.ok) return;
    const j = await r.json().catch(() => null);
    for (const it of j?.spark?.result || []) {
      const resp = it?.response?.[0];
      const x = resp ? parseExt({ chart: { result: [resp] } }) : null;
      if (x && it.symbol) out[it.symbol] = x;
    }
  }));
  return out;
}
