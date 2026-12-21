// Exchange holidays & early closes computed from the exchanges' published rules.
// Rules can change (one-off closures, e.g. national mourning) – always verify on the
// exchange website: nyse.com, deutsche-boerse.com (Xetra), pse.cz.

const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun

// Anonymous Gregorian algorithm → Easter Sunday
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const shift = (date, days) => {
  const d = new Date(date.getTime() + days * 86400000);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
};
// n-th weekday (0=Sun..6=Sat) of a month; n = -1 → last
function nthWeekday(y, m, wd, n) {
  if (n > 0) {
    const first = dow(y, m, 1);
    return iso(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7);
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return iso(y, m, last - ((dow(y, m, last) - wd + 7) % 7));
}
// US rule: Saturday → Friday before, Sunday → Monday after
function observed(y, m, d) {
  const w = dow(y, m, d);
  const base = new Date(Date.UTC(y, m - 1, d));
  if (w === 6) return shift(base, -1);
  if (w === 0) return shift(base, 1);
  return iso(y, m, d);
}

function nyse(y) {
  const E = easter(y);
  const list = [
    // New Year: NYSE does not move a Saturday New Year to the Friday before
    ...(dow(y, 1, 1) === 6 ? [] : [[observed(y, 1, 1), { cz: "Nový rok", en: "New Year's Day" }]]),
    [nthWeekday(y, 1, 1, 3), { cz: "Den Martina Luthera Kinga", en: "Martin Luther King Jr. Day" }],
    [nthWeekday(y, 2, 1, 3), { cz: "Den prezidentů", en: "Presidents' Day" }],
    [shift(E, -2), { cz: "Velký pátek", en: "Good Friday" }],
    [nthWeekday(y, 5, 1, -1), { cz: "Memorial Day", en: "Memorial Day" }],
    [observed(y, 6, 19), { cz: "Juneteenth", en: "Juneteenth" }],
    [observed(y, 7, 4), { cz: "Den nezávislosti USA", en: "Independence Day" }],
    [nthWeekday(y, 9, 1, 1), { cz: "Svátek práce (Labor Day)", en: "Labor Day" }],
    [nthWeekday(y, 11, 4, 4), { cz: "Díkůvzdání", en: "Thanksgiving" }],
    [observed(y, 12, 25), { cz: "Vánoce", en: "Christmas" }],
  ];
  const closed = Object.fromEntries(list);
  const early = {};
  const thanks = nthWeekday(y, 11, 4, 4);
  early[shift(new Date(thanks + "T00:00:00Z"), 1)] = { time: "13:00", name: { cz: "den po Díkůvzdání", en: "day after Thanksgiving" } };
  if (![0, 6].includes(dow(y, 12, 24)) && !closed[iso(y, 12, 24)]) early[iso(y, 12, 24)] = { time: "13:00", name: { cz: "Štědrý den", en: "Christmas Eve" } };
  if (![0, 6].includes(dow(y, 7, 3)) && !closed[iso(y, 7, 3)]) early[iso(y, 7, 3)] = { time: "13:00", name: { cz: "před Dnem nezávislosti", en: "before Independence Day" } };
  return { closed, early };
}

function xetra(y) {
  const E = easter(y);
  return {
    closed: {
      [iso(y, 1, 1)]: { cz: "Nový rok", en: "New Year's Day" },
      [shift(E, -2)]: { cz: "Velký pátek", en: "Good Friday" },
      [shift(E, 1)]: { cz: "Velikonoční pondělí", en: "Easter Monday" },
      [iso(y, 5, 1)]: { cz: "Svátek práce", en: "Labour Day" },
      [iso(y, 12, 24)]: { cz: "Štědrý den", en: "Christmas Eve" },
      [iso(y, 12, 25)]: { cz: "Vánoce", en: "Christmas" },
      [iso(y, 12, 26)]: { cz: "Druhý svátek vánoční", en: "Boxing Day" },
      [iso(y, 12, 31)]: { cz: "Silvestr", en: "New Year's Eve" },
    },
    early: {},
  };
}

function pse(y) {
  const E = easter(y);
  const fixed = [[1, 1, "Nový rok"], [5, 1, "Svátek práce"], [5, 8, "Den vítězství"], [7, 5, "Cyril a Metoděj"], [7, 6, "Mistr Jan Hus"],
    [9, 28, "Den české státnosti"], [10, 28, "Vznik Československa"], [11, 17, "Den boje za svobodu"], [12, 24, "Štědrý den"],
    [12, 25, "1. svátek vánoční"], [12, 26, "2. svátek vánoční"]];
  const closed = Object.fromEntries(fixed.map(([m, d, n]) => [iso(y, m, d), { cz: n, en: n }]));
  closed[shift(E, -2)] = { cz: "Velký pátek", en: "Good Friday" };
  closed[shift(E, 1)] = { cz: "Velikonoční pondělí", en: "Easter Monday" };
  return { closed, early: {} };
}

// Euronext (Amsterdam, Paris, Brussels, Lisbon) – published trading calendar
function euronext(y) {
  const E = easter(y);
  return {
    closed: {
      [iso(y, 1, 1)]: { cz: "Nový rok", en: "New Year's Day" },
      [shift(E, -2)]: { cz: "Velký pátek", en: "Good Friday" },
      [shift(E, 1)]: { cz: "Velikonoční pondělí", en: "Easter Monday" },
      [iso(y, 5, 1)]: { cz: "Svátek práce", en: "Labour Day" },
      [iso(y, 12, 25)]: { cz: "Vánoce", en: "Christmas" },
      [iso(y, 12, 26)]: { cz: "Druhý svátek vánoční", en: "Boxing Day" },
    },
    early: { [iso(y, 12, 24)]: { time: "14:05", name: { cz: "Štědrý den", en: "Christmas Eve" } }, [iso(y, 12, 31)]: { time: "14:05", name: { cz: "Silvestr", en: "New Year's Eve" } } },
  };
}
// London Stock Exchange (main English bank holidays, approximated for Mondays)
function lse(y) {
  const E = easter(y);
  const firstMon = (m) => { const d = new Date(Date.UTC(y, m - 1, 1)); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  const lastMon = (m) => { const d = new Date(Date.UTC(y, m, 0)); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  return {
    closed: {
      [iso(y, 1, 1)]: { cz: "Nový rok", en: "New Year's Day" },
      [shift(E, -2)]: { cz: "Velký pátek", en: "Good Friday" },
      [shift(E, 1)]: { cz: "Velikonoční pondělí", en: "Easter Monday" },
      [firstMon(5)]: { cz: "Májový svátek", en: "Early May bank holiday" },
      [lastMon(5)]: { cz: "Jarní svátek", en: "Spring bank holiday" },
      [lastMon(8)]: { cz: "Letní svátek", en: "Summer bank holiday" },
      [iso(y, 12, 25)]: { cz: "Vánoce", en: "Christmas" },
      [iso(y, 12, 26)]: { cz: "Druhý svátek vánoční", en: "Boxing Day" },
    },
    early: { [iso(y, 12, 24)]: { time: "12:30", name: { cz: "Štědrý den", en: "Christmas Eve" } }, [iso(y, 12, 31)]: { time: "12:30", name: { cz: "Silvestr", en: "New Year's Eve" } } },
  };
}

const RULES = { nyse, xetra, pse, euronext, lse };
const cache = {};
export function calendar(exId, year) {
  const k = exId + year;
  if (!cache[k]) cache[k] = RULES[exId] ? RULES[exId](year) : { closed: {}, early: {} };
  return cache[k];
}

// date in the exchange's own time zone → "YYYY-MM-DD"
export function localDate(tz, date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function dayInfo(exId, isoDate) {
  const c = calendar(exId, Number(isoDate.slice(0, 4)));
  if (c.closed[isoDate]) return { closed: true, name: c.closed[isoDate] };
  if (c.early[isoDate]) {
    const e = c.early[isoDate];
    return typeof e === "string" ? { early: e, name: { cz: "", en: "" } } : { early: e.time, name: e.name || { cz: "", en: "" } };
  }
  return null;
}

// Upcoming closures / early closes within `days` days (weekdays only), today included.
export function upcomingClosures(exchanges, days = 4, now = new Date()) {
  const out = [];
  for (const ex of exchanges) {
    const today = localDate(ex.tz, now);
    const base = new Date(today + "T12:00:00Z");
    for (let i = 0; i <= days; i++) {
      const d = new Date(base.getTime() + i * 86400000);
      const s = d.toISOString().slice(0, 10);
      const w = d.getUTCDay();
      if (w === 0 || w === 6) continue;
      const info = dayInfo(ex.id, s);
      if (info) out.push({ ex, date: s, inDays: i, ...info });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
