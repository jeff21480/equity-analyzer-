// Portfolio maths: combines imported positions with market quotes.
import { fxRate, fxPrevRate, hasQuotedFx, quoteSymbol } from "../data/provider.js";
import { sectorOf } from "./sectors.js";
import { stockRisk } from "./risk.js";

/**
 * Builds table rows for one broker account.
 * Values are in the account currency (accCcy).
 */
// factor: 1 unit of the quote currency → position currency (GBp/GBX = pence)
export function quoteToPosition(qc, pc) {
  if (!qc || !pc) return 1;
  const pence = qc === "GBp" || qc === "GBX" || qc === "GBx";
  const from = pence ? "GBP" : qc.toUpperCase();
  const k = from === pc.toUpperCase() ? 1 : fxRate(from, pc.toUpperCase());
  return Number.isFinite(k) && k > 0 ? k * (pence ? 0.01 : 1) : 1;
}

// Currency the statement price is really in. The broker file tells us the exchange rate it used
// (statementFx = account currency per 1 unit of the instrument); the currency whose live rate is
// closest to it wins (USD ≈ 22 Kč vs EUR ≈ 24 Kč are ~10 % apart). Fixes guesses like SK Hynix
// at XTB being priced in USD although its ticker is German (.DE).
const CCYS = ["USD", "EUR", "GBP", "CHF", "PLN", "CZK"];
export function positionCurrency(p, accCcy) {
  const sf = p.statementFx;
  if (!(Number.isFinite(sf) && sf > 0) || !accCcy) return p.currency;
  let best = null, bestErr = Infinity;
  for (const c of CCYS) {
    const r = fxRate(c, accCcy);
    if (!(Number.isFinite(r) && r > 0)) continue;
    const err = Math.abs(sf / r - 1);
    if (err < bestErr) { best = c; bestErr = err; }
  }
  return best && bestErr < 0.04 ? best : p.currency;
}

// Brokers that convert a foreign-currency position into the account currency with a fee
// (XTB: 0.5 % currency conversion when the shares are sold) → value = what you would really get.
export const COIN_Q = /^(BTC|ETH|SOL|XRP|ADA|DOGE|DOT|LTC|BNB|AVAX|LINK|TRX|XLM|SHIB|MATIC|POL|ATOM|UNI|BCH|ETC|FLOKI|PEPE|MEW|BONK|WIF|SUI|TON|NEAR|APT|ARB|OP)([-/.]?(USDT?|USD|CRYPTO|CC))?$/i;
// currency of a quote: its own, else USD for a coin (BTC/USD comes without one), else the fallback
export const quoteCcyOf = (q, ticker, fallback) => q?.currency || (COIN_Q.test(String(ticker || "")) ? "USD" : fallback);
export const FX_FEE = { xtb: 0.005 };

export function buildRows(positions, quotes, accCcy, sectorOverrides, riskOverrides = {}, fxFee = 0) {
  const rows = positions.map((p) => {
    const q = quotes[quoteSymbol(p)];
    // a demo (invented) quote must never move the real portfolio → statement price, no day change
    const fake = !!q?.demo && Number.isFinite(p.statementPrice);
    // the quote can be in another currency than the position (XTB: SK Hynix in USD, quote HY9H.DE in EUR;
    // London quotes in pence) → convert the quote into the position currency first
    const ccy = positionCurrency(p, accCcy);
    // a coin quote without a currency is in USD (BTC/USD) – never read it as the position currency (CZK)
    const qCcy = q?.currency || (q && COIN_Q.test(String(p.ticker || p.brokerSymbol || "")) ? "USD" : undefined);
    const qk = q && !fake ? quoteToPosition(qCcy, ccy) : 1;
    const price = q && !fake && Number.isFinite(q.price) ? q.price * qk : p.statementPrice;
    const prev = q && !fake && Number.isFinite(q.previousClose) ? q.previousClose * qk : NaN;
    // prefer the current quoted FX rate; fall back to the rate implied by the statement
    const quotedFx = hasQuotedFx(ccy) && (accCcy === "CZK" || hasQuotedFx(accCcy));
    const fxMid = quotedFx ? fxRate(ccy, accCcy) : Number.isFinite(p.statementFx) && p.statementFx > 0 ? p.statementFx : fxRate(ccy, accCcy);
    // the statement's own rate already includes the broker's conversion → fee only on the market rate
    const fee = quotedFx && ccy !== accCcy ? 1 - fxFee : 1;
    const fx = fxMid * fee;
    const fxPrev = (quotedFx && Number.isFinite(fxPrevRate(ccy, accCcy)) ? fxPrevRate(ccy, accCcy) : fxMid) * fee;
    const valueAcc = p.qty * price * fx;
    const investedAcc = Number.isFinite(p.investedAcc)
      ? p.investedAcc
      : Number.isFinite(p.avgPrice) ? p.qty * p.avgPrice * fx : NaN; // unknown purchase price
    const plAcc = valueAcc - investedAcc;
    const dayChangePct = Number.isFinite(prev) && prev > 0 ? ((price - prev) / prev) * 100 : NaN;
    // today = price move + currency move (like the broker shows it in the account currency)
    const dayChangeAcc = Number.isFinite(prev) ? p.qty * (price * fx - prev * fxPrev) : NaN;
    return {
      ...p,
      currency: ccy,
      price,
      prev,
      fx,
      fxFee: fee < 1 ? 1 - fee : 0,
      valueAcc,
      investedAcc,
      plAcc,
      plPct: investedAcc ? (plAcc / investedAcc) * 100 : NaN,
      dayChangePct,
      dayChangeAcc,
      sector: sectorOf(p.brokerSymbol || p.ticker, sectorOverrides, p.category, p.name),
    };
  });
  for (const r of rows) r.risk = stockRisk(r, riskOverrides);
  const total = sumRows(rows);
  for (const r of rows) r.weight = total.value ? (r.valueAcc / total.value) * 100 : NaN;
  return { rows, total };
}

// Converts money columns of rows by factor k (account → display currency).
export function convertRows(rows, k) {
  if (k === 1) return { rows, total: sumRows(rows) };
  const out = rows.map((r) => ({
    ...r,
    valueAcc: r.valueAcc * k,
    investedAcc: r.investedAcc * k,
    plAcc: r.plAcc * k,
    dayChangeAcc: r.dayChangeAcc * k,
  }));
  return { rows: out, total: sumRows(out) };
}

export function sumRows(rows) {
  let value = 0, invested = 0, valueWithCost = 0, day = 0, dayKnown = false, costKnown = false;
  let dayBase = 0, dayCount = 0, count = 0; // value / number of positions that have today's change
  for (const r of rows) {
    if (Number.isFinite(r.valueAcc)) { value += r.valueAcc; count++; }
    if (Number.isFinite(r.investedAcc) && Number.isFinite(r.valueAcc)) {
      invested += r.investedAcc;
      valueWithCost += r.valueAcc;
      costKnown = true;
    }
    if (Number.isFinite(r.dayChangeAcc) && Number.isFinite(r.valueAcc)) { day += r.dayChangeAcc; dayBase += r.valueAcc; dayCount++; dayKnown = true; }
  }
  // P/L only over positions whose purchase price is known
  const pl = costKnown ? valueWithCost - invested : NaN;
  // today's % only over the positions that have today's price – otherwise the rest (no change known)
  // would dilute it towards 0 %
  const prevValue = dayBase - day;
  return {
    value,
    invested: costKnown ? invested : NaN,
    pl,
    plPct: invested ? (pl / invested) * 100 : NaN,
    day: dayKnown ? day : NaN,
    dayPct: dayKnown && prevValue ? (day / prevValue) * 100 : NaN,
    dayCount,
    count,
  };
}

// Groups rows by sector → [{ key, value, pct }], largest first.
export function sectorBreakdown(rows, valueKey = "valueAcc") {
  const m = new Map();
  let total = 0;
  for (const r of rows) {
    const v = r[valueKey];
    if (!Number.isFinite(v) || v <= 0) continue;
    m.set(r.sector, (m.get(r.sector) || 0) + v);
    total += v;
  }
  return [...m.entries()]
    .map(([key, value]) => ({ key, value, pct: total ? (value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}

// All brokers → rows converted into one base currency (for the overview).
export function buildOverview(portfolio, quotes, baseCcy, sectorOverrides, riskOverrides = {}) {
  const all = [];
  for (const [brokerId, acc] of Object.entries(portfolio.brokers || {})) {
    const { rows } = buildRows(acc.positions || [], quotes, acc.accountCurrency, sectorOverrides, riskOverrides, FX_FEE[brokerId] || 0);
    const k = fxRate(acc.accountCurrency, baseCcy);
    for (const r of rows) {
      all.push({
        ...r,
        brokerId,
        valueAcc: r.valueAcc * k,
        investedAcc: r.investedAcc * k,
        plAcc: r.plAcc * k,
        dayChangeAcc: r.dayChangeAcc * k,
      });
    }
  }
  const total = sumRows(all);
  for (const r of all) r.weight = total.value ? (r.valueAcc / total.value) * 100 : NaN;
  return { rows: all, total };
}

// Cash held at brokers (statement balances), converted to `ccy`.
export function cashTotal(accounts, ccy) {
  let sum = 0;
  for (const acc of accounts) for (const [c, v] of Object.entries(acc?.cash || {})) {
    const k = fxRate(c, ccy);
    if (Number.isFinite(v) && v > 0 && Number.isFinite(k)) sum += v * k;
  }
  return sum;
}
// sector slices + a "cash" slice
export function withCash(sectors, cash) {
  return cash > 0 ? [...sectors, { key: "cash", value: cash }] : sectors;
}
