import { useState } from "react";
import { timeTest, yearSales, YEAR_LIMIT_CZK } from "../lib/tax.js";
import { fmtDate, fmtMoney, fmtNum, fmtQty } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Daně" card: Czech 3-year time test per holding + the 100 000 CZK yearly limit.
export default function TaxCard({ portfolio, quotes, lang, onOpen }) {
  const cz = lang !== "en";
  const [all, setAll] = useState(false);
  const rows = timeTest(portfolio, quotes);
  const sales = yearSales(portfolio);
  if (!rows.length) return null;
  const freeCzk = rows.reduce((s, r) => s + (Number.isFinite(r.freeValueCzk) ? r.freeValueCzk : 0), 0);
  const freeCount = rows.filter((r) => r.freeQty > 0).length;
  const next = rows.find((r) => r.next);
  const pct = Math.min(100, (sales.counted / YEAR_LIMIT_CZK) * 100);
  const shown = all ? rows : rows.slice(0, 6);
  const days = (n) => (cz ? (n === 1 ? sk("den") : n < 5 ? sk("dny") : sk("dní")) : n === 1 ? "day" : "days");

  return (
    <section className="card an-tax">
      <div className="section-head" style={{ marginBottom: 6 }}>
        <h3 className="card-title" style={{ margin: 0 }}>🧾 {cz ? sk("Daně – časový test 3 roky") : "Tax – 3-year time test (CZ)"}</h3>
      </div>
      <div className="tax-tiles">
        <div className="tax-tile ok">
          <span>{cz ? sk("Lze prodat bez daně") : "Tax-free to sell"}</span>
          <b>{fmtMoney(freeCzk, "CZK", lang, 0)}</b>
          <em>{cz ? sk`${freeCount} z ${rows.length} pozic má akcie držené přes 3 roky` : `${freeCount} of ${rows.length} holdings`}</em>
        </div>
        <div className="tax-tile">
          <span>{cz ? sk("Nejbližší uvolnění") : "Next to become tax-free"}</span>
          <b>{next ? `${next.ticker} · ${fmtDate(next.next.toISOString(), lang)}` : "—"}</b>
          <em>{next ? (cz ? sk`za ${next.daysToNext} ${days(next.daysToNext)} · ${fmtQty(next.nextQty, lang)} ks` : `in ${next.daysToNext} ${days(next.daysToNext)} · ${fmtQty(next.nextQty, lang)} sh.`) : (cz ? sk("vše už je volné nebo chybí datum nákupu") : "nothing pending")}</em>
        </div>
        <div className="tax-tile">
          <span>{cz ? sk`Prodeje ${new Date().getFullYear()} do limitu 100 000 Kč` : `${new Date().getFullYear()} sales vs 100,000 CZK limit`}</span>
          <b>{fmtMoney(sales.counted, "CZK", lang, 0)}</b>
          <div className="tax-bar"><i style={{ width: `${pct}%` }} className={pct >= 100 ? "over" : pct >= 80 ? "warn" : ""} /></div>
          <em>{pct >= 100
            ? (cz ? sk("Limit překročen – zisky z prodejů kratších než 3 roky se letos daní.") : "Limit exceeded – gains from sales under 3 years are taxable this year.")
            : (cz ? sk`Zbývá ${fmtMoney(sales.left, "CZK", lang, 0)}` : `${fmtMoney(sales.left, "CZK", lang, 0)} left`)}</em>
        </div>
      </div>

      <ul className="tax-list">
        {shown.map((r) => {
                    return (
            <li key={r.ticker} onClick={() => onOpen?.({ ticker: r.ticker, symbol: r.symbol, name: r.name, currency: r.currency })}>
              <div className="tax-who"><b>{r.ticker}</b><span className="sub">{r.name}</span></div>
              {(() => {
                // how much of the 3 years has passed for the next shares to become free
                const done = r.next ? Math.max(0, Math.min(1, 1 - r.daysToNext / (3 * 365.25))) : r.lockedQty === 0 && r.unknownQty === 0 ? 1 : 0;
                return (
                  <div className="tax-split" title={cz ? sk`uběhlo ${Math.round(done * 100)} % ze 3 let` : `${Math.round(done * 100)} % of 3 years`}>
                    <i className={done >= 1 ? "free" : "lock"} style={{ width: `${Math.max(3, done * 100)}%` }} />
                  </div>
                );
              })()}
              <div className="tax-state">
                {r.lockedQty === 0 && r.unknownQty === 0 ? <span className="up">✓ {cz ? sk("vše bez daně") : "all tax-free"}</span>
                  : r.next ? <span>⏳ {fmtDate(r.next.toISOString(), lang)} <span className="muted">({cz ? sk("za") : "in"} {fmtNum(r.daysToNext, lang, 0)} {days(r.daysToNext)})</span></span>
                  : <span className="muted">{cz ? sk("datum nákupu neznámé") : "purchase date unknown"}</span>}
                {r.freeQty > 0 && r.lockedQty > 0 && <span className="muted small">{cz ? sk`bez daně ${fmtQty(r.freeQty, lang)} z ${fmtQty(r.qty, lang)} ks` : `${fmtQty(r.freeQty, lang)} of ${fmtQty(r.qty, lang)} tax-free`}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > 6 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? sk("Zobrazit méně") : "Show less") : (cz ? sk`Zobrazit všech ${rows.length}` : `Show all ${rows.length}`)}</button>}
      <p className="muted tiny" style={{ marginTop: 8 }}>
        {cz
          ? sk("Orientační výpočet podle českého zákona o daních z příjmů: akcie držené déle než 3 roky lze prodat bez daně bez ohledu na částku (limit 40 mil. Kč platil jen pro prodeje v roce 2025, od roku 2026 je zrušen); prodeje kratší než 3 roky jsou osvobozené, pokud jejich součet za rok nepřesáhne 100 000 Kč. Počítá se z dat nákupů ve výpisu brokera. Nejde o daňové poradenství – v případě pochybností se obraťte na daňového poradce.")
          : "Indicative calculation under Czech income tax rules. Not tax advice."}
      </p>
    </section>
  );
}
