import { sk } from "../lib/tr.js";

// US stocks before the open / after the close: the price in that session (Yahoo, every 2 min)
export default function ExtLine({ x, lang, mm }) {
  const en = lang === "en";
  const pre = x.session === "pre";
  const up = x.changePct >= 0;
  const time = new Date(x.time).toLocaleTimeString(en ? "en-GB" : "cs-CZ", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={`wl-ext ${up ? "up" : "down"}`} title={pre ? (en ? `Pre-market price (before the US open at 15:30 CET), last trade ${time}` : sk`Cena v předobchodní fázi (před otevřením USA v 15:30), poslední obchod ${time}`) : (en ? `After-hours price (after the US close at 22:00 CET), last trade ${time}` : sk`Cena po zavření burzy USA (po 22:00), poslední obchod ${time}`)}>
      {pre ? "🌅" : "🌙"} <span className="wl-ext-lbl">{pre ? (en ? "Pre-market" : sk("Před otevřením")) : (en ? "After hours" : sk("Po zavření"))}:</span> <b>{mm(x.price)}</b>{" "}
      <span className="wl-ext-pct">{Number.isFinite(x.changePct) ? `${up ? "+" : "−"}${Math.abs(x.changePct).toLocaleString(en ? "en-US" : "cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %` : ""}</span>
    </div>
  );
}
