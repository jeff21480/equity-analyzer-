// "⚖️ Srovnání akcií": two stocks side by side – price over a year (in %), company health and the main
// numbers; the better value of each row is marked. Informational only, not investment advice.
import { useEffect, useMemo, useState } from "react";
import { getQuotes, getStats, getHistory } from "../data/provider.js";
import { stockHealth } from "../lib/stockHealth.js";
import { sectorOf, sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtNum, fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const PAIRS = [["NVDA", "AMD"], ["AAPL", "MSFT"], ["KO", "PEP"], ["V", "MA"], ["GOOGL", "META"], ["TSLA", "BYDDY"]];
const COL = ["#3ddc84", "#4ea1ff"];
const clean = (s) => String(s || "").trim().toUpperCase().replace(/\.US$/, "");
const big = (v, lang) => (!Number.isFinite(v) ? "—" : v >= 1e12 ? `${fmtNum(v / 1e12, lang, 2)} ${lang === "en" ? "T" : sk("bil.")}` : v >= 1e9 ? `${fmtNum(v / 1e9, lang, 1)} ${lang === "en" ? "B" : sk("mld.")}` : `${fmtNum(v / 1e6, lang, 0)} ${lang === "en" ? "M" : sk("mil.")}`);
const pctOf = (v, lang) => (Number.isFinite(v) ? fmtPct(v, lang, 1) : "—");
const pctU = (v, lang) => (Number.isFinite(v) ? fmtPct(v, lang, 1, false) : "—");

// [label, get, format, higher is better? (null = no winner), hint]
const ROWS = (cz) => [
  [cz ? "Zdraví firmy (0–10)" : "Company health (0–10)", (d) => d.health, (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 1) : "—"), true, cz ? "souhrn ziskovosti, růstu, dluhu a ocenění" : "profitability, growth, debt and valuation"],
  [cz ? "Cena za 1 rok" : "Price over 1 year", (d) => d.y1, pctOf, true],
  [cz ? "Tržní hodnota" : "Market cap", (d) => d.s?.marketCap, big, null, cz ? "jak velká firma je" : "company size"],
  [cz ? "Růst tržeb (rok)" : "Revenue growth", (d) => d.s?.revGrowth, pctOf, true],
  [cz ? "Růst zisku na akcii" : "EPS growth", (d) => d.s?.epsGrowth, pctOf, true],
  [cz ? "Čistá marže" : "Net margin", (d) => d.s?.netMargin, pctU, true, cz ? "kolik z tržeb zůstane jako zisk" : "profit per revenue"],
  [cz ? "Hrubá marže" : "Gross margin", (d) => d.s?.grossMargin, pctU, true],
  ["ROE", (d) => d.s?.roe, pctU, true, cz ? "zisk z vlastního kapitálu" : "return on equity"],
  ["P/E", (d) => (d.s?.pe > 0 ? d.s.pe : NaN), (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 1) : "—"), false, cz ? "kolikrát roční zisk stojí akcie – nižší = levnější" : "lower = cheaper"],
  ["Forward P/E", (d) => (d.s?.fpe > 0 ? d.s.fpe : NaN), (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 1) : "—"), false],
  ["PEG", (d) => (d.s?.peg > 0 ? d.s.peg : NaN), (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 2) : "—"), false, cz ? "P/E vůči růstu – pod 1 je levné" : "P/E vs growth"],
  ["P/S", (d) => (d.s?.ps > 0 ? d.s.ps : NaN), (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 1) : "—"), false],
  [cz ? "Dluh / vlastní kapitál" : "Debt / equity", (d) => d.s?.debtToEquity, (v, l) => (Number.isFinite(v) ? fmtNum(v, l, 0) + " %" : "—"), false],
  [cz ? "Dividendový výnos" : "Dividend yield", (d) => d.s?.dividendYield, (v, l) => (Number.isFinite(v) ? fmtPct(v, l, 2, false) : "—"), true],
];

function useStock(sym, sectorOverrides) {
  const [d, setD] = useState(null);
  useEffect(() => {
    if (!sym) { setD(null); return; }
    let alive = true;
    setD({ sym, loading: true });
    (async () => {
      const { quotes } = await getQuotes([sym]).catch(() => ({ quotes: {} }));
      const q = quotes[sym];
      const [s, h] = await Promise.all([getStats(sym, q?.price).catch(() => null), getHistory([sym], { [sym]: q?.price }, 252).catch(() => ({}))]);
      if (!alive) return;
      const closes = (h[sym] || []).filter((x) => Number.isFinite(x) && x > 0);
      const sector0 = sectorOf(sym, sectorOverrides || {}, "", q?.name || s?.name || "");
      const sector = sector0 === "unknown" && s?.via ? sectorOf(s.via, sectorOverrides || {}) : sector0;
      const hl = stockHealth(s, sector);
      setD({ sym, q, s, closes, sector, health: hl?.total, y1: closes.length > 20 ? (closes[closes.length - 1] / closes[0] - 1) * 100 : NaN, demo: !!(s?.demo || q?.demo) });
    })();
    return () => { alive = false; };
  }, [sym]); // eslint-disable-line react-hooks/exhaustive-deps
  return d;
}

export default function CompareStocks({ lang, sectorOverrides, suggestions = [], onOpen }) {
  const cz = lang !== "en";
  const [inp, setInp] = useState(["NVDA", "AMD"]);
  const [sel, setSel] = useState(["NVDA", "AMD"]);
  const A = useStock(sel[0], sectorOverrides), B = useStock(sel[1], sectorOverrides);
  const go = (a = inp[0], b = inp[1]) => { const x = [clean(a), clean(b)]; setInp(x); setSel(x); };
  const both = A && B && !A.loading && !B.loading;
  const rows = useMemo(() => ROWS(cz), [cz]);
  let wins = [0, 0];
  const table = both ? rows.map(([label, get, fmt, hib, hint]) => {
    const a = get(A), b = get(B);
    let w = -1;
    if (hib != null && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1e-9) w = (hib ? a > b : a < b) ? 0 : 1;
    if (w >= 0) wins[w]++;
    return { label, a: fmt(a, lang), b: fmt(b, lang), w, hint };
  }) : [];
  // chart: both closes in % from the start, aligned from the end
  const n = both ? Math.min(A.closes.length, B.closes.length) : 0;
  const ser = both && n > 5 ? [A, B].map((x) => { const c = x.closes.slice(-n); return c.map((v) => (v / c[0] - 1) * 100); }) : null;
  const W = 640, H = 200;
  const all = ser ? ser.flat() : [0], mn = Math.min(0, ...all), mx = Math.max(0, ...all), span = mx - mn || 1;
  const path = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${((i / (arr.length - 1)) * W).toFixed(1)},${(6 + (1 - (v - mn) / span) * (H - 12)).toFixed(1)}`).join("");
  const name = (d) => d?.q?.name || d?.s?.name || d?.sym || "";
  const total = wins[0] + wins[1];
  return (
    <section className="card cmp">
      <div className="section-head">
        <div>
          <h2>⚖️ {cz ? sk("Srovnání akcií") : "Compare stocks"}</h2>
          <div className="muted small">{cz ? sk("Dvě akcie vedle sebe: vývoj ceny, zdraví firmy a hlavní čísla. Lepší hodnota v řádku je označená.") : "Two stocks side by side: price, company health and the key numbers. The better value of each row is marked."}</div>
        </div>
      </div>
      <form className="cmp-form" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <input list="cmp-sug" value={inp[0]} onChange={(e) => setInp([e.target.value, inp[1]])} placeholder="NVDA" aria-label={cz ? sk("První akcie") : "First stock"} style={{ borderColor: COL[0] }} />
        <button type="button" className="cmp-swap" title={cz ? sk("Prohodit") : "Swap"} onClick={() => go(inp[1], inp[0])}>⇄</button>
        <input list="cmp-sug" value={inp[1]} onChange={(e) => setInp([inp[0], e.target.value])} placeholder="AMD" aria-label={cz ? sk("Druhá akcie") : "Second stock"} style={{ borderColor: COL[1] }} />
        <button className="btn" type="submit">{cz ? sk("Porovnat") : "Compare"}</button>
        <datalist id="cmp-sug">{[...new Set(suggestions.map(clean))].filter(Boolean).slice(0, 80).map((s) => <option key={s} value={s} />)}</datalist>
      </form>
      <div className="cmp-pairs"><span className="muted small">{cz ? sk("Zkuste:") : "Try:"}</span>{PAIRS.map(([a, b]) => <button key={a + b} type="button" onClick={() => go(a, b)}>{a} vs {b}</button>)}</div>
      {!both ? <p className="muted">{cz ? sk("Načítám data…") : "Loading…"}</p> : (
        <>
          <div className="cmp-heads">
            {[A, B].map((d, i) => (
              <button key={i} className="cmp-head" style={{ "--c": COL[i] }} onClick={() => onOpen?.({ ticker: d.sym, symbol: d.sym, name: name(d) })}>
                <b>{d.sym}</b><span className="muted small">{[name(d) !== d.sym ? name(d) : "", d.sector && d.sector !== "unknown" ? sectorLabel(d.sector, lang) : ""].filter(Boolean).join(" · ")}</span>
                <span className="cmp-price">{Number.isFinite(d.q?.price) ? fmtMoney(d.q.price, d.q.currency || "USD", lang, 2) : "—"}{Number.isFinite(d.q?.changePct) && <small className={d.q.changePct >= 0 ? "up" : "down"}> {fmtPct(d.q.changePct, lang, 2)}</small>}</span>
                <span className="cmp-open small">{cz ? sk("Otevřít detail →") : "Open detail →"}</span>
              </button>
            ))}
          </div>
          {total > 0 && (
            <p className="cmp-verdict">
              {wins[0] === wins[1] ? (cz ? sk`Vyrovnané: obě akcie vedou v ${wins[0]} ukazatelích.` : `Even: ${wins[0]} each.`)
                : (() => { const w = wins[0] > wins[1] ? 0 : 1; const d = w ? B : A; return cz ? sk`${d.sym} vede v ${Math.max(...wins)} z ${total} ukazatelů.` : `${d.sym} leads in ${Math.max(...wins)} of ${total} metrics.`; })()}
              <span className="muted small"> {cz ? sk("Neznamená to, že je lepší koupit – každý ukazatel má jinou váhu.") : "That does not mean it is the better buy."}</span>
            </p>
          )}
          {ser && (
            <div className="cmp-chart">
              <div className="muted small">{cz ? sk("Vývoj ceny za poslední rok (v %)") : "Price over the last year (%)"}</div>
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="ph-chart">
                <line x1="0" x2={W} y1={6 + (1 - (0 - mn) / span) * (H - 12)} y2={6 + (1 - (0 - mn) / span) * (H - 12)} className="pc-base" />
                {ser.map((s, i) => <path key={i} d={path(s)} fill="none" stroke={COL[i]} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />)}
              </svg>
              <div className="ph-legend muted small">{[A, B].map((d, i) => <span key={i}><i style={{ background: COL[i] }} />{d.sym} <b className={ser[i][ser[i].length - 1] >= 0 ? "up" : "down"}>{fmtPct(ser[i][ser[i].length - 1], lang, 1)}</b></span>)}</div>
            </div>
          )}
          <div className="cmp-table">
            <div className="cmp-tr cmp-th"><span /><span style={{ color: COL[0] }}>{A.sym}</span><span style={{ color: COL[1] }}>{B.sym}</span></div>
            {table.map((r) => (
              <div key={r.label} className="cmp-tr">
                <span>{cz ? sk(r.label) : r.label}{r.hint && <small className="muted">{cz ? sk(r.hint) : r.hint}</small>}</span>
                <span className={r.w === 0 ? "win" : ""}>{r.a}{r.w === 0 && " ✓"}</span>
                <span className={r.w === 1 ? "win" : ""}>{r.b}{r.w === 1 && " ✓"}</span>
              </div>
            ))}
          </div>
          {(A.demo || B.demo) && <p className="muted tiny">{cz ? sk("Některá čísla jsou zatím jen orientační – živá data pro tuto akcii nejsou k dispozici.") : "Some numbers are indicative only – live data is not available for this stock."}</p>}
          <p className="muted tiny">{cz ? sk("Čísla jsou za posledních 12 měsíců. Slouží pro informaci, nejde o investiční doporučení.") : "Trailing 12-month numbers. Informational only, not investment advice."}</p>
        </>
      )}
    </section>
  );
}
