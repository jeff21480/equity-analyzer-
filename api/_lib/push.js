// Web Push helpers. VAPID keys are derived from SUPABASE_SERVICE_ROLE_KEY (already a server-only
// secret), so no extra keys have to be configured. Rotating that key re-creates the VAPID keys and
// phones simply subscribe again.
import crypto from "node:crypto";
import webpush from "web-push";

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const sbUrl = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "https://pzodqiwslqkjpduhaplx.supabase.co";
export const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "";

let keys = null;
export function vapidKeys() {
  const secret = serviceKey();
  if (!secret) return null;
  if (keys) return keys;
  const priv = crypto.createHmac("sha256", secret).update("equity-analyzer-vapid-v1").digest();
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(priv);
  keys = { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(priv) };
  return keys;
}

export function sendPush(sub, payload) {
  const k = vapidKeys();
  webpush.setVapidDetails("https://equity-analyzer-omega.vercel.app", k.publicKey, k.privateKey);
  return webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 6 * 3600 });
}

// Supabase REST with the service key (server only)
export async function sb(path, init = {}) {
  const key = serviceKey();
  const headers = { apikey: key, "Content-Type": "application/json", ...(init.headers || {}) };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // legacy JWT service_role key
  const r = await fetch(`${sbUrl()}/rest/v1/${path}`, { ...init, headers });
  if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text().catch(() => "")}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}

// who is calling (validates the user's own session token)
export async function userFromToken(token) {
  if (!token) return null;
  const key = serviceKey();
  const r = await fetch(`${sbUrl()}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? u : null;
}

// administrator? – public.is_admin() called as the user (service_role has no grant on app_admins)
export async function isAdminToken(token) {
  if (!token) return false;
  const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_DJZqCIvSu4NDFhzbGoAGOw_PrhcSaPK";
  const r = await fetch(`${sbUrl()}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
  return Boolean(r?.ok && (await r.json().catch(() => false)) === true);
}

// AI features (company analyses / write-ups cost money per call): only the administrator and the
// people the administrator allowed (Supabase Auth app_metadata.ai_access – only the server can set it).
// → { user, admin, allowed } or null when the session is not valid
export async function aiAccess(token) {
  const user = await userFromToken(token).catch(() => null);
  if (!user) return null;
  const admin = await isAdminToken(token);
  const deep = Math.max(0, Number(user.app_metadata?.deep_credits) || 0);
  const premium = premiumOf(user, admin);
  const manual = user.app_metadata?.ai_access === true; // allowed by the administrator (no monthly limit)
  const allowed = admin || manual || premium.paid;
  // a paying member without the administrator's permission: at most `aiMonth` analyses a month
  const used = aiMonthUsed(user);
  const capped = !admin && !manual && premium.paid && used >= planConfig().aiMonth;
  // everyone may try one normal analysis for free
  return { user, admin, allowed, deep, premium, aiUsed: used, capped, trial: !allowed && user.app_metadata?.ai_trial_used !== true };
}

// ---------- 👑 Premium ----------
// app_metadata.premium_until = "YYYY-MM-DD" (last day included). Until PREMIUM_FROM everything is free (beta).
const envNum = (k, d) => { const n = Math.round(Number(process.env[k])); return Number.isFinite(n) && n > 0 ? n : d; };
export function planConfig() {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(process.env.PREMIUM_FROM || "")) ? process.env.PREMIUM_FROM : "2027-01-01";
  return { from, month: envNum("PREMIUM_PRICE_MONTH", 129), year: envNum("PREMIUM_PRICE_YEAR", 990), deep: envNum("DEEP_PAY_PRICE", 99), deepPro: envNum("DEEP_PAY_PRICE_PREMIUM", 69), aiMonth: envNum("PREMIUM_AI_MONTH", 10) };
}
export const pragueToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
export function premiumOf(user, admin = false) {
  const { from } = planConfig();
  const today = pragueToday();
  const until = String(user?.app_metadata?.premium_until || "");
  const paid = /^\d{4}-\d{2}-\d{2}$/.test(until) && until >= today;
  const beta = today < from;
  return { paid, until: paid ? until : null, beta, active: Boolean(admin || paid || beta), from };
}
const monthKey = () => pragueToday().slice(0, 7);
function aiMonthUsed(user) {
  const m = user?.app_metadata?.ai_month;
  return m && m.m === monthKey() ? Math.max(0, Number(m.n) || 0) : 0;
}
// the deep analysis costs less for paying members
export const deepPriceFor = (premium) => (premium?.paid ? planConfig().deepPro : planConfig().deep);
// premium_until + months (from today if it already ran out)
function addMonths(until, months) {
  const today = pragueToday();
  const base = /^\d{4}-\d{2}-\d{2}$/.test(String(until || "")) && until >= today ? until : today;
  const d = new Date(base + "T12:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
/** months of Premium for a payment: the yearly price buys 12 months, the rest by the monthly price */
export function monthsFor(amount, cfg = planConfig()) {
  const a = Number(amount) || 0;
  const years = Math.floor(a / cfg.year + 1e-9);
  return years * 12 + Math.floor((a - years * cfg.year) / cfg.month + 1e-9);
}
/** administrator: add (or remove, negative) months of Premium */
export async function addPremium(userId, months) {
  const u = await adminUser(userId);
  const cur = String(u.app_metadata?.premium_until || "");
  let until;
  if (months >= 0) until = addMonths(cur, Math.min(60, Math.round(months)));
  else {
    if (!cur) return null;
    const d = new Date(cur + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + Math.round(months));
    until = d.toISOString().slice(0, 10);
  }
  await adminUser(userId, "PUT", { app_metadata: { premium_until: until } });
  return until;
}

// who used the AI (shown to the administrator): counters + the last 30 uses in app_metadata
export async function logAiUse(userId, kind, symbol, extra = {}) {
  try {
    const u = await adminUser(userId);
    const m = u.app_metadata || {};
    const count = { ...(m.ai_count || {}) };
    count[kind] = (Number(count[kind]) || 0) + 1;
    const log = [...(Array.isArray(m.ai_log) ? m.ai_log : []), { k: kind, s: String(symbol || "").slice(0, 20), t: new Date().toISOString() }].slice(-30);
    // analyses this month (the Premium limit)
    const mk = monthKey();
    const month = kind === "analysis" ? { m: mk, n: (m.ai_month?.m === mk ? Number(m.ai_month.n) || 0 : 0) + 1 } : m.ai_month;
    await adminUser(userId, "PUT", { app_metadata: { ai_count: count, ai_log: log, ...(month ? { ai_month: month } : {}), ...extra } });
  } catch { /* the log must never break the feature */ }
}

// app_metadata (merged by Supabase) – only the server with the service key can change it
async function adminUser(userId, method = "GET", body) {
  const key = serviceKey();
  const headers = { apikey: key, "Content-Type": "application/json", ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
  const r = await fetch(`${sbUrl()}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => "")).slice(0, 160)}`);
  return r.json().catch(() => ({}));
}

// "Hloubková analýza" is paid: the administrator adds credits (1 credit = 1 deep analysis)
export async function addDeepCredits(userId, add) {
  const u = await adminUser(userId);
  const n = Math.min(999, Math.max(0, (Number(u.app_metadata?.deep_credits) || 0) + Math.round(Number(add) || 0)));
  await adminUser(userId, "PUT", { app_metadata: { deep_credits: n } });
  return n;
}

// administrator: switch AI access for one user (Supabase Auth admin API, merges app_metadata)
export async function setAiAccess(userId, on) {
  const key = serviceKey();
  const headers = { apikey: key, "Content-Type": "application/json", ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
  const r = await fetch(`${sbUrl()}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: "PUT", headers, body: JSON.stringify({ app_metadata: { ai_access: Boolean(on) } }) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => "")).slice(0, 160)}`);
  return true;
}

// Automatic unlock: read the incoming payments on the administrator's Fio bank account (read-only
// API token in Vercel: FIO_TOKEN) and add one credit per paid price for payments whose message holds
// this user's code "EA xxxxxxxx". Each bank transaction is counted only once (app_metadata.deep_paid).
// incoming payments of the last 45 days on the Fio account (FIO_TOKEN, read-only token)
async function fioTransactions() {
  const token = String(process.env.FIO_TOKEN || "").trim();
  if (!token) return { error: "no_bank" };
  const day = (d) => d.toISOString().slice(0, 10);
  const to = new Date(), from = new Date(Date.now() - 45 * 864e5);
  const r = await fetch(`https://fioapi.fio.cz/v1/rest/periods/${encodeURIComponent(token)}/${day(from)}/${day(to)}/transactions.json`);
  if (r.status === 409) return { error: "bank_busy" }; // Fio allows one request per 30 s
  if (!r.ok) return { error: "bank_failed", status: r.status };
  return { list: (await r.json().catch(() => null))?.accountStatement?.transactionList?.transaction || [] };
}
const txInfo = (t) => ({ id: String(t.column22?.value ?? ""), amount: Number(t.column1?.value) || 0, ccy: String(t.column14?.value || "CZK"), text: [t.column16?.value, t.column7?.value, t.column25?.value].filter(Boolean).join(" ") });

// confirmed payments (date, amount in CZK, kind, months / credits) – only for the administrator's overview
const payLog = (u, add) => [...(Array.isArray(u.app_metadata?.pay_log) ? u.app_metadata.pay_log : []), ...add].slice(-60);

/** "Zaplatil jsem" for Premium: payments with the message "EAP <code>" → months of Premium */
export async function claimPremiumPayment(user) {
  const f = await fioTransactions();
  if (f.error) return f;
  const code = String(user.id || "").replace(/-/g, "").slice(0, 8).toLowerCase();
  const re = new RegExp(`EAP\\s*-?\\s*${code}`, "i");
  const u = await adminUser(user.id);
  const used = new Set((u.app_metadata?.deep_paid || []).map(String));
  const cfg = planConfig();
  let months = 0;
  const ids = [], log = [];
  for (const t of f.list) {
    const x = txInfo(t);
    if (!x.id || used.has(x.id) || x.amount <= 0 || x.ccy !== "CZK" || !re.test(x.text)) continue;
    const n = monthsFor(x.amount, cfg);
    if (n < 1) continue;
    months += n;
    ids.push(x.id);
    log.push({ d: pragueToday(), a: x.amount, k: "premium", n });
  }
  const cur = String(u.app_metadata?.premium_until || "");
  if (!months) return { added: 0, until: cur && cur >= pragueToday() ? cur : null };
  // 🎁 came through an invitation and pays for the first time → one month extra for both
  let refBonus = false, refTo = null;
  if (!u.app_metadata?.ref_rewarded) {
    try { refTo = await rewardInviter(user.id, code); refBonus = Boolean(refTo); } catch { refBonus = false; }
  }
  const until = extendPremium(cur, months + (refBonus ? 1 : 0), cfg);
  await adminUser(user.id, "PUT", { app_metadata: { premium_until: until, deep_paid: [...used, ...ids].slice(-100), pay_log: payLog(u, log), ...(refBonus ? { ref_rewarded: refTo } : {}) } });
  return { added: months, until, refBonus };
}

// paid during the beta → the months start only when the beta ends (the beta stays free)
function extendPremium(cur, months, cfg = planConfig()) {
  const d = new Date(cfg.from + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
  const betaEnd = d.toISOString().slice(0, 10);
  return addMonths(pragueToday() < cfg.from && !(cur > betaEnd) ? betaEnd : cur, months);
}

// 🎁 invitation reward: the first Premium payment of someone who came through an invitation gives the
// inviter one month of Premium (at most REF_MAX in total) and the invited person one month extra.
// Returns the inviter's id (or null when there is nobody to reward).
export const REF_MAX = 12;
export const refCodeOf = (id) => String(id || "").replace(/-/g, "").slice(0, 8).toLowerCase();
async function rewardInviter(userId, ownCode) {
  const rows = (await sb(`user_data?select=ref:data->>referredBy&user_id=eq.${userId}`).catch(() => null)) || [];
  const ref = String(rows[0]?.ref || "").toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(ref) || ref === ownCode) return null;
  // the inviter's account: its id starts with the invitation code
  const lo = `${ref}-0000-0000-0000-000000000000`, hi = `${ref}-ffff-ffff-ffff-ffffffffffff`;
  const inv = (await sb(`user_data?select=user_id&user_id=gte.${lo}&user_id=lte.${hi}&limit=2`).catch(() => null)) || [];
  if (inv.length !== 1 || inv[0].user_id === userId) return null;
  const iu = await adminUser(inv[0].user_id);
  const got = Array.isArray(iu.app_metadata?.ref_rewards) ? iu.app_metadata.ref_rewards : [];
  if (got.some((r) => r?.c === ownCode)) return null;
  if (got.length < REF_MAX) {
    const until = extendPremium(String(iu.app_metadata?.premium_until || ""), 1);
    await adminUser(inv[0].user_id, "PUT", { app_metadata: { premium_until: until, ref_rewards: [...got, { c: ownCode, d: pragueToday() }] } });
  }
  return inv[0].user_id;
}

export async function claimDeepPayment(user, price) {
  const f = await fioTransactions();
  if (f.error) return f;
  const list = f.list;
  const code = String(user.id || "").replace(/-/g, "").slice(0, 8).toLowerCase();
  const u = await adminUser(user.id);
  const used = new Set((u.app_metadata?.deep_paid || []).map(String));
  const re = new RegExp(`EA\\s*-?\\s*${code}`, "i");
  let add = 0;
  const ids = [], log = [];
  for (const t of list) {
    const id = String(t.column22?.value ?? "");
    const amount = Number(t.column1?.value) || 0;
    const ccy = String(t.column14?.value || "CZK");
    const text = [t.column16?.value, t.column7?.value, t.column25?.value].filter(Boolean).join(" ");
    if (!id || used.has(id) || amount <= 0 || ccy !== "CZK" || !re.test(text)) continue;
    const n = Math.floor(amount / price + 1e-9);
    if (n < 1) continue;
    add += n;
    ids.push(id);
    log.push({ d: pragueToday(), a: amount, k: "deep", n });
  }
  const before = Math.max(0, Number(u.app_metadata?.deep_credits) || 0);
  if (!add) return { added: 0, deep: before };
  const deep = Math.min(999, before + add);
  await adminUser(user.id, "PUT", { app_metadata: { deep_credits: deep, deep_paid: [...used, ...ids].slice(-100), pay_log: payLog(u, log) } });
  return { added: add, deep };
}

// ---------- Anthropic credit (administrator) ----------
// Anthropic has no API for the prepaid balance, so the administrator types the balance after a top-up
// (app_metadata.credit_base = { usd, at }) and we subtract what was spent since then:
// the real cost from Anthropic's cost analytics when ANTHROPIC_ADMIN_KEY is set, otherwise an estimate
// from the logged AI uses of all users.
const CZK_PER_USD = 23;
const EST_CZK = { analysis: 5, ask: 2, about: 2, deep: 25 };

export async function setCreditBase(adminId, usd) {
  const v = Math.round(Math.max(0, Math.min(100000, Number(usd) || 0)) * 100) / 100;
  const base = { usd: v, at: new Date().toISOString() };
  await adminUser(adminId, "PUT", { app_metadata: { credit_base: base } });
  return base;
}

async function anthropicSpend(fromIso) {
  const key = String(process.env.ANTHROPIC_ADMIN_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!key) return null;
  let cents = 0, refreshed = null;
  const end = Date.now();
  for (let start = new Date(fromIso).getTime(); start < end; start += 31 * 864e5) {
    const to = Math.min(end, start + 31 * 864e5);
    let page = null;
    do {
      const q = new URLSearchParams({ starting_at: new Date(start).toISOString(), ending_at: new Date(to).toISOString(), limit: "1000" });
      if (page) q.set("page", page);
      const r = await fetch(`https://api.anthropic.com/v1/organizations/analytics/cost?${q}`, {
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": "analytics-usage-cost-2026-08-24" },
      });
      if (!r.ok) throw new Error(`anthropic ${r.status} ${(await r.text().catch(() => "")).slice(0, 120)}`);
      const d = await r.json();
      for (const row of d.data || []) cents += Number(row.amount) || 0;
      if (d.data_refreshed_at) refreshed = d.data_refreshed_at;
      page = d.has_more ? d.next_page : null;
    } while (page);
  }
  return { usd: cents / 100, refreshed };
}

async function estimatedSpend(fromIso) {
  const key = serviceKey();
  const headers = { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
  let czk = 0;
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${sbUrl()}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers });
    if (!r.ok) break;
    const list = (await r.json().catch(() => ({})))?.users || [];
    for (const u of list) for (const x of u.app_metadata?.ai_log || []) if (x?.t >= fromIso) czk += EST_CZK[x.k] || 2;
    if (list.length < 1000) break;
  }
  return { usd: czk / CZK_PER_USD };
}

export async function creditStatus(adminId) {
  const u = await adminUser(adminId);
  const base = u.app_metadata?.credit_base || null;
  if (!base?.at) return { base: null, rate: CZK_PER_USD };
  let spend = null, source = "estimate", error = null;
  try { spend = await anthropicSpend(base.at); if (spend) source = "anthropic"; } catch (e) { error = String(e?.message || e).slice(0, 160); }
  if (!spend) spend = await estimatedSpend(base.at);
  return { base, spent: Math.round(spend.usd * 100) / 100, left: Math.round((base.usd - spend.usd) * 100) / 100, source, refreshed: spend.refreshed || null, error, rate: CZK_PER_USD };
}
