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
