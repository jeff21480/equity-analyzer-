import { useEffect, useState } from "react";
import { fmtDate, fmtNum, fmtPct, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Kvartální výsledky" in the stock detail: a short written report in Czech generated from
// the company's official filings (SEC) and analysts' EPS estimates (Finnhub), plus links to the originals.
const big = (v, cz) => {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e9) return `${s}${fmtNum(a / 1e9, cz ? sk("cz") : "en", 2)} ${cz ? sk("mld.") : "B"} $`;
  if (a >= 1e6) return `${s}${fmtNum(a / 1e6, cz ? sk("cz") : "en", 1)} ${cz ? sk("mil.") : "M"} $`;
  return `${s}${fmtNum(a, cz ? sk("cz") : "en", 0)} $`;
};
const qLabel = (q) => `${q.slice(4)} ${q.slice(0, 4)}`; // "2026Q3" → "Q3 2026"
const growth = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? ((a - b) / Math.abs(b)) * 100 : NaN);

export default function EarningsReport({ symbol, lang }) {
  const cz = lang !== "en";
  const [d, setD] = useState(null);
  useEffect(() => {
    let alive = true;
    setD(null);
    fetch(`/api/stats?report=1&symbol=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : { error: "failed" }))
      .then((x) => alive && setD(x))
      .catch(() => alive && setD({ error: "failed" }));
    return () => { alive = false; };
  }, [symbol]);

  const head = <h3 className="card-title">📑 {cz ? sk("Kvartální výsledky") : "Quarterly results"}</h3>;
  if (!d) return <section className="card er">{head}<p className="muted small">{cz ? sk("Načítám výsledky z hlášení firmy…") : "Loading…"}</p></section>;
  if (d.error) {
    const msg = d.error === "not_us"
      ? (cz ? sk("Report z kvartálních výsledků zatím umíme jen u amerických firem (z hlášení pro SEC).") : "Available for US companies only.")
      : d.error === "not_found" ? (cz ? sk("U této firmy jsme hlášení u SEC nenašli (např. ETF nebo zahraniční firma).") : "No SEC filings found.")
      : (cz ? sk("Výsledky se teď nepodařilo načíst. Zkuste to za chvíli.") : "Could not load results.");
    return <section className="card er">{head}<p className="muted small">{msg}</p></section>;
  }

  const qs = d.quarters || [];
  const last = qs[qs.length - 1];
  const yearAgo = last ? qs.find((x) => x.q === `${Number(last.q.slice(0, 4)) - 1}${last.q.slice(4)}`) : null;
  const prev = qs[qs.length - 2];
  const s0 = (d.surprises || [])[0];
  const revY = growth(last?.revenue, yearAgo?.revenue), niY = growth(last?.netIncome, yearAgo?.netIncome);
  const revQ = growth(last?.revenue, prev?.revenue);

  // written summary
  const lines = [];
  if (last) {
    lines.push(cz
      ? sk`Za ${qLabel(last.q)} (do ${fmtDate(last.end, lang)}) měla ${d.name} tržby ${big(last.revenue, cz)}${Number.isFinite(revY) ? sk` – to je ${revY >= 0 ? sk("o") : sk("o")} ${fmtPct(Math.abs(revY), lang, 1, false)} ${revY >= 0 ? sk("víc") : sk("méně")} než před rokem` : ""}${Number.isFinite(revQ) ? sk` a ${revQ >= 0 ? sk("o") : sk("o")} ${fmtPct(Math.abs(revQ), lang, 1, false)} ${revQ >= 0 ? sk("víc") : sk("méně")} než v předchozím čtvrtletí` : ""}.`
      : `In ${qLabel(last.q)} ${d.name} had revenue of ${big(last.revenue, cz)}${Number.isFinite(revY) ? ` (${fmtPct(revY, lang, 1)} y/y)` : ""}.`);
    if (Number.isFinite(last.netIncome)) lines.push(cz
      ? `${last.netIncome >= 0 ? sk("Čistý zisk") : sk("Čistá ztráta")} ${big(Math.abs(last.netIncome), cz)}${Number.isFinite(niY) ? sk` (${niY >= 0 ? "+" : "−"}${fmtPct(Math.abs(niY), lang, 1, false)} meziročně)` : ""}${Number.isFinite(last.revenue) && last.revenue ? sk`, čistá marže ${fmtPct((last.netIncome / last.revenue) * 100, lang, 1, false)}` : ""}.`
      : `Net income ${big(last.netIncome, cz)}${Number.isFinite(niY) ? ` (${fmtPct(niY, lang, 1)} y/y)` : ""}.`);
  }
  if (s0 && Number.isFinite(s0.actual) && Number.isFinite(s0.estimate)) {
    const beat = s0.actual >= s0.estimate;
    lines.push(cz
      ? sk`Zisk na akcii ${fmtNum(s0.actual, lang, 2)} $ – analytici čekali ${fmtNum(s0.estimate, lang, 2)} $, firma očekávání ${beat ? sk("překonala") : sk("nesplnila")}${Number.isFinite(s0.surprisePct) ? sk` o ${fmtPct(Math.abs(s0.surprisePct), lang, 1, false)}` : ""}.`
      : `EPS ${s0.actual} vs ${s0.estimate} expected – ${beat ? "beat" : "miss"}${Number.isFinite(s0.surprisePct) ? ` by ${fmtPct(Math.abs(s0.surprisePct), lang, 1, false)}` : ""}.`);
  }
  const beats = (d.surprises || []).filter((x) => Number.isFinite(x.actual) && Number.isFinite(x.estimate));
  if (beats.length >= 3) {
    const n = beats.filter((x) => x.actual >= x.estimate).length;
    lines.push(cz ? sk`Za poslední ${beats.length} čtvrtletí překonala odhady analytiků ${n}×.` : `Beat estimates ${n} of the last ${beats.length} quarters.`);
  }
  const shown = qs.slice(-5).reverse();

  return (
    <section className="card er">
      {head}
      {last && (
        <div className="er-fresh">
          {d.links?.release && (Date.now() - new Date(d.links.release.date)) / 864e5 <= 14 && <span className="er-new">🆕 {cz ? sk("Nové výsledky") : "New results"}</span>}
          <span className="muted small">{cz ? sk`Poslední čtvrtletí: ${qLabel(last.q)}` : `Latest quarter: ${qLabel(last.q)}`}{d.links?.release ? ` · ${cz ? sk("zveřejněno") : "published"} ${fmtDate(d.links.release.date, lang)}` : ""} · {cz ? sk("aktualizuje se samo po každých výsledcích") : "updates automatically"}</span>
        </div>
      )}
      {lines.length ? <div className="er-text">{lines.map((l, i) => <p key={i}>{l}</p>)}</div> : <p className="muted small">{cz ? sk("Firma zatím nezveřejnila čísla ve strojově čitelné podobě.") : "No numbers available."}</p>}
      {shown.length > 0 && (
        <div className="table-wrap">
          <table className="positions er-table">
            <thead><tr><th>{cz ? sk("Čtvrtletí") : "Quarter"}</th><th className="num">{cz ? sk("Tržby") : "Revenue"}</th><th className="num">{cz ? sk("Meziročně") : "Y/Y"}</th><th className="num">{cz ? sk("Čistý zisk") : "Net income"}</th><th className="num">EPS</th></tr></thead>
            <tbody>
              {shown.map((x) => {
                const ya = qs.find((y) => y.q === `${Number(x.q.slice(0, 4)) - 1}${x.q.slice(4)}`);
                const g = growth(x.revenue, ya?.revenue);
                return (
                  <tr key={x.q}>
                    <td>{qLabel(x.q)}</td>
                    <td className="num">{big(x.revenue, cz)}</td>
                    <td className={`num ${tone(g)}`}>{Number.isFinite(g) ? fmtPct(g, lang, 1) : "—"}</td>
                    <td className={`num ${tone(x.netIncome)}`}>{big(x.netIncome, cz)}</td>
                    <td className="num">{Number.isFinite(x.eps) ? `${fmtNum(x.eps, lang, 2)} $` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="er-links">
        {d.links?.release && <a className="btn secondary small" href={d.links.release.url} target="_blank" rel="noopener noreferrer">📰 {cz ? sk("Tisková zpráva k výsledkům") : "Earnings release"} ({fmtDate(d.links.release.date, lang)}) ↗</a>}
        {d.links?.q10 && <a className="btn secondary small" href={d.links.q10.url} target="_blank" rel="noopener noreferrer">📄 {cz ? sk("Kvartální zpráva 10-Q") : "10-Q"} ↗</a>}
        {d.links?.k10 && <a className="btn secondary small" href={d.links.k10.url} target="_blank" rel="noopener noreferrer">📘 {cz ? sk("Výroční zpráva 10-K") : "10-K"} ↗</a>}
      </div>
      <p className="muted tiny" style={{ marginTop: 8 }}>{cz ? sk("Čísla z oficiálních hlášení firmy pro americkou SEC a odhady analytiků (Finnhub). Originální dokumenty jsou v angličtině. Nejde o investiční doporučení.") : "From SEC filings and Finnhub estimates. Not investment advice."}</p>
    </section>
  );
}

// "Moje portfolio": choose one of my stocks and read its latest quarterly results
export function MyResults({ stocks = [], lang }) {
  const cz = lang !== "en";
  const us = stocks.filter((s) => { const sym = String(s.brokerSymbol || s.ticker).toUpperCase(); return (!sym.includes(".") || /\.US$/.test(sym) || /^[A-Z]+\.[A-Z]$/.test(sym)) && s.sector !== "etf" && s.sector !== "crypto"; });
  const [pick, setPick] = useState(null);
  if (!us.length) return null;
  const cur = pick && us.find((s) => s.ticker === pick) ? pick : null;
  return (
    <section className="card an-results">
      <h3 className="card-title">📑 {cz ? sk("Kvartální výsledky mých akcií") : "Quarterly results of my stocks"}</h3>
      <p className="muted small" style={{ marginTop: 0 }}>{cz ? sk("Vyberte akcii – ukáže se krátký report z posledních výsledků firmy a odkazy na originální zprávy.") : "Pick a stock to read a short report."}</p>
      <div className="er-chips">
        {us.map((s) => <button key={s.ticker} className={cur === s.ticker ? "on" : ""} onClick={() => setPick(cur === s.ticker ? null : s.ticker)}>{s.ticker}</button>)}
      </div>
      {cur && <div className="er-inline"><EarningsReport symbol={cur} lang={lang} /></div>}
      {us.length < stocks.length && <p className="muted tiny" style={{ marginTop: 8 }}>{cz ? sk("Evropské akcie, ETF a krypto zatím report nemají (čísla bereme z hlášení pro americkou SEC).") : "European stocks, ETFs and crypto are not covered yet."}</p>}
    </section>
  );
}
