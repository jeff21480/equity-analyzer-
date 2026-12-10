// Is a quote's daily change really "today's"? Before the exchange opens, price/previousClose are still
// yesterday's session – then the move is old news. Shared by the app (Inbox) and /api/push.
const dayIn = (ms, tz) => {
  try { return new Date(ms).toLocaleDateString("en-CA", tz ? { timeZone: tz } : undefined); } catch { return new Date(ms).toISOString().slice(0, 10); }
};
/** the trading day of the quote's last trade (YYYY-MM-DD, exchange time), or null when unknown */
export function tradeDay(q) {
  return q && Number(q.time) > 0 ? dayIn(Number(q.time), q.tz) : null;
}
/** true when the last trade happened today in the exchange's own time zone (unknown → true) */
export function tradedToday(q, now = Date.now()) {
  const d = tradeDay(q);
  if (!d) return true;
  if (!q.tz) return now - Number(q.time) < 12 * 3_600_000;
  return d === dayIn(now, q.tz);
}
