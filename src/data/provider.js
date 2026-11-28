// Market data layer.
// 1) Tries the app's own server endpoint /api/quotes (Vercel function that holds
//    the data-provider API key – see /api/quotes.js).
// 2) If the endpoint is missing or not configured, falls back to DEMO prices so
//    the app stays usable. The UI shows which source is active.

import { demoQuotes, demoFx } from "./demo.js";

let liveAvailable = null; // null = unknown, true/false after first attempt

// hints: { symbol: lastKnownPrice } – used only by the demo fallback
export async function getQuotes(symbols, hints = {}) {
  const list = [...new Set(symbols.filter(Boolean))];
  if (!list.length) return { source: "demo", quotes: {} };

  if (liveAvailable !== false) {
    try {
      const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(list.join(","))}`);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        const data = await res.json();
        if (data && data.quotes) {
          liveAvailable = true;
          // fill gaps (unknown symbols) with nothing – UI shows "—"
          return { source: "live", quotes: data.quotes, provider: data.provider };
        }
      }
      liveAvailable = false;
    } catch {
      liveAvailable = false;
    }
  }
  return { source: "demo", quotes: demoQuotes(list, hints) };
}

// FX: rate to convert 1 unit of `from` into `to`.
export function fxRate(from, to, fxTable) {
  if (!from || !to || from === to) return 1;
  const t = fxTable || demoFx();
  // table is quoted against CZK
  const a = from === "CZK" ? 1 : t[from];
  const b = to === "CZK" ? 1 : t[to];
  if (!a || !b) return NaN;
  return a / b;
}

// Maps a broker symbol (e.g. "RRU.DE", "META") to the symbol used for quotes.
// For now a plain mapping; exchange-specific symbols get resolved server-side.
export function quoteSymbol(position) {
  return position.brokerSymbol || position.ticker;
}
