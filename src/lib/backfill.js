import { toApi } from "./symAlias.js";
// Portfolio value back in time, rebuilt from the broker statements (dates of purchases and sales)
// and daily historical prices. Result: { "YYYY-MM-DD": { v, inv, rl, bf: 1 } } in CZK –
// the same shape as the daily snapshots the app records (pfHistory), so charts can use both.
//   v   – value of the stocks held that day
//   inv – purchase cost of the stocks held that day
//   rl  – realised profit/loss of trades closed up to that day (so a sale is not taken for a loss)
import { buildRows, positionCurrency } from "./portfolio.js";
import { quoteSymbol, fxRate } from "../data/provider.js";

const day = (x) => (x ? String(x instanceof Date ? x.toISOString() : x).slice(0, 10) : null);
const CACHE_KEY = "ea_backfill_v3";
const FX_CCYS = ["USD", "EUR", "GBP", "CHF", "PLN", "DKK", "SEK", "NOK", "CAD", "HKD", "JPY"];

// what was held and when (one "holding" = qty of a symbol between two dates)
export function holdingsTimeline(portfolio, quotes = {}) {
  const items = [];
  for (const [bid, acc] of Object.entries(portfolio.brokers || {})) {
    const accCcy = acc.accountCurrency || "CZK";
    const kAcc = fxRate(accCcy, "CZK");
    const { rows } = buildRows(acc.positions || [], quotes, accCcy, {});
    for (const r of rows) {
      const sym = quoteSymbol(r);
      const lots = (r.lots || []).filter((l) => Number.isFinite(l.qty) && l.qty > 0 && (!l.side || /buy/i.test(l.side)));
      const lotQty = lots.reduce((s, l) => s + l.qty, 0);
      const invCzk = Number.isFinite(r.investedAcc) ? r.investedAcc * kAcc : NaN;
      const ccy = positionCurrency(r, accCcy) || r.currency;
      const nowPx = r.price; // position currency, today
      if (lots.length && lotQty > 0) {
        // lots may not add up exactly to the current quantity (partial sales) → scale them
        const scale = r.qty / lotQty;
        for (const l of lots) items.push({ bid, sym, ccy, nowPx, qty: l.qty * scale, from: day(l.date), to: null, inv: invCzk * (l.qty / lotQty), pl: 0 });
      } else {
        items.push({ bid, sym, ccy, nowPx, qty: r.qty, from: null, to: null, inv: invCzk, pl: 0, noDate: true });
      }
    }
    for (const t of acc.trades || []) {
      if (!t.openTime || !t.closeTime || !Number.isFinite(t.qty)) continue;
      const sym = t.brokerSymbol || t.ticker;
      items.push({ bid, sym, ccy: t.currency, nowPx: NaN, qty: Math.abs(t.qty), from: day(t.openTime), to: day(t.closeTime), inv: Number.isFinite(t.costAcc) ? t.costAcc * kAcc : NaN, pl: Number.isFinite(t.pl) ? t.pl * kAcc : 0, closePx: t.closePrice });
    }
  }
  return items;
}

async function fetchOhlc(symbols, days) {
  const out = {};
  for (let i = 0; i < symbols.length; i += 25) {
    const part = symbols.slice(i, i + 25);
    const { api, rename } = toApi(part);
    try {
      const r = await fetch(`/api/history?ohlc=1&symbols=${encodeURIComponent(api.join(","))}&days=${days}`);
      if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) continue;
      const d = await r.json();
      Object.assign(out, rename(d.ohlc || {}));
    } catch { /* skip – partial result is fine */ }
  }
  return out;
}

// last close on or before each date (forward fill), as a lookup function
function series(rows) {
  const list = (rows || []).map((r) => [r[4], r[3]]).filter(([d, c]) => d && Number.isFinite(c) && c > 0);
  return (d) => {
    let lo = 0, hi = list.length - 1, ans = NaN;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m][0] <= d) { ans = list[m][1]; lo = m + 1; } else hi = m - 1; }
    return ans;
  };
}

export function signature(portfolio) {
  let s = "";
  for (const [id, acc] of Object.entries(portfolio.brokers || {})) s += `${id}:${(acc.positions || []).length}:${(acc.trades || []).length}:${acc.importedAt || ""};`;
  return s;
}

export function readCache(sig) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (c && c.sig === sig && Date.now() - c.at < 12 * 3_600_000) return c.points;
  } catch { /* none */ }
  return null;
}

export async function backfill(portfolio, quotes) {
  const items = holdingsTimeline(portfolio, quotes);
  const dated = items.filter((x) => x.from);
  if (!dated.length) return null;
  const first = dated.map((x) => x.from).sort()[0];
  const calDays = Math.ceil((Date.now() - new Date(first)) / 864e5);
  const days = Math.min(1300, Math.max(30, Math.ceil(calDays * 0.72) + 10)); // trading days
  const syms = [...new Set(items.map((x) => x.sym))];
  const ccys = [...new Set(["USD", ...items.map((x) => x.ccy)].filter((c) => c && c !== "CZK" && FX_CCYS.includes(c)))]; // USD always – for the S&P 500 in CZK
  const fxSyms = ccys.map((c) => `${c}/CZK`);
  const ohlc = await fetchOhlc([...syms, ...fxSyms, "SPY"], days); // SPY = S&P 500 for the comparison
  const spy = series(ohlc.SPY);

  const px = Object.fromEntries(syms.map((s) => [s, series(ohlc[s])]));
  const fx = Object.fromEntries(ccys.map((c) => [c, series(ohlc[`${c}/CZK`])]));
  const fxAt = (c, d) => { if (!c || c === "CZK") return 1; const v = fx[c]?.(d); return Number.isFinite(v) ? v : fxRate(c, "CZK"); };
  // history prices can be in another unit than the position (pence, another listing) → calibrate on today's price
  const factor = {};
  for (const x of items) {
    if (factor[x.sym] !== undefined) continue;
    const rows = ohlc[x.sym];
    const last = rows?.length ? rows[rows.length - 1][3] : NaN;
    const now = items.find((y) => y.sym === x.sym && Number.isFinite(y.nowPx))?.nowPx;
    let f = Number.isFinite(now) && last > 0 ? now / last : 1;
    if (Math.abs(f - 1) < 0.2) f = 1; else if (Math.abs(f / 0.01 - 1) < 0.2) f = 0.01; else if (Math.abs(f / 100 - 1) < 0.2) f = 100;
    factor[x.sym] = f;
  }

  // trading days from the longest price series
  const dates = [...new Set(Object.entries(ohlc).filter(([k]) => !k.includes("/")).flatMap(([, rows]) => (rows || []).map((r) => r[4])))].filter((d) => d >= first).sort();
  if (dates.length < 2) return null;
  const covered = new Set(syms.filter((s) => ohlc[s]?.length));
  const valAt = (x, d) => { const p = px[x.sym]?.(d); return Number.isFinite(p) ? x.qty * p * factor[x.sym] * fxAt(x.ccy, d) : NaN; };
  // money flows measured with the same prices as the value (cf = cumulative): a purchase adds the value
  // bought, a sale takes out the value sold → returns stay right even if our prices differ a bit from the broker's
  const flows = [];
  for (const x of items) {
    if (x.noDate || !covered.has(x.sym)) continue;
    const inD = dates.find((d) => d >= x.from);
    if (inD) { const v = valAt(x, inD); flows.push([inD, Number.isFinite(v) ? v : x.inv || 0]); }
    if (x.to) { const outD = dates.find((d) => d >= x.to); if (outD) { const v = valAt(x, outD); flows.push([outD, -(Number.isFinite(v) ? v : (x.inv || 0) + x.pl)]); } }
  }
  const points = {};
  for (const d of dates) {
    let v = 0, inv = 0, rl = 0, known = 0, total = 0;
    for (const x of items) {
      if (x.to && x.to <= d) { rl += x.pl; continue; } // already sold
      if (x.from && x.from > d) continue; // not bought yet
      if (x.noDate || !covered.has(x.sym)) continue; // no purchase date / no price history → left out of the past
      total++;
      const val = valAt(x, d);
      if (!Number.isFinite(val)) continue;
      known++;
      v += val;
      if (Number.isFinite(x.inv)) inv += x.inv;
    }
    const cf = flows.reduce((s2, [fd, fv]) => (fd <= d ? s2 + fv : s2), 0);
    if (known && known === total) { /* a day where a held stock has no price would look like a crash → left out */ const sp = spy(d), usd = fx.USD?.(d); points[d] = { v: Math.round(v), inv: Math.round(inv), rl: Math.round(rl), cf: Math.round(cf), bf: 1, ...(Number.isFinite(sp) ? { spy: sp } : {}), ...(Number.isFinite(usd) ? { usd: +usd.toFixed(4) } : {}) }; }
  }
  const missing = syms.filter((s) => !covered.has(s));
  return { points, missing, first };
}

export function saveCache(sig, points) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ sig, at: Date.now(), points })); } catch { /* storage full */ }
}
