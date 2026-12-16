// "📣 Výsledky tento týden" – my holdings and watched stocks that report earnings in the next 7 days.
// Only real dates (never the demo estimate); hidden when nothing reports.
// Just a short notice: shown for 10 s after the app opens (longer while the mouse is over it), then it fades away.
import { useEffect, useMemo, useRef, useState } from "react";
import { quoteSymbol } from "../data/provider.js";
import { daysUntil } from "../lib/format.js";
import { sk } from "../lib/tr.js";

export default function EarningsWeek({ portfolio, watchTickers = [], fundamentals = {}, lang, onOpen }) {
  const cz = lang !== "en";
  const items = useMemo(() => {
    const m = new Map();
    for (const acc of Object.values(portfolio?.brokers || {})) {
      for (const p of acc.positions || []) {
        const sym = quoteSymbol(p);
        if (!m.has(sym)) m.set(sym, { sym, ticker: p.ticker, name: p.name, held: true });
      }
    }
    for (const tk of watchTickers) if (!m.has(tk)) m.set(tk, { sym: tk, ticker: tk, name: "", held: false });
    const out = [];
    for (const it of m.values()) {
      const f = fundamentals[it.sym] || fundamentals[it.ticker];
      if (!f || f.demo || !f.nextEarnings) continue;
      const d = daysUntil(f.nextEarnings);
      if (d >= 0 && d <= 7) out.push({ ...it, date: f.nextEarnings, d, hour: f.earningsHour || null });
    }
    return out.sort((a, b) => a.d - b.d || (b.held - a.held) || a.ticker.localeCompare(b.ticker));
  }, [portfolio, watchTickers, fundamentals]);
  const [phase, setPhase] = useState("on"); // on → fading → off
  const hover = useRef(false);
  const has = items.length > 0;
  useEffect(() => {
    if (!has || phase !== "on") return;
    const t = setTimeout(function tick() { if (hover.current) { setTimeout(tick, 1500); return; } setPhase("fading"); }, 10_000);
    return () => clearTimeout(t);
  }, [has, phase]);
  useEffect(() => { if (phase === "fading") { const t = setTimeout(() => setPhase("off"), 600); return () => clearTimeout(t); } }, [phase]);
  if (!has || phase === "off") return null;

  const loc = cz ? sk("cs-CZ") : "en-GB";
  const when = (d) => (d === 0 ? (cz ? sk("dnes") : "today") : d === 1 ? (cz ? sk("zítra") : "tomorrow")
    : cz ? (d <= 4 ? sk("za {} dny") : sk("za {} dní")).replace("{}", d) : `in ${d} days`);
  const hourTxt = (h) => (h === "bmo" ? (cz ? sk("před otevřením burzy") : "before the open") : h === "amc" ? (cz ? sk("po zavření burzy") : "after the close") : h === "dmh" ? (cz ? sk("během dne") : "during the day") : "");
  const hourTip = (h) => (h === "bmo" ? (cz ? sk("obvykle mezi 12. a 15. hodinou našeho času") : "usually 12:00–15:00 CET") : h === "amc" ? (cz ? sk("obvykle kolem 22. hodiny našeho času") : "usually around 22:00 CET") : "");
  const day = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "numeric" });

  return (
    <div className={`earn-week${phase === "fading" ? " ew-fade" : ""}`} onMouseEnter={() => { hover.current = true; }} onMouseLeave={() => { hover.current = false; }}>
      <button className="ew-x" onClick={() => setPhase("fading")} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
      <div className="ew-head">
        <b>📣 {cz ? sk("Výsledky tento týden") : "Earnings this week"}</b>
        <small>{cz ? sk("vaše akcie a sledované firmy, které do 7 dní zveřejní hospodářské výsledky – cena se ten den může hodně pohnout") : "your holdings and watched stocks reporting within 7 days – the price can move a lot that day"}</small>
      </div>
      <div className="ew-list">
        {items.map((it) => (
          <button key={it.sym} className={`ew-item${it.d <= 1 ? " soon" : ""}`} onClick={() => onOpen?.({ ticker: it.ticker, symbol: it.sym, name: it.name })}>
            <b>{it.ticker}</b>
            <span className="ew-when">{day(it.date)} · {when(it.d)}{it.hour && <span title={hourTip(it.hour)}> · {hourTxt(it.hour)}</span>}</span>
            {it.held && <span className="ew-held">{cz ? sk("v portfoliu") : "held"}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
