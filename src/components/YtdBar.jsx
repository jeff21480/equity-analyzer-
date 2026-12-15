// Strip above the portfolio summary: says which tiles are "this year" and compares this year's return with the S&P 500.
import { useEffect, useMemo, useState } from "react";
import { ytdVsSpx, loadYearHistory } from "../lib/benchmark.js";
import { quoteSymbol } from "../data/provider.js";
import { sk } from "../lib/tr.js";
import { fmtSignedMoney } from "../lib/format.js";

const pct = (v, lang) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString(lang === "en" ? "en-US" : "cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

export default function YtdBar({ portfolio, quotes, baseCcy, lang, year, hasTrades }) {
  const cz = lang !== "en";
  const [hist, setHist] = useState({});
  const syms = useMemo(() => [...new Set(Object.values(portfolio?.brokers || {}).flatMap((a) => (a?.positions || []).map((p) => quoteSymbol(p))))], [portfolio]);
  useEffect(() => {
    let alive = true, tries = 0, timer = null;
    const run = async () => {
      const got = await loadYearHistory(syms);
      if (!alive) return;
      setHist((h) => ({ ...h, ...got }));
      const missing = ["SPY", ...syms].filter((x) => !got[x]);
      if (missing.length && ++tries < 6) timer = setTimeout(run, 70_000);
    };
    if (syms.length) run();
    return () => { alive = false; clearTimeout(timer); };
  }, [syms.join(",")]);
  const perf = useMemo(() => ytdVsSpx(portfolio, quotes, baseCcy, hist), [portfolio, quotes, baseCcy, hist]);
  const d = perf ? perf.mine - perf.spx : NaN;
  return (
    <div className="ytd-bar">
      <span className="ytd-year">📅 <b>{cz ? sk`Rok ${year}` : `Year ${year}`}</b> · {hasTrades
        ? (cz ? sk("uzavřené obchody a celkový výsledek jsou za letošek, otevřené pozice od nákupu") : "closed trades and overall result are this year, open positions since purchase")
        : (cz ? sk("otevřené pozice od nákupu") : "open positions since purchase")}</span>
      {perf && Number.isFinite(perf.gain) && (
        <span className="ytd-vs ytd-open" title={cz ? sk("Kolik letos vydělaly nebo prodělaly akcie, které pořád držíte: změna hodnoty od 1. ledna (u akcií koupených letos od nákupu). Bez akcií prodaných letos – ty jsou v uzavřených obchodech.") : "Change in value of the shares you still hold since 1 January (or purchase if bought this year). Shares sold this year are in closed trades."}>
          💼 {cz ? sk("Otevřené pozice letos:") : "Open positions this year:"} <b className={perf.gain >= 0 ? "up" : "down"}>{fmtSignedMoney(perf.gain, baseCcy, lang, 0)}</b> ({pct(perf.mine, lang)}){perf.missing > 0 && <small> · {cz ? sk("bez {} akcií, u kterých chybí cena").replace("{}", perf.missing) : `${perf.missing} without price excluded`}</small>}
        </span>
      )}
      {perf ? (
        <span className="ytd-vs" title={cz ? sk("Výkon otevřených pozic od 1. ledna (nebo od nákupu, pokud jste koupili letos) proti S&P 500 se stejnými penězi ve stejné dny. Jen cenový výnos, bez měnových vlivů a bez letos prodaných akcií.") : "Open positions since 1 January (or purchase) vs the S&P 500 with the same money on the same days. Price return only."}>
          📈 {cz ? sk("Letos vs S&P 500:") : "This year vs S&P 500:"} {cz ? sk("portfolio") : "portfolio"} <b className={perf.mine >= 0 ? "up" : "down"}>{pct(perf.mine, lang)}</b> · S&P 500 <b className={perf.spx >= 0 ? "up" : "down"}>{pct(perf.spx, lang)}</b> → <b className={d >= 0 ? "up" : "down"}>{cz
            ? sk`o ${Math.abs(d).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} p. b. ${d >= 0 ? sk("lépe 🏆") : sk("hůře")}`
            : `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} pp`}</b>
        </span>
      ) : syms.length ? (
        <span className="ytd-vs muted">📈 {cz ? sk("Porovnání s S&P 500 se načítá…") : "Loading S&P 500 comparison…"}</span>
      ) : null}
    </div>
  );
}
