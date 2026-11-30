// Merging and cloud storage of the user's app data.
import { getSupabase } from "./supabase.js";
import { mergeTrades } from "./trades.js";

// Merges two data snapshots (e.g. this device + the account). Nothing is lost:
// lists are unioned, for each broker the newer statement's positions win.
export function mergeData(a = {}, b = {}) {
  const out = { ...a, ...b };
  const brokers = { ...(a.portfolio?.brokers || {}) };
  for (const [id, acc] of Object.entries(b.portfolio?.brokers || {})) {
    const cur = brokers[id];
    if (!cur) { brokers[id] = acc; continue; }
    const newer = (acc.reportDate || "") >= (cur.reportDate || "") ? acc : cur;
    brokers[id] = {
      ...cur,
      ...acc,
      positions: newer.positions,
      reportDate: newer.reportDate,
      fileName: newer.fileName,
      cash: newer.cash,
      accountCurrency: newer.accountCurrency,
      trades: cur.trades || acc.trades ? mergeTrades(cur.trades || [], acc.trades || []) : undefined,
      statements: { ...(cur.statements || {}), ...(acc.statements || {}) },
    };
  }
  out.portfolio = { ...(a.portfolio || {}), ...(b.portfolio || {}), brokers };
  out.watchTickers = [...new Set([...(a.watchTickers || []), ...(b.watchTickers || [])])];
  const seen = new Set();
  out.saved = [...(b.saved || []), ...(a.saved || [])].filter((s) => {
    const k = `${s.ticker || s.name}|${s.date}|${s.model || ""}|${Number(s.base).toFixed(4)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  out.avatar = b.avatar || a.avatar || null; // a new device must not wipe the icon saved in the account
  out.sectorOverrides = { ...(a.sectorOverrides || {}), ...(b.sectorOverrides || {}) };
  out.riskOverrides = { ...(a.riskOverrides || {}), ...(b.riskOverrides || {}) };
  out.buyLevels = { ...(a.buyLevels || {}), ...(b.buyLevels || {}) };
  out.notes = { ...(a.notes || {}), ...(b.notes || {}) };
  out.alerts = { ...(a.alerts || {}), ...(b.alerts || {}) };
  return out;
}

export const isEmptyData = (d) =>
  !d || (!Object.keys(d.portfolio?.brokers || {}).length && !(d.watchTickers || []).length && !(d.saved || []).length);

export async function loadRemote(userId) {
  const sb = await getSupabase();
  const { data, error } = await sb.from("user_data").select("data, updated_at").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.data || null;
}

export async function saveRemote(userId, payload) {
  const sb = await getSupabase();
  const { error } = await sb.from("user_data").upsert({ user_id: userId, data: payload, updated_at: new Date().toISOString() });
  if (error) throw error;
}
