import { useEffect, useState } from "react";
import { fmtNum, fmtPct, tone } from "../lib/format.js";
import MiniArea from "./MiniArea.jsx";
import { sk } from "../lib/tr.js";

const usd = (v, lang, d) => (Number.isFinite(v) ? `${fmtNum(v, lang, d ?? (v >= 1000 ? 0 : v >= 1 ? 2 : 4))} $` : "—");
function big(v, lang) {
  if (!Number.isFinite(v)) return "—";
  const cz = lang !== "en";
  if (v >= 1e12) return `${fmtNum(v / 1e12, lang, 2)} ${cz ? sk("bil.") : "T"} $`;
  if (v >= 1e9) return `${fmtNum(v / 1e9, lang, 1)} ${cz ? sk("mld.") : "B"} $`;
  if (v >= 1e6) return `${fmtNum(v / 1e6, lang, 1)} ${cz ? sk("mil.") : "M"} $`;
  return usd(v, lang, 0);
}
const pill = (v, lang) => (
  <span className={`day-pill small ${tone(v)}`}>{Number.isFinite(v) ? `${v > 0 ? "↑" : v < 0 ? "↓" : ""} ${fmtPct(Math.abs(v), lang, 1, false)}` : "—"}</span>
);

// "Krypto" drawer: top 10 coins by market cap, live from CoinGecko; tap a coin for its chart and stats.
export default function Crypto({ lang }) {
  const cz = lang !== "en";
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/crypto").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (alive) { setData(d); setErr(false); } }).catch(() => alive && setErr(true));
    load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  const coins = data?.coins || [];
  const sel = coins.find((c) => c.id === open);

  return (
    <section className="card crypto">
      <div className="section-head">
        <div>
          <h2>{cz ? sk("Kryptoměny") : "Crypto"}</h2>
          <div className="muted small">{cz ? sk("10 největších podle tržní kapitalizace · změna za 24 h · obnovuje se každou minutu") : "Top 10 coins by market cap · refreshed every minute"}</div>
        </div>
      </div>
      {err && !coins.length && <div className="hint-box">{cz ? sk("Ceny kryptoměn se teď nepodařilo načíst. Zkusím to znovu za minutu.") : "Could not load crypto prices. Retrying in a minute."}</div>}
      {!coins.length && !err && <p className="muted">{cz ? sk("Načítám…") : "Loading…"}</p>}
      {coins.length > 0 && (
        <ul className="wl3-list cr-list">
          {coins.map((c) => (
            <li key={c.id} className={`wl3-row cr-row2 ${open === c.id ? "on" : ""}`} role="button" tabIndex={0} onClick={() => setOpen(open === c.id ? null : c.id)} onKeyDown={(e) => e.key === "Enter" && setOpen(c.id)}>
              <div className="wl3-ico">
                {c.image ? <img className="cr-logo" src={c.image} alt="" width="48" height="48" loading="lazy" /> : <span className="tlogo letter cr-logo" style={{ width: 48, height: 48, background: "#6b6880", fontSize: 21 }}>{c.symbol[0]}</span>}
              </div>
              <div className="wl3-main">
                <div className="wl3-name"><b>{c.name}</b><span className="wl3-pill">{c.symbol}</span></div>
                <div className="wl3-sub">
                  <span className={`wl3-chg ${tone(c.change24h)}`}>{Number.isFinite(c.change24h) ? `${c.change24h > 0 ? "+" : ""}${fmtPct(c.change24h, lang, 2, false).replace(/\s/g, "")}` : "—"}</span>
                  {Number.isFinite(c.change7d) && <span className={`cr-7dtag ${tone(c.change7d)}`}>7 {cz ? sk("dní") : "d"} {c.change7d > 0 ? "+" : ""}{fmtPct(c.change7d, lang, 1, false).replace(/\s/g, "")}</span>}
                </div>
              </div>
              <div className="wl3-spark"><MiniArea values={c.spark} width={110} height={34} /></div>
              <div className="wl3-price">
                <b>{Number.isFinite(c.price) ? fmtNum(c.price, lang, c.price >= 1000 ? 0 : c.price >= 1 ? 2 : 4) : "—"}<small>USD</small></b>
                {Number.isFinite(c.low24h) && Number.isFinite(c.high24h)
                  ? <span className="wl3-mm"><span>Min: {fmtNum(c.low24h, lang, c.low24h >= 1000 ? 0 : c.low24h >= 1 ? 2 : 4)}</span><span>Max: {fmtNum(c.high24h, lang, c.high24h >= 1000 ? 0 : c.high24h >= 1 ? 2 : 4)}</span></span>
                  : <span className="wl3-mm"><span>{big(c.marketCap, lang)}</span></span>}
              </div>
              <span className="cr-chev" aria-hidden="true">›</span>
            </li>
          ))}
        </ul>
      )}
      {sel && <CoinDetail coin={sel} lang={lang} onClose={() => setOpen(null)} />}
      <p className="muted tiny" style={{ marginTop: 10 }}>{cz ? sk("Data: CoinGecko. Kryptoměny jsou velmi kolísavé – nejde o investiční doporučení.") : "Data: CoinGecko. Crypto is highly volatile – not investment advice."}</p>
    </section>
  );
}

const RANGES = [[1, "24 h"], [7, "7 D"], [30, "1 M"], [90, "3 M"], [365, "1 R"]];

function CoinDetail({ coin, lang, onClose }) {
  const cz = lang !== "en";
  const [days, setDays] = useState(30);
  const [hist, setHist] = useState(null);
  useEffect(() => {
    let alive = true;
    setHist(null);
    fetch(`/api/crypto?id=${encodeURIComponent(coin.id)}&days=${days}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => alive && setHist(d.prices || [])).catch(() => alive && setHist([]));
    return () => { alive = false; };
  }, [coin.id, days]);
  const vals = (hist || []).map((p) => p[1]);
  const ch = vals.length > 1 ? (vals[vals.length - 1] / vals[0] - 1) * 100 : NaN;
  const lo = vals.length ? Math.min(...vals) : NaN, hi = vals.length ? Math.max(...vals) : NaN;
  const stat = (l, v) => <div><span>{l}</span><b>{v}</b></div>;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card cr-detail" role="dialog" aria-modal="true" aria-label={coin.name} onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <div className="cr-who">
            {coin.image && <img src={coin.image} alt="" width="40" height="40" />}
            <span><h2 style={{ fontSize: 20, margin: 0 }}>{coin.name}</h2><span className="sub">{coin.symbol} · #{coin.rank}</span></span>
          </div>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        <div className="cr-price">{usd(coin.price, lang)} {pill(coin.change24h, lang)}</div>
        <div className="seg" style={{ margin: "10px 0" }}>
          {RANGES.map(([d, l]) => <button key={d} className={days === d ? "active" : ""} onClick={() => setDays(d)}>{l}</button>)}
        </div>
        <div className="cr-chart">
          {hist == null ? <p className="muted">…</p> : vals.length < 2 ? <p className="muted small">{cz ? sk("Graf teď není k dispozici, zkuste to za chvíli.") : "Chart not available right now."}</p> : <MiniArea values={vals} width={640} height={220} />}
        </div>
        {Number.isFinite(ch) && <div className="small" style={{ margin: "6px 0 10px" }}>{cz ? sk("Za zvolené období") : "Over the period"}: <b className={tone(ch)}>{fmtPct(ch, lang, 1)}</b> · {cz ? sk("rozpětí") : "range"} {usd(lo, lang)} – {usd(hi, lang)}</div>}
        <div className="pc-stats">
          {stat(cz ? sk("Tržní kapitalizace") : "Market cap", big(coin.marketCap, lang))}
          {stat(cz ? sk("Objem za 24 h") : "24h volume", big(coin.volume, lang))}
          {stat(cz ? sk("Rozpětí 24 h") : "24h range", `${usd(coin.low24h, lang)} – ${usd(coin.high24h, lang)}`)}
          {stat(cz ? sk("Změna 1 h / 7 dní") : "1h / 7d change", `${fmtPct(coin.change1h, lang, 1)} / ${fmtPct(coin.change7d, lang, 1)}`)}
          {stat(cz ? sk("Historické maximum") : "All-time high", `${usd(coin.ath, lang)} (${fmtPct(coin.athChange, lang, 0)})`)}
          {stat(cz ? sk("V oběhu") : "Circulating", `${fmtNum(coin.supply, lang, 0)} ${coin.symbol}`)}
        </div>
      </div>
    </div>
  );
}
