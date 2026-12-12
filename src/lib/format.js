import { sk } from "./tr.js";
// Number parsing and formatting helpers.

// Accepts "1 234,56" | "1,234.56" | "1234.56" | "1234,56" | numbers.
export function parseNum(v) {
  if (v == null) return NaN;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  let s = String(v).trim().replace(/\s+/g, "").replace(/ /g, "");
  if (!s) return NaN;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (hasComma) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function locale(lang) {
  return lang === "en" ? "en-US" : sk("cs-CZ");
}

export function fmtNum(n, lang, digits = 2) {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString(locale(lang), { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

// Privacy mode ("eye" in the header): hides personal amounts. Personal totals are
// formatted with 0 decimals, market prices with 2 – only the former are masked.
let privacy = false;
export function setPrivacy(on) { privacy = !!on; }
export const isPrivate = () => privacy;
const MASK = "••••";

export function fmtMoney(n, currency, lang, digits = 2) {
  if (!Number.isFinite(n)) return "—";
  if (privacy && digits === 0) return currency ? `${MASK} ${currency}` : MASK;
  const v = n.toLocaleString(locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return currency ? `${v} ${currency}` : v;
}

// share counts reveal position size – hidden in privacy mode as well
export function fmtQty(n, lang, digits = 4) {
  if (privacy && Number.isFinite(n)) return MASK;
  return fmtNum(n, lang, digits);
}

export function fmtPct(n, lang, digits = 2, signed = true) {
  if (!Number.isFinite(n)) return "—";
  const v = Math.abs(n).toLocaleString(locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${signed ? sign : n < 0 ? "−" : ""}${v} %`;
}

export function fmtSignedMoney(n, currency, lang, digits = 2) {
  if (!Number.isFinite(n)) return "—";
  if (privacy && digits === 0) return currency ? `${MASK} ${currency}` : MASK;
  const r = Number(n.toFixed(digits)); // no "−0" after rounding
  const sign = r > 0 ? "+" : r < 0 ? "−" : "";
  return sign + fmtMoney(Math.abs(n), currency, lang, digits);
}

// CSS class for positive / negative values.
export function tone(n) {
  if (!Number.isFinite(n) || n === 0) return "flat";
  return n > 0 ? "up" : "down";
}

export function fmtDate(iso, lang) {
  if (!iso) return "—";
  const d = new Date(iso + (String(iso).length === 10 ? "T00:00:00" : ""));
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString(lang === "en" ? "en-US" : sk("cs-CZ"), { day: "numeric", month: "numeric", year: "numeric" });
}

// whole days from today (local) to an ISO date
export function daysUntil(iso) {
  if (!iso) return NaN;
  const d = new Date(iso + (String(iso).length === 10 ? "T00:00:00" : ""));
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((d - now) / 86400000);
}

// Readable company / fund name: drops a leading ticker code ("EQQQ NASDAQ-100…" → "NASDAQ-100…"),
// the "UCITS" legal suffix and duplicate spaces. Falls back to the original when nothing is left.
export function cleanName(name, ticker) {
  let s = String(name || "").trim();
  if (!s) return s;
  const base = String(ticker || "").toUpperCase().split(".")[0];
  const first = s.split(/\s+/)[0];
  // only for funds ("EQQQ NASDAQ-100 … ETF") – a company like "ASML Holding" or "BMW AG" keeps its name
  const fund = /\b(ETF|UCITS|Fund|Index|NASDAQ|S&P|MSCI|FTSE|Hedged|Acc|Dist)\b/i.test(s.slice(first.length));
  if (fund && s.includes(" ") && (first.toUpperCase() === base || /^[A-Z0-9]{3,5}$/.test(first)) && !/^(ETF|USD|EUR|MSCI|S&P|FTSE|NASDAQ)$/i.test(first)) {
    s = s.slice(first.length).trim();
  }
  s = s.replace(/\bUCITS\b/gi, "").replace(/\s{2,}/g, " ").replace(/\s+([),])/g, "$1").trim();
  return s || String(name).trim();
}
