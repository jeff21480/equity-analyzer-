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

export function toProviderSymbol(sym) {
  const [base, suffix] = String(sym).toUpperCase().split(".");
  if (!suffix || !(suffix in EXCHANGE_BY_SUFFIX) || EXCHANGE_BY_SUFFIX[suffix] === null) return base;
  return `${base}:${EXCHANGE_BY_SUFFIX[suffix]}`;
}

