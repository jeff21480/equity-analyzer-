// /api/push?action=key   → { publicKey } for subscribing
// /api/push?action=test  (POST, Authorization: Bearer <session>) → test notification to the user's devices
// /api/push?action=check – run every ~15 minutes by a scheduler (Supabase pg_cron).
// For every user with notifications on, it checks:
//   • price alerts (above / below) set in the watchlist row menu
//   • price near the user's buy level (within 1 %)
//   • target (sell) price of a held stock reached
//   • big daily move (±8 %) of a stock the user holds, ±1,5 % of a main index (S&P 500, Nasdaq, Dow Jones)
//   • earnings report tomorrow for held / watched stocks
//   • a tracked superinvestor's new large stake (13D/13G, Form 4) in the last 2 days
//   • weekly summary on Sunday evening (profit over the week, earnings coming next week)
//   • paid Premium ends in 7 days / tomorrow (with a link to pay)
//   • tax return reminders (Jan–May) for people who sold shares or got dividends last year
//   • monthly summary on the 1st–2nd of the month from 9:00 Prague time (last month, best / worst stock, S&P 500)
//   • a new message in the Community chat from someone else (one notification per check, newest message; off with chatOff)
//   • administrator only: new registrations and support messages (push + e-mail via Resend)
// Each notification is sent at most once (per day / per event), remembered in push_subs.sent
// as { key: { d: date, at: time, t: title, b: body } } – the app reads it back for its notification list.
// It only reads data and sends notifications that are due, so calling it more often changes nothing.
import { tradeDay, tradedToday } from "../src/lib/tradeDay.js";
import { vapidKeys, sb, sendPush, userFromToken, sbUrl, serviceKey, isAdminToken, setAiAccess, addDeepCredits, addPremium, premiumOf, planConfig, pragueToday, creditStatus, setCreditBase } from "./_lib/push.js";
import { INVESTORS } from "../src/data/investors.js";
import { companyNews, rateHeadlines, topForUser } from "./_lib/briefing.js";
import { monthSummary, monthPush, prevMonth } from "../src/lib/monthSummary.js";
import { earnSummary } from "../src/lib/earnSummary.js";
import { taxPush } from "../src/lib/taxDeadline.js";
import { premiumEndPush } from "../src/lib/premiumEnd.js";
import { welcomeMail, nudgeMail, mailDue, WELCOME_FROM } from "./_lib/welcome.js";

// the morning briefing waits for one Claude call that rates the overnight headlines
export const config = { maxDuration: 120 };

let lastRun = 0;
const BROKER_NAMES = { xtb: "XTB", tastytrade: "Tastytrade", trading212: "Trading 212", degiro: "DEGIRO", ibkr: "Interactive Brokers", revolut: "Revolut", etoro: "eToro", fio: "Fio", anycoin: "Anycoin", coinbase: "Coinbase", binance: "Binance" };
const today = () => new Date().toISOString().slice(0, 10);
const cz = (s) => String(s).replace(".", ",");
// when in the day a US company reports, in Czech time (US market 15:30–22:00 our time)
export const earnWhen = (h) => (h === "bmo" ? "před otevřením burzy v USA (obvykle mezi 12. a 15. hodinou našeho času)" : h === "amc" ? "po zavření burzy v USA (obvykle kolem 22. hodiny našeho času)" : h === "dmh" ? "během obchodování v USA" : "");
const fmt = (v) => cz(Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(4));

async function getJson(base, path) {
  try {
    const r = await fetch(`${base}${path}`);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// "📊 Váš týden": profit change over the last 7 days from the synced daily values + earnings coming next week
export function weekly(d, fund = {}, symOf = (t) => t, held = new Map()) {
  const pts = Object.entries(d.pfHistory || {}).filter(([, x]) => x && x.v > 0).sort(([a], [b]) => a.localeCompare(b));
  if (pts.length < 2) return null;
  const [lastD, x1] = pts[pts.length - 1];
  const weekAgo = new Date(new Date(lastD).getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const prev = [...pts].reverse().find(([dd]) => dd <= weekAgo);
  if (!prev || lastD < new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)) return null; // no fresh data
  const x0 = prev[1];
  const profit = (x) => x.v - (Number.isFinite(x.inv) ? x.inv : 0) + (Number.isFinite(x.rl) ? x.rl : 0);
  const both = Number.isFinite(x0.inv) && Number.isFinite(x1.inv);
  const ch = both ? profit(x1) - profit(x0) : x1.v - x0.v;
  const pct = (ch / x0.v) * 100;
  const kc = (v) => `${v >= 0 ? "+" : "−"}${Math.round(Math.abs(v)).toLocaleString("cs-CZ").replace(/\u00a0/g, " ")} Kč`;
  const in7 = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10), t0 = today();
  const earn = [...held.keys()].filter((tk) => { const ne = fund[symOf(tk)]?.nextEarnings; return ne && ne > t0 && ne <= in7; }).slice(0, 4);
  return {
    title: `📊 Váš týden: ${kc(ch)} (${pct >= 0 ? "+" : "−"}${cz(Math.abs(pct).toFixed(1))} %)`,
    body: `Portfolio má teď ${kc(x1.v).slice(1)}.${earn.length ? ` Příští týden výsledky: ${earn.join(", ")}.` : ""} Klepněte pro podrobnosti.`,
  };
}

// ---------- "☀️ Ranní přehled": what happened overnight with the user's stocks (weekday mornings) ----------
/** Prague local time: { date: "YYYY-MM-DD", wd: 0–6 (Sunday = 0), h, m } */
export function pragueNow(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), h: Number(p.hour), m: Number(p.minute), s: Number(p.second) };
}
/** the overnight window in ms: yesterday 20:00 → today 07:00 Prague (Monday: Friday 20:00 → 07:00) */
export function nightRange(pn = pragueNow(), now = Date.now()) {
  const sinceMidnight = ((pn.h * 60 + pn.m) * 60 + (pn.s || 0)) * 1000;
  const midnight = now - sinceMidnight;
  return { since: midnight - (pn.wd === 1 ? 52 : 4) * 3_600_000, until: midnight + 7 * 3_600_000 };
}
/** Monday–Friday, 7:00–10:59 in Prague (the scheduler runs every ~15 min, the key makes it once a day) */
export function morningWindow(pn = pragueNow()) {
  return pn.wd >= 1 && pn.wd <= 5 && pn.h >= 7 && pn.h < 11;
}
const MT = {
  cz: { title: "☀️ Ranní přehled", idx: "S&P 500", mine: "Vaše akcie", earn: "Dnes výsledky", div: "Dividenda dnes", news: (n, p, g) => `${n} ${n === 1 ? "nová zpráva" : n < 5 ? "nové zprávy" : "nových zpráv"}${p || g ? ` (▲${p} ▼${g})` : ""}`, inv: "Velký investor", tap: "Klepněte pro podrobnosti." },
  sk: { title: "☀️ Ranný prehľad", idx: "S&P 500", mine: "Vaše akcie", earn: "Dnes výsledky", div: "Dividenda dnes", news: (n, p, g) => `${n} ${n === 1 ? "nová správa" : n < 5 ? "nové správy" : "nových správ"}${p || g ? ` (▲${p} ▼${g})` : ""}`, inv: "Veľký investor", tap: "Ťuknite pre podrobnosti." },
  en: { title: "☀️ Morning briefing", idx: "S&P 500", mine: "Your stocks", earn: "Earnings today", div: "Dividend today", news: (n, p, g) => `${n} new headline${n === 1 ? "" : "s"}${p || g ? ` (▲${p} ▼${g})` : ""}`, inv: "Big investor", tap: "Tap for details." },
};
const BT = { cz: "☀️ Nejdůležitější zprávy přes noc", sk: "☀️ Najdôležitejšie správy cez noc", en: "☀️ Top overnight news for you" };
/** push text from the user's top headlines: "1. NVDA: … 2. …" */
export function briefingPush(top, lang = "cz") {
  const title = BT[lang] || BT.cz;
  const body = top.map((x, i) => `${i + 1}. ${x.tone === "pos" ? "▲ " : x.tone === "neg" ? "▼ " : ""}${x.tk ? `${x.tk}: ` : ""}${x.s}`).join("\n");
  return { title, body: body.slice(0, 600) };
}
const pctTxt = (v, lang) => `${v >= 0 ? "+" : "−"}${(lang === "en" ? String : cz)(Math.abs(v).toFixed(1))} %`;
/** the morning push for one user – null when there is nothing to say (no holdings) */
export function morning({ held, symOf, quotes, fund = {}, news = {}, fresh = [], lang = "cz", date, now = Date.now() }) {
  if (!held?.size) return null;
  const L = MT[lang] || MT.cz;
  const parts = [];
  const spx = quotes.SPX?.changePct;
  if (Number.isFinite(spx)) parts.push(`${L.idx} ${pctTxt(spx, lang)}.`);
  const moves = [...held.keys()].map((tk) => [tk, quotes[symOf(tk)]?.changePct]).filter(([, v]) => Number.isFinite(v)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  if (moves.length) parts.push(`${L.mine}: ${moves.map(([tk, v]) => `${tk} ${pctTxt(v, lang)}`).join(", ")}.`);
  const earn = [...held.keys()].filter((tk) => { const f = fund[symOf(tk)]; return f && !f.demo && f.nextEarnings === date; });
  if (earn.length) parts.push(`${L.earn}: ${earn.slice(0, 4).join(", ")}.`);
  const div = [...held.keys()].filter((tk) => { const f = fund[symOf(tk)]; return f && !f.demo && (f.exDate === date || f.payDate === date); });
  if (div.length) parts.push(`${L.div}: ${div.slice(0, 4).join(", ")}.`);
  let n = 0, pos = 0, neg = 0;
  for (const tk of held.keys()) for (const x of news[symOf(tk)] || news[tk] || []) if (now - Number(x.time) < 18 * 3_600_000) { n++; if (x.sentiment === "pos") pos++; if (x.sentiment === "neg") neg++; }
  if (n) parts.push(`${L.news(n, pos, neg)}.`);
  if (fresh.length) parts.push(`${L.inv}: ${fresh.slice(0, 2).join(", ")}.`);
  if (!parts.length) return null;
  return { title: L.title, body: `${parts.join(" ")} ${L.tap}`.slice(0, 300) };
}

const MAILBOX = "briefing:";
/**
 * Weekday mornings: for every user with a portfolio (not only those with notifications), AI picks the
 * most important overnight news (20:00–07:00 Prague) about THEIR stocks. One shared Claude call for all.
 * Stored in the user's mailbox row in push_subs (endpoint "briefing:<user id>"), which the app reads.
 * Returns { userId: { title, body, items } } for this run (empty once everyone has today's).
 */
export async function morningBriefings(pn) {
  if (!morningWindow(pn)) return {};
  const key = `morning:${pn.date}`;
  const boxes = (await sb(`push_subs?select=id,user_id,sent&endpoint=like.${MAILBOX}*`)) || [];
  const boxOf = Object.fromEntries(boxes.map((b) => [b.user_id, b]));
  const rows = (await sb("user_data?select=user_id,portfolio:data->portfolio,morningOff:data->morningOff,lang:data->lang")) || [];
  // after the beta (PREMIUM_FROM) the morning news is a Premium feature
  let member = null;
  if (pragueToday() >= planConfig().from) {
    const admins = new Set(((await sb("app_admins?select=email").catch(() => null)) || []).map((a) => String(a.email || "").toLowerCase()));
    member = new Set((await authUsers()).filter((u) => admins.has(String(u.email || "").toLowerCase()) || u.app_metadata?.ai_access === true || premiumOf(u).paid).map((u) => u.id));
  }
  const due = [];
  for (const r of rows) {
    if (r.morningOff === true || boxOf[r.user_id]?.sent?.[key]) continue;
    if (member && !member.has(r.user_id)) continue;
    const held = new Map();
    for (const acc of Object.values(r.portfolio?.brokers || {})) for (const p of acc?.positions || []) if (p?.ticker) held.set(p.ticker, p.brokerSymbol || p.ticker);
    if (held.size) due.push({ uid: r.user_id, held, lang: r.lang === "en" || r.lang === "sk" ? r.lang : "cz" });
  }
  if (!due.length) return {};
  const { since, until } = nightRange(pn);
  // US-listed stocks only (the news source has no headlines for Prague / Frankfurt / London listings)
  const ns = [...new Set(due.flatMap((u) => [...u.held.values()]))].filter((x) => !/\.(DE|PR|L|UK|PA|AS|MI|SW|F|XETRA)$/i.test(x));
  const news = await companyNews(ns, since, 4, until);
  const rated = await rateHeadlines(news, [...new Set(due.map((u) => u.lang))]);
  if (news.length && !rated.some((x) => x.imp > 0)) return {}; // AI unavailable → try again in the next run
  const at = new Date().toISOString();
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const out = {};
  for (const u of due) {
    const items = topForUser(rated, [...u.held.keys(), ...u.held.values()], u.lang, 5);
    const m = items.length ? briefingPush(items, u.lang) : { title: (BT[u.lang] || BT.cz), body: "" };
    out[u.uid] = { ...m, items };
    const sent = { ...(boxOf[u.uid]?.sent || {}) };
    for (const [k, v] of Object.entries(sent)) if ((v?.d || "") < cutoff) delete sent[k];
    sent[key] = { d: pn.date, at, t: m.title, b: m.body, items };
    await sb("push_subs?on_conflict=endpoint", { method: "POST", body: JSON.stringify({ user_id: u.uid, endpoint: MAILBOX + u.uid, sub: { mailbox: true }, sent }), headers: { Prefer: "resolution=merge-duplicates,return=minimal" } }).catch(() => {});
  }
  return out;
}

export async function check(req, res) {
  if (!vapidKeys()) { res.status(501).json({ error: "not_configured" }); return; }
  if (Date.now() - lastRun < 3 * 60_000) { res.status(200).json({ skipped: "too_soon" }); return; }
  lastRun = Date.now();
  const base = `https://${req.headers.host || "equity-analyzer-omega.vercel.app"}`;
  try {
    let ev = null, mailed = 0, mailErr;
    try { ev = await adminEvents(); } catch { ev = null; }
    try { mailed = await adminMail(ev); } catch (e) { mailErr = String(e?.message || e).slice(0, 160); }
    let weeklyMail = null;
    try { weeklyMail = await weeklyMails(base); } catch (e) { weeklyMail = { error: String(e?.message || e).slice(0, 120) }; }
    let welcome = null;
    try { welcome = await welcomeMails(); } catch (e) { welcome = { error: String(e?.message || e).slice(0, 120) }; }
    // "📰 Ranní novinky" for everyone with a portfolio (also without notifications)
    const pn = pragueNow();
    const morningKey = `morning:${pn.date}`;
    let briefs = {}, briefErr;
    try { briefs = await morningBriefings(pn); } catch (e) { briefErr = String(e?.message || e).slice(0, 160); }
    // real devices only (the "briefing:<user>" rows are each user's mailbox for the morning news)
    const subs = (await sb(`push_subs?select=id,user_id,sub,sent&endpoint=not.like.${MAILBOX}*`)) || [];
    if (!subs.length) { res.status(200).json({ subs: 0, briefs: Object.keys(briefs).length, briefErr, mailed, mailErr, weeklyMail, welcome }); return; }
    const userIds = [...new Set(subs.map((s) => s.user_id))];
    const rows = (await sb(`user_data?select=user_id,data&user_id=in.(${userIds.join(",")})`)) || [];
    const dataOf = Object.fromEntries(rows.map((r) => [r.user_id, r.data || {}]));

    // what each user cares about
    const plan = {};
    const allSyms = new Set();
    for (const uid of userIds) {
      const d = dataOf[uid] || {};
      const held = new Map();
      for (const acc of Object.values(d.portfolio?.brokers || {})) for (const p of acc.positions || []) held.set(p.ticker, p.brokerSymbol || p.ticker);
      const watch = new Set([...(d.watchTickers || []), ...Object.keys(d.alerts || {}), ...Object.keys(d.buyLevels || {})]);
      const symOf = (tk) => held.get(tk) || d.alerts?.[tk]?.symbol || tk;
      for (const tk of [...held.keys(), ...watch]) allSyms.add(symOf(tk));
      plan[uid] = { d, held, watch, symOf };
    }
    const INDICES = [["SPX", "S&P 500"], ["IXIC", "Nasdaq"], ["DJI", "Dow Jones"]];
    const syms = [...new Set([...INDICES.map(([s]) => s), ...[...allSyms].slice(0, 57)])];
    const quotes = syms.length ? (await getJson(base, `/api/quotes?symbols=${encodeURIComponent(syms.join(","))}`))?.quotes || {} : {};
    const fund = syms.length ? (await getJson(base, `/api/fundamentals?symbols=${encodeURIComponent(syms.slice(0, 40).join(","))}`))?.data || {} : {};
    const fresh = (await getJson(base, `/api/superinvestors?ciks=${INVESTORS.slice(0, 5).map((i) => i.cik).join(",")}`))?.fresh || {};
    const fresh2 = (await getJson(base, `/api/superinvestors?ciks=${INVESTORS.slice(5, 10).map((i) => i.cik).join(",")}`))?.fresh || {};
    const fresh3 = (await getJson(base, `/api/superinvestors?ciks=${INVESTORS.slice(10).map((i) => i.cik).join(",")}`))?.fresh || {};
    const freshAll = { ...fresh, ...fresh2, ...fresh3 };
    const who = Object.fromEntries(INVESTORS.map((i) => [i.cik.replace(/^0+/, ""), i.person]));
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const pDay = pragueToday();
    const pHour = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Prague", hour: "2-digit", hour12: false }));

    // monthly summary (1st–2nd day of the month, from 9:00): daily closes of last month for held stocks + SPY
    const lastMonth = prevMonth(pDay);
    let monthHist = null;
    if (Number(pDay.slice(8)) <= 2 && pHour >= 9 && subs.some((s) => !(s.sent || {})[`month:${lastMonth}`])) {
      const held = new Set();
      for (const uid of userIds) for (const sym of plan[uid].held.values()) held.add(sym);
      const list = ["SPY", ...[...held].slice(0, 49)];
      monthHist = (await getJson(base, `/api/history?ohlc=1&days=45&symbols=${encodeURIComponent(list.join(","))}`))?.ohlc || {};
    }

    // paid Premium of each user (only in the auth data, not in user_data)
    const premUntil = {};
    try { for (const u of await authUsers()) if (u?.app_metadata?.premium_until) premUntil[u.id] = String(u.app_metadata.premium_until); } catch { /* reminders skipped this run */ }

    // Community chat: messages of the last 20 minutes (the check runs every ~15 min)
    let chat = [];
    try {
      const since = new Date(Date.now() - 20 * 60_000).toISOString();
      chat = (await sb(`chat_messages?select=id,user_id,body,created_at&created_at=gt.${encodeURIComponent(since)}&order=created_at.desc&limit=30`)) || [];
      const ids = [...new Set(chat.map((m) => m.user_id))];
      const nick = ids.length ? Object.fromEntries(((await sb(`community_profiles?select=user_id,nickname&user_id=in.(${ids.join(",")})`)) || []).map((x) => [x.user_id, x.nickname])) : {};
      chat = chat.map((m) => ({ ...m, nick: nick[m.user_id] || "Někdo" }));
    } catch { chat = []; }

    // notifications per user
    const out = {};
    for (const uid of userIds) {
      const { d, held, watch, symOf } = plan[uid];
      const list = (out[uid] = []);
      const q = (tk) => quotes[symOf(tk)];
      for (const [tk, a] of Object.entries(d.alerts || {})) {
        const p = q(tk)?.price;
        if (!Number.isFinite(p) || !a) continue;
        if (Number.isFinite(a.above) && p >= a.above) list.push({ key: `above:${tk}:${a.above}:${today()}`, title: `🔔 ${tk} nad ${fmt(a.above)}`, body: `Cena ${tk} je teď ${fmt(p)} – překročila vaši hranici ${fmt(a.above)}.`, url: "/?inbox=1" });
        if (Number.isFinite(a.below) && p <= a.below) list.push({ key: `below:${tk}:${a.below}:${today()}`, title: `🔔 ${tk} pod ${fmt(a.below)}`, body: `Cena ${tk} je teď ${fmt(p)} – klesla pod vaši hranici ${fmt(a.below)}.`, url: "/?inbox=1" });
      }
      for (const [tk, lvl] of Object.entries(d.buyLevels || {})) {
        const p = q(tk)?.price;
        if (Number.isFinite(p) && Number.isFinite(lvl) && p <= lvl * 1.01) list.push({ key: `buy:${tk}:${lvl}:${today()}`, title: `🎯 ${tk} u nákupní ceny`, body: `${tk} stojí ${fmt(p)}, vaše nákupní cena je ${fmt(lvl)}.`, url: "/?inbox=1" });
      }
      // target (sell) price of a held stock reached – once per target level
      for (const [tk, tg] of Object.entries(d.targets || {})) {
        const p = q(tk)?.price;
        if (held.has(tk) && Number.isFinite(p) && Number.isFinite(tg) && tg > 0 && p >= tg) list.push({ key: `target:${tk}:${tg}`, title: `🏁 ${tk} dosáhla cílové ceny`, body: `${tk} stojí ${fmt(p)}, váš cíl pro prodej byl ${fmt(tg)}. Zvažte, jestli prodat.`, url: "/?inbox=1" });
      }
      for (const tk of held.keys()) {
        const ch = tradedToday(q(tk)) ? q(tk)?.changePct : NaN; // yesterday's session before the open → no push
        if (Number.isFinite(ch) && Math.abs(ch) >= 8) list.push({ key: `move:${tk}:${tradeDay(q(tk)) || today()}`, title: `${ch > 0 ? "🚀" : "📉"} ${tk} ${ch > 0 ? "+" : ""}${cz(ch.toFixed(1))} % dnes`, body: `Vaše akcie ${tk} se dnes výrazně pohnula (${ch > 0 ? "+" : ""}${cz(ch.toFixed(1))} %).`, url: "/?inbox=1" });
      }
      for (const [sym, name] of INDICES) {
        const ch = tradedToday(quotes[sym]) ? quotes[sym]?.changePct : NaN;
        if (Number.isFinite(ch) && Math.abs(ch) >= 1.5) list.push({ key: `idx:${sym}:${tradeDay(quotes[sym]) || today()}`, title: `${ch > 0 ? "📈" : "📉"} ${name} ${ch > 0 ? "+" : ""}${cz(ch.toFixed(1))} % dnes`, body: `Hlavní index ${name} se dnes výrazně pohnul (${ch > 0 ? "+" : ""}${cz(ch.toFixed(1))} %).`, url: "/?inbox=1" });
      }
      for (const tk of new Set([...held.keys(), ...watch])) {
        const f = fund[symOf(tk)];
        if (f && !f.demo && f.nextEarnings === tomorrow) list.push({ key: `earn:${tk}:${tomorrow}`, title: `📣 ${tk} zítra zveřejní výsledky`, body: `Firma ${tk} oznámí hospodářské výsledky ${tomorrow.split("-").reverse().join(". ")}${earnWhen(f.earningsHour) ? ` – ${earnWhen(f.earningsHour)}` : ""}.`, url: "/?inbox=1" });
        // on the day itself (from 8:00 Prague time): a reminder with the time of day
        if (f && !f.demo && f.nextEarnings === pDay && pHour >= 8) list.push({ key: `earnday:${tk}:${pDay}`, title: `📣 ${tk} dnes zveřejní výsledky`, body: `${tk} dnes oznámí hospodářské výsledky${earnWhen(f.earningsHour) ? ` – ${earnWhen(f.earningsHour)}` : ""}. Cena se může výrazně pohnout.`, url: "/?inbox=1" });
        // results are out (actual numbers in) → a short summary, once per report, within 2 days of it
        const le = f && !f.demo ? f.lastEarnings : null;
        if (le?.date && (Number.isFinite(le.epsActual) || Number.isFinite(le.revenueActual)) && (Date.now() - Date.parse(le.date + "T12:00:00Z")) / 864e5 <= 2) {
          const sm = earnSummary(le);
          list.push({ key: `earnres:${tk}:${le.date}`, title: `📊 ${tk}: výsledky ${sm.q} – ${sm.head.replace(/^\S+\s/, "")}`.trim(), body: sm.text.slice(0, 170), url: "/" });
        }
      }
      // statement older than 30 days → remind once per statement (positions and cash are out of date)
      for (const [bid, acc] of Object.entries(d.portfolio?.brokers || {})) {
        if (bid === "manual" || !acc) continue;
        const sd = String(acc.reportDate || acc.importedAt || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(sd)) continue;
        const days = Math.floor((Date.now() - new Date(sd + "T12:00:00Z")) / 864e5);
        const name = BROKER_NAMES[bid] || bid;
        if (days > 30) list.push({ key: `stmt:${bid}:${sd}`, title: `📄 Čas nahrát nový výpis ${name}`, body: `Váš výpis z ${name} je ${days} dní starý. Nahrajte nový, ať máte aktuální pozice i výsledky.`, url: "/" });
      }
      // weekly summary – Sunday from 16:00 UTC (17–18 h in Prague), once per week
      const now = new Date();
      if (now.getUTCDay() === 0 && now.getUTCHours() >= 16) {
        const w = weekly(d, fund, symOf, held);
        if (w) list.push({ key: `week:${today()}`, title: w.title, body: w.body, url: "/?inbox=1" });
      }
      if (monthHist) {
        const positions = [];
        for (const acc of Object.values(d.portfolio?.brokers || {})) for (const p of acc?.positions || []) {
          const sym = p.brokerSymbol || p.ticker, pr = quotes[sym]?.price;
          if (p?.ticker && p.qty > 0) positions.push({ ticker: p.ticker, sym, value: p.qty * (Number.isFinite(pr) ? pr : p.statementPrice || p.avgPrice || 0) });
        }
        const m = monthPush(monthSummary({ month: lastMonth, positions, hist: monthHist, pfHistory: d.pfHistory }));
        if (m) list.push({ key: `month:${lastMonth}`, title: m.title, body: m.body, url: "/" });
      }
      const pe = pHour >= 9 ? premiumEndPush(premUntil[uid], pDay) : null;
      if (pe) list.push({ key: pe.key, title: pe.title, body: pe.body, url: "/?premium=1" });
      // tax return reminder – only when last year has sales or dividends in the uploaded statements
      const tp = pHour >= 9 ? taxPush(pDay) : null;
      if (tp) {
        const ly = String(Number(pDay.slice(0, 4)) - 1);
        const had = Object.values(d.portfolio?.brokers || {}).some((acc) => (acc?.trades || []).some((t) => String(t.closeTime || "").startsWith(ly))
          || Object.values(acc?.statements || {}).some((st) => Object.entries(st?.cashSummary?.byMonth || {}).some(([m, x]) => m.startsWith(ly) && x?.div > 0)));
        if (had) list.push({ key: tp.key, title: tp.title, body: tp.body, url: "/" });
      }
      if (!d.chatOff) {
        const mine = chat.filter((m) => m.user_id !== uid);
        if (mine.length) {
          const m = mine[0], n = mine.length, txt = String(m.body || "").replace(/\s+/g, " ").trim();
          list.push({ key: `chat:${m.id}`, title: n === 1 ? "💬 Nová zpráva v Komunitě" : `💬 ${n} ${n < 5 ? "nové zprávy" : "nových zpráv"} v Komunitě`, body: `${m.nick}: ${txt.length > 120 ? txt.slice(0, 120) + "…" : txt}`, url: "/?tab=community" });
        }
      }
      const br = briefs[uid];
      if (br?.items?.length) list.unshift({ key: morningKey, title: br.title, body: br.body, url: "/?morning=1", items: br.items });
      for (const [cik, items] of Object.entries(freshAll)) {
        for (const x of items || []) {
          if (x.date < twoDaysAgo || !(x.kind === "stake" || x.type === "buy")) continue;
          list.push({ key: `fresh:${x.url}`, title: `🔔 ${who[cik.replace(/^0+/, "")] || "Superinvestor"}: ${x.kind === "stake" ? "nový velký podíl" : "nákup"}`, body: `${x.ticker || ""} ${x.company || ""}`.trim(), url: "/?inbox=1" });
        }
      }
    }

    // administrator: new users and support messages go first
    if (ev?.items.length) for (const uid of ev.adminIds) if (out[uid]) out[uid].unshift(...ev.items.map(({ key, title, body, url }) => ({ key, title, body, url })));

    // send, at most once per key, and remember what was sent
    let sent = 0, removed = 0;
    for (const s of subs) {
      const done = { ...(s.sent || {}) };
      const due = (out[s.user_id] || []).filter((n) => !done[n.key]).slice(0, 5);
      if (!due.length) continue;
      let gone = false;
      for (const n of due) {
        try {
          await sendPush(s.sub, { title: n.title, body: n.body, url: n.url, tag: n.key });
          // keep the text too, so the app can show it again in its "Upozornění" list
          done[n.key] = { d: today(), at: new Date().toISOString(), t: n.title, b: n.body, ...(n.items?.length ? { items: n.items } : {}) };
          sent++;
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) { gone = true; break; }
        }
      }
      if (gone) { await sb(`push_subs?id=eq.${s.id}`, { method: "DELETE" }).catch(() => {}); removed++; continue; }
      const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      for (const [k, v] of Object.entries(done)) if ((typeof v === "string" ? v : v?.d || "") < cutoff) delete done[k];
      await sb(`push_subs?id=eq.${s.id}`, { method: "PATCH", body: JSON.stringify({ sent: done }), headers: { Prefer: "return=minimal" } }).catch(() => {});
    }
    res.status(200).json({ subs: subs.length, briefs: Object.keys(briefs).length, briefErr, sent, removed, mailed, mailErr, weeklyMail, welcome });
  } catch (e) {
    res.status(502).json({ error: "failed", detail: String(e.message || e).slice(0, 200) });
  }
}

function key(req, res) {
  const k = vapidKeys();
  if (!k) { res.status(501).json({ error: "not_configured" }); return; }
  res.setHeader("Cache-Control", "s-maxage=3600");
  res.status(200).json({ publicKey: k.publicKey });
}

async function test(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "method_not_allowed" }); return; }
  if (!vapidKeys()) { res.status(501).json({ error: "not_configured" }); return; }
  const user = await userFromToken(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!user) { res.status(401).json({ error: "invalid_session" }); return; }
  let subs;
  try {
    subs = (await sb(`push_subs?user_id=eq.${encodeURIComponent(user.id)}&endpoint=not.like.${MAILBOX}*&select=id,sub`)) || [];
  } catch (e) {
    res.status(502).json({ error: "db_failed", detail: String(e.message || e).slice(0, 200) });
    return;
  }
  let ok = 0;
  const errors = [];
  for (const s of subs) {
    try {
      await sendPush(s.sub, { title: "Equity Analyzer 🔔", body: "Upozornění fungují! Takhle vám dáme vědět o cenách, výsledcích a nákupech.", url: "/" });
      ok++;
    } catch (e) {
      // tell the app why (push service status + short message, no keys)
      errors.push(`${e.statusCode || "?"} ${String(e.body || e.message || e).slice(0, 120)}`);
      if (e.statusCode === 404 || e.statusCode === 410) await sb(`push_subs?id=eq.${s.id}`, { method: "DELETE" }).catch(() => {});
    }
  }
  res.status(200).json({ sent: ok, devices: subs.length, errors });
}

// /api/push?action=users (Authorization: Bearer <session>) – administrator only (email in
// public.app_admins): list of registered users with sign-up / last activity and their brokers.
// all registered accounts (Supabase Auth admin API, service key)
async function authUsers() {
  const key = serviceKey();
  const headers = { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const r = await fetch(`${sbUrl()}/auth/v1/admin/users?page=${page}&per_page=200`, { headers });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => "")).slice(0, 160)}`);
    const list = (await r.json()).users || [];
    all.push(...list);
    if (list.length < 200) break;
  }
  return all;
}

// ---------- for the administrator: new registrations and new support messages ----------
// Needs supabase/admin-notify.sql (lets the server read app_admins / support_messages and remember what was e-mailed).
// Push goes to the administrator's devices (deduplicated like any other notification);
// e-mail goes through Resend when RESEND_API_KEY is set (deduplicated in admin_notified).
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
async function adminEvents() {
  const admins = ((await sb("app_admins?select=email").catch(() => null)) || []).map((a) => String(a.email || "").toLowerCase()).filter(Boolean);
  if (!admins.length) return null;
  const since = new Date(Date.now() - 2 * 86400000).toISOString();
  const accounts = await authUsers().catch(() => []);
  const adminIds = new Set(accounts.filter((u) => admins.includes(String(u.email || "").toLowerCase())).map((u) => u.id));
  const items = [];
  for (const u of accounts) {
    if (!(u.created_at > since) || adminIds.has(u.id)) continue;
    const who = u.email || u.phone || "bez e-mailu";
    items.push({ key: `admin:user:${u.id}`, title: "👤 Nový uživatel", body: `Zaregistroval se ${who}.`, mailLine: `👤 Nový uživatel: <b>${esc(who)}</b> (${esc(new Date(u.created_at).toLocaleString("cs-CZ", { timeZone: "Europe/Prague" }))})`, url: "/?admin=1" });
  }
  const msgs = (await sb(`support_messages?select=id,created_at,reply_to,message&done=eq.false&created_at=gt.${encodeURIComponent(since)}&order=created_at.asc`).catch(() => null)) || [];
  for (const m of msgs) {
    const txt = String(m.message || "").replace(/\s+/g, " ").trim();
    items.push({
      key: `admin:msg:${m.id}`, title: "💬 Nová zpráva na podporu", body: `${m.reply_to ? m.reply_to + ": " : ""}${txt.slice(0, 120)}${txt.length > 120 ? "…" : ""}`,
      mailLine: `💬 Zpráva na podporu${m.reply_to ? ` od <b>${esc(m.reply_to)}</b>` : ""}:<br><div style="margin:6px 0 0;padding:8px 10px;background:#f3f1fa;border-radius:8px;white-space:pre-wrap">${esc(String(m.message || "").slice(0, 4000))}</div>`,
      url: "/?admin=1",
    });
  }
  const day = new Date(Date.now() - 86400000).toISOString();
  const errs = (await sb(`app_errors?select=kind,message&created_at=gt.${encodeURIComponent(day)}&limit=200`).catch(() => null)) || [];
  if (errs.length) {
    const kinds = new Set(errs.map((e) => `${e.kind}|${e.message}`)).size;
    const imp = errs.filter((e) => e.kind === "import").length;
    items.push({ key: `admin:err:${today()}`, title: "⚠️ Chyby v aplikaci", body: `Za posledních 24 h ${errs.length}× chyba (${kinds} různých${imp ? `, z toho ${imp}× nahrání výpisu` : ""}). Podrobnosti ve Správě aplikace.`, mailLine: `⚠️ Za posledních 24 h se v aplikaci objevilo <b>${errs.length}× chyba</b> (${kinds} různých${imp ? `, z toho ${imp}× při nahrání výpisu` : ""}). Podrobnosti najdete ve Správě aplikace.`, url: "/?admin=1" });
  }
  return { admins, adminIds, items };
}

async function adminMail(ev) {
  const keyR = process.env.RESEND_API_KEY;
  if (!keyR || !ev?.items.length) return 0;
  const keys = ev.items.map((i) => i.key);
  const done = new Set(((await sb(`admin_notified?select=key&key=in.(${keys.map((k) => `"${k}"`).join(",")})`).catch(() => null)) || []).map((r) => r.key));
  const fresh = ev.items.filter((i) => !done.has(i.key));
  if (!fresh.length) return 0;
  const nUsers = fresh.filter((i) => i.key.startsWith("admin:user:")).length, nMsgs = fresh.filter((i) => i.key.startsWith("admin:msg:")).length;
  const subject = [nUsers && `${nUsers}× nový uživatel`, nMsgs && `${nMsgs}× zpráva na podporu`, fresh.some((i) => i.key.startsWith("admin:err:")) && "chyby v aplikaci"].filter(Boolean).join(", ");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1b1830">${fresh.map((i) => `<p style="margin:0 0 14px">${i.mailLine}</p>`).join("")}<p style="margin-top:18px"><a href="https://equity-analyzer-omega.vercel.app/?admin=1">Otevřít Správu aplikace</a></p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${keyR}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "Equity Analyzer <onboarding@resend.dev>", to: ev.admins, subject: `Equity Analyzer: ${subject}`, html }),
  });
  if (!r.ok) throw new Error(`resend ${r.status} ${(await r.text().catch(() => "")).slice(0, 160)}`);
  await sb("admin_notified", { method: "POST", body: JSON.stringify(fresh.map((i) => ({ key: i.key }))), headers: { Prefer: "resolution=ignore-duplicates,return=minimal" } });
  return fresh.length;
}

// ---------- weekly e-mail summary (users who turned it on in the account menu) ----------
// Sunday from 16:00 UTC, once per user and week (remembered in admin_notified). Needs RESEND_API_KEY;
// to reach other people than the Resend account owner, a verified domain in Resend + RESEND_FROM.
async function weeklyMails(base) {
  const keyR = process.env.RESEND_API_KEY;
  const now = new Date();
  if (!keyR || now.getUTCDay() !== 0 || now.getUTCHours() < 16) return { sent: 0 };
  const rows = (await sb("user_data?select=user_id,data&data->>weeklyEmail=eq.true&limit=500").catch(() => null)) || [];
  if (!rows.length) return { sent: 0 };
  const keys = rows.map((r) => `mail:week:${r.user_id}:${today()}`);
  const done = new Set(((await sb(`admin_notified?select=key&key=in.(${keys.map((k) => `"${k}"`).join(",")})`).catch(() => null)) || []).map((r) => r.key));
  const todo = rows.filter((r) => !done.has(`mail:week:${r.user_id}:${today()}`)).slice(0, 40);
  if (!todo.length) return { sent: 0 };
  const emailOf = Object.fromEntries((await authUsers().catch(() => [])).map((u) => [u.id, u.email]));
  // earnings next week: fundamentals of the held stocks
  const symsAll = new Set();
  const plans = todo.map((r) => {
    const d = r.data || {};
    const held = new Map();
    for (const acc of Object.values(d.portfolio?.brokers || {})) for (const p of acc?.positions || []) held.set(p.ticker, p.brokerSymbol || p.ticker);
    for (const v of held.values()) symsAll.add(v);
    return { r, d, held };
  });
  const syms = [...symsAll].slice(0, 40);
  const fund = syms.length ? (await getJson(base, `/api/fundamentals?symbols=${encodeURIComponent(syms.join(","))}`))?.data || {} : {};
  let sent = 0, errors = 0;
  for (const { r, d, held } of plans) {
    const to = emailOf[r.user_id];
    const w = weekly(d, fund, (tk) => held.get(tk) || tk, held);
    if (!to || !w) continue;
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1b1830;max-width:560px">
<h2 style="margin:0 0 10px;font-size:20px">${esc(w.title)}</h2>
<p style="margin:0 0 16px;line-height:1.5">${esc(w.body.replace(" Klepněte pro podrobnosti.", ""))}</p>
<p style="margin:0 0 22px"><a href="https://equity-analyzer-omega.vercel.app/" style="display:inline-block;background:#6b4dff;color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px">Otevřít moje portfolio</a></p>
<p style="margin:0;color:#777;font-size:12px;line-height:1.4">Tento přehled jste si zapnuli v aplikaci Equity Analyzer. Vypnete ho v menu účtu (vaše jméno vpravo nahoře) → „Týdenní přehled e-mailem“. Nejde o investiční doporučení.</p></div>`;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${keyR}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.RESEND_FROM || "Equity Analyzer <onboarding@resend.dev>", to: [to], subject: w.title.replace(/^📊\s*/, "Equity Analyzer – "), html }),
      });
      if (!res.ok) { errors++; continue; }
      await sb("admin_notified", { method: "POST", body: JSON.stringify([{ key: `mail:week:${r.user_id}:${today()}` }]), headers: { Prefer: "resolution=ignore-duplicates,return=minimal" } }).catch(() => {});
      sent++;
    } catch { errors++; }
  }
  return { sent, errors };
}

// ---------- ✉️ welcome e-mail after registration + one reminder after a week (see _lib/welcome.js) ----------
// Needs RESEND_API_KEY and RESEND_FROM with a verified domain (without it Resend only delivers to its owner).
async function welcomeMails() {
  const keyR = process.env.RESEND_API_KEY, from = String(process.env.RESEND_FROM || "").trim();
  if (!keyR || !from) return { off: true };
  const accounts = (await authUsers().catch(() => [])).filter((u) => u.created_at >= WELCOME_FROM && u.email && u.email_confirmed_at);
  if (!accounts.length) return { sent: 0 };
  const admins = new Set(((await sb("app_admins?select=email").catch(() => null)) || []).map((a) => String(a.email || "").toLowerCase()));
  const keys = accounts.flatMap((u) => [`mail:welcome:${u.id}`, `mail:nudge:${u.id}`]);
  const sent = new Set(((await sb(`admin_notified?select=key&key=in.(${keys.map((k) => `"${k}"`).join(",")})`).catch(() => null)) || []).map((r) => r.key));
  const rows = (await sb(`user_data?select=user_id,data&user_id=in.(${accounts.map((u) => u.id).join(",")})`).catch(() => null)) || [];
  const dataOf = Object.fromEntries(rows.map((r) => [r.user_id, r.data || {}]));
  let n = 0, errors = 0;
  for (const u of accounts) {
    if (admins.has(String(u.email).toLowerCase())) continue;
    const d = dataOf[u.id] || {};
    const hasPortfolio = Object.values(d.portfolio?.brokers || {}).some((b) => (b?.positions || []).length || (b?.trades || []).length);
    const kind = mailDue(u, { hasPortfolio, sent });
    if (!kind || n >= 30) continue;
    const m = kind === "welcome" ? welcomeMail(d.lang) : nudgeMail(d.lang);
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${keyR}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [u.email], subject: m.subject, html: m.html }),
      });
      if (!r.ok) { errors++; continue; }
      await sb("admin_notified", { method: "POST", body: JSON.stringify([{ key: `mail:${kind}:${u.id}` }]), headers: { Prefer: "resolution=ignore-duplicates,return=minimal" } }).catch(() => {});
      n++;
    } catch { errors++; }
  }
  return { sent: n, errors };
}

async function users(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!serviceKey()) return res.status(501).json({ error: "not_configured" });
  const me = await userFromToken(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!me?.email) return res.status(401).json({ error: "login" });
  // admin check via public.is_admin() as the calling user (service_role has no grant on app_admins)
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_DJZqCIvSu4NDFhzbGoAGOw_PrhcSaPK";
  const ar = await fetch(`${sbUrl()}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
  if (!ar.ok) return res.status(502).json({ error: "admins_failed", detail: `${ar.status} ${(await ar.text().catch(() => "")).slice(0, 160)}` });
  if ((await ar.json().catch(() => false)) !== true) return res.status(403).json({ error: "not_admin" });

  let all;
  try { all = await authUsers(); } catch (e) { return res.status(502).json({ error: "auth_list_failed", detail: String(e?.message || e).slice(0, 160) }); }
  const rows = (await sb("user_data?select=user_id,updated_at,brokers:data->portfolio->brokers,refBy:data->>referredBy,saved:data->saved").catch(() => [])) || [];
  const dataOf = Object.fromEntries(rows.map((r) => [r.user_id, r]));
  const code = (id) => String(id || "").replace(/-/g, "").slice(0, 8);
  const emailOfCode = Object.fromEntries(all.map((u) => [code(u.id), u.email || u.phone || "—"]));
  const invitedCount = {};
  for (const r of rows) if (r.refBy) invitedCount[r.refBy] = (invitedCount[r.refBy] || 0) + 1;
  const out = all.map((u) => {
    const d = dataOf[u.id];
    const brokers = d?.brokers && typeof d.brokers === "object" ? d.brokers : {};
    return {
      id: u.id,
      ai: u.app_metadata?.ai_access === true,
      deep: Math.max(0, Number(u.app_metadata?.deep_credits) || 0),
      aiCount: u.app_metadata?.ai_count || {},
      aiLog: Array.isArray(u.app_metadata?.ai_log) ? u.app_metadata.ai_log.slice(-10).reverse() : [],
      trialUsed: u.app_metadata?.ai_trial_used === true,
      premiumUntil: premiumOf(u).until,
      payLog: Array.isArray(u.app_metadata?.pay_log) ? u.app_metadata.pay_log.slice(-24) : [],
      refPaid: Array.isArray(u.app_metadata?.ref_rewards) ? u.app_metadata.ref_rewards.length : 0,
      code: code(u.id),
      email: u.email || u.phone || "—",
      created: u.created_at || null,
      lastSignIn: u.last_sign_in_at || null,
      lastSync: d?.updated_at || null,
      confirmed: Boolean(u.email_confirmed_at || u.confirmed_at),
      brokers: Object.keys(brokers),
      positions: Object.values(brokers).reduce((n, acc) => n + ((acc && acc.positions) || []).length, 0),
      dcfSaved: Array.isArray(d?.saved) ? d.saved.length : 0,
      invitedBy: d?.refBy ? emailOfCode[d.refBy] || null : null,
      invited: invitedCount[code(u.id)] || 0,
    };
  }).sort((a, b) => String(b.created).localeCompare(String(a.created)));
  // ✉️ are the welcome e-mails switched on? (names only, never the values)
  const mail = { key: Boolean(process.env.RESEND_API_KEY), from: Boolean(String(process.env.RESEND_FROM || "").trim()) };
  res.status(200).json({ users: out, mail });
}

// /api/push?action=ai-access (POST {id, on}, Authorization: Bearer <session>) – administrator only:
// allow / forbid the AI analyses for one user
async function aiAccessSet(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "post" });
  if (!serviceKey()) return res.status(501).json({ error: "not_configured" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!(await userFromToken(token))) return res.status(401).json({ error: "login" });
  if (!(await isAdminToken(token))) return res.status(403).json({ error: "not_admin" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(body.id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "bad_id" });
  await setAiAccess(id, body.on === true);
  res.status(200).json({ ok: true, id, ai: body.on === true });
}

// /api/push?action=deep-credits (POST {id, add}) – administrator only: add / remove paid deep analyses
async function deepCreditsSet(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "post" });
  if (!serviceKey()) return res.status(501).json({ error: "not_configured" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!(await userFromToken(token))) return res.status(401).json({ error: "login" });
  if (!(await isAdminToken(token))) return res.status(403).json({ error: "not_admin" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(body.id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "bad_id" });
  const deep = await addDeepCredits(id, body.add);
  res.status(200).json({ ok: true, id, deep });
}

// /api/push?action=premium (POST {id, months}) – administrator only: add / remove months of Premium
async function premiumSet(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "post" });
  if (!serviceKey()) return res.status(501).json({ error: "not_configured" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!(await userFromToken(token))) return res.status(401).json({ error: "login" });
  if (!(await isAdminToken(token))) return res.status(403).json({ error: "not_admin" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(body.id || "");
  const months = Math.round(Number(body.months) || 0);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !months) return res.status(400).json({ error: "bad_id" });
  const until = await addPremium(id, months);
  res.status(200).json({ ok: true, id, premiumUntil: until && until >= pragueToday() ? until : null });
}

// /api/push?action=credit – administrator only: GET = remaining Anthropic credit, POST {usd} = balance after a top-up
async function credit(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!serviceKey()) return res.status(501).json({ error: "not_configured" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const me = await userFromToken(token);
  if (!me) return res.status(401).json({ error: "login" });
  if (!(await isAdminToken(token))) return res.status(403).json({ error: "not_admin" });
  if (req.method === "POST") {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    await setCreditBase(me.id, body.usd);
  }
  res.status(200).json(await creditStatus(me.id));
}

export default async function handler(req, res) {
  const a = String(req.query.action || "check");
  if (a === "credit") return credit(req, res).catch((e) => res.status(500).json({ error: "failed", detail: String(e?.message || e).slice(0, 200) }));
  if (a === "premium") return premiumSet(req, res).catch((e) => res.status(500).json({ error: "failed", detail: String(e?.message || e).slice(0, 200) }));
  if (a === "deep-credits") return deepCreditsSet(req, res).catch((e) => res.status(500).json({ error: "failed", detail: String(e?.message || e).slice(0, 200) }));
  if (a === "ai-access") return aiAccessSet(req, res).catch((e) => res.status(500).json({ error: "failed", detail: String(e?.message || e).slice(0, 200) }));
  if (a === "key") return key(req, res);
  if (a === "test") return test(req, res);
  if (a === "users") return users(req, res).catch((e) => res.status(500).json({ error: "users_failed", detail: String(e?.message || e).slice(0, 200) }));
  return check(req, res);
}
