// 👁 Test view for the administrator: shows the app exactly as an ordinary non-paying user sees it
// after the free beta ends (1 Jan 2027) – all Premium locks, no AI, no admin tools.
// Only the browser's view changes (this tab, until it is closed or the view is turned off);
// the account and the server stay the same. It can only take access away, never add it.
const KEY = "ea_preview_free_v1";

export function isPreviewFree() {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function setPreviewFree(on) {
  try { if (on) sessionStorage.setItem(KEY, "1"); else sessionStorage.removeItem(KEY); } catch { /* private mode */ }
  window.location.reload(); // every part of the app asks the server again
}

/** the server's access answer as an ordinary user without Premium (after the beta) would get it */
export function asFreeUser(d) {
  if (!d || typeof d !== "object") return d;
  const premium = d.premium ? { ...d.premium, paid: false, active: false, beta: false, until: null, manual: false } : d.premium;
  return { ...d, admin: false, allowed: false, trial: false, ...(d.deep !== undefined ? { deep: 0 } : {}), premium };
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

// AI calls an ordinary user is not allowed to make (the server would answer "not_allowed")
const AI_CALL = /[?&](about=1|analysis=1|ask=1|deep=\d)/;

export function installPreviewFetch() {
  if (!isPreviewFree() || typeof window === "undefined" || window.__eaPreviewFetch) return;
  window.__eaPreviewFetch = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input?.url || "";
    if (url.includes("/api/stats?")) {
      if (AI_CALL.test(url)) return json({ error: "not_allowed" }, 403);
      if (/[?&]access=1/.test(url)) {
        const r = await orig(input, init);
        const d = await r.clone().json().catch(() => null);
        return d ? json(asFreeUser(d), r.status) : r;
      }
    }
    return orig(input, init);
  };
}
