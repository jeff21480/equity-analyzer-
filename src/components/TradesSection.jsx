import { useMemo, useState } from "react";
import { brokerColor } from "../lib/brokerUi.js";
import { byTicker, filterTrades, monthOf, monthlyBreakdown, tradeStats, yearOf } from "../lib/trades.js";
import { fmtDate, fmtMoney, fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";

const monthLabel = (ym, lang) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang === "en" ? "en-US" : "cs-CZ", { month: "long", year: "numeric" });
};

/**
 * trades: [{ ticker, name, closeTime, qty, openPrice, closePrice, currency, pl, fees, broker? }]
 * pl / fees already in `ccy`.
 */
export default function TradesSection({ trades, ccy, cashSummary, lang, t, showBroker = false }) {
  const T = t.trades;
  const [kind, setKind] = useState("all");
  const years = useMemo(() => [...new Set(trades.map(yearOf).filter(Boolean))].sort().reverse(), [trades]);
  const months = useMemo(() => [...new Set(trades.map(monthOf).filter(Boolean))].sort().reverse(), [trades]);
  const [year, setYear] = useState(years[0] || "");
  const [month, setMonth] = useState(months[0] || "");
  const [filter, setFilter] = useState("all"); // all | win | loss
  const [showAll, setShowAll] = useState(false);

  const period = kind === "year" ? { kind, value: year || years[0] } : kind === "month" ? { kind, value: month || months[0] } : { kind: "all" };
  const list = filterTrades(trades, period);
  const s = tradeStats(list);
  const monthly = kind === "month" ? [] : monthlyBreakdown(list);
  const perStock = byTicker(list);
  const shown = list.filter((x) => (filter === "win" ? x.pl > 0 : filter === "loss" ? x.pl < 0 : true));
  const visible = showAll ? shown : shown.slice(0, 15);

  if (!trades.length) {
    return (
      <div className="panel trades">
        <h3 className="card-title">{T.title}</h3>
        <p className="muted small">{T.none}</p>
      </div>
    );
  }

  return (
    <div className="panel trades">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h3 className="card-title" style={{ margin: 0 }}>{T.title}</h3>
        <div className="period-pick">
          <div className="seg">
            {["all", "year", "month"].map((k) => (
              <button key={k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>{T.periods[k]}</button>
            ))}
          </div>
          {kind === "year" && (
            <select value={period.value} onChange={(e) => setYear(e.target.value)}>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          )}
          {kind === "month" && (
            <select value={period.value} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="trade-tiles">
        <div className="tile">
          <div className="tile-label">{T.count}</div>
          <div className="tile-value">{s.count}</div>
          {s.unknown > 0 && <div className="tile-sub">{T.unknown(s.unknown)}</div>}
        </div>
        <div className="tile">
          <div className="tile-label">{T.winRate}</div>
          <div className={`tile-value ${Number.isFinite(s.winRate) ? (s.winRate >= 50 ? "up" : "down") : ""}`}>{fmtPct(s.winRate, lang, 1, false)}</div>
          <div className="winbar" aria-hidden="true">
            <span className="w" style={{ width: `${s.known ? (s.wins / s.known) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="tile">
          <div className="tile-label">{T.wins}</div>
          <div className="tile-value up">{fmtSignedMoney(s.profit, ccy, lang, 0)}</div>
          <div className="tile-sub">{T.nTrades(s.wins)} · {T.avg} {fmtMoney(s.avgWin, ccy, lang, 0)}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{T.losses}</div>
          <div className="tile-value down">{fmtSignedMoney(s.loss, ccy, lang, 0)}</div>
          <div className="tile-sub">{T.nTrades(s.losses)} · {T.avg} {fmtMoney(Math.abs(s.avgLoss), ccy, lang, 0)}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{T.net}</div>
          <div className={`tile-value ${tone(s.net)}`}>{fmtSignedMoney(s.net, ccy, lang, 0)}</div>
          <div className="tile-sub">{T.afterFees}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{T.fees}</div>
          <div className="tile-value">{fmtMoney(s.fees, ccy, lang, 0)}</div>
          <div className="tile-sub">{T.feesSub}</div>
        </div>
      </div>

      <div className="trade-facts">
        {s.best && <span>{T.best}: <b>{s.best.ticker}</b> <span className="up">{fmtSignedMoney(s.best.pl, ccy, lang, 0)}</span></span>}
        {s.worst && <span>{T.worst}: <b>{s.worst.ticker}</b> <span className="down">{fmtSignedMoney(s.worst.pl, ccy, lang, 0)}</span></span>}
        {Number.isFinite(s.profitFactor) && <span title={T.pfTip}>{T.profitFactor}: <b>{fmtNum(s.profitFactor, lang, 2)}</b></span>}
        {Number.isFinite(s.payoff) && <span title={T.payoffTip}>{T.payoff}: <b>{fmtNum(s.payoff, lang, 2)}</b></span>}
        {Number.isFinite(s.avgHoldDays) && <span>{T.hold}: <b>{T.days(Math.round(s.avgHoldDays))}</b></span>}
      </div>

      {perStock.length > 1 && (
        <>
          <h4 className="mini-title">{T.byStock}</h4>
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{t.cols.name}</th><th className="num">{T.count}</th><th className="num">{T.winsShort}</th><th className="num">{T.lossesShort}</th>
                  <th className="num">{T.winRate}</th><th className="num">{T.net}</th><th className="num">{T.fees}</th>
                </tr>
              </thead>
              <tbody>
                {perStock.map((x) => (
                  <tr key={x.ticker}>
                    <td><div className="tk">{x.ticker}</div><div className="sub">{x.name}</div></td>
                    <td className="num">{x.count}</td>
                    <td className="num up">{x.wins}</td>
                    <td className="num down">{x.losses}</td>
                    <td className="num">{fmtPct(x.winRate, lang, 0, false)}</td>
                    <td className={`num strong ${tone(x.net)}`}>{x.known ? fmtSignedMoney(x.net, ccy, lang, 0) : "?"}</td>
                    <td className="num">{fmtMoney(x.fees, ccy, lang, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {monthly.length > 1 && (
        <>
          <h4 className="mini-title">{T.monthly}</h4>
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{T.month}</th><th className="num">{T.count}</th><th className="num">{T.winsShort}</th><th className="num">{T.lossesShort}</th>
                  <th className="num">{T.winRate}</th><th className="num">{T.net}</th><th className="num">{T.fees}</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map((m) => (
                  <tr key={m.month}>
                    <td>{monthLabel(m.month, lang)}</td>
                    <td className="num">{m.count}</td>
                    <td className="num up">{m.wins}</td>
                    <td className="num down">{m.losses}</td>
                    <td className="num">{fmtPct(m.winRate, lang, 0, false)}</td>
                    <td className={`num strong ${tone(m.net)}`}>{fmtSignedMoney(m.net, ccy, lang, 0)}</td>
                    <td className="num">{fmtMoney(m.fees, ccy, lang, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="section-head" style={{ margin: "14px 0 8px" }}>
        <h4 className="mini-title" style={{ margin: 0 }}>{T.list}</h4>
        <div className="seg">
          {["all", "win", "loss"].map((k) => (
            <button key={k} className={filter === k ? "active" : ""} onClick={() => setFilter(k)}>{T.filters[k]}</button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="positions">
          <thead>
            <tr>
              <th>{T.date}</th><th>{t.cols.name}</th>{showBroker && <th>{T.broker}</th>}<th className="num">{t.cols.qty}</th>
              <th className="num">{T.buy}</th><th className="num">{T.sell}</th><th className="num">{T.result}</th><th className="num">{T.fees}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((x, i) => (
              <tr key={i}>
                <td>{fmtDate(String(x.closeTime).slice(0, 10), lang)}</td>
                <td><div className="tk">{x.ticker}</div><div className="sub">{x.name}</div></td>
                {showBroker && <td><span className="bk-tag" style={{ "--bk": brokerColor(x.brokerId) }}>{x.brokerName}</span></td>}
                <td className="num">{fmtNum(x.qty, lang, 4)}</td>
                <td className="num">{Number.isFinite(x.openPrice) ? fmtMoney(x.openPrice, x.currency || "", lang) : "—"}</td>
                <td className="num">{fmtMoney(x.closePrice, x.currency || "", lang)}</td>
                <td className={`num strong ${tone(x.pl)}`}>{Number.isFinite(x.pl) ? fmtSignedMoney(x.pl, ccy, lang, 0) : <span className="muted" title={T.unknownTip}>?</span>}</td>
                <td className="num">{fmtMoney(x.fees, ccy, lang, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > 15 && (
        <button className="link-btn" style={{ marginTop: 8 }} onClick={() => setShowAll((v) => !v)}>
          {showAll ? T.less : T.more(shown.length)}
        </button>
      )}

      {cashSummary && kind === "all" && (
        <div className="cash-summary">
          <h4 className="mini-title">{T.cashTitle}</h4>
          <div className="cs-grid">
            <span>{T.cash.fees}</span><b>{fmtMoney(cashSummary.fees, ccy, lang, 0)}</b>
            <span>{T.cash.taxes}</span><b>{fmtMoney(cashSummary.taxes, ccy, lang, 0)}</b>
            <span>{T.cash.dividends}</span><b className="up">{fmtMoney(cashSummary.dividends, ccy, lang, 0)}</b>
            <span>{T.cash.interest}</span><b className="up">{fmtMoney(cashSummary.interest, ccy, lang, 0)}</b>
            <span>{T.cash.deposits}</span><b>{fmtMoney(cashSummary.deposits, ccy, lang, 0)}</b>
            <span>{T.cash.withdrawals}</span><b>{fmtMoney(cashSummary.withdrawals, ccy, lang, 0)}</b>
          </div>
        </div>
      )}
    </div>
  );
}
