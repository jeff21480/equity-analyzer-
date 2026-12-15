// "💸 Poplatky": what each broker charged – this year and in total – plus an estimate of the currency
// conversion the broker takes when the shares are sold (XTB: 0.5 %).
//   total     = the larger of: fees in the statements' cash operations, fees of closed trades
//   this year = fees of trades closed this year (some brokers charge the purchase fee only at the sale)
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { sumCash } from "./Portfolio.jsx";
import { buildRows, FX_FEE } from "../lib/portfolio.js";
import { brokerColor } from "../lib/brokerUi.js";
import { fmtMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

export function feesByBroker(portfolio, quotes = {}, ccy = "CZK", year = String(new Date().getFullYear())) {
  const out = [];
  for (const [id, acc] of Object.entries(portfolio?.brokers || {})) {
    if (!acc || id === "manual") continue;
    const k = fxRate(acc.accountCurrency, ccy);
    const trades = acc.trades || [];
    const tradeFees = trades.reduce((s, t) => s + (Number.isFinite(t.fees) ? Math.abs(t.fees) : 0), 0);
    const cash = sumCash(acc.statements)?.fees;
    const total = Math.max(Number.isFinite(cash) ? Math.abs(cash) : 0, tradeFees) * k;
    const yt = trades.filter((t) => String(t.closeTime || "").startsWith(year));
    const thisYear = yt.reduce((s, t) => s + (Number.isFinite(t.fees) ? Math.abs(t.fees) : 0), 0) * k;
    let fx = 0;
    const fee = FX_FEE[id] || 0;
    if (fee && (acc.positions || []).length) {
      for (const r of buildRows(acc.positions, quotes, acc.accountCurrency, {}, {}, fee).rows) {
        if (r.fxFee > 0 && Number.isFinite(r.valueAcc)) fx += (r.valueAcc / (1 - r.fxFee)) * r.fxFee * k;
      }
    }
    const known = trades.length > 0 || Number.isFinite(cash);
    if (!known && !fx) continue;
    out.push({ id, name: brokerById(id)?.name || id, total, thisYear, tradesYear: yt.length, trades: trades.length, fx, fxPct: fee * 100 });
  }
  return out.sort((a, b) => b.total - a.total);
}

export default function FeesByBroker({ portfolio, quotes, ccy, lang }) {
  const en = lang === "en";
  const year = String(new Date().getFullYear());
  const list = feesByBroker(portfolio, quotes, ccy, year);
  if (!list.length) return <p className="muted">{en ? "Upload a broker statement to see the fees." : sk("Nahrajte výpis od brokera a uvidíte tu poplatky.")}</p>;
  const sum = (f) => list.reduce((s, x) => s + (x[f] || 0), 0);
  const max = Math.max(...list.map((x) => x.total), 1);
  const anyFx = list.some((x) => x.fx > 0);
  const m = (v) => fmtMoney(v, ccy, lang, 0);
  return (
    <div className="fees-bk">
      <div className="fees-sum">
        <div><span>{en ? `This year (${year})` : sk`Letos (${year})`}</span><b>{m(sum("thisYear"))}</b></div>
        <div><span>{en ? "In total" : sk("Celkem")}</span><b>{m(sum("total"))}</b></div>
        {anyFx && <div><span>{en ? "Currency conversion on sale (est.)" : sk("Výměna měny při prodeji (odhad)")}</span><b>{m(sum("fx"))}</b></div>}
      </div>
      <ul className="fees-list">
        {list.map((x) => (
          <li key={x.id} style={{ "--bk": brokerColor(x.id) }}>
            <div className="fees-top">
              <span className="bk-mono sm">{x.name.charAt(0)}</span>
              <b className="fees-name">{x.name}</b>
              <b className="fees-total">{m(x.total)}</b>
            </div>
            <div className="fees-bar"><span style={{ width: `${Math.max(2, (x.total / max) * 100)}%` }} /></div>
            <div className="fees-meta muted small">
              <span>{en ? "this year" : sk("letos")} <b>{m(x.thisYear)}</b>{x.tradesYear ? ` · ${x.tradesYear} ${en ? (x.tradesYear === 1 ? "trade" : "trades") : x.tradesYear === 1 ? sk("obchod") : x.tradesYear <= 4 ? sk("obchody") : sk("obchodů")}` : ""}</span>
              {x.trades > 0 && <span>{en ? "per trade on average" : sk("průměrně za obchod")} <b>{m(x.total / x.trades)}</b></span>}
              {x.fx > 0 && <span>💱 {en ? `currency conversion ${x.fxPct.toLocaleString("en")} % on sale` : sk`výměna měny ${x.fxPct.toLocaleString("cs-CZ")} % při prodeji`}: <b>≈ {m(x.fx)}</b></span>}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted tiny">{en
        ? "In total = all fees in the uploaded statements (commissions, exchange and other fees). This year = fees of trades closed this year – some brokers charge the purchase fee only when you sell. Currency conversion is an estimate of what you would pay if you sold the foreign shares today."
        : sk("Celkem = všechny poplatky z nahraných výpisů (komise, poplatky burzy a další). Letos = poplatky u obchodů uzavřených letos – někteří brokeři započítají poplatek za nákup až při prodeji. Výměna měny je odhad, kolik byste zaplatili, kdybyste zahraniční akcie prodali dnes.")}</p>
    </div>
  );
}
