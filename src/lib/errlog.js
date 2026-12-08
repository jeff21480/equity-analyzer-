// Sends app errors to the administrator (Supabase table app_errors, see supabase/admin-notify.sql).
// Only the error text, the place in the code, the page and the browser – never statement contents or amounts.
import { getSupabase, authConfigured } from "./supabase.js";

const seen = new Set();
let count = 0;
// network hiccups and browser noise are not bugs in the app
const NOISE = /ResizeObserver loop|^Script error\.?$|Load failed|Failed to fetch|NetworkError|AbortError|The user aborted|Importing a module script failed|dynamically imported module/i;

export function reportError(kind, message, place = "") {
  try {
    const msg = String(message || "").replace(/\d{6,}/g, "•••").slice(0, 1000);
    const key = `${kind}|${msg}`;
    if (!msg || seen.has(key) || count >= 10 || !authConfigured()) return;
    if (kind !== "import" && NOISE.test(msg)) return;
    seen.add(key);
    count++;
    getSupabase().then(async (sb) => {
      if (!sb) return;
      const { data } = await sb.auth.getSession();
      await sb.from("app_errors").insert({
        user_id: data.session?.user?.id || null, kind: String(kind).slice(0, 20), message: msg,
        place: String(place || "").slice(0, 300) || null, url: location.pathname.slice(0, 200), ua: navigator.userAgent.slice(0, 200),
      });
    }).catch(() => {});
  } catch { /* reporting must never break the app */ }
}

export function installErrorHooks() {
  window.addEventListener("error", (e) => reportError("js", e.message, `${String(e.filename || "").split("/").pop()}:${e.lineno || ""}:${e.colno || ""}`));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    reportError("promise", r?.message || String(r), String(r?.stack || "").split("\n").slice(1, 3).join(" | ").trim());
  });
}
