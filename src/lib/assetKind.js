// What a holding is, for grouping in "Moje akcie" and the portfolio summary:
// "stock" | "etf" | "bond" | "crypto" | "commodities" | "cfd" (leveraged / short – not owned) | "option"
// r = a portfolio row or position (ticker, brokerSymbol, category, name, qty, sector)
const COIN_RE = /^(BTC|ETH|SOL|XRP|ADA|DOGE|DOT|LTC|BNB|AVAX|LINK|TRX|XLM|SHIB|MATIC|POL|ATOM|UNI|BCH|ETC)([-/.]?(USDT?|EUR|USD|CRYPTO|CC))?$/i;
const COIN_NAME_RE = /^(BITCOIN|ETHEREUM|RIPPLE|LITECOIN|DOGECOIN|CARDANO|SOLANA)$/i;
// OCC option symbol ("AAPL  250117C00150000"), or "AAPL 17JAN25 150 C", or a name with Call / Put and a strike
const OPTION_RE = /^[A-Z.]{1,6}\s*\d{6}[CP]\d{8}$|\b\d{1,2}[A-Z]{3}\d{2,4}\s+\d+(\.\d+)?\s*[CP]\b/i;
const OPTION_NAME_RE = /\b(call|put)\b.*\d|\d.*\b(call|put)\b/i;

export function assetKind(r) {
  const cat = String(r?.category || "").toUpperCase();
  const sym = String(r?.brokerSymbol || r?.ticker || "").trim();
  if (["OPT", "OPTION", "OPTIONS", "EQUITY OPTION", "FUTURE OPTION"].includes(cat) || OPTION_RE.test(sym) || OPTION_NAME_RE.test(String(r?.name || ""))) return "option";
  // leverage: CFDs (XTB marks them with a "_4" / "_9" suffix; its index, FX, crypto and commodity
  // instruments are always CFDs), and short positions
  if (["CFD", "IND", "FX", "FOREX", "CRT", "CMD"].includes(cat) || /_\d+$/.test(sym) || /\bCFD\b/i.test(String(r?.name || "")) || Number(r?.qty) < 0) return "cfd";
  if (/crypt/i.test(cat) || COIN_RE.test(String(r?.ticker || "")) || COIN_NAME_RE.test(String(r?.ticker || ""))) return "crypto";
  if (r?.sector === "bonds" || cat === "BOND") return "bond";
  if (r?.sector === "etf") return "etf";
  if (r?.sector === "commodities") return "commodities";
  return "stock";
}

export const KIND_ORDER = ["stock", "etf", "bond", "crypto", "commodities", "cfd", "option"];
