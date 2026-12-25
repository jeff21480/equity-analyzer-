import { useEffect, useState } from "react";
import Donut from "./Donut.jsx";
import { fmtDate, fmtMoney, fmtPct } from "../lib/format.js";
import { quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";
import { divCountry, COUNTRY_NAMES } from "../lib/divTax.js";
import DivGoal from "./DivGoal.jsx";

// estimated share kept after tax for a Czech investor: foreign withholding tax, and the Czech 15 % on top
// where the foreign one is lower (credit up to 15 %). Informational only – not tax advice.
const TAX_TOTAL = { DE: 0.26375, FR: 0.25, CH: 0.35, IT: 0.26, ES: 0.19, BE: 0.30, AT: 0.275, DK: 0.27, FI: 0.35, NO: 0.25, SE: 0.30, PT: 0.25, CA: 0.25, IE: 0.25, NL: 0.15, GB: 0.15, US: 0.15, CZ: 0.15 };
export const netShare = (country) => 1 - (TAX_TOTAL[country] ?? 0.15);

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

import { isoLocal, dividendRows } from "../lib/divRows.js";

// "📲 do kalendáře": the expected payments of the next 12 months as an .ics file (one all-day event each)
function downloadIcs(months, ccy, lang) {
  const cz = lang !== "en";
  const d8 = (d) => isoLocal(d).replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = months.flatMap((m) => m.items.map((x) => {
    const next = new Date(x.date.getFullYear(), x.date.getMonth(), x.date.getDate() + 1);
    const amt = fmtMoney(x.net, ccy, lang, 0);
    return ["BEGIN:VEVENT", `UID:div-${x.ticker}-${d8(x.date)}@equity-analyzer`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(x.date)}`, `DTEND;VALUE=DATE:${d8(next)}`,
      `SUMMARY:💰 ${cz ? sk("Dividenda") : "Dividend"} ${x.ticker} ≈ ${amt}`,
      `DESCRIPTION:${cz ? sk("Odhad z Equity Analyzer – přesný den a částku potvrdí výpis od brokera.") : "Estimate from Equity Analyzer – the broker statement confirms the exact day and amount."}`, "END:VEVENT"].join("\r\n");
  }));
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Equity Analyzer//Dividends//CS", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  a.download = "dividendy.ics"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export { dividendRows };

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

export default function Dividends({ stocks, fundamentals, baseCcy, lang, onOpen, received, receivedByMonth = {}, divGoal, setDivGoal }) {
  const T = sk(L[lang] || L.cz);
  const cz = lang !== "en";
  const [per, setPer] = useState("year");
  const [selM0, setSelM] = useState(null);
  const hist = useDivHistory(stocks.filter((r) => r.sector !== "crypto").map((r) => quoteSymbol(r)));
  const rows = dividendRows(stocks, fundamentals, hist);
  const anyReal = rows.some((r) => r.real && r.annual > 0);
  const payers = rows.filter((r) => r.annual > 0).sort((a, b) => b.annual - a.annual);
  const totalYear = payers.reduce((s, r) => s + r.annual, 0);
  const totalValue = rows.reduce((s, r) => s + (Number.isFinite(r.valueAcc) ? r.valueAcc : 0), 0);
  const isDemo = payers.some((r) => r.f.demo && !r.real);
  const netYear = payers.reduce((s, r) => s + r.annual * netShare(divCountry({ ticker: r.ticker, symbol: quoteSymbol(r), isin: r.isin })), 0);
  const payersValue = payers.reduce((s, r) => s + (Number.isFinite(r.valueAcc) ? r.valueAcc : 0), 0);
  const goalBox = setDivGoal ? <DivGoal goal={divGoal} setGoal={setDivGoal} netYear={netYear} grossYield={payersValue ? (totalYear / payersValue) * 100 : NaN} baseCcy={baseCcy} lang={lang} /> : null;
  const k = per === "year" ? 1 : 1 / 12;

  // payment calendar: spread each payer's payments from its next pay date by its frequency
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ d: new Date(start.getFullYear(), start.getMonth() + i, 1), v: 0, items: [] }));
  const upcoming = [];
  const soon = []; // payments this month and next month
  for (const r of payers) {
    const step = Math.round(12 / (r.freq || 4));
    const first = r.f.payDate ? new Date(r.f.payDate + "T00:00:00") : new Date(start.getFullYear(), start.getMonth() + 1, 15);
    const per1 = r.annual / (r.freq || 4);
    for (let j = 0; j < 12; j += step) {
      const d = new Date(first.getFullYear(), first.getMonth() + j, first.getDate());
      const idx = (d.getFullYear() - start.getFullYear()) * 12 + d.getMonth() - start.getMonth();
      if (idx >= 0 && idx < 12) {
        const c = divCountry({ ticker: r.ticker, symbol: quoteSymbol(r), isin: r.isin });
        months[idx].v += per1; months[idx].net = (months[idx].net || 0) + per1 * netShare(c);
        const same = months[idx].items.find((x) => x.ticker === r.ticker);
        if (same) { same.gross += per1; same.net += per1 * netShare(c); }
        else months[idx].items.push({ ticker: r.ticker, r, date: d, gross: per1, net: per1 * netShare(c) });
      }
      if (j === 0) upcoming.push({ ticker: r.ticker, r, date: d, amount: per1 });
      if (idx === 0 || idx === 1) {
        const c = divCountry({ ticker: r.ticker, symbol: quoteSymbol(r), isin: r.isin });
        // the same stock held at several brokers → one line
        const same = soon.find((x) => x.ticker === r.ticker && x.idx === idx && Math.abs(x.date - d) < 864e5 * 3);
        if (same) { same.gross += per1; same.net += per1 * netShare(c); }
        else soon.push({ ticker: r.ticker, r, date: d, idx, gross: per1, net: per1 * netShare(c), country: c });
      }
    }
  }
  soon.sort((a, b) => a.date - b.date);
  upcoming.sort((a, b) => a.date - b.date);
  const maxM = Math.max(1, ...months.map((m) => m.v));
  const selM = selM0 ?? Math.max(0, months.findIndex((m) => m.items.length));

  return (
    <div className="divs">
      <h3 className="card-title">{T.title}</h3>
      {!payers.length ? <><p className="muted">{T.none}</p>{goalBox}</> : (
        <>
          <div className="div-kpis">
            <div className="div-kpi main"><span>{T.year}</span><b>{fmtMoney(totalYear, baseCcy, lang, 0)}</b></div>
            <div className="div-kpi"><span>{cz ? sk("Ročně po zdanění") : "Per year after tax"}</span><b className="up">≈ {fmtMoney(netYear, baseCcy, lang, 0)}</b></div>
            <div className="div-kpi"><span>{T.month}</span><b>{fmtMoney(totalYear / 12, baseCcy, lang, 0)}</b></div>
            <div className="div-kpi"><span>{T.yield}</span><b>{fmtPct(totalValue ? (totalYear / totalValue) * 100 : NaN, lang, 2, false)}</b></div>
            {Number.isFinite(received) && received > 0 && <div className="div-kpi"><span>{lang === "en" ? "Received, last 12 months" : sk("Skutečně přijato za 12 měs.")}</span><b className="up">{fmtMoney(received, baseCcy, lang, 0)}</b></div>}
          </div>
          <div className="muted small">{T.payers(payers.length, rows.length)}</div>
          {goalBox}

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
              <div key={i} className={`div-month${selM === i ? " sel" : ""}`} role="button" tabIndex={0} onClick={() => setSelM(i)} onKeyDown={(e) => e.key === "Enter" && setSelM(i)} title={`${fmtMoney(m.v, baseCcy, lang, 0)}${m.items.length ? " · " + m.items.map((x) => x.ticker).join(", ") : ""}`}>
                <span className="dm-val">{m.v > 0 ? fmtMoney(m.v, "", lang, 0) : ""}</span>
                <span className="dm-bar"><span style={{ height: `${(m.v / maxM) * 100}%` }} /></span>
                <span className="dm-lbl">{T.months[m.d.getMonth()]}</span>
              </div>
            ))}
          </div>

          {(() => {
            const m = months[selM];
            const mName = m.d.toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { month: "long", year: "numeric" });
            const list = [...m.items].sort((a, b) => a.date - b.date);
            return (
              <div className="div-sel">
                <div className="dsm-head"><b>📅 {mName}</b>{m.v > 0 && <span>{cz ? sk("po zdanění") : "after tax"} <b className="up">≈ {fmtMoney(m.net || 0, baseCcy, lang, 0)}</b> <span className="muted">({cz ? sk("před zdaněním") : "before tax"} {fmtMoney(m.v, baseCcy, lang, 0)})</span></span>}</div>
                {!list.length ? <p className="muted small" style={{ margin: "4px 0 0" }}>{cz ? sk("V tomto měsíci nečekáme žádnou výplatu. Klepněte na jiný měsíc.") : "No payment expected this month. Tap another month."}</p> : (
                  <ul className="div-up">
                    {list.map((x) => (
                      <li key={x.ticker} onClick={() => onOpen?.({ ticker: x.r.ticker, symbol: quoteSymbol(x.r), name: x.r.name, currency: x.r.currency })}>
                        <b>{x.ticker}</b><span className="muted">{cz ? sk("kolem") : "around"} {fmtDate(isoLocal(x.date), lang)}</span><span className="up">+{fmtMoney(x.net, baseCcy, lang, 0)} <small className="muted">({fmtMoney(x.gross, baseCcy, lang, 0)})</small></span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="muted tiny" style={{ margin: "6px 0 0" }}>{cz ? sk("👆 Klepněte na sloupec měsíce a uvidíte jeho výplaty. Částka = po zdanění (v závorce před zdaněním).") : "👆 Tap a month to see its payments. Amount after tax (before tax in brackets)."}</p>
              </div>
            );
          })()}
          <button className="btn secondary small" style={{ margin: "10px 0 4px" }} onClick={() => downloadIcs(months, baseCcy, lang)}>📲 {cz ? sk("Přidat výplaty do kalendáře v telefonu") : "Add payments to my calendar"}</button>

          {Object.keys(receivedByMonth).length > 0 && (() => {
            const past = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; return { d, v: receivedByMonth[key] || 0 }; });
            const mx = Math.max(1, ...past.map((x) => x.v)), sum = past.reduce((a, x) => a + x.v, 0);
            return (
              <>
                <h4 className="mini-title">{cz ? sk("💰 Skutečně přijato za posledních 12 měsíců") : "💰 Actually received, last 12 months"} <span className="up" style={{ fontWeight: 700 }}>{fmtMoney(sum, baseCcy, lang, 0)}</span></h4>
                <div className="div-months past">
                  {past.map((m, i) => (
                    <div key={i} className="div-month" title={fmtMoney(m.v, baseCcy, lang, 0)}>
                      <span className="dm-val">{m.v > 0 ? fmtMoney(m.v, "", lang, 0) : ""}</span>
                      <span className="dm-bar"><span style={{ height: `${(m.v / mx) * 100}%` }} /></span>
                      <span className="dm-lbl">{T.months[m.d.getMonth()]}</span>
                    </div>
                  ))}
                </div>
                <p className="muted tiny">{cz ? sk("Podle nahraných výpisů od brokerů (hrubé dividendy).") : "From the uploaded broker statements (gross)."}</p>
              </>
            );
          })()}

          <p className="muted tiny">{cz ? sk("Po zdanění = odhad, kolik vám zůstane po srážkové dani v zahraničí a české dani 15 % (u akcií z USA s formulářem W-8BEN celkem 15 %, Německo asi 26 %, Švýcarsko 35 %). Přesný den výplaty určuje firma. Informativní výpočet, ne daňové poradenství.") : "After tax = estimate after foreign withholding and Czech 15 % tax. Informational only, not tax advice."}</p>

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
