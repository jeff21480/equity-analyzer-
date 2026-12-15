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
  // deletions made on any device win over older data from another device
  const latest = (x = {}, y = {}) => { const o = { ...x }; for (const [k, v] of Object.entries(y)) if (!o[k] || v > o[k]) o[k] = v; return o; };
  const removedBrokers = latest(a.portfolio?.removedBrokers, b.portfolio?.removedBrokers);
  const removedPositions = latest(a.portfolio?.removedPositions, b.portfolio?.removedPositions);
  for (const [id, acc] of Object.entries(brokers)) {
    const since = acc.importedAt || "";
    if (removedBrokers[id] && removedBrokers[id] > since) { delete brokers[id]; continue; }
    if (Array.isArray(acc.positions)) {
      const kept = acc.positions.filter((x) => !(removedPositions[x.ticker] && removedPositions[x.ticker] > since));
      if (kept.length !== acc.positions.length) brokers[id] = { ...acc, positions: kept };
    }
  }
  out.portfolio = { ...(a.portfolio || {}), ...(b.portfolio || {}), brokers, removedBrokers, removedPositions };
  out.watchTickers = [...new Set([...(a.watchTickers || []), ...(b.watchTickers || [])])];
  const seen = new Set();
  out.saved = [...(b.saved || []), ...(a.saved || [])].filter((s) => {
    const k = `${s.ticker || s.name}|${s.date}|${s.model || ""}|${Number(s.base).toFixed(4)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  out.avatar = b.avatar || a.avatar || null;
  out.pfHistory = { ...(a.pfHistory || {}), ...(b.pfHistory || {}) }; // daily portfolio values from all devices // a new device must not wipe the icon saved in the account
  out.sectorOverrides = { ...(a.sectorOverrides || {}), ...(b.sectorOverrides || {}) };
  out.riskOverrides = { ...(a.riskOverrides || {}), ...(b.riskOverrides || {}) };
  out.buyLevels = { ...(a.buyLevels || {}), ...(b.buyLevels || {}) };
  out.targets = { ...(a.targets || {}), ...(b.targets || {}) };
  out.divGoal = b.divGoal ?? a.divGoal ?? null;
  out.notes = { ...(a.notes || {}), ...(b.notes || {}) };
  out.alerts = { ...(a.alerts || {}), ...(b.alerts || {}) };
  // "Moje analýzy": one per stock, the newer one wins; a deletion on any device wins over older copies
  const removedAn = latest(a.analysesRemoved, b.analysesRemoved);
  const an = new Map();
  for (const x of [...(a.analyses || []), ...(b.analyses || [])]) {
    if (!x?.symbol || (removedAn[x.symbol] && removedAn[x.symbol] >= (x.savedAt || 0))) continue;
    const cur = an.get(x.symbol);
    if (!cur || (x.savedAt || 0) > (cur.savedAt || 0)) an.set(x.symbol, x);
  }
  out.analyses = [...an.values()].sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0)).slice(0, 40);
  out.analysesRemoved = removedAn;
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
