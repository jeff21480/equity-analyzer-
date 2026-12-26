import { useEffect, useState } from "react";

const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

function colorFor(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

// Public logo image (no API key) – used when /api/logo has nothing for the symbol.
const SUFFIX = { US: "", UK: ".L", NL: ".AS", FR: ".PA", PL: ".WA", CZ: ".PR", DE: ".DE" };
export function publicLogoUrl(symbol) {
  const s = String(symbol || "").toUpperCase().trim();
  if (!s || s.startsWith("#") || s.includes("/") || /^(BTC|ETH|SOL|XRP|DOGE|ADA)$/.test(s)) return null;
  const [base, suf] = s.split(".");
  const fmpSym = !suf ? base : suf.length === 1 ? `${base}-${suf}` /* BRK.B */ : base + (SUFFIX[suf] ?? `.${suf}`);
  return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(fmpSym)}.png`;
}

// Company logo if available (API → public CDN), otherwise a coloured badge with the first letter.
export default function TickerLogo({ ticker, symbol, name, url, size = 36 }) {
  const sources = [url, publicLogoUrl(symbol || ticker)].filter(Boolean);
  const key = sources.join("|");
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [key]);
  const label = String(name || ticker || "?").replace(/[^A-Za-z0-9]/g, "").charAt(0).toUpperCase() || "?";
  const src = sources[idx];
  if (src) {
    return <img className="tlogo" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setIdx((i) => i + 1)} />;
  }
  return (
    <span className="tlogo letter" style={{ width: size, height: size, background: colorFor(String(ticker)), fontSize: size * 0.44 }} aria-hidden="true">
      {label}
    </span>
  );
}
