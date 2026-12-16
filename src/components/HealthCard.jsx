import { mergeByTicker, portfolioHealth, RISK_LABELS } from "../lib/risk.js";
import { fmtNum, fmtPct } from "../lib/format.js";
import { sectorLabel } from "../lib/sectors.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    parts: "Z čeho se skóre skládá", metrics: "Klíčová čísla", tips: "Co by pomohlo", strengths: "Co je dobře",
    pRisk: "Riziko akcií", pSingle: "Největší pozice", pSector: "Rozložení do sektorů", pCount: "Počet akcií", pHigh: "Podíl rizikových akcií",
    mCount: "Počet akcií", mTop1: "Největší pozice", mTop3: "Top 3 pozice", mTop5: "Top 5 pozic", mSector: "Největší sektor", mSectors: "Počet sektorů",
    mProfit: "Akcie v zisku", mPl: "Celkový zisk/ztráta", mBrokers: "Počet brokerů", mCcy: "Měny", mYield: "Dividendový výnos",
    tSingle: (tk, p) => sk`${tk} tvoří ${p} portfolia – zvažte, jestli nepřikupovat spíš jiné tituly.`,
    tSector: (s, p) => sk`Sektor ${s} má ${p} – přidejte akcie z jiných odvětví (zdravotnictví, spotřeba, průmysl…).`,
    tCount: (n) => n < 10 ? sk`Máte jen ${n} akcií. Kolem 10–30 titulů nebo ETF snižuje dopad jedné špatné firmy.` : sk`Máte ${n} pozic – hlídejte, ať se v nich vyznáte.`,
    tRisk: "Hodně rizikových titulů. Stabilní firmy nebo široké ETF (např. na S&P 500) portfolio uklidní.",
    tCcy: (c, p) => sk`${p} je v ${c}. Kurz měny ovlivní výsledek – to je dobré vědět.`,
    sCount: "Dostatek titulů – dobrá diverzifikace.", sSingle: "Žádná akcie nemá přehnaně velkou váhu.", sSector: "Sektory jsou rozumně rozložené.", sRisk: "Převažují stabilnější akcie.", sDiv: (p) => sk`Portfolio vynáší dividendy (${p} ročně).`,
  },
  en: {
    parts: "What the score is made of", metrics: "Key numbers", tips: "What would help", strengths: "What is good",
    pRisk: "Stock risk", pSingle: "Largest position", pSector: "Sector spread", pCount: "Number of stocks", pHigh: "Share of risky stocks",
    mCount: "Stocks", mTop1: "Largest position", mTop3: "Top 3 positions", mTop5: "Top 5 positions", mSector: "Largest sector", mSectors: "Sectors",
    mProfit: "Stocks in profit", mPl: "Total profit/loss", mBrokers: "Brokers", mCcy: "Currencies", mYield: "Dividend yield",
    tSingle: (tk, p) => `${tk} is ${p} of the portfolio – consider adding to other names instead.`,
    tSector: (s, p) => `${s} makes up ${p} – add stocks from other industries (healthcare, consumer, industrials…).`,
    tCount: (n) => n < 10 ? `You hold only ${n} stocks. Around 10–30 names or ETFs reduce the impact of one bad company.` : `You hold ${n} positions – make sure you can keep track of them.`,
    tRisk: "Many risky names. Stable companies or broad ETFs (e.g. S&P 500) would calm the portfolio.",
    tCcy: (c, p) => `${p} is in ${c}. The exchange rate affects your result – good to know.`,
    sCount: "Enough names – good diversification.", sSingle: "No single stock is too heavy.", sSector: "Sectors are reasonably spread.", sRisk: "Mostly stable stocks.", sDiv: (p) => `The portfolio pays dividends (${p} a year).`,
  },
};
const MAX = { risk: 5, single: 2, sector: 1.5, count: 1.5, highRisk: 1.5 };

function scoreColor(s) {
  if (s >= 7.5) return "var(--up)";
  if (s >= 5) return "var(--warn)";
  return "var(--down)";
}

export default function HealthCard({ rows, sectors, stocks: stocksIn = rows, brokers = 1, divYield, lang, t }) {
  const h = portfolioHealth(rows, sectors);
  const stocks = mergeByTicker(stocksIn); // AMR at two brokers → one chip, one position
  if (!h) return null;
  const R = t.risk, T = sk(L[lang] || L.cz);
  const risky = [...stocks].filter((r) => r.risk >= 4).sort((a, b) => b.valueAcc - a.valueAcc);
  const total = stocks.reduce((s, r) => s + (Number.isFinite(r.valueAcc) ? r.valueAcc : 0), 0) || 1;
  const sorted = [...stocks].sort((a, b) => b.valueAcc - a.valueAcc);
  const share = (n) => (sorted.slice(0, n).reduce((s, r) => s + r.valueAcc, 0) / total) * 100;
  const withPl = stocks.filter((r) => Number.isFinite(r.plAcc));
  const inProfit = withPl.filter((r) => r.plAcc > 0).length;
  const invested = withPl.reduce((s, r) => s + (r.investedAcc || 0), 0);
  const pl = withPl.reduce((s, r) => s + r.plAcc, 0);
  const ccy = {};
  for (const r of stocks) ccy[r.currency || "?"] = (ccy[r.currency || "?"] || 0) + (r.valueAcc || 0);
  const ccyList = Object.entries(ccy).sort((a, b) => b[1] - a[1]).map(([c, v]) => [c, (v / total) * 100]);
  const f = Object.fromEntries(h.factors.map((x) => [x.id, x]));
  const part = (id) => Math.max(0, Math.round((10 - (f[id].penalty / MAX[id]) * 10) * 10) / 10);
  const parts = [
    ["risk", T.pRisk, `${fmtNum(h.weightedRisk, lang, 1)} / 5`],
    ["single", T.pSingle, `${f.single.ticker} ${fmtPct(f.single.value, lang, 0, false)}`],
    ["sector", T.pSector, `${sectorLabel(f.sector.sector, lang)} ${fmtPct(f.sector.value, lang, 0, false)}`],
    ["count", T.pCount, String(f.count.value)],
    ["highRisk", T.pHigh, fmtPct(f.highRisk.value, lang, 0, false)],
  ];
  const tips = [], good = [];
  if (f.single.penalty > 0.05) tips.push(T.tSingle(f.single.ticker, fmtPct(f.single.value, lang, 1, false))); else good.push(T.sSingle);
  if (f.sector.penalty > 0.05) tips.push(T.tSector(sectorLabel(f.sector.sector, lang), fmtPct(f.sector.value, lang, 1, false))); else good.push(T.sSector);
  if (f.count.penalty > 0.05) tips.push(T.tCount(f.count.value)); else good.push(T.sCount);
  if (f.risk.penalty > 1 || f.highRisk.penalty > 0.3) tips.push(T.tRisk); else good.push(T.sRisk);
  const foreign = ccyList.find(([c, p]) => c !== "CZK" && p > 50);
  if (foreign) tips.push(T.tCcy(foreign[0], fmtPct(foreign[1], lang, 0, false)));
  if (divYield > 0.5) good.push(T.sDiv(fmtPct(divYield, lang, 1, false)));

  const C = 2 * Math.PI * 52;
  return (
    <div className="health2">
      <h3 className="card-title">{R.title}</h3>
      <div className="h2-grid">
        <div className="h2-score">
          <svg viewBox="0 0 130 130" className="h2-ring" role="img" aria-label={`${R.title}: ${h.score} / 10`}>
            <circle cx="65" cy="65" r="52" className="h2-track" />
            <circle cx="65" cy="65" r="52" className="h2-val" style={{ stroke: scoreColor(h.score), strokeDasharray: `${(h.score / 10) * C} ${C}` }} transform="rotate(-90 65 65)" />
            <text x="65" y="70" textAnchor="middle" className="h2-num" style={{ fill: scoreColor(h.score) }}>{fmtNum(h.score, lang, 1)}</text>
            <text x="65" y="90" textAnchor="middle" className="h2-of">/ 10</text>
          </svg>
          <div className="h2-label" style={{ color: scoreColor(h.score) }}>{h.score >= 7.5 ? R.good : h.score >= 5 ? R.ok : R.bad}</div>
          <div className="muted small">{R.avgRisk}: <b>{fmtNum(h.weightedRisk, lang, 1)} / 5</b><br />({sk(RISK_LABELS[lang] || RISK_LABELS.cz)[Math.round(h.weightedRisk)]})</div>
        </div>
        <div className="h2-parts">
          <h4 className="mini-title">{T.parts}</h4>
          {parts.map(([id, label, val]) => {
            const s = part(id);
            return (
              <div key={id} className="h2-part">
                <div className="h2-ptop"><span>{label}</span><span className="muted small">{val}</span><b style={{ color: scoreColor(s) }}>{fmtNum(s, lang, 1)}</b></div>
                <div className="h2-pbar"><span style={{ width: `${s * 10}%`, background: scoreColor(s) }} /></div>
              </div>
            );
          })}
        </div>
      </div>

      <h4 className="mini-title">{T.metrics}</h4>
      <div className="h2-metrics">
        <div><span>{T.mCount}</span><b>{stocks.length}</b></div>
        <div><span>{T.mTop1}</span><b>{sorted[0]?.ticker} {fmtPct(share(1), lang, 1, false)}</b></div>
        <div><span>{T.mTop3}</span><b>{fmtPct(share(3), lang, 1, false)}</b></div>
        <div><span>{T.mTop5}</span><b>{fmtPct(share(5), lang, 1, false)}</b></div>
        <div><span>{T.mSector}</span><b>{fmtPct(sectors[0]?.pct, lang, 1, false)}</b></div>
        <div><span>{T.mSectors}</span><b>{sectors.length}</b></div>
        <div><span>{T.mProfit}</span><b>{inProfit} / {withPl.length}</b></div>
        <div><span>{T.mPl}</span><b className={pl >= 0 ? "up" : "down"}>{fmtPct(invested ? (pl / invested) * 100 : NaN, lang, 1)}</b></div>
        <div><span>{T.mBrokers}</span><b>{brokers}</b></div>
        <div><span>{T.mYield}</span><b>{fmtPct(divYield, lang, 2, false)}</b></div>
        <div className="wide"><span>{T.mCcy}</span><b>{ccyList.map(([c, p]) => `${c} ${fmtPct(p, lang, 0, false)}`).join(" · ")}</b></div>
      </div>

      <div className="h2-advice">
        {good.length > 0 && <div><h4 className="mini-title up">✓ {T.strengths}</h4><ul>{good.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {tips.length > 0 && <div><h4 className="mini-title warn">💡 {T.tips}</h4><ul>{tips.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      </div>

      {risky.length > 0 && (
        <>
          <h4 className="mini-title">{R.riskyList}</h4>
          <div className="chips">
            {risky.map((r) => <span key={r.ticker} className={`risk-chip r${r.risk}`}>{r.ticker} · {r.risk}/5</span>)}
          </div>
        </>
      )}
      <p className="muted tiny" style={{ marginTop: 10 }}>{R.disclaimer}</p>
    </div>
  );
}
