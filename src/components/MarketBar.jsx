import { useEffect, useState } from "react";
import { MARKETS, EXCHANGES, exchangeStatus } from "../data/markets.js";
import { fmtNum, fmtPct, tone } from "../lib/format.js";

// Clocks + scrolling strip with indices and crypto.
export default function MarketBar({ quotes, source, lang, t }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const local = now.toLocaleTimeString(lang === "en" ? "en-GB" : "cs-CZ", { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { weekday: "short", day: "numeric", month: "numeric" });

  const items = MARKETS.map((m) => {
    const q = quotes[m.symbol];
    return (
      <span className="mb-item" key={m.id}>
        <span className="mb-label">{(lang === "en" && m.labelEn) || m.label}</span>
        <span className="mb-price">{q ? fmtNum(q.price, lang, q.price < 100 ? 2 : 0) : "—"}{m.ccy && q ? ` ${m.ccy === "USD" ? "$" : m.ccy}` : ""}</span>
        <span className={`mb-chg ${tone(q?.changePct)}`}>{q ? `${q.changePct > 0 ? "▲ " : q.changePct < 0 ? "▼ " : ""}${fmtPct(q.changePct, lang, 2)}` : ""}</span>
      </span>
    );
  });

  return (
    <div className="marketbar">
      <div className="mb-clocks">
        <div className="mb-now">
          <span className="mb-time">{local}</span>
          <span className="mb-date">{date}</span>
        </div>
        {EXCHANGES.map((ex) => {
          const s = exchangeStatus(ex, now);
          return (
            <div key={ex.id} className="mb-ex" title={s.holiday ? `${t.home.closed} – ${s.holiday[lang] || s.holiday.cz}` : s.open ? t.home.open : t.home.closed}>
              <span className={`mb-dot ${s.open ? "open" : ""}`} />
              <span className="mb-ex-name">{ex.label}</span>
              <span className="mb-ex-time">{s.time}</span>
            </div>
          );
        })}
      </div>
      <div className="mb-strip" aria-label={t.home.markets}>
        <div className="mb-track">
          {items}
          <span aria-hidden="true" className="mb-dup">{items}</span>
        </div>
      </div>
    </div>
  );
}
