import { useEffect, useState } from "react";
import Donut from "./Donut.jsx";
import { fmtDate, fmtMoney, fmtPct } from "../lib/format.js";
import { quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Dividendy z mých akcí", year: "Ročně", month: "Měsíčně (průměr)", yield: "Dividendový výnos portfolia",
    payers: (n, m) => sk`${n} z ${m} akcií vyplácí dividendu`, byStock: "Odkud dividendy jdou", byMonth: "Kdy přijdou (příštích 12 měsíců)",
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

export function dividendRows(stocks, fundamentals, hist = {}) {
  return stocks.map((r) => {
    const f = fundamentals[quoteSymbol(r)] || fundamentals[r.ticker] || {};
    const h = fromHistory(r, hist[quoteSymbol(r)]);
    if (h) return { ...r, f: { ...f, payDate: h.payDate, frequency: h.freq, demo: false }, yieldPct: Number.isFinite(r.valueAcc) && r.valueAcc > 0 ? (h.annual / r.valueAcc) * 100 : 0, annual: h.annual, freq: h.freq, real: true };
    const y = Number(f.dividendYield) || 0;
    const annual = y > 0 && Number.isFinite(r.valueAcc) ? (r.valueAcc * y) / 100 : 0;
    return { ...r, f, yieldPct: y, annual, freq: f.frequency || (y > 0 ? 4 : 0) };
  });
}

// from the dividends actually paid in the last 2 years: how often, how much, and when the next one comes
function fromHistory(r, h) {
  const list = h?.list || [];
  if (!list.length || !(r.qty > 0) || !(r.price > 0) || !Number.isFinite(r.valueAcc)) return null;
  const now = Date.now();
  const lastYear = list.filter(([d]) => now - new Date(d) < 380 * 864e5);
  if (!lastYear.length) return null; // stopped paying
  const n = lastYear.length;
  const freq = n >= 10 ? 12 : n >= 3 ? 4 : n === 2 ? 2 : 1;
  const amount = lastYear[lastYear.length - 1][1];
  // dividend in the quote's unit → position currency (pence, other listing), then → display currency
  let f = h.price > 0 ? r.price / h.price : 1;
  if (Math.abs(f - 1) < 0.2) f = 1; else if (Math.abs(f / 0.01 - 1) < 0.2) f = 0.01; else if (Math.abs(f / 100 - 1) < 0.2) f = 100;
  const k = r.valueAcc / (r.qty * r.price);
  const per1 = amount * f * r.qty * k;
  // next ex-date = last one + the usual gap; money usually arrives ~3 weeks later
  const stepMs = (365 / freq) * 864e5;
  let ex = new Date(list[list.length - 1][0]).getTime();
  while (ex + 21 * 864e5 < now) ex += stepMs;
  const pay = new Date(ex + 21 * 864e5);
  return { freq, annual: per1 * freq, payDate: isoLocal(pay) };
}

// past dividend payments per symbol (cached for a day)
export function useDivHistory(symbols) {
  const key = [...new Set(symbols)].sort().join(",");
  const [hist, setHist] = useState(() => { try { const c = JSON.parse(localStorage.getItem("ea_divhist_v1")); return c?.data || {}; } catch { return {}; } });
  useEffect(() => {
    if (!key) return;
    let c = null;
    try { c = JSON.parse(localStorage.getItem("ea_divhist_v1")); } catch { /* none */ }
    if (c && c.key === key && Date.now() - c.at < 24 * 3_600_000) { setHist(c.data); return; }
    let alive = true;
    const syms = key.split(",");
    Promise.all(Array.from({ length: Math.ceil(syms.length / 40) }, (_, i) => syms.slice(i * 40, i * 40 + 40)).map((part) =>
      fetch(`/api/history?divs=1&symbols=${encodeURIComponent(part.join(","))}`).then((r) => (r.ok && (r.headers.get("content-type") || "").includes("json") ? r.json() : { divs: {} })).catch(() => ({ divs: {} }))))
      .then((parts) => {
        if (!alive) return;
        const data = Object.assign({}, ...parts.map((p) => p.divs || {}));
        if (!Object.keys(data).length) return;
        setHist(data);
        try { localStorage.setItem("ea_divhist_v1", JSON.stringify({ key, at: Date.now(), data })); } catch { /* full */ }
      });
    return () => { alive = false; };
  }, [key]);
  return hist;
}

export default function Dividends({ stocks, fundamentals, baseCcy, lang, onOpen, received }) {
  const T = sk(L[lang] || L.cz);
  const [per, setPer] = useState("year");
  const hist = useDivHistory(stocks.filter((r) => r.sector !== "crypto").map((r) => quoteSymbol(r)));
  const rows = dividendRows(stocks, fundamentals, hist);
  const anyReal = rows.some((r) => r.real && r.annual > 0);
  const payers = rows.filter((r) => r.annual > 0).sort((a, b) => b.annual - a.annual);
  const totalYear = payers.reduce((s, r) => s + r.annual, 0);
  const totalValue = rows.reduce((s, r) => s + (Number.isFinite(r.valueAcc) ? r.valueAcc : 0), 0);
  const isDemo = payers.some((r) => r.f.demo && !r.real);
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
            {Number.isFinite(received) && received > 0 && <div className="div-kpi"><span>{lang === "en" ? "Received, last 12 months" : sk("Skutečně přijato za 12 měs.")}</span><b className="up">{fmtMoney(received, baseCcy, lang, 0)}</b></div>}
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
          <p className="muted tiny">{T.note}{anyReal ? (lang === "en" ? " Dates and amounts follow the company's payments in the last two years." : sk(" Termíny a částky vycházejí ze skutečných výplat firmy za poslední 2 roky (výplata zhruba 3 týdny po rozhodném dni).")) : ""}{isDemo ? " " + T.demo : ""}</p>
        </>
      )}
    </div>
  );
}

// Highlight in the portfolio header: a dividend that is just being paid / just earned.
// Free data only has the ex-dates (the day the right to the dividend is fixed), so the payment day
// is estimated (usually 2–4 weeks later) – the broker's statement is the confirmation.
export function divNews(stocks, hist, now = new Date()) {
  const day = (d) => Math.round((new Date(isoLocal(now) + "T00:00:00") - new Date(String(d).slice(0, 10) + "T00:00:00")) / 864e5);
  const out = [];
  for (const r of stocks) {
    const h = hist[quoteSymbol(r)];
    const list = h?.list || [];
    if (!list.length || !(r.qty > 0) || !(r.price > 0) || !Number.isFinite(r.valueAcc)) continue;
    const [exD, amount] = list[list.length - 1];
    let f = h.price > 0 ? r.price / h.price : 1;
    if (Math.abs(f - 1) < 0.2) f = 1; else if (Math.abs(f / 0.01 - 1) < 0.2) f = 0.01; else if (Math.abs(f / 100 - 1) < 0.2) f = 100;
    const value = amount * f * r.qty * (r.valueAcc / (r.qty * r.price));
    const since = day(exD);
    if (since >= 0 && since <= 3) out.push({ kind: "ex", ticker: r.ticker, date: exD, value, days: since });
    else if (since >= 14 && since <= 35) {
      // estimated pay day ≈ ex-date + 3 weeks (±): show it in the days around it
      const pay = new Date(new Date(String(exD).slice(0, 10)).getTime() + 21 * 864e5);
      const d = day(isoLocal(pay));
      if (d >= -1 && d <= 3) out.push({ kind: "pay", ticker: r.ticker, date: isoLocal(pay), value, days: d });
    }
  }
  return out.sort((a, b) => b.value - a.value);
}

export function DivToday({ stocks, baseCcy, lang }) {
  const cz = lang !== "en";
  const hist = useDivHistory(stocks.filter((r) => r.sector !== "crypto").map((r) => quoteSymbol(r)));
  const news = divNews(stocks, hist);
  if (!news.length) return null;
  const pay = news.filter((n) => n.kind === "pay"), ex = news.filter((n) => n.kind === "ex");
  const m = (v) => `≈ ${fmtMoney(v, baseCcy, lang, 0)}`;
  const when = (n) => (n.days === 0 ? (cz ? sk("dnes") : "today") : n.days === 1 ? (cz ? sk("včera") : "yesterday") : fmtDate(n.date, lang));
  return (
    <div className="div-today" role="status">
      <span className="div-today-ic" aria-hidden="true">💰</span>
      <div>
        {pay.length > 0 && <div><b>{cz ? sk("Dividenda na cestě:") : "Dividend on its way:"}</b> {pay.map((n) => <span key={n.ticker} className="div-today-it"><b>{n.ticker}</b> {m(n.value)}</span>)}
          <span className="muted small"> · {cz ? sk("kolem těchto dnů ji broker obvykle připisuje (odhad, přesný den potvrdí výpis)") : "usually credited around now (estimate)"}</span></div>}
        {ex.length > 0 && <div><b>{cz ? sk("Máte nárok na dividendu:") : "You've earned a dividend:"}</b> {ex.map((n) => <span key={n.ticker} className="div-today-it"><b>{n.ticker}</b> {m(n.value)} <span className="muted small">({cz ? sk("rozhodný den") : "ex-date"} {when(n)})</span></span>)}
          <span className="muted small"> · {cz ? sk("peníze přijdou obvykle za 2–4 týdny") : "money usually arrives in 2–4 weeks"}</span></div>}
      </div>
    </div>
  );
}
