// localStorage helpers. All user data stays in the browser.
export const KEYS = {
  lang: "ea_lang_v1",
  privacy: "ea_privacy_v1",
  watch: "ea_watchlist_v1", // saved DCF results (kept compatible with v1 app)
  watchTickers: "ea_watch_tickers_v1",
  watchOrder: "ea_watch_order_v1", // user's own order of the watchlist (tickers)
  portfolio: "ea_portfolio_v1",
  sectors: "ea_sector_overrides_v1",
  risk: "ea_risk_overrides_v1",
  buyLevels: "ea_buy_levels_v1",
  targets: "ea_targets_v1", // target (sell) price per ticker
  divGoal: "ea_div_goal_v1", // monthly dividend goal after tax (base currency)
  notes: "ea_notes_v1",
  alerts: "ea_alerts_v1",
  baseCurrency: "ea_base_currency_v1",
  avatar: "ea_avatar_v1",
  pfHistory: "ea_pf_history_v1",
  autoSectors: "ea_auto_sectors_v1",
};

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked – ignore */
  }
}
