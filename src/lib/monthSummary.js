// "📅 Měsíční souhrn" – how the portfolio did in one calendar month, the best and the worst stock
// and the S&P 500 (SPY) in the same month. Shared by the app (card on Home) and /api/push (1st of the month).
//   portfolio: from the daily snapshots (pfHistory: { "YYYY-MM-DD": { v, inv?, rl? } }, CZK) –
//              change of profit (value − invested + realized), so deposits do not count as gains;
//              without snapshots: estimate = current holdings weighted by value (pctEst).
//   stocks:    close on the month's last trading day ÷ close before the month started.

export const MONTHS_CZ = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
export const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "YYYY-MM" of the month before the given day ("YYYY-MM-DD") */
export function prevMonth(day) {
  const [y, m] = String(day).split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
export const monthEnd = (month) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const addDays = (day, n) => new Date(new Date(day + "T12:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);

// close on or before a day (rows: [o,h,l,c,"YYYY-MM-DD"], oldest → newest); strict = before the day
function closeOn(rows, day, strict = false) {
  let ans = NaN;
  for (const r of rows || []) { if (strict ? r[4] < day : r[4] <= day) ans = r[3]; else break; }
  return ans;
}
function monthRet(rows, start, end) {
  if (!Array.isArray(rows) || rows.length < 3) return NaN;
  if (!rows.some((r) => r[4] >= start && r[4] <= end)) return NaN; // no trading data inside the month
  const c0 = closeOn(rows, start, true), c1 = closeOn(rows, end);
  return c0 > 0 && c1 > 0 ? (c1 / c0 - 1) * 100 : NaN;
}

/**
 * month: "YYYY-MM"; positions: [{ ticker, sym, value }] (value in any one currency, for weights);
 * hist: { sym: rows } incl. "SPY"; pfHistory: daily snapshots.
 */
export function monthSummary({ month, positions = [], hist = {}, pfHistory = {} }) {
  const s = periodSummary({ start: `${month}-01`, end: monthEnd(month), positions, hist, pfHistory });
  return s && { ...s, month };
}

/** the same for any period (start / end "YYYY-MM-DD"); late = how many days after start the first snapshot may be */
export function periodSummary({ start, end, positions = [], hist = {}, pfHistory = {}, late = 4 }) {
  // portfolio from snapshots
  let ch = NaN, pct = NaN;
  const pts = Object.entries(pfHistory || {}).filter(([, x]) => x && x.v > 0).sort(([a], [b]) => a.localeCompare(b));
  const p1 = [...pts].reverse().find(([d]) => d <= end && d >= addDays(end, -6));
  const p0 = [...pts].reverse().find(([d]) => d < start && d >= addDays(start, -8)) || pts.find(([d]) => d >= start && d <= addDays(start, late));
  if (p0 && p1 && p0[0] < p1[0]) {
    const x0 = p0[1], x1 = p1[1];
    const profit = (x) => x.v - (Number.isFinite(x.inv) ? x.inv : 0) + (Number.isFinite(x.rl) ? x.rl : 0);
    ch = Number.isFinite(x0.inv) && Number.isFinite(x1.inv) ? profit(x1) - profit(x0) : x1.v - x0.v;
    pct = (ch / x0.v) * 100;
  }
  // stocks (same ticker at more brokers → once, weights added up)
  const by = new Map();
  for (const p of positions) {
    const k = String(p.ticker || p.sym).replace(/\.[A-Z]+$/, "");
    const o = by.get(k) || { ticker: k, sym: p.sym, value: 0 };
    o.value += Number.isFinite(p.value) && p.value > 0 ? p.value : 0;
    by.set(k, o);
  }
  const stocks = [];
  for (const o of by.values()) {
    const r = monthRet(hist[o.sym], start, end);
    if (Number.isFinite(r)) stocks.push({ ...o, ret: r });
  }
  stocks.sort((a, b) => b.ret - a.ret);
  const w = stocks.reduce((s, x) => s + x.value, 0);
  const pctEst = w > 0 ? stocks.reduce((s, x) => s + x.ret * x.value, 0) / w : NaN;
  const spx = monthRet(hist.SPY, start, end);
  if (!Number.isFinite(pct) && !stocks.length) return null;
  return {
    start, end, from: p0?.[0] || null, ch, pct, pctEst, spx,
    best: stocks[0] || null,
    worst: stocks.length > 1 ? stocks[stocks.length - 1] : null,
    stocks, missing: by.size - stocks.length,
  };
}

const kc = (v) => `${v >= 0 ? "+" : "−"}${Math.round(Math.abs(v)).toLocaleString("cs-CZ").replace(/ /g, " ")} Kč`;
const pc = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")} %`;

/** push notification text (Czech) */
export function monthPush(s) {
  if (!s) return null;
  const name = MONTHS_CZ[Number(s.month.slice(5)) - 1];
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  const mine = Number.isFinite(s.pct) ? s.pct : s.pctEst;
  if (!Number.isFinite(mine)) return null;
  const head = Number.isFinite(s.ch) ? `${kc(s.ch)} (${pc(s.pct)})` : `${pc(mine)}`;
  const parts = [];
  if (Number.isFinite(s.spx)) parts.push(`S&P 500 ${pc(s.spx)}${mine > s.spx ? " – porazili jste trh 🏆" : ""}.`);
  if (s.best) parts.push(`Nejlepší ${s.best.ticker} ${pc(s.best.ret)}${s.worst ? `, nejhorší ${s.worst.ticker} ${pc(s.worst.ret)}` : ""}.`);
  return { title: `📅 ${Name}: ${head}`, body: `${parts.join(" ")} Klepněte pro celý souhrn.`.trim() };
}
