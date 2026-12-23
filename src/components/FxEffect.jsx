// Tile "Vliv měn letos": how much the open positions gained or lost this year only because the
// dollar / euro … moved against the base currency (since 1 January, or since purchase this year).
import { useEffect, useMemo, useState } from "react";
import { fxEffectYtd, fxPair, loadYearHistory } from "../lib/benchmark.js";
import { quoteSymbol } from "../data/provider.js";
import { quoteCcyOf } from "../lib/portfolio.js";
import { fmtSignedMoney, fmtNum, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

export default function FxEffect({ portfolio, quotes, baseCcy, lang }) {
  const cz = lang !== "en";
  const [hist, setHist] = useState({});
  const qc = (r) => quoteCcyOf(quotes?.[quoteSymbol(r)], r.ticker || r.brokerSymbol, r.currency);
  // currencies the money is in (quote currencies of the positions) + the base one
  const pairs = useMemo(() => {
    const s = new Set();
    for (const acc of Object.values(portfolio?.brokers || {})) for (const p of acc?.positions || []) {
      const c = String(quoteCcyOf(quotes?.[quoteSymbol(p)], p.ticker || p.brokerSymbol, p.currency || acc.accountCurrency) || "").toUpperCase().replace("GBX", "GBP");
      if (/^[A-Z]{3}$/.test(c) && c !== "CZK") s.add(fxPair(c));
    }
    if (baseCcy !== "CZK") s.add(fxPair(baseCcy));
    return [...s].sort();
  }, [portfolio, quotes, baseCcy]);
  useEffect(() => {
    let alive = true, tries = 0, timer = null;
    const run = async () => {
      const got = await loadYearHistory(pairs);
      if (!alive) return;
      setHist((h) => ({ ...h, ...got }));
      if (pairs.some((x) => !got[x]) && ++tries < 5) timer = setTimeout(run, 70_000);
    };
    if (pairs.length) run();
    return () => { alive = false; clearTimeout(timer); };
  }, [pairs.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useMemo(() => fxEffectYtd(portfolio, quotes, baseCcy, hist, qc), [portfolio, quotes, baseCcy, hist]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pairs.length) return null;
  const title = cz
    ? sk("Kolik letos vydělaly nebo prodělaly akcie, které pořád držíte, jen kvůli pohybu kurzu měny proti koruně – od 1. ledna, u akcií koupených letos od dne nákupu. Pohyb ceny samotných akcií se nepočítá.")
    : "How much the shares you still hold gained or lost this year only through exchange-rate moves (since 1 January, or since purchase this year).";
  return (
    <div className="fx-tile" title={title}>
      <span>{cz ? sk("Vliv měn letos") : "Currency effect this year"}</span>
      {r ? <b className={tone(r.total)}>{fmtSignedMoney(r.total, baseCcy, lang, 0)}</b> : <b className="muted">…</b>}
      {r && (
        <em className="fx-list">
          {r.list.slice(0, 3).map((x) => (
            <div key={x.ccy}>
              {x.ccy} <i className={tone(x.effect)}>{fmtSignedMoney(x.effect, baseCcy, lang, 0)}</i>
              {Number.isFinite(x.from) && <small>{cz ? sk("kurz 1. 1.") : "rate 1 Jan"} {fmtNum(x.from, lang, x.from < 5 ? 3 : 2)} → {cz ? sk("dnes") : "now"} {fmtNum(x.now, lang, x.now < 5 ? 3 : 2)}</small>}
            </div>
          ))}
        </em>
      )}
      {!r && <em>{cz ? sk("načítám kurzy od 1. ledna…") : "loading rates since 1 January…"}</em>}
    </div>
  );
}
