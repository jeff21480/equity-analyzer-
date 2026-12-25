// "🎉 Váš rok 2026" on Home – in December (the year so far) and in January (the whole last year):
// portfolio result vs S&P 500, closed trades, dividends, fees, best and worst stocks,
// and a picture to share (percentages only – no amounts).
import { useEffect, useMemo, useRef, useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { fxRate, quoteSymbol } from "../data/provider.js";
import { toApi } from "../lib/symAlias.js";
import { periodSummary } from "../lib/monthSummary.js";
import { feesByBroker } from "./FeesByBroker.jsx";
import { fmtMoney, fmtSignedMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";
import { allTransactions } from "../lib/transactions.js";

const CLOSED = "ea_year_closed_v1";
const pct = (v, lang) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString(lang === "en" ? "en-US" : "cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** which year to review today: December → this year so far, January → last year, otherwise none */
export function reviewYear(now = new Date()) {
  const m = now.getMonth() + 1;
  return m === 12 ? { year: now.getFullYear(), soFar: true } : m === 1 ? { year: now.getFullYear() - 1, soFar: false } : null;
}

/** closed trades, dividends and fees of one year (base currency) */
export function yearMoney(portfolio, quotes, ccy, year) {
  let pl = 0, n = 0, wins = 0, div = 0, tax = 0, divKnown = false;
  for (const [id, acc] of Object.entries(portfolio?.brokers || {})) {
    if (!acc) continue;
    const k = fxRate(acc.accountCurrency, ccy);
    for (const t of acc.trades || []) {
      if (!String(t.closeTime || "").startsWith(year) || !Number.isFinite(t.pl)) continue;
      pl += t.pl * k; n++; if (t.pl > 0) wins++;
    }
    // the same month in two statements → counted once
    const per = {};
    for (const st of Object.values(acc.statements || {})) for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) {
      if (!m.startsWith(year)) continue;
      divKnown = true;
      const p = (per[m] ||= { div: 0, tax: 0 });
      p.div = Math.max(p.div, (x.div || 0) * k); p.tax = Math.max(p.tax, Math.abs(x.tax || 0) * k);
    }
    for (const x of Object.values(per)) { div += x.div; tax += x.tax; }
    void id;
  }
  const fees = feesByBroker(portfolio, quotes, ccy, year).reduce((s, x) => s + x.thisYear, 0);
  return { pl, n, wins, div, tax, divKnown, fees };
}

function draw(canvas, d, lang) {
  const en = lang === "en";
  const W = 1080, H = 1350, ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#22145a"); g.addColorStop(1, "#07060e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 430, 40, W / 2, 430, 560); glow.addColorStop(0, "rgba(124,92,255,.32)"); glow.addColorStop(1, "rgba(124,92,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#7c5cff"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(80, 70, 64, 64, 16) : ctx.rect(80, 70, 64, 64); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = font(800, 40); ctx.textAlign = "center"; ctx.fillText("E", 112, 116);
  ctx.textAlign = "left"; ctx.font = font(800, 52); ctx.fillText(d.title, 168, 118);
  ctx.textAlign = "center";
  ctx.fillStyle = "#a9a6c6"; ctx.font = font(600, 34); ctx.fillText(en ? "My portfolio" : sk("Moje portfolio"), W / 2, 300);
  const up = d.mine >= 0;
  ctx.fillStyle = up ? "#3ddc84" : "#ff5d73"; ctx.font = font(900, 170); ctx.fillText(Number.isFinite(d.mine) ? pct(d.mine, lang) : "—", W / 2, 470);
  if (Number.isFinite(d.spx)) {
    ctx.fillStyle = "#d8d6ee"; ctx.font = font(600, 38); ctx.fillText(`S&P 500 ${pct(d.spx, lang)}`, W / 2, 560);
    if (Number.isFinite(d.mine)) {
      const beat = d.mine >= d.spx;
      ctx.fillStyle = beat ? "#ffd23f" : "#a9a6c6"; ctx.font = font(800, 40);
      ctx.fillText(beat ? (en ? "🏆 Better than the market" : sk("🏆 Lépe než trh")) : (en ? "The market did better this time" : sk("Trh byl tentokrát lepší")), W / 2, 630);
    }
  }
  // tiles: best stocks / worst / trades
  const tiles = [];
  for (const x of d.best) tiles.push({ k: "🥇", t: x.ticker, v: pct(x.ret, lang), up: x.ret >= 0 });
  if (d.worst) tiles.push({ k: "🥶", t: d.worst.ticker, v: pct(d.worst.ret, lang), up: d.worst.ret >= 0 });
  if (d.trades) tiles.push({ k: "🔁", t: en ? `${d.trades} trades` : d.trades === 1 ? sk("1 obchod") : d.trades <= 4 ? sk`${d.trades} obchody` : sk`${d.trades} obchodů`, v: en ? `${d.winRate} % profitable` : sk`${d.winRate} % v zisku`, up: d.winRate >= 50 });
  const tw = 440, th = 130, gx = 40, x0 = (W - tw * 2 - gx) / 2;
  tiles.slice(0, 6).forEach((t, i) => {
    const x = x0 + (i % 2) * (tw + gx), y = 720 + Math.floor(i / 2) * (th + 30);
    ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, tw, th, 24) : ctx.rect(x, y, tw, th); ctx.fill();
    ctx.textAlign = "left"; ctx.font = font(700, 40); ctx.fillStyle = "#fff"; ctx.fillText(`${t.k} ${t.t}`, x + 30, y + 58);
    ctx.font = font(800, 36); ctx.fillStyle = t.up ? "#3ddc84" : "#ff5d73"; ctx.fillText(t.v, x + 30, y + 106);
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#6f6c8e"; ctx.font = font(600, 26);
  ctx.fillText(en ? "Equity Analyzer · percentages only, no amounts" : sk("Equity Analyzer · jen procenta, bez částek"), W / 2, H - 50);
}

export default function YearReview({ portfolio, quotes, baseCcy, pfHistory, lang, toast, onOpen }) {
  const en = lang === "en";
  const ry = reviewYear();
  const year = ry ? String(ry.year) : "";
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(CLOSED); } catch { return null; } });
  const [shareOpen, setShareOpen] = useState(false);
  const cv = useRef(null);
  const rows = useMemo(() => buildOverview(portfolio, quotes, baseCcy, {}).rows.filter((r) => r.qty > 0), [portfolio, quotes, baseCcy]);
  const syms = useMemo(() => [...new Set(rows.map((r) => quoteSymbol(r)))].slice(0, 60), [rows]);
  const hidden = !ry || closed === year;
  const [hist, setHist] = useState({});
  useEffect(() => {
    if (hidden || !syms.length) return;
    let alive = true, tries = 0, timer = null;
    const days = Math.min(1300, Math.ceil((Date.now() - new Date(Number(year) - 1, 11, 20).getTime()) / 864e5) + 5);
    const run = async () => {
      const list = ["SPY", ...syms], got = {};
      for (let i = 0; i < list.length; i += 50) {
        const { api, rename } = toApi(list.slice(i, i + 50));
        try {
          const r = await fetch(`/api/history?ohlc=1&days=${days}&symbols=${encodeURIComponent(api.join(","))}`);
          if (r.ok && (r.headers.get("content-type") || "").includes("json")) Object.assign(got, rename((await r.json())?.ohlc || {}));
        } catch { /* offline */ }
      }
      if (!alive) return;
      setHist((h) => ({ ...h, ...got }));
      if (list.some((x) => !got[x]) && ++tries < 4) timer = setTimeout(run, 70_000);
    };
    run();
    return () => { alive = false; clearTimeout(timer); };
  }, [syms.join(","), year, hidden]);

  const s = useMemo(() => hidden ? null : periodSummary({
    start: `${year}-01-01`, end: ry.soFar ? localDay() : `${year}-12-31`, late: 31, pfHistory,
    positions: rows.map((r) => ({ ticker: r.ticker, sym: quoteSymbol(r), value: r.valueAcc })), hist,
  }), [hidden, year, rows, hist, pfHistory]);
  const money = useMemo(() => hidden ? null : yearMoney(portfolio, quotes, baseCcy, year), [hidden, portfolio, quotes, baseCcy, year]);
  const mine = s ? (Number.isFinite(s.pct) ? s.pct : s.pctEst) : NaN;
  const pic = s && {
    title: en ? `My ${year}${ry.soFar ? " so far" : ""}` : sk`Můj rok ${year}`,
    mine, spx: s.spx, best: s.stocks.slice(0, 3).filter((x) => x.ret > 0), worst: s.stocks.length > 1 && s.stocks[s.stocks.length - 1].ret < 0 ? s.stocks[s.stocks.length - 1] : null,
    trades: money?.n || 0, winRate: money?.n ? Math.round((money.wins / money.n) * 100) : 0,
  };
  useEffect(() => { if (shareOpen && cv.current && pic) draw(cv.current, pic, lang); });

  // buys / sales of the year and the biggest dividend payer (from all statements)
  const tx = useMemo(() => {
    if (hidden) return null;
    const list = allTransactions(portfolio).filter((r) => r.date.startsWith(year));
    const conv = (r, v) => (Number.isFinite(v) ? v * fxRate(r.ccy, baseCcy) : 0);
    const buys = list.filter((r) => r.type === "buy"), sells = list.filter((r) => r.type === "sell");
    const divBy = {};
    for (const r of list) if (r.type === "div") divBy[r.ticker] = (divBy[r.ticker] || 0) + conv(r, r.amount);
    const topDiv = Object.entries(divBy).sort((a, b) => b[1] - a[1])[0];
    return { buys: buys.length, buyAmt: buys.reduce((a, r) => a + conv(r, r.amount), 0), sells: sells.length, topDiv };
  }, [hidden, portfolio, year, baseCcy]);
  if (ry && closed === year && rows.length) {
    return <button className="btn secondary small yr-reopen" onClick={() => { try { localStorage.removeItem(CLOSED); } catch { /* private mode */ } setClosed(null); }}>🎉 {en ? `Show your ${year}` : sk`Zobrazit Váš rok ${year}`}</button>;
  }
  if (hidden || !rows.length || !s) return null;
  const k = fxRate("CZK", baseCcy); // daily snapshots are in CZK
  const d = Number.isFinite(mine) && Number.isFinite(s.spx) ? mine - s.spx : NaN;
  const close = () => { try { localStorage.setItem(CLOSED, year); } catch { /* private mode */ } setClosed(year); };
  const m = (v) => fmtMoney(v, baseCcy, lang, 0);
  const sinceLate = s.from && s.from > `${year}-01-08` ? s.from : null;
  const text = `🎉 ${pic.title}: ${Number.isFinite(mine) ? pct(mine, lang) : "—"}${Number.isFinite(s.spx) ? ` · S&P 500 ${pct(s.spx, lang)}` : ""}${pic.best.length ? ` · ${en ? "best" : sk("nejlepší")} ${pic.best.map((x) => `${x.ticker} ${pct(x.ret, lang)}`).join(", ")}` : ""}\n(Equity Analyzer)`;
  const blob = () => new Promise((res) => cv.current.toBlob(res, "image/png"));
  const share = async () => {
    try {
      const file = new File([await blob()], `rok-${year}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, title: pic.title });
      else if (navigator.share) await navigator.share({ text, title: pic.title });
      else { await navigator.clipboard?.writeText(text); toast?.(en ? "Text copied." : sk("Text zkopírován – vložte ho do zprávy.")); }
    } catch { /* cancelled */ }
  };
  const download = async () => { const b = await blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `rok-${year}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const open = (x) => { const r = rows.find((y) => String(y.ticker).replace(/\.[A-Z]+$/, "") === x.ticker); onOpen?.({ ticker: r?.ticker || x.ticker, symbol: x.sym, name: r?.name || x.ticker, currency: r?.currency }); };

  return (
    <section className="card year-rev">
      <div className="ms-head">
        <h3>🎉 {en ? `Your ${year}${ry.soFar ? " so far" : ""}` : ry.soFar ? sk`Váš rok ${year} (zatím)` : sk`Váš rok ${year}`}</h3>
        <button className="wl-x" onClick={close} aria-label={en ? "Close" : sk("Zavřít")} title={en ? "Hide" : sk("Skrýt")}>×</button>
      </div>
      <div className="yr-hero">
        <div>
          <span className="muted small">{en ? "Your portfolio" : sk("Vaše portfolio")}{sinceLate ? (en ? ` (since ${sinceLate})` : sk` (od ${sinceLate.split("-").reverse().join(". ")})`) : ""}</span>
          <b className={`yr-big ${mine >= 0 ? "up" : "down"}`}>{Number.isFinite(mine) ? pct(mine, lang) : "—"}</b>
          {Number.isFinite(s.ch) ? <span className={s.ch >= 0 ? "up" : "down"}>{fmtSignedMoney(s.ch * k, baseCcy, lang, 0)}</span> : <span className="muted small">{en ? "estimate from the stocks you hold" : sk("odhad podle akcií, které držíte")}</span>}
        </div>
        {Number.isFinite(s.spx) && (
          <div>
            <span className="muted small">S&P 500</span>
            <b className={`yr-mid ${s.spx >= 0 ? "up" : "down"}`}>{pct(s.spx, lang)}</b>
            {Number.isFinite(d) && <span className={d >= 0 ? "up" : "down"}>{d >= 0 ? (en ? "you beat the market 🏆" : sk("porazili jste trh 🏆")) : (en ? "the market did better" : sk("trh byl lepší"))}</span>}
          </div>
        )}
      </div>
      <div className="ms-tiles">
        {money.n > 0 && <div className="ms-tile"><span>🔁 {en ? "Closed trades" : sk("Uzavřené obchody")}</span><b className={money.pl >= 0 ? "up" : "down"}>{fmtSignedMoney(money.pl, baseCcy, lang, 0)}</b><small className="muted">{money.n} · {Math.round((money.wins / money.n) * 100)} % {en ? "in profit" : sk("v zisku")}</small></div>}
        {money.divKnown && <div className="ms-tile"><span>💰 {en ? "Dividends received" : sk("Přijaté dividendy")}</span><b className="up">{m(money.div)}</b>{money.tax > 0 && <small className="muted">{en ? "tax withheld" : sk("sražená daň")} {m(money.tax)}</small>}</div>}
        {tx?.buys > 0 && <div className="ms-tile"><span>📥 {en ? "Buys" : sk("Nákupy")}</span><b>{tx.buys}×</b><small className="muted">{en ? "for" : sk("za")} {m(tx.buyAmt)}</small></div>}
        {tx?.sells > 0 && <div className="ms-tile"><span>📤 {en ? "Sales" : sk("Prodeje")}</span><b>{tx.sells}×</b></div>}
        {tx?.topDiv && tx.topDiv[1] > 0 && <div className="ms-tile"><span>👑 {en ? "Top dividend payer" : sk("Nejvíc dividend vyplatila")}</span><b>{tx.topDiv[0]}</b><small className="muted">{m(tx.topDiv[1])}</small></div>}
        {money.fees > 0 && <div className="ms-tile"><span>💸 {en ? "Fees" : sk("Poplatky")}</span><b>{m(money.fees)}</b></div>}
        {s.best && <button className="ms-tile ms-click" onClick={() => open(s.best)}><span>🥇 {en ? "Best stock" : sk("Nejlepší akcie")}</span><b>{s.best.ticker} <small className={s.best.ret >= 0 ? "up" : "down"}>{pct(s.best.ret, lang)}</small></b></button>}
        {s.worst && <button className="ms-tile ms-click" onClick={() => open(s.worst)}><span>🥶 {en ? "Worst stock" : sk("Nejhorší akcie")}</span><b>{s.worst.ticker} <small className={s.worst.ret >= 0 ? "up" : "down"}>{pct(s.worst.ret, lang)}</small></b></button>}
      </div>
      <div className="yr-foot">
        <button className="btn small" onClick={() => setShareOpen(true)}>📤 {en ? "Share my year" : sk("Sdílet můj rok")}</button>
        <span className="muted tiny">{en ? "Stocks = price change during the year of the stocks you hold now." : sk("Akcie = změna ceny během roku u akcií, které teď držíte.")}</span>
      </div>
      {shareOpen && (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)}>
          <div className="card share-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={pic.title}>
            <div className="section-head"><div><h2>{en ? "Share my year" : sk("Sdílet můj rok")}</h2><div className="muted small">{en ? "Only percentages are shared – no amounts." : sk("Sdílí se jen procenta – žádné částky.")}</div></div><button className="wl-x" onClick={() => setShareOpen(false)} aria-label="×">×</button></div>
            <canvas ref={cv} className="share-canvas" />
            <div className="share-actions">
              <button className="btn" onClick={share}>{en ? "Share…" : sk("Sdílet…")}</button>
              <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{en ? "Send via WhatsApp" : sk("Poslat přes WhatsApp")}</a>
              <button className="btn secondary" onClick={download}>{en ? "Download image" : sk("Stáhnout obrázek")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
