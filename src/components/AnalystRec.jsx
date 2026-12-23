// 🎯 Analysts' view of a stock: how many analysts say strong buy / buy / hold / sell / strong sell this month
// (Finnhub, US stocks), the overall verdict and how it changed over the last months. Informational only.
import { useEffect, useState } from "react";
import { sk } from "../lib/tr.js";

const CACHE = new Map();
const KEYS = ["strongBuy", "buy", "hold", "sell", "strongSell"];
const COLORS = { strongBuy: "#1fa855", buy: "#6fd36b", hold: "#f2b632", sell: "#ff8a5c", strongSell: "#ff4d6a" };

export const recTotal = (r) => KEYS.reduce((a, k) => a + (Number(r?.[k]) || 0), 0);
// average rating 1 (strong buy) … 5 (strong sell)
export const recScore = (r) => { const n = recTotal(r); return n ? KEYS.reduce((a, k, i) => a + (i + 1) * (Number(r[k]) || 0), 0) / n : NaN; };
export const recVerdict = (m) => (!Number.isFinite(m) ? null : m <= 1.5 ? "strongBuy" : m <= 2.5 ? "buy" : m <= 3.5 ? "hold" : m <= 4.5 ? "sell" : "strongSell");

// ring chart: one arc per answer, a small gap between them, the share saying "buy" in the middle
function Donut({ rec, n, pct, label, L }) {
  const R = 52, W = 16, C = 2 * Math.PI * R;
  const parts = KEYS.filter((k) => rec[k] > 0);
  const gap = parts.length > 1 ? 3 : 0;
  let off = 0;
  return (
    <svg className="arec-donut" viewBox="0 0 140 140" role="img" aria-label={KEYS.map((k) => `${L[k]} ${rec[k]}`).join(", ")}>
      <circle cx="70" cy="70" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={W} />
      {parts.map((k) => {
        const len = (rec[k] / n) * C;
        const el = <circle key={k} cx="70" cy="70" r={R} fill="none" stroke={COLORS[k]} strokeWidth={W}
          strokeDasharray={`${Math.max(len - gap, 1)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{`${L[k]}: ${rec[k]}`}</title></circle>;
        off += len;
        return el;
      })}
      <text x="70" y="70" textAnchor="middle" className="arec-dn-pct">{pct} %</text>
      <text x="70" y="90" textAnchor="middle" className="arec-dn-lbl">{label}</text>
    </svg>
  );
}

export default function AnalystRec({ symbol, name, lang }) {
  const en = lang === "en";
  const [rec, setRec] = useState(() => CACHE.get(symbol));
  useEffect(() => {
    if (!symbol || CACHE.has(symbol)) { setRec(CACHE.get(symbol)); return undefined; }
    let alive = true;
    fetch(`/api/stats?rec=1&symbols=${encodeURIComponent(symbol)}${name ? `&name=${encodeURIComponent(name)}` : ""}`).then((r) => (r.ok ? r.json() : null))
      .then((d) => { const v = d?.rec?.[symbol] || null; CACHE.set(symbol, v); if (alive) setRec(v); })
      .catch(() => alive && setRec(null));
    return () => { alive = false; };
  }, [symbol]);
  const n = recTotal(rec);
  if (!rec || !n) return null;

  const L = en
    ? { title: "Analysts' recommendation", strongBuy: "Strong buy", buy: "Buy", hold: "Hold", sell: "Sell", strongSell: "Strong sell", of: (k) => `${k} analysts`, asOf: "data for", trend: "Over the last months", note: "The view of bank and broker analysts (Finnhub). Not investment advice." }
    : { title: sk("Doporučení analytiků"), strongBuy: sk("Silný nákup"), buy: sk("Nákup"), hold: sk("Držet"), sell: sk("Prodat"), strongSell: sk("Silný prodej"), of: (k) => sk`${k} analytiků`, asOf: sk("údaje za"), trend: sk("Vývoj za poslední měsíce"), note: sk("Názor analytiků bank a brokerů (zdroj Finnhub). Nejde o investiční doporučení.") };
  const v = recVerdict(recScore(rec));
  const month = (p) => { try { return new Date(String(p).slice(0, 10) + "T12:00:00").toLocaleDateString(en ? "en-GB" : sk("cs-CZ"), { month: "long", year: "numeric" }); } catch { return p; } };
  const short = (p) => { try { return new Date(String(p).slice(0, 10) + "T12:00:00").toLocaleDateString(en ? "en-GB" : sk("cs-CZ"), { month: "short" }); } catch { return p; } };
  const buyPct = Math.round(((rec.strongBuy + rec.buy) / n) * 100);
  const hist = (rec.hist || []).filter((h) => recTotal(h) > 0).slice(0, 4).reverse(); // oldest → newest

  return (
    <div className="panel arec" style={{ marginTop: 14 }}>
      <div className="arec-head">
        <h3 className="card-title" style={{ margin: 0 }}>🎯 {L.title}</h3>
        {v && <span className={`arec-badge arec-${v}`}>{L[v]}</span>}
      </div>
      <div className="arec-sub">{L.of(n)} · {en ? `${buyPct}% say buy` : sk`${buyPct} % doporučuje nákup`}{rec.period ? ` · ${L.asOf} ${month(rec.period)}` : ""}</div>
      {rec.via && <div className="arec-sub" style={{ marginTop: -6 }}>{en ? `Analysts follow the US share ${rec.via} – the same company.` : sk`Analytici sledují americkou akcii ${rec.via} – stejná firma.`}</div>}
      <div className="arec-main">
        <Donut rec={rec} n={n} pct={buyPct} label={en ? "buy" : sk("nákup")} L={L} />
        <div className="arec-list">
          {KEYS.map((k) => (
            <div key={k} className={rec[k] ? "" : "arec-zero"}><i style={{ background: COLORS[k] }} /><span>{L[k]}</span><b>{rec[k]}</b><em>{Math.round((rec[k] / n) * 100)} %</em></div>
          ))}
        </div>
      </div>
      {hist.length > 1 && (
        <div className="arec-trend">
          <div className="arec-tl">{L.trend}</div>
          <div className="arec-months">
            {hist.map((h) => { const t = recTotal(h); return (
              <div key={h.period} className="arec-m">
                <div className="arec-col">{KEYS.slice().reverse().filter((k) => h[k] > 0).map((k) => <span key={k} style={{ flexGrow: h[k], background: COLORS[k] }} />)}</div>
                <small>{short(h.period)}</small>
                <small className="arec-mp">{Math.round(((h.strongBuy + h.buy) / t) * 100)} %</small>
              </div>
            ); })}
          </div>
        </div>
      )}
      <div className="muted tiny" style={{ marginTop: 8 }}>{L.note}</div>
    </div>
  );
}
