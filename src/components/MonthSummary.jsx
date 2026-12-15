// "📅 Souhrn za <měsíc>" on Home: last complete month – portfolio result, S&P 500, best and worst stocks.
// Can be closed (×); the next month's summary appears again.
import { useEffect, useMemo, useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { quoteSymbol } from "../data/provider.js";
import { toApi } from "../lib/symAlias.js";
import { monthSummary, prevMonth, MONTHS_CZ, MONTHS_EN } from "../lib/monthSummary.js";
import { fmtSignedMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const CLOSED = "ea_month_closed_v1";
const pct = (v, lang) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString(lang === "en" ? "en-US" : "cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function MonthSummary({ portfolio, quotes, baseCcy, pfHistory, lang, onOpen }) {
  const en = lang === "en";
  const month = prevMonth(localDay());
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(CLOSED); } catch { return null; } });
  const rows = useMemo(() => buildOverview(portfolio, quotes, baseCcy, {}).rows.filter((r) => r.qty > 0), [portfolio, quotes, baseCcy]);
  const syms = useMemo(() => [...new Set(rows.map((r) => quoteSymbol(r)))].slice(0, 60), [rows]);
  const [hist, setHist] = useState({});
  useEffect(() => {
    if (closed === month || !syms.length) return;
    let alive = true, tries = 0, timer = null;
    const days = Math.ceil((Date.now() - new Date(`${month}-01T00:00:00`).getTime()) / 864e5) + 12;
    const run = async () => {
      const list = ["SPY", ...syms];
      const got = {};
      for (let i = 0; i < list.length; i += 50) {
        const { api, rename } = toApi(list.slice(i, i + 50));
        try {
          const r = await fetch(`/api/history?ohlc=1&days=${days}&symbols=${encodeURIComponent(api.join(","))}`);
          if (r.ok && (r.headers.get("content-type") || "").includes("json")) Object.assign(got, rename((await r.json())?.ohlc || {}));
        } catch { /* offline */ }
      }
      if (!alive) return;
      setHist((h) => ({ ...h, ...got }));
      if (list.some((x) => !got[x]) && ++tries < 4) timer = setTimeout(run, 70_000); // free data plan: a few symbols per call
    };
    run();
    return () => { alive = false; clearTimeout(timer); };
  }, [syms.join(","), month, closed]);

  const s = useMemo(() => monthSummary({
    month, pfHistory,
    positions: rows.map((r) => ({ ticker: r.ticker, sym: quoteSymbol(r), value: r.valueAcc, name: r.name })),
    hist,
  }), [month, rows, hist, pfHistory]);

  if (closed === month || !rows.length || !s) return null;
  const name = en ? MONTHS_EN[Number(month.slice(5)) - 1] : sk(MONTHS_CZ[Number(month.slice(5)) - 1]);
  const mine = Number.isFinite(s.pct) ? s.pct : s.pctEst;
  const d = Number.isFinite(mine) && Number.isFinite(s.spx) ? mine - s.spx : NaN;
  const top = s.stocks.length > 8 ? [...s.stocks.slice(0, 4), null, ...s.stocks.slice(-4)] : s.stocks;
  const maxAbs = Math.max(...s.stocks.map((x) => Math.abs(x.ret)), 1);
  const close = () => { try { localStorage.setItem(CLOSED, month); } catch { /* private mode */ } setClosed(month); };
  const nameOf = (tk) => rows.find((r) => String(r.ticker).replace(/\.[A-Z]+$/, "") === tk);
  const open = (x) => { const r = nameOf(x.ticker); onOpen?.({ ticker: r?.ticker || x.ticker, symbol: x.sym, name: r?.name || x.ticker, currency: r?.currency }); };

  return (
    <section className="card month-sum">
      <div className="ms-head">
        <h3>📅 {en ? `Your ${name} ${month.slice(0, 4)}` : sk`Souhrn za ${name} ${month.slice(0, 4)}`}</h3>
        <button className="wl-x" onClick={close} aria-label={en ? "Close" : sk("Zavřít")} title={en ? "Hide until next month" : sk("Skrýt do příštího měsíce")}>×</button>
      </div>
      <div className="ms-tiles">
        <div className="ms-tile">
          <span>{en ? "Your portfolio" : sk("Vaše portfolio")}</span>
          {Number.isFinite(s.ch)
            ? <b className={s.ch >= 0 ? "up" : "down"}>{fmtSignedMoney(s.ch, "CZK", lang, 0)} <small>({pct(s.pct, lang)})</small></b>
            : Number.isFinite(mine) ? <b className={mine >= 0 ? "up" : "down"}>{pct(mine, lang)} <small className="muted">{en ? "est." : sk("odhad")}</small></b> : <b>—</b>}
        </div>
        <div className="ms-tile">
          <span>S&P 500</span>
          {Number.isFinite(s.spx) ? <b className={s.spx >= 0 ? "up" : "down"}>{pct(s.spx, lang)}</b> : <b className="muted">…</b>}
          {Number.isFinite(d) && <small className={d >= 0 ? "up" : "down"}>{d >= 0 ? (en ? "you beat the market 🏆" : sk("porazili jste trh 🏆")) : (en ? "the market did better" : sk("trh byl lepší"))}</small>}
        </div>
        {s.best && <button className="ms-tile ms-click" onClick={() => open(s.best)}><span>🥇 {en ? "Best" : sk("Nejlepší")}</span><b>{s.best.ticker} <small className={s.best.ret >= 0 ? "up" : "down"}>{pct(s.best.ret, lang)}</small></b></button>}
        {s.worst && <button className="ms-tile ms-click" onClick={() => open(s.worst)}><span>🥶 {en ? "Worst" : sk("Nejhorší")}</span><b>{s.worst.ticker} <small className={s.worst.ret >= 0 ? "up" : "down"}>{pct(s.worst.ret, lang)}</small></b></button>}
      </div>
      {top.length > 1 && (
        <ul className="ms-list">
          {top.map((x, i) => x ? (
            <li key={x.ticker} onClick={() => open(x)}>
              <b className="ms-tk">{x.ticker}</b>
              <span className="ms-bar"><span className={x.ret >= 0 ? "pos" : "neg"} style={{ width: `${Math.max(2, (Math.abs(x.ret) / maxAbs) * 100)}%` }} /></span>
              <b className={`ms-v ${x.ret >= 0 ? "up" : "down"}`}>{pct(x.ret, lang)}</b>
            </li>
          ) : <li key={`gap${i}`} className="ms-gap">⋯</li>)}
        </ul>
      )}
      <p className="muted tiny">{Number.isFinite(s.ch)
        ? (en ? "Portfolio = change of your profit over the month (deposits are not counted as gains). Stocks = price change during the month." : sk("Portfolio = změna vašeho zisku za měsíc (vklady se nepočítají jako zisk). Akcie = změna ceny během měsíce."))
        : (en ? "Estimate from the stocks you hold now, weighted by value." : sk("Odhad podle akcií, které teď držíte, vážený jejich hodnotou."))}
        {s.missing > 0 && (en ? ` ${s.missing} without price data.` : sk` U ${s.missing} akcií chybí cenová data.`)}</p>
    </section>
  );
}
