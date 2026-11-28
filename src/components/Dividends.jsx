import { useState } from "react";
import Donut from "./Donut.jsx";
import { fmtDate, fmtMoney, fmtPct } from "../lib/format.js";
import { quoteSymbol } from "../data/provider.js";

const L = {
  cz: {
    title: "Dividendy z mých akcí", year: "Ročně", month: "Měsíčně (průměr)", yield: "Dividendový výnos portfolia",
    payers: (n, m) => `${n} z ${m} akcií vyplácí dividendu`, byStock: "Odkud dividendy jdou", byMonth: "Kdy přijdou (příštích 12 měsíců)",
    perYear: "za rok", perMonth: "za měsíc", upcoming: "Nejbližší výplaty", none: "Žádná z vašich akcií zatím nevyplácí dividendu.",
    other: "Ostatní", total: "Ročně celkem", demo: "Dividendy jsou zatím ukázkové – skutečné se zobrazí po připojení dat.",
    note: "Odhad podle aktuální dividendy a počtu kusů, před zdaněním.",
    months: ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"],
  },
  en: {
    title: "Dividends from my stocks", year: "Per year", month: "Per month (avg.)", yield: "Portfolio dividend yield",
    payers: (n, m) => `${n} of ${m} stocks pay a dividend`, byStock: "Where dividends come from", byMonth: "When they arrive (next 12 months)",
    perYear: "per year", perMonth: "per month", upcoming: "Next payments", none: "None of your stocks pays a dividend yet.",
    other: "Other", total: "Total per year", demo: "Dividends are demo values for now – real ones appear once data is connected.",
    note: "Estimate from the current dividend and share count, before tax.",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
};

// stocks: merged holdings with valueAcc in baseCcy
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function dividendRows(stocks, fundamentals) {
  return stocks.map((r) => {
    const f = fundamentals[quoteSymbol(r)] || fundamentals[r.ticker] || {};
    const y = Number(f.dividendYield) || 0;
    const annual = y > 0 && Number.isFinite(r.valueAcc) ? (r.valueAcc * y) / 100 : 0;
    return { ...r, f, yieldPct: y, annual, freq: f.frequency || (y > 0 ? 4 : 0) };
  });
}

export default function Dividends({ stocks, fundamentals, baseCcy, lang, onOpen }) {
  const T = L[lang] || L.cz;
  const [per, setPer] = useState("year");
  const rows = dividendRows(stocks, fundamentals);
  const payers = rows.filter((r) => r.annual > 0).sort((a, b) => b.annual - a.annual);
  const totalYear = payers.reduce((s, r) => s + r.annual, 0);
  const totalValue = rows.reduce((s, r) => s + (Number.isFinite(r.valueAcc) ? r.valueAcc : 0), 0);
  const isDemo = payers.some((r) => r.f.demo);
  const k = per === "year" ? 1 : 1 / 12;

  // payment calendar: spread each payer's payments from its next pay date by its frequency
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ d: new Date(start.getFullYear(), start.getMonth() + i, 1), v: 0, items: [] }));
  const upcoming = [];
  for (const r of payers) {
    const step = Math.round(12 / (r.freq || 4));
    const first = r.f.payDate ? new Date(r.f.payDate + "T00:00:00") : new Date(start.getFullYear(), start.getMonth() + 1, 15);
    const per1 = r.annual / (r.freq || 4);
    for (let j = 0; j < 12; j += step) {
      const d = new Date(first.getFullYear(), first.getMonth() + j, first.getDate());
      const idx = (d.getFullYear() - start.getFullYear()) * 12 + d.getMonth() - start.getMonth();
      if (idx >= 0 && idx < 12) { months[idx].v += per1; months[idx].items.push(r.ticker); }
      if (j === 0) upcoming.push({ ticker: r.ticker, r, date: d, amount: per1 });
    }
  }
  upcoming.sort((a, b) => a.date - b.date);
  const maxM = Math.max(1, ...months.map((m) => m.v));

  return (
    <div className="divs">
      <h3 className="card-title">{T.title}</h3>
      {!payers.length ? <p className="muted">{T.none}</p> : (
        <>
          <div className="div-kpis">
            <div className="div-kpi main"><span>{T.year}</span><b>{fmtMoney(totalYear, baseCcy, lang, 0)}</b></div>
            <div className="div-kpi"><span>{T.month}</span><b>{fmtMoney(totalYear / 12, baseCcy, lang, 0)}</b></div>
            <div className="div-kpi"><span>{T.yield}</span><b>{fmtPct(totalValue ? (totalYear / totalValue) * 100 : NaN, lang, 2, false)}</b></div>
          </div>
          <div className="muted small">{T.payers(payers.length, rows.length)}</div>

          <div className="div-head">
            <h4 className="mini-title">{T.byStock}</h4>
            <div className="seg small">
              <button className={per === "year" ? "active" : ""} onClick={() => setPer("year")}>{T.perYear}</button>
              <button className={per === "month" ? "active" : ""} onClick={() => setPer("month")}>{T.perMonth}</button>
            </div>
          </div>
          <Donut
            items={payers.map((r) => ({ key: r.ticker, label: `${r.ticker} · ${fmtPct(r.yieldPct, lang, 1, false)}`, value: r.annual * k, r }))}
            currency={baseCcy} lang={lang} totalLabel={per === "year" ? T.perYear : T.perMonth} otherLabel={T.other}
            onPick={(p) => p.r && onOpen?.({ ticker: p.r.ticker, symbol: quoteSymbol(p.r), name: p.r.name, currency: p.r.currency })}
          />

          <h4 className="mini-title">{T.byMonth}</h4>
          <div className="div-months">
            {months.map((m, i) => (
              <div key={i} className="div-month" title={`${fmtMoney(m.v, baseCcy, lang, 0)}${m.items.length ? " · " + m.items.join(", ") : ""}`}>
                <span className="dm-val">{m.v > 0 ? fmtMoney(m.v, "", lang, 0) : ""}</span>
                <span className="dm-bar"><span style={{ height: `${(m.v / maxM) * 100}%` }} /></span>
                <span className="dm-lbl">{T.months[m.d.getMonth()]}</span>
              </div>
            ))}
          </div>

          <h4 className="mini-title">{T.upcoming}</h4>
          <ul className="div-up">
            {upcoming.slice(0, 5).map((u) => (
              <li key={u.ticker}><b>{u.ticker}</b><span className="muted">{fmtDate(isoLocal(u.date), lang)}</span><span className="up">+{fmtMoney(u.amount, baseCcy, lang, 0)}</span></li>
            ))}
          </ul>
          <p className="muted tiny">{T.note}{isDemo ? " " + T.demo : ""}</p>
        </>
      )}
    </div>
  );
}
