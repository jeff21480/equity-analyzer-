// Reminder before a paid Premium runs out: 7 days before and on the last day / the day before.
// until = last day included ("YYYY-MM-DD"), today = Prague date. Shared by /api/push and the app.
const days = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
const czDate = (d) => { const [y, m, dd] = d.split("-").map(Number); return `${dd}. ${m}. ${y}`; };

/** days left including today (0 = last day), or null when not paid / already over */
export function premiumLeft(until, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(until || "")) || until < today) return null;
  return days(today, until);
}

/** the push due today, or null */
export function premiumEndPush(until, today) {
  const left = premiumLeft(until, today);
  if (left == null) return null;
  const tag = left <= 1 ? "1" : left >= 6 && left <= 7 ? "7" : null;
  if (!tag) return null;
  const when = left === 0 ? "dnes" : left === 1 ? "zítra" : `za ${left} dní`;
  return {
    key: `premend:${until}:${tag}`,
    title: `👑 Vaše Premium končí ${when}`,
    body: `Platí do ${czDate(until)}. Prodlužte ho, ať vám zůstanou AI analýzy, ranní novinky a daňové podklady. Klepněte pro platbu.`,
  };
}
