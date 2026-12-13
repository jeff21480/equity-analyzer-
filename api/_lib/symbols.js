// Maps broker symbols (e.g. RRU.DE) to provider symbols (e.g. RRU:XETR).
const EXCHANGE_BY_SUFFIX = {
  US: null, // plain US ticker
  DE: "XETR",
  NL: "Euronext",
  UK: "LSE",
  FR: "Euronext",
  PL: "WSE",
  CZ: "PSE",
};

// Crypto coins (eToro "BTC", XTB "BITCOIN", "BTC-USD", "BTC.CRYPTO") → Twelve Data "BTC/USD".
const COIN_NAMES = { BITCOIN: "BTC", ETHEREUM: "ETH", SOLANA: "SOL", RIPPLE: "XRP", CARDANO: "ADA", DOGECOIN: "DOGE",
  POLKADOT: "DOT", LITECOIN: "LTC", CHAINLINK: "LINK", AVALANCHE: "AVAX", POLYGON: "MATIC", TRON: "TRX", STELLAR: "XLM",
  BINANCECOIN: "BNB", SHIBAINU: "SHIB", UNISWAP: "UNI", COSMOS: "ATOM", BITCOINCASH: "BCH" };
// bare tickers that are unambiguous coins (LINK, ATOM, SOL, DOT… are also US stocks → only by full name or with -USD)
const COINS = new Set(["BTC", "ETH", "XRP", "ADA", "DOGE", "LTC", "AVAX", "MATIC", "TRX", "XLM", "BNB", "SHIB", "BCH"]);
export function cryptoBase(sym) {
  const s = String(sym).toUpperCase().replace(/[\s_]/g, "");
  const m = s.match(/^([A-Z]+?)([-/]?(?:USDT?|EUR))?(\.CRYPTO|\.CC)?$/);
  if (!m) return null;
  if (/^X(AU|AG|PT|PD)$/.test(m[1])) return null; // precious metals (XAU/USD) are FX-style symbols, not coins
  if (COIN_NAMES[m[1]]) return COIN_NAMES[m[1]];
  if (m[2] || m[3]) return /^[A-Z]{2,6}$/.test(m[1]) ? m[1] : null; // BTC-USD, SOL.CRYPTO
  return COINS.has(m[1]) ? m[1] : null;
}

export function toProviderSymbol(sym) {
  const coin = cryptoBase(sym);
  if (coin) return `${coin}/USD`;
  const [base, suffix] = String(sym).toUpperCase().split(".");
  if (!suffix || !(suffix in EXCHANGE_BY_SUFFIX) || EXCHANGE_BY_SUFFIX[suffix] === null) return base;
  return `${base}:${EXCHANGE_BY_SUFFIX[suffix]}`;
}

