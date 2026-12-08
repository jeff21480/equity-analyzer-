// Anonymous usage statistics for the administrator: which parts of the app people open.
// One row per day × part × person (table app_usage, see supabase/usage.sql) – no amounts, no portfolio data.
// The administrator's own clicks are not counted.
import { getSupabase, authConfigured } from "./supabase.js";

const sent = new Set();
let skip = false; // administrator → do not count
export const setUsageSkip = (v) => { skip = !!v; };

function anonId() {
  try {
    let v = localStorage.getItem("ea_anon_v1");
    if (!v) { v = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/-/g, "").slice(0, 16); localStorage.setItem("ea_anon_v1", v); }
    return v;
  } catch { return "x"; }
}

export function track(name) {
  try {
    if (skip || !authConfigured() || !name) return;
    const day = new Date().toISOString().slice(0, 10);
    getSupabase().then(async (sb) => {
      if (!sb || skip) return;
      const { data } = await sb.auth.getSession();
      const id = data.session?.user?.id;
      const uid = id ? `u:${id.replace(/-/g, "").slice(0, 16)}` : `a:${anonId()}`;
      const key = `${day}|${name}|${uid}`;
      if (sent.has(key)) return;
      sent.add(key);
      await sb.from("app_usage").upsert({ day, name: String(name).slice(0, 40), uid }, { onConflict: "day,name,uid", ignoreDuplicates: true });
    }).catch(() => {});
  } catch { /* statistics must never break the app */ }
}
