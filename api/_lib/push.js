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
  const allowed = admin || user.app_metadata?.ai_access === true;
  // everyone may try one normal analysis for free
  return { user, admin, allowed, deep, trial: !allowed && user.app_metadata?.ai_trial_used !== true };
}

// who used the AI (shown to the administrator): counters + the last 30 uses in app_metadata
export async function logAiUse(userId, kind, symbol, extra = {}) {
  try {
    const u = await adminUser(userId);
    const m = u.app_metadata || {};
    const count = { ...(m.ai_count || {}) };
    count[kind] = (Number(count[kind]) || 0) + 1;
    const log = [...(Array.isArray(m.ai_log) ? m.ai_log : []), { k: kind, s: String(symbol || "").slice(0, 20), t: new Date().toISOString() }].slice(-30);
    await adminUser(userId, "PUT", { app_metadata: { ai_count: count, ai_log: log, ...extra } });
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
export async function claimDeepPayment(user, price) {
  const token = String(process.env.FIO_TOKEN || "").trim();
  if (!token) return { error: "no_bank" };
  const code = String(user.id || "").replace(/-/g, "").slice(0, 8).toLowerCase();
  const day = (d) => d.toISOString().slice(0, 10);
  const to = new Date(), from = new Date(Date.now() - 45 * 864e5);
  const r = await fetch(`https://fioapi.fio.cz/v1/rest/periods/${encodeURIComponent(token)}/${day(from)}/${day(to)}/transactions.json`);
  if (r.status === 409) return { error: "bank_busy" }; // Fio allows one request per 30 s
  if (!r.ok) return { error: "bank_failed", status: r.status };
  const list = (await r.json().catch(() => null))?.accountStatement?.transactionList?.transaction || [];
  const u = await adminUser(user.id);
  const used = new Set((u.app_metadata?.deep_paid || []).map(String));
  const re = new RegExp(`EA\\s*-?\\s*${code}`, "i");
  let add = 0;
  const ids = [];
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
  }
  const before = Math.max(0, Number(u.app_metadata?.deep_credits) || 0);
  if (!add) return { added: 0, deep: before };
  const deep = Math.min(999, before + add);
  await adminUser(user.id, "PUT", { app_metadata: { deep_credits: deep, deep_paid: [...used, ...ids].slice(-100) } });
  return { added: add, deep };
}
