// Finds which stocks a news headline is about: explicit tickers ("NASDAQ: NVDA", "$TSLA"),
// company names (Nvidia, Apple…), the provider's "related" field, plus the user's own holdings.
const NAMES = {
  NVDA: ["Nvidia"], AAPL: ["Apple"], MSFT: ["Microsoft"], AMZN: ["Amazon"], GOOGL: ["Alphabet", "Google", "YouTube", "Waymo"],
  META: ["Meta Platforms", "Meta", "Facebook", "Instagram", "WhatsApp"], TSLA: ["Tesla"], AVGO: ["Broadcom"], NFLX: ["Netflix"],
  AMD: ["AMD", "Advanced Micro Devices"], INTC: ["Intel"], MU: ["Micron"], QCOM: ["Qualcomm"], ORCL: ["Oracle"], PLTR: ["Palantir"],
  "BRK.B": ["Berkshire Hathaway", "Berkshire"], JPM: ["JPMorgan", "JP Morgan"], GS: ["Goldman Sachs", "Goldman"], MS: ["Morgan Stanley"],
  BAC: ["Bank of America"], WFC: ["Wells Fargo"], C: ["Citigroup", "Citi"], V: ["Visa"], MA: ["Mastercard"], WMT: ["Walmart"],
  COST: ["Costco"], DIS: ["Disney"], BA: ["Boeing"], NKE: ["Nike"], SBUX: ["Starbucks"], MCD: ["McDonald's", "McDonalds"],
  KO: ["Coca-Cola"], PEP: ["PepsiCo", "Pepsi"], XOM: ["Exxon", "ExxonMobil"], CVX: ["Chevron"], PFE: ["Pfizer"], LLY: ["Eli Lilly", "Lilly"],
  NVO: ["Novo Nordisk"], UNH: ["UnitedHealth"], JNJ: ["Johnson & Johnson"], ABBV: ["AbbVie"], MRK: ["Merck"], CRM: ["Salesforce"],
  ADBE: ["Adobe"], IBM: ["IBM"], CSCO: ["Cisco"], ASML: ["ASML"], TSM: ["TSMC", "Taiwan Semiconductor"], UBER: ["Uber"], ABNB: ["Airbnb"],
  SPOT: ["Spotify"], SHOP: ["Shopify"], COIN: ["Coinbase"], MSTR: ["MicroStrategy"], HOOD: ["Robinhood"], SOFI: ["SoFi"], F: ["Ford"],
  GM: ["General Motors", "GM"], RIVN: ["Rivian"], T: ["AT&T"], VZ: ["Verizon"], TMUS: ["T-Mobile"], CMCSA: ["Comcast"], CAT: ["Caterpillar"],
  DE: ["Deere"], GE: ["GE Aerospace", "General Electric"], LMT: ["Lockheed"], RTX: ["Raytheon", "RTX"], HD: ["Home Depot"], TGT: ["Target Corp"],
  BABA: ["Alibaba"], BIDU: ["Baidu"], NIO: ["Nio"], PDD: ["Temu", "PDD Holdings"], PBR: ["Petrobras"], KSPI: ["Kaspi"], APP: ["AppLovin"],
  IREN: ["IREN"], ARM: ["Arm Holdings"], SMCI: ["Super Micro"], DELL: ["Dell"], HPQ: ["HP Inc"], SNOW: ["Snowflake"], CRWD: ["CrowdStrike"],
  PANW: ["Palo Alto Networks"], NOW: ["ServiceNow"], INTU: ["Intuit"], PYPL: ["PayPal"], SQ: ["Block Inc"], AMAT: ["Applied Materials"],
  LRCX: ["Lam Research"], SNDK: ["SanDisk"], WDC: ["Western Digital"], STX: ["Seagate"], NU: ["Nubank", "Nu Holdings"], RACE: ["Ferrari"],
  SAP: ["SAP"], SONY: ["Sony"], TM: ["Toyota"], BP: ["BP"], SHEL: ["Shell"], HTZ: ["Hertz"], AGNC: ["AGNC"],
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// extra: [{ ticker, name }] from the user's portfolio / watchlist
export function buildMatcher(extra = []) {
  const entries = [];
  for (const [tk, names] of Object.entries(NAMES)) for (const n of names) entries.push([n, tk]);
  for (const { ticker, name } of extra) {
    if (!ticker) continue;
    const base = String(ticker).toUpperCase().split(".")[0];
    if (name) {
      // first meaningful word of the company name ("Kaspi.kz AO" → "Kaspi", "Nu Holdings" → "Nu Holdings")
      const w = String(name).replace(/[.,].*$/, "").split(/\s+/);
      const short = w[0].length >= 4 ? w[0] : w.slice(0, 2).join(" ");
      if (short.length >= 4 && !/^(the|first|global|international|american|united|new)$/i.test(short)) entries.push([short, base]);
    }
  }
  entries.sort((a, b) => b[0].length - a[0].length); // longest first ("Meta Platforms" before "Meta")
  const byName = new Map(entries.map(([n, tk]) => [n.toLowerCase(), tk]));
  const nameRe = new RegExp(`(?<![\\w-])(${entries.map(([n]) => esc(n)).join("|")})(?:'s)?(?![\\w-])`, "gi");
  const caseSensitive = new Set(["Meta", "Target Corp", "Arm Holdings", "Nu Holdings", "Dell", "Sony", "BP", "Shell", "SAP", "IBM", "AMD", "RTX", "ASML", "IREN", "AGNC", "TSMC", "Ford", "Nio", "Visa", "Citi", "Apple", "Uber", "GM"]);
  const nameTicker = (name) => {
    const key = name.toLowerCase();
    const canon = entries.find(([n]) => n.toLowerCase() === key)?.[0];
    if (canon && caseSensitive.has(canon) && name !== canon) return null; // "meta" / "apple pie" in lower case → skip
    return byName.get(key) || null;
  };
  function find(n) {
    const text = `${n.headline || ""} ${n.summary || ""}`;
    const out = [];
    const add = (tk) => { if (tk && !out.includes(tk)) out.push(tk); };
    for (const r of String(n.related || "").split(",")) if (/^[A-Z.]{1,6}$/.test(r.trim())) add(r.trim());
    for (const m of text.matchAll(/\b(?:NASDAQ|NYSE|Nasdaq|NYSE American|AMEX)\s*:\s*([A-Z]{1,5}(?:\.[A-Z])?)\b/g)) add(m[1]);
    for (const m of text.matchAll(/(?:^|\s)\$([A-Z]{1,5})\b/g)) add(m[1]);
    for (const m of text.matchAll(nameRe)) add(nameTicker(m[1]));
    return out.slice(0, 4);
  }
  // headline → [{ text, tk? }] with recognised company names marked
  function highlight(text) {
    const parts = [];
    let last = 0;
    for (const m of String(text || "").matchAll(nameRe)) {
      const tk = nameTicker(m[1]);
      if (!tk) continue;
      if (m.index > last) parts.push({ text: text.slice(last, m.index) });
      parts.push({ text: m[0], tk });
      last = m.index + m[0].length;
    }
    if (last < String(text || "").length) parts.push({ text: text.slice(last) });
    return parts;
  }
  return { find, highlight };
}
