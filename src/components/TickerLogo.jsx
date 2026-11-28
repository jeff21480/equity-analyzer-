import { useState } from "react";

const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

function colorFor(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

// Company logo if available, otherwise a coloured badge with the first letter.
export default function TickerLogo({ ticker, name, url, size = 36 }) {
  const [broken, setBroken] = useState(false);
  const label = String(name || ticker || "?").replace(/[^A-Za-z0-9]/g, "").charAt(0).toUpperCase() || "?";
  if (url && !broken) {
    return <img className="tlogo" src={url} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} />;
  }
  return (
    <span className="tlogo letter" style={{ width: size, height: size, background: colorFor(String(ticker)), fontSize: size * 0.44 }} aria-hidden="true">
      {label}
    </span>
  );
}
