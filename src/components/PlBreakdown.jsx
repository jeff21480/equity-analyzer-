// "🧩 Z čeho je můj zisk" – one compact strip above the "Moje akcie" list: profit split into
// price · currency · sold · dividends, with fees shown as info (they are already inside those numbers).
import { useState } from "react";
import { plBreakdown } from "../lib/plBreakdown.js";
import { fmtSignedMoney, fmtMoney, fmtDate, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const KEY = "ea_plb_period_v1";

export default function PlBreakdown({ rows, total, portfolio, ccy, pfHistory, lang }) {
  const en = lang === "en";
  const [period, setPeriod] = useState(() => { try { return localStorage.getItem(KEY) || "all"; } catch { return "all"; } });
  const pick = (p) => { setPeriod(p); try { localStorage.setItem(KEY, p); } catch { /* private mode */ } };
  const b = plBreakdown({ rows, total, portfolio, ccy, pfHistory, period });
  const m = (v) => fmtSignedMoney(v, ccy, lang, 0);
  const items = period === "all"
    ? [
        [en ? "Price" : sk("Cena"), b.price, en ? "How the shares moved in their own currency since you bought them" : sk("Jak se pohnuly akcie v jejich vlastní měně od nákupu")],
        [en ? "Currency" : sk("Vliv měn"), b.fx, en ? "What the exchange rate added or took since purchase" : sk("Kolik přidal nebo ubral kurz měny od nákupu")],
      ]
    : [[en ? "Price & currency" : sk("Cena a měny"), b.move, en ? "Change of the open positions in the period (price and currency together)" : sk("Změna otevřených pozic v období (cena a měna dohromady)")]];
  items.push(
    [en ? "Sold" : sk("Prodané"), b.sold, en ? "Profit or loss of closed trades (after their fees)" : sk("Zisk nebo ztráta uzavřených obchodů (po jejich poplatcích)")],
    [en ? "Dividends" : sk("Dividendy"), b.divs, en ? "Dividends received (after withholding tax where the statement shows it)" : sk("Přijaté dividendy (po srážkové dani, pokud ji výpis uvádí)")],
  );
  const chips = [["ytd", en ? "This year" : sk("Letos")], ["12m", en ? "12 months" : sk("12 měsíců")], ["all", en ? "Since purchase" : sk("Od nákupu")]];
  const since = period !== "all" && b.from && b.from !== b.start ? b.from : null;
  return (
    <div className="plb">
      <div className="plb-head">
        <b>🧩 {en ? "Where my profit comes from" : sk("Z čeho je můj zisk")}</b>
        <span className="plb-chips">
          {chips.map(([k, l]) => <button key={k} className={period === k ? "on" : ""} onClick={() => pick(k)}>{l}</button>)}
        </span>
      </div>
      <div className="plb-row">
        <span className="plb-it plb-sum" title={en ? "Price + currency + sold + dividends" : sk("Cena + měny + prodané + dividendy")}>
          <small>{period === "all" ? (en ? "Total profit" : sk("Zisk celkem")) : (en ? "Profit in period" : sk("Zisk v období"))}</small>
          <em className={tone(b.total)}>{m(b.total)}</em>
        </span>
        {items.map(([l, v, tip]) => (
          <span key={l} className="plb-it" title={tip}>
            <small>{l}</small>
            <em className={Number.isFinite(v) ? tone(v) : ""}>{Number.isFinite(v) ? m(v) : "—"}</em>
          </span>
        ))}
        <span className="plb-it plb-fee" title={en ? "Fees paid – already counted in the numbers on the left" : sk("Zaplacené poplatky – už jsou započtené v číslech vlevo")}>
          <small>{en ? "Fees" : sk("Poplatky")}</small>
          <em>{b.fees > 0 ? `−${fmtMoney(b.fees, ccy, lang, 0)}` : "—"}</em>
        </span>
      </div>
      <div className="plb-note muted tiny">
        {since ? `${en ? "Since" : sk("Od")} ${fmtDate(since, lang)} · ` : ""}
        {en ? "Fees are already included in price and sold trades." : sk("Poplatky jsou už započtené v ceně a prodaných obchodech.")}
      </div>
    </div>
  );
}
