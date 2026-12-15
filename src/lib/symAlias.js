// Broker symbols that no data source knows (XTB adds a digit when a ticker was reused,
// e.g. Hertz "HTZ1.US"). We try the usual listings of the same company and keep the one
// whose price matches the price from the broker statement – never a guess without that check.
const KEY = "ea_sym_alias_v1";
let alias = null;
const load = () => {
  if (alias) return alias;
  try { alias = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { alias = {}; }
  return alias;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(alias)); } catch { /* private mode */ } };

// candidate listings for an unknown symbol ([] = nothing to try)
export function aliasCandidates(sym) {
  const m = /^([A-Z]{1,5})\d\.US$/i.exec(String(sym || ""));
  if (!m) return [];
  const b = m[1].toUpperCase();
  return [`${b}.US`, `${b}WW.US`];
}

// picks the candidate whose price is closest to the statement price (within 0.6×–1.6×)
export function pickAlias(sym, hint, quotes) {
  if (!(hint > 0)) return null;
  let best = null, bestD = Infinity;
  for (const c of aliasCandidates(sym)) {
    const p = quotes?.[c]?.price;
    if (!(p > 0)) continue;
    const r = p / hint;
    if (r < 0.6 || r > 1.6) continue;
    const d = Math.abs(Math.log(r));
    if (d < bestD) { bestD = d; best = c; }
  }
  if (best) { load()[String(sym).toUpperCase()] = best; save(); }
  return best;
}

export const aliasOf = (sym) => load()[String(sym || "").toUpperCase()] || null;

// symbols to send to the API + function that renames the answer's keys back to app symbols
export function toApi(list) {
  const back = {};
  const api = list.map((s) => { const a = aliasOf(s); if (a) { back[a] = back[a] || []; back[a].push(s); return a; } return s; });
  const rename = (obj) => {
    if (!obj) return obj;
    const out = { ...obj };
    for (const [a, orig] of Object.entries(back)) {
      if (!(a in obj)) continue;
      for (const o of orig) out[o] = obj[a] && typeof obj[a] === "object" && !Array.isArray(obj[a]) && "price" in obj[a] ? { ...obj[a], symbol: o } : obj[a];
      if (!list.includes(a)) delete out[a];
    }
    return out;
  };
  return { api: [...new Set(api)], rename };
}
