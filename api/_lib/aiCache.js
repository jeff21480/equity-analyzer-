// Shared store of AI write-ups (Supabase table ai_cache, see supabase/ai-cache.sql).
// The first Premium member who opens a company pays for the write-up; everyone after gets the stored one.
// If the table is missing, everything still works – just without sharing.
import { sb } from "./push.js";

/** "about:NVDA:cz:2027-01-28|2026-12" – company, language, next earnings date and month */
export function aboutKey(symbol, lang, version) {
  const sym = String(symbol || "").toUpperCase().replace(/[^A-Z0-9.\-]/g, "").slice(0, 20);
  const ln = lang === "sk" ? "sk" : lang === "en" ? "en" : "cz";
  const v = String(version || "");
  const m = /^(\d{4}-\d{2}-\d{2})?\|(\d{4}-\d{2})$/.exec(v);
  const month = new Date().toISOString().slice(0, 7);
  // only a real date and this or last month are accepted (nobody can force endless new versions)
  const ok = m && (m[2] === month || m[2] === new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 7));
  return sym ? `about:${sym}:${ln}:${ok ? v : `|${month}`}` : null;
}

/** "analysis:NVDA:cz" – one shared analysis per company and language, fresh for ANALYSIS_DAYS */
export const ANALYSIS_DAYS = 7;
export function analysisKey(symbol, lang) {
  const sym = String(symbol || "").toUpperCase().replace(/[^A-Z0-9.\-]/g, "").slice(0, 20);
  return sym ? `analysis:${sym}:${lang === "sk" ? "sk" : lang === "en" ? "en" : "cz"}` : null;
}

/** stored data, or null; maxAgeMs → older entries count as missing */
export async function cacheGet(key, maxAgeMs = 0) {
  if (!key) return null;
  try {
    const rows = await sb(`ai_cache?select=data,at&key=eq.${encodeURIComponent(key)}&limit=1`);
    const row = rows?.[0];
    if (!row?.data) return null;
    if (maxAgeMs && Date.now() - new Date(row.at).getTime() > maxAgeMs) return null;
    return row.data;
  } catch { return null; }
}

export async function cachePut(key, data) {
  if (!key || !data) return;
  try {
    await sb("ai_cache", { method: "POST", body: JSON.stringify({ key, data, at: new Date().toISOString() }), headers: { Prefer: "resolution=merge-duplicates,return=minimal" } });
  } catch { /* table missing → no sharing, nothing breaks */ }
}
