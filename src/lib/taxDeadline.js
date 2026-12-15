// Czech personal income tax return deadlines for tax year Y (filed in Y+1):
//   paper 1 April, electronic 1 May (from 2021), with a tax adviser 1 July.
// A deadline that falls on a weekend or a public holiday moves to the next working day.
// Shared by the app (reminder card) and /api/push (reminders). Informational only – not tax advice.
const iso = (d) => d.toISOString().slice(0, 10);
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

// Easter Sunday (Gregorian, anonymous algorithm)
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}
export function czHolidays(y) {
  const e = easter(y).getTime();
  return new Set([
    `${y}-01-01`, `${y}-05-01`, `${y}-05-08`, `${y}-07-05`, `${y}-07-06`, `${y}-09-28`, `${y}-10-28`, `${y}-11-17`, `${y}-12-24`, `${y}-12-25`, `${y}-12-26`,
    iso(new Date(e - 2 * 864e5)), iso(new Date(e + 864e5)), // Good Friday, Easter Monday
  ]);
}
export function nextWorkday(day) {
  let d = new Date(day + "T00:00:00Z");
  const hol = czHolidays(d.getUTCFullYear());
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || hol.has(iso(d))) d = new Date(d.getTime() + 864e5);
  return iso(d);
}
/** deadlines for tax year Y */
export function taxDeadlines(year) {
  const y = Number(year) + 1;
  return { year: Number(year), paper: nextWorkday(`${y}-04-01`), online: nextWorkday(`${y}-05-01`), adviser: nextWorkday(`${y}-07-01`) };
}
export const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
export const czDate = (day) => { const [y, m, d] = day.split("-").map(Number); return `${d}. ${m}. ${y}`; };

/**
 * Which reminder is due on a day (YYYY-MM-DD) for last year's return:
 *   null outside the season (before 15 January, after the electronic deadline)
 *   { stage: "early" | "soon" | "last", ... } – "soon" = 30 days or less before the paper deadline,
 *   "last" = after the paper deadline, until the electronic one.
 */
export function taxSeason(today) {
  const year = Number(today.slice(0, 4)) - 1;
  const d = taxDeadlines(year);
  if (today < `${year + 1}-01-15` || today > d.online) return null;
  const toPaper = daysBetween(today, d.paper), toOnline = daysBetween(today, d.online);
  const stage = toPaper < 0 ? "last" : toPaper <= 30 ? "soon" : "early";
  return { ...d, stage, toPaper, toOnline };
}

/** push reminders (Czech): 30 and 7 days before the paper deadline, 7 days and 1 day before the electronic one */
export function taxPush(today) {
  const s = taxSeason(today);
  if (!s) return null;
  const marks = [["p30", s.toPaper, 30], ["p7", s.toPaper, 7], ["e7", s.toOnline, 7], ["e1", s.toOnline, 1]];
  // due on the day itself or up to 2 days later (if the check did not run that day)
  const hit = marks.find(([, left, at]) => left <= at && left > at - 3);
  if (!hit) return null;
  const [tag, left] = hit;
  const online = tag.startsWith("e");
  return {
    key: `tax:${s.year}:${tag}`,
    title: online
      ? `🧾 Daňové přiznání elektronicky do ${czDate(s.online)}`
      : `🧾 Blíží se daňové přiznání za rok ${s.year}`,
    body: online
      ? `Zbývá ${left === 1 ? "1 den" : left < 5 ? `${left} dny` : `${left} dní`}. Prodali jste loni akcie se ziskem nebo dostali zahraniční dividendy? Podklad najdete v aplikaci.`
      : `Termín je ${czDate(s.paper)} (papírově), elektronicky ${czDate(s.online)}. Prodali jste loni akcie nebo dostali dividendy? Podklad najdete v aplikaci.`,
  };
}
