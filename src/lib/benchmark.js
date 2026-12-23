import { toApi } from "./symAlias.js";
// Portfolio vs S&P 500 – THIS YEAR (since 1 January), not since the account was opened.
// For every open position, each purchase starts the year:
//   – bought before 1 January → starts at the closing price of the last trading day of last year,
//   – bought this year       → starts at its purchase price.
// Return = (value now − value at start) ÷ value at start, summed over all positions.
// S&P 500 gets exactly the same money on exactly the same days (SPY), so the two numbers compare fairly.
// Price return only: currency moves and positions already sold this year are not included.
import { buildOverview } from "./portfolio.js";
import { quoteSymbol } from "../data/provider.js";

const yearStart = () => `${new Date().getFullYear()}-01-01`;

// close on or before a day (rows: [o,h,l,c,"YYYY-MM-DD"], oldest → newest); strict = before the day
function closeOn(rows, day, strict = false) {
  let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (strict ? rows[m][4] < day : rows[m][4] <= day) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans >= 0 ? rows[ans][3] : NaN;
}

// purchases still held (newest first – sales usually take the oldest pieces), rest = held before the year
function heldLots(r) {
  const lots = (r.lots || []).filter((l) => l && Number.isFinite(l.qty) && l.qty > 0 && String(l.side || "BUY").toUpperCase() !== "SELL")
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  let left = r.qty;
  const out = [];
  for (const l of lots) { if (left <= 1e-9) break; const q = Math.min(l.qty, left); out.push({ ...l, qty: q }); left -= q; }
  if (left > 1e-9) out.push({ qty: left, date: null, price: NaN }); // unknown date → treated as held since before 1 January
  return out;
}

export function ytdVsSpx(portfolio, quotes, baseCcy, hist) {
  const spy = hist?.SPY;
  if (!Array.isArray(spy) || spy.length < 5) return null;
  const y0 = yearStart();
  const spy0 = closeOn(spy, y0, true);
  const spyNow = quotes?.SPY && !quotes.SPY.demo && quotes.SPY.price > 0 ? quotes.SPY.price : spy[spy.length - 1][3];
  if (!(spy0 > 0)) return null;
  const { rows } = buildOverview(portfolio, quotes, baseCcy, {});
  let start = 0, end = 0, bench = 0, used = 0, missing = 0;
  for (const r of rows) {
    if (!(Number.isFinite(r.valueAcc) && r.valueAcc > 0 && r.qty > 0)) continue;
    const sym = quoteSymbol(r), q = quotes?.[sym];
    const h = hist?.[sym];
    const p0 = Array.isArray(h) ? closeOn(h, y0, true) : NaN; // last close of last year (quote currency)
    const qNow = q && !q.demo && q.price > 0 ? q.price : NaN;
    const perShare = r.valueAcc / r.qty; // base currency, now
    let ok = true, s = 0, b = 0;
    for (const l of heldLots(r)) {
      const day = l.date ? String(l.date).slice(0, 10) : null;
      const e = perShare * l.qty;
      let st, sp;
      if (day && day >= y0 && Number.isFinite(l.price) && l.price > 0 && r.price > 0) {
        st = e * (l.price / r.price); // bought this year at its price (position currency → same ratio in base)
        const c = closeOn(spy, day);
        sp = c > 0 ? st * (spyNow / c) : NaN;
      } else {
        if (!(p0 > 0 && qNow > 0)) { ok = false; break; }
        st = e * (p0 / qNow); // held on 1 January
        sp = st * (spyNow / spy0);
      }
      if (!Number.isFinite(st) || !Number.isFinite(sp)) { ok = false; break; }
      s += st; b += sp;
    }
    if (!ok || !s) { missing++; continue; }
    start += s; end += r.valueAcc; bench += b; used++;
  }
  if (!start) return null;
  return { gain: end - start, start, mine: (end / start - 1) * 100, spx: (bench / start - 1) * 100, positions: used, missing, since: y0 };
}

// daily closes since last December for the given symbols + SPY (from /api/history, never demo data);
// the free data plan delivers a few symbols per call, so callers may ask again later
export async function loadYearHistory(symbols) {
  const now = new Date();
  const days = Math.ceil((now - new Date(now.getFullYear() - 1, 11, 15)) / 86400000) + 5;
  const list = [...new Set(["SPY", ...symbols.filter(Boolean)])];
  const out = {};
  for (let i = 0; i < list.length; i += 50) {
    const { api, rename } = toApi(list.slice(i, i + 50));
    try {
      const r = await fetch(`/api/history?ohlc=1&days=${days}&symbols=${encodeURIComponent(api.join(","))}`);
      if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) continue;
      Object.assign(out, rename((await r.json())?.ohlc || {}));
    } catch { /* offline */ }
  }
  return out;
}

// ── Currency effect THIS YEAR on the positions still held ──────────────────────────────────────
// For each purchase still held: how much of its value in the base currency comes from the exchange
// rate moving since 1 January (bought before) or since the purchase day (bought this year).
// The exposure currency is the quote's (Bitcoin bought in CZK at Revolut still moves with USD).
// fxHist: { "USD/CZK": rows, "EUR/CZK": rows, … } (rows as above).
export const fxPair = (c) => `${c}/CZK`;
export function fxEffectYtd(portfolio, quotes, baseCcy, fxHist, quoteCcy) {
  const y0 = yearStart();
  const rateOn = (c, day, strict) => (c === "CZK" ? 1 : closeOn(fxHist?.[fxPair(c)] || [], day, strict));
  const rateNow = (c) => { if (c === "CZK") return 1; const rows = fxHist?.[fxPair(c)]; return rows?.length ? rows[rows.length - 1][3] : NaN; };
  const { rows } = buildOverview(portfolio, quotes, baseCcy, {});
  const by = {};
  let total = 0, missing = 0;
  for (const r of rows) {
    if (!(Number.isFinite(r.valueAcc) && r.valueAcc > 0 && r.qty > 0)) continue;
    const ccy = String(quoteCcy(r) || r.currency || "").toUpperCase().replace("GBX", "GBP");
    if (!ccy || ccy === baseCcy) continue;
    const nowK = rateNow(ccy) / rateNow(baseCcy);
    if (!(nowK > 0)) { missing++; continue; }
    const perShare = r.valueAcc / r.qty;
    let eff = 0, ok = true;
    for (const l of heldLots(r)) {
      const day = l.date ? String(l.date).slice(0, 10) : null;
      const bought = day && day >= y0;
      const refK = bought ? rateOn(ccy, day) / rateOn(baseCcy, day) : rateOn(ccy, y0, true) / rateOn(baseCcy, y0, true);
      if (!(refK > 0)) { ok = false; break; }
      eff += perShare * l.qty * (1 - refK / nowK);
    }
    if (!ok) { missing++; continue; }
    const b = (by[ccy] ||= { ccy, effect: 0, value: 0, from: rateOn(ccy, y0, true) / rateOn(baseCcy, y0, true), now: nowK });
    b.effect += eff; b.value += r.valueAcc; total += eff;
  }
  const list = Object.values(by).sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return list.length ? { total, list, missing } : null;
}
