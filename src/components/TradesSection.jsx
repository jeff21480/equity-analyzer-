import { useMemo, useState } from "react";
import { brokerColor } from "../lib/brokerUi.js";
import TradesByStock from "./TradesByStock.jsx";
import TradeJournal from "./TradeJournal.jsx";
import TradeEquity from "./TradeEquity.jsx";
import TradesFx from "./TradesFx.jsx";
import TradesLongShort from "./TradesLongShort.jsx";
import TradesByWeekday from "./TradesByWeekday.jsx";
import { byTicker, filterTrades, monthOf, monthlyBreakdown, tradeStats, yearOf } from "../lib/trades.js";
import { fmtDate, fmtMoney, fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const monthLabel = (ym, lang) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang === "en" ? "en-US" : sk("cs-CZ"), { month: "long", year: "numeric" });
};

/**
 * trades: [{ ticker, name, closeTime, qty, openPrice, closePrice, currency, pl, fees, broker? }]
 * pl / fees already in `ccy`.
 */
export default function TradesSection({ trades, positions = [], ccy, cashSummary, lang, t, showBroker = false }) {
  const T = t.trades;
  const cz = lang !== "en";
  const [kind, setKind] = useState("all");
  const years = useMemo(() => [...new Set(trades.map(yearOf).filter(Boolean))].sort().reverse(), [trades]);
  const months = useMemo(() => [...new Set(trades.map(monthOf).filter(Boolean))].sort().reverse(), [trades]);
  const [year, setYear] = useState(years[0] || "");
  const [month, setMonth] = useState(months[0] || "");

  const period = kind === "year" ? { kind, value: year || years[0] } : kind === "month" ? { kind, value: month || months[0] } : { kind: "all" };
  const list = filterTrades(trades, period);
  const s = tradeStats(list);
  const monthly = kind === "month" ? [] : monthlyBreakdown(list);
  const perStock = byTicker(list);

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
        {(Number.isFinite(s.holdWin) || Number.isFinite(s.holdLoss)) && <span title={cz ? sk("Jak dlouho v průměru držíte ziskové a ztrátové obchody. Když ztráty držíte déle než zisky, je to častá chyba – ztrátu necháváte běžet a zisk vybíráte brzy.") : "Average holding time of winners vs losers"}>{cz ? sk("Držba zisk / ztráta") : "Hold win / loss"}: <b className="up">{Number.isFinite(s.holdWin) ? T.days(Math.round(s.holdWin)) : "—"}</b> / <b className="down">{Number.isFinite(s.holdLoss) ? T.days(Math.round(s.holdLoss)) : "—"}</b></span>}
        {s.winStreak > 1 && <span>{cz ? sk("Nejvíc výher za sebou") : "Longest win streak"}: <b className="up">{s.winStreak}</b></span>}
        {s.lossStreak > 1 && <span>{cz ? sk("Nejvíc proher za sebou") : "Longest loss streak"}: <b className="down">{s.lossStreak}</b></span>}
        {s.maxDrawdown < 0 && <span title={cz ? sk("Největší pokles součtu uzavřených obchodů od jeho předchozího maxima") : "Deepest fall of the cumulative realised result from its peak"}>{cz ? sk("Max. pokles") : "Max drawdown"}: <b className="down">{fmtSignedMoney(s.maxDrawdown, ccy, lang, 0)}</b></span>}
      </div>

      <TradeEquity trades={trades} ccy={ccy} lang={lang} />
      <TradesFx trades={list} ccy={ccy} lang={lang} />
      <TradesLongShort trades={list} ccy={ccy} lang={lang} />
      <TradesByStock trades={list} ccy={ccy} lang={lang} />
      <TradesByWeekday trades={list} ccy={ccy} lang={lang} />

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

      <TradeJournal trades={list} positions={positions} ccy={ccy} lang={lang} showBroker={showBroker} />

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
