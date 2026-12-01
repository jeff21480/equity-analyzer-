// Turning phone / desktop notifications on and off (Web Push).
import { getSupabase } from "./supabase.js";

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

const b64ToBytes = (s) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) || navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function pushState() {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? "on" : "off";
}

export async function enablePush(user) {
  if (!pushSupported()) throw new Error("unsupported");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("denied");
  const r = await fetch("/api/push?action=key");
  if (!r.ok) throw new Error("not_configured");
  const { publicKey } = await r.json();
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  const json = sub.toJSON();
  const sb = await getSupabase();
  const { error } = await sb.from("push_subs").upsert({ user_id: user.id, endpoint: json.endpoint, sub: json }, { onConflict: "endpoint" });
  if (error) throw new Error(/push_subs|relation|schema cache/i.test(error.message) ? "no_table" : "save_failed");
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  const sb = await getSupabase();
  await sb.from("push_subs").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

export async function testPush() {
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  const r = await fetch("/api/push?action=test", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token}` } });
  let d = {};
  try { d = await r.json(); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, ...d };
}
