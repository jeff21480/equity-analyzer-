import { useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { sectorLabel } from "../lib/sectors.js";
import { fxRate } from "../data/provider.js";
import { twr } from "./PortfolioHistory.jsx";
import { fmtDate, fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Analýza" in the Obchody tab: month map of realised results, what helped / hurt,
// sectors with their result and how the weights moved since purchase.
const MONTHS_CZ = ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SECTOR_COLORS = ["#7c5cff", "#2aa8ff", "#1fc97f", "#fbb315", "#ff6b81", "#b06bff", "#3fd6d0", "#ff9a52", "#8aa1ff", "#e15fd0", "#9bd14b", "#c9c2e8"];
const num = (v) => (Number.isFinite(v) ? v : 0);

function cellBg(v, max) {
  if (!Number.isFinite(v) || !max) return undefined;
  const a = 0.12 + 0.6 * Math.min(1, Math.abs(v) / max);
  return v >= 0 ? `rgba(31,201,127,${a})` : `rgba(255,92,120,${a})`;
}

function MonthMap({ trades, ccy, lang }) {
  const cz = lang !== "en";
  const m = new Map();
  for (const t of trades) {
    const k = String(t.closeTime || "").slice(0, 7);
    if (k.length === 7 && Number.isFinite(t.pl)) m.set(k, (m.get(k) || 0) + t.pl);
  }
  if (!m.size) return null;
  const years = [...new Set([...m.keys()].map((k) => k.slice(0, 4)))].sort().reverse();
  const vals = [...m.entries()];
  const max = Math.max(...vals.map(([, v]) => Math.abs(v)));
  const best = vals.reduce((b, x) => (!b || x[1] > b[1] ? x : b), null);
  const worst = vals.reduce((w, x) => (!w || x[1] < w[1] ? x : w), null);
  const avg = vals.reduce((s, x) => s + x[1], 0) / vals.length;
  const pos = vals.filter((x) => x[1] > 0).length;
  const names = cz ? sk(MONTHS_CZ) : MONTHS_EN;
  const lbl = (k) => `${names[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
  const short = (v) => {
    const a = Math.abs(v);
    const s = v < 0 ? "−" : "+";
    return a >= 1e6 ? `${s}${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}${Math.round(a / 1e3)}k` : `${s}${Math.round(a)}`;
  };
  return (
    <section className="ti-card">
      <h3 className="ti-h">🗓️ {cz ? sk("Mapa měsíců") : "Month map"} <span className="muted small">{cz ? sk("· uzavřené obchody, výsledek v penězích") : "· closed trades, result in money"}</span></h3>
      <div className="ti-kpis">
        <div><span>{cz ? sk("Nejlepší měsíc") : "Best month"}</span><b className="up">{fmtSignedMoney(best[1], ccy, lang, 0)}</b><em>{lbl(best[0])}</em></div>
        <div><span>{cz ? sk("Nejhorší měsíc") : "Worst month"}</span><b className={tone(worst[1])}>{fmtSignedMoney(worst[1], ccy, lang, 0)}</b><em>{lbl(worst[0])}</em></div>
        <div><span>{cz ? sk("Průměr na měsíc") : "Monthly average"}</span><b className={tone(avg)}>{fmtSignedMoney(avg, ccy, lang, 0)}</b><em>{cz ? sk`z ${vals.length} měsíců s obchody` : `${vals.length} months traded`}</em></div>
        <div><span>{cz ? sk("V plusu") : "Positive"}</span><b>{pos} / {vals.length}</b><div className="ti-ratio"><i style={{ width: `${(pos / vals.length) * 100}%` }} /></div></div>
      </div>
      <div className="ti-map-wrap">
        <div className="ti-map">
          <div className="ti-mh" />
          {names.map((n) => <div key={n} className="ti-mh">{n}</div>)}
          <div className="ti-mh">{cz ? sk("Rok") : "Year"}</div>
          {years.map((y) => {
            const sum = names.reduce((s, _, i) => s + num(m.get(`${y}-${String(i + 1).padStart(2, "0")}`)), 0);
            return [
              <div key={y} className="ti-yr">{y}</div>,
              ...names.map((_, i) => {
                const k = `${y}-${String(i + 1).padStart(2, "0")}`;
                const v = m.get(k);
                return (
                  <div key={k} className={`ti-cell ${v === undefined ? "empty" : ""}`} style={{ background: cellBg(v, max) }} title={v === undefined ? "" : `${lbl(k)}: ${fmtSignedMoney(v, ccy, lang, 0)}`}>
                    {v === undefined ? "" : short(v)}
                  </div>
                );
              }),
              <div key={`${y}s`} className={`ti-cell ti-sum ${tone(sum)}`}>{short(sum)}</div>,
            ];
          })}
        </div>
      </div>
    </section>
  );
}

function Movers({ rows, trades, ccy, lang }) {
  const cz = lang !== "en";
  const [mode, setMode] = useState("all");
  const m = new Map();
  const add = (tk, name, v) => {
    if (!Number.isFinite(v)) return;
    const x = m.get(tk) || { tk, name, v: 0 };
    x.v += v;
    m.set(tk, x);
  };
  if (mode === "day") for (const r of rows) add(r.ticker, r.name, r.dayChangeAcc);
  else {
    for (const r of rows) add(r.ticker, r.name, r.plAcc);
    for (const t of trades) add(t.ticker, t.name, t.pl);
  }
  const list = [...m.values()].filter((x) => Math.abs(x.v) > 0.5);
  const ups = list.filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 6);
  const downs = list.filter((x) => x.v < 0).sort((a, b) => a.v - b.v).slice(0, 6);
  const max = Math.max(1, ...[...ups, ...downs].map((x) => Math.abs(x.v)));
  const col = (items, kind) => (
    <div className={`ti-mv ${kind}`}>
      <div className="ti-mv-head">{kind === "up" ? (cz ? sk("🚀 Tahouni") : "🚀 Lifted") : (cz ? sk("⚓ Brzdy") : "⚓ Dragged")}</div>
      {items.length ? items.map((x) => (
        <div key={x.tk} className="ti-mv-row">
          <b>{x.tk}</b>
          <div className="ti-mv-bar"><i style={{ width: `${Math.max(4, (Math.abs(x.v) / max) * 100)}%` }} /></div>
          <span className={tone(x.v)}>{fmtSignedMoney(x.v, ccy, lang, 0)}</span>
        </div>
      )) : <p className="muted small">{cz ? sk("Nic tu není.") : "Nothing here."}</p>}
    </div>
  );
  return (
    <section className="ti-card">
      <div className="ti-h-row">
        <h3 className="ti-h">⚖️ {cz ? sk("Tahouni a brzdy") : "Lifted & dragged"}</h3>
        <div className="ti-seg">
          <button className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>{cz ? sk("Celkem") : "Total"}</button>
          <button className={mode === "day" ? "on" : ""} onClick={() => setMode("day")}>{cz ? sk("Dnes") : "Today"}</button>
        </div>
      </div>
      <p className="muted small ti-note">{mode === "all" ? (cz ? sk("Otevřené pozice (nerealizovaný zisk) + už uzavřené obchody dohromady, podle akcie.") : "Open positions plus closed trades, per stock.") : (cz ? sk("Dnešní pohyb otevřených pozic.") : "Today's move of open positions.")}</p>
      <div className="ti-mv-grid">{col(ups, "up")}{col(downs, "down")}</div>
    </section>
  );
}

function Sectors({ rows, total, ccy, lang }) {
  const cz = lang !== "en";
  const m = new Map();
  for (const r of rows) {
    const x = m.get(r.sector) || { key: r.sector, value: 0, inv: 0, pl: 0 };
    x.value += num(r.valueAcc);
    x.inv += num(r.investedAcc);
    x.pl += num(r.plAcc);
    m.set(r.sector, x);
  }
  const list = [...m.values()].filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  if (!list.length || !(total.value > 0)) return null;
  return (
    <section className="ti-card">
      <h3 className="ti-h">🧩 {cz ? sk("Sektory a jejich výsledek") : "Sectors and their result"}</h3>
      <div className="ti-stack">
        {list.map((x, i) => <i key={x.key} style={{ width: `${(x.value / total.value) * 100}%`, background: SECTOR_COLORS[i % SECTOR_COLORS.length] }} title={`${sectorLabel(x.key, lang)} ${fmtPct((x.value / total.value) * 100, lang, 1, false)}`} />)}
      </div>
      <div className="ti-sec-list">
        {list.map((x, i) => (
          <div key={x.key} className="ti-sec">
            <span className="ti-dot" style={{ background: SECTOR_COLORS[i % SECTOR_COLORS.length] }} />
            <span className="ti-sec-name">{sectorLabel(x.key, lang)}</span>
            <span className="ti-sec-pct">{fmtPct((x.value / total.value) * 100, lang, 1, false)}</span>
            <span className="ti-sec-val muted">{fmtMoney(x.value, ccy, lang, 0)}</span>
            <span className={`ti-sec-pl ${tone(x.pl)}`}>{fmtSignedMoney(x.pl, ccy, lang, 0)}{x.inv > 0 && <em> {fmtPct((x.pl / x.inv) * 100, lang, 1)}</em>}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Weights({ rows, total, ccy, lang }) {
  const cz = lang !== "en";
  const [all, setAll] = useState(false);
  const inv = rows.reduce((s, r) => s + num(r.investedAcc), 0);
  if (!(inv > 0) || !(total.value > 0)) return null;
  const list = rows
    .filter((r) => Number.isFinite(r.investedAcc) && r.investedAcc > 0)
    .map((r) => {
      // split the result into the stock's own move (at today's FX) and the currency move;
      // k = account → display currency factor applied by buildOverview
      const k = r.qty && r.price && r.fx ? r.valueAcc / (r.qty * r.price * r.fx) : NaN;
      const own = Number.isFinite(r.avgPrice) && Number.isFinite(k) && r.fx !== 1 ? r.qty * (r.price - r.avgPrice) * r.fx * k : NaN;
      return {
        ...r,
        wThen: (r.investedAcc / inv) * 100,
        wNow: (num(r.valueAcc) / total.value) * 100,
        contrib: (num(r.plAcc) / inv) * 100,
        fxPart: Number.isFinite(own) ? r.plAcc - own : NaN,
      };
    })
    .sort((a, b) => b.wNow - a.wNow);
  const shown = all ? list : list.slice(0, 10);
  return (
    <section className="ti-card">
      <h3 className="ti-h">⏳ {cz ? sk("Při nákupu × dnes") : "At purchase × today"}</h3>
      <p className="muted small ti-note">{cz ? sk("Jakou váhu měla akcie, když jste ji koupil (podle zaplacené částky), a jakou má dnes. Příspěvek = o kolik procent pohnula celým portfoliem.") : "Weight by amount paid vs weight today; contribution = effect on the whole portfolio."}</p>
      <div className="table-wrap">
        <table className="positions ti-w">
          <thead><tr>
            <th>{cz ? sk("Akcie") : "Stock"}</th>
            <th>{cz ? sk("Váha: nákup → dnes") : "Weight: buy → now"}</th>
            <th className="num">{cz ? sk("Příspěvek") : "Contribution"}</th>
            <th className="num">{cz ? sk("z toho měna") : "of which FX"}</th>
          </tr></thead>
          <tbody>
            {shown.map((r) => {
              const d = r.wNow - r.wThen;
              return (
                <tr key={`${r.brokerId}-${r.ticker}`}>
                  <td><b>{r.ticker}</b></td>
                  <td>
                    <div className="ti-wcell">
                      <span className="muted">{fmtPct(r.wThen, lang, 1, false)}</span>
                      <span className={`ti-arrow ${d > 0.05 ? "up" : d < -0.05 ? "down" : "muted"}`}>{d > 0.05 ? "↗" : d < -0.05 ? "↘" : "→"}</span>
                      <b>{fmtPct(r.wNow, lang, 1, false)}</b>
                    </div>
                    <div className="ti-wbars"><i className="then" style={{ width: `${Math.min(100, r.wThen * 3)}%` }} /><i className="now" style={{ width: `${Math.min(100, r.wNow * 3)}%` }} /></div>
                  </td>
                  <td className={`num strong ${tone(r.contrib)}`}>{fmtPct(r.contrib, lang, 2)}</td>
                  <td className={`num ${tone(r.fxPart)}`}>{Number.isFinite(r.fxPart) ? fmtSignedMoney(r.fxPart, ccy, lang, 0) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {list.length > 10 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? sk("Zobrazit méně") : "Show less") : (cz ? sk`Zobrazit všech ${list.length}` : `Show all ${list.length}`)}</button>}
    </section>
  );
}

// ---------- "Cesta portfolia": value vs money put in, plus key moments ----------
function TimeMachine({ accounts, history, showValue, trades, ccy, lang }) {
  const cz = lang !== "en";
  const names = cz ? sk(MONTHS_CZ) : MONTHS_EN;
  const lbl = (k) => `${names[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
  const [hover, setHover] = useState(null);

  // monthly deposits / withdrawals / dividends from the statements (same month in two statements → counted once)
  const flows = {};
  for (const acc of Object.values(accounts)) {
    const k = fxRate(acc.accountCurrency, ccy);
    const per = {};
    for (const st of Object.values(acc.statements || {})) {
      for (const [m, x] of Object.entries(st.cashSummary?.byMonth || {})) {
        const p = (per[m] ||= { dep: 0, wd: 0, div: 0 });
        p.dep = Math.max(p.dep, x.dep * k); p.wd = Math.max(p.wd, x.wd * k); p.div = Math.max(p.div, x.div * k);
      }
    }
    for (const [m, x] of Object.entries(per)) { const f = (flows[m] ||= { dep: 0, wd: 0, div: 0 }); f.dep += x.dep; f.wd += x.wd; f.div += x.div; }
  }
  const flowMonths = Object.keys(flows).sort();

  // portfolio value snapshots (CZK) → display currency
  const hk = fxRate("CZK", ccy);
  const vals = showValue ? Object.entries(history || {}).filter(([, x]) => x && x.v > 0).sort(([a], [b]) => a.localeCompare(b)).map(([d, x]) => ({ d, v: x.v * hk, inv: Number.isFinite(x.inv) ? x.inv * hk : NaN, rl: Number.isFinite(x.rl) ? x.rl * hk : NaN, cf: Number.isFinite(x.cf) ? x.cf * hk : NaN, bf: !!x.bf })) : [];

  // key moments
  const moments = [];
  const sold = trades.filter((t) => Number.isFinite(t.costAcc) && Number.isFinite(t.pl));
  const big = sold.reduce((b, t) => (!b || t.costAcc + t.pl > b.costAcc + b.pl ? t : b), null);
  if (big) moments.push({ ic: "💼", when: String(big.closeTime).slice(0, 7), title: cz ? sk("Největší prodej") : "Largest sale", main: `${big.ticker} ${cz ? sk("za") : "for"} ${fmtMoney(big.costAcc + big.pl, ccy, lang, 0)}`, sub: `${cz ? sk("výsledek") : "result"} ${fmtSignedMoney(big.pl, ccy, lang, 0)}`, t: tone(big.pl) });
  const bestT = sold.reduce((b, t) => (!b || t.pl > b.pl ? t : b), null);
  if (bestT && bestT !== big && bestT.pl > 0) moments.push({ ic: "🎯", when: String(bestT.closeTime).slice(0, 7), title: cz ? sk("Nejlepší obchod") : "Best trade", main: bestT.ticker, sub: fmtSignedMoney(bestT.pl, ccy, lang, 0), t: "up" });
  const mm = new Map();
  for (const t of trades) { const k = String(t.closeTime || "").slice(0, 7); if (k.length === 7 && Number.isFinite(t.pl)) mm.set(k, (mm.get(k) || 0) + t.pl); }
  const bestM = [...mm].reduce((b, x) => (!b || x[1] > b[1] ? x : b), null);
  if (bestM && bestM[1] > 0) moments.push({ ic: "🏆", when: bestM[0], title: cz ? sk("Nejlepší měsíc (prodeje)") : "Best month (sales)", main: fmtSignedMoney(bestM[1], ccy, lang, 0), t: "up" });
  const divM = flowMonths.reduce((b, m) => (flows[m].div > 0 && (!b || flows[m].div > flows[b].div) ? m : b), null);
  if (divM) moments.push({ ic: "💸", when: divM, title: cz ? sk("Nejvyšší dividendy") : "Top dividend month", main: fmtMoney(flows[divM].div, ccy, lang, 0), t: "up" });
  const depM = flowMonths.reduce((b, m) => (flows[m].dep > 0 && (!b || flows[m].dep > flows[b].dep) ? m : b), null);
  if (depM) moments.push({ ic: "🏦", when: depM, title: cz ? sk("Největší vklad") : "Largest deposit", main: fmtMoney(flows[depM].dep, ccy, lang, 0) });
  if (vals.length >= 5) {
    // deepest fall without the effect of deposits (time-weighted)
    const r = twr(vals.map((x) => ({ v: x.v, inv: x.inv, rl: x.rl, cf: x.cf })));
    let peak = 0, peakI = 0, dd = 0, ddI = 0, ddPeak = 0;
    r.forEach((x, i) => { const lvl = 100 + x; if (lvl > peak) { peak = lvl; peakI = i; } const d = (lvl / peak - 1) * 100; if (d < dd) { dd = d; ddI = i; ddPeak = peakI; } });
    const lastLvl = 100 + r[r.length - 1];
    if (dd < -0.5) moments.push({ ic: "📉", when: vals[ddI].d.slice(0, 7), title: cz ? sk("Nejhlubší propad") : "Deepest fall", main: fmtPct(dd, lang, 1), sub: lastLvl >= (100 + r[ddPeak]) ? (cz ? sk("už se vrátilo nad maximum") : "recovered") : (cz ? sk("zatím pod předchozím maximem") : "still below the peak"), t: "down" });
  }
  moments.sort((a, b) => b.when.localeCompare(a.when));

  // chart: value line (snapshots) + money put in (cumulative net deposits, step)
  const W = 640, H = 190, P = 8;
  let cum = 0;
  // without deposits from the statement → compare with what the held stocks cost
  const useInv = !flowMonths.length && vals.filter((x) => Number.isFinite(x.inv) && x.inv > 0).length >= 2;
  const depLine = useInv
    ? vals.filter((x) => Number.isFinite(x.inv) && x.inv > 0).map((x) => ({ d: x.d, v: x.inv }))
    : flowMonths.map((m) => { cum += flows[m].dep - flows[m].wd; return { d: `${m}-15`, v: cum }; });
  const t0s = [vals[0]?.d, depLine[0]?.d].filter(Boolean).sort()[0];
  const today = new Date().toISOString().slice(0, 10);
  const hasChart = vals.length >= 2 || depLine.length >= 2;
  if (!hasChart && !moments.length) return null;
  const tt = (d) => new Date(d).getTime();
  const x0 = t0s ? tt(t0s) : 0, x1 = tt(today);
  const all = [...vals.map((x) => x.v), ...depLine.map((x) => x.v)];
  const yMax = Math.max(1, ...all) * 1.08, yMin = Math.min(0, ...all);
  const X = (d) => P + ((tt(d) - x0) / Math.max(1, x1 - x0)) * (W - 2 * P);
  const Y = (v) => H - P - ((v - yMin) / (yMax - yMin)) * (H - 2 * P);
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  const step = depLine.length ? depLine.map((p, i) => `${i ? `H${X(p.d).toFixed(1)}V` : `M${X(p.d).toFixed(1)},`}${Y(p.v).toFixed(1)}`).join("") + `H${X(today).toFixed(1)}` : "";
  const last = vals[vals.length - 1];
  const depNow = depLine.length ? depLine[depLine.length - 1].v : NaN;
  const ticks = [];
  if (t0s) { const s0 = new Date(t0s); for (let d = new Date(s0.getFullYear(), s0.getMonth() + 1, 1); d <= new Date(); d.setMonth(d.getMonth() + 1)) ticks.push(d.toISOString().slice(0, 7)); }
  const every = Math.max(1, Math.ceil(ticks.length / 6));
  const onMove = (e) => {
    if (!vals.length) return;
    const box = e.currentTarget.getBoundingClientRect();
    const xs = ((e.clientX - box.left) / box.width) * W;
    setHover(vals.reduce((b, p) => (Math.abs(X(p.d) - xs) < Math.abs(X(b.d) - xs) ? p : b), vals[0]));
  };

  return (
    <section className="ti-card ti-tm">
      <h3 className="ti-h">🧭 {cz ? sk("Cesta portfolia") : "Portfolio journey"} {t0s && <span className="muted small">· {lbl(t0s)} – {cz ? sk("dnes") : "today"}</span>}</h3>
      <div className="ti-tm-top">
        {last && <div><span>{cz ? sk("Hodnota dnes") : "Value today"}</span><b>{fmtMoney(last.v, ccy, lang, 0)}</b></div>}
        {Number.isFinite(depNow) && <div><span>{useInv ? (cz ? sk("Zaplaceno za držené akcie") : "Cost of holdings") : (cz ? sk("Vloženo (vklady − výběry)") : "Net deposits")}</span><b>{fmtMoney(depNow, ccy, lang, 0)}</b></div>}
        {last && Number.isFinite(depNow) && <div><span>{cz ? sk("Rozdíl") : "Difference"}</span><b className={tone(last.v - depNow)}>{fmtSignedMoney(last.v - depNow, ccy, lang, 0)}</b></div>}
      </div>
      {hasChart && (
        <div className="ti-tm-chart">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={(e) => onMove(e.touches[0] ? { currentTarget: e.currentTarget, clientX: e.touches[0].clientX } : e)}>
            <defs><linearGradient id="tiTmFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2aa8ff" stopOpacity=".35" /><stop offset="1" stopColor="#2aa8ff" stopOpacity="0" /></linearGradient></defs>
            {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} className="ti-grid" />)}
            {step && <path d={step} className="ti-dep" />}
            {vals.length >= 2 && <><path d={`${path(vals)}L${X(last.d).toFixed(1)},${H - P}L${X(vals[0].d).toFixed(1)},${H - P}Z`} fill="url(#tiTmFill)" /><path d={path(vals)} className="ti-val" /></>}
            {hover && <line x1={X(hover.d)} x2={X(hover.d)} y1={P} y2={H - P} className="ti-cross" />}
          </svg>
          {hover && <span className="ti-dot-h" style={{ left: `${(X(hover.d) / W) * 100}%`, top: `${(Y(hover.v) / H) * 190}px` }} />}
          <div className="ti-ticks">{ticks.map((m, i) => i % every === 0 && <span key={m} style={{ left: `${(X(`${m}-01`) / W) * 100}%` }}>{names[Number(m.slice(5)) - 1]}{m.endsWith("-01") ? ` ${m.slice(2, 4)}` : ""}</span>)}</div>
          {hover && <div className="ti-tip">{fmtDate(hover.d, lang)} · <b>{fmtMoney(hover.v, ccy, lang, 0)}</b></div>}
          <div className="ti-legend">
            {vals.length >= 2 && <span><i className="val" />{cz ? sk("Hodnota portfolia") : "Portfolio value"}</span>}
            {step && <span><i className="dep" />{useInv ? (cz ? sk("Zaplaceno (nákupní cena)") : "Cost") : (cz ? sk("Vložené peníze") : "Money put in")}</span>}
          </div>
        </div>
      )}
      {vals.some((x) => x.bf) && <p className="muted tiny ti-note">{cz ? sk("Starší hodnoty jsou dopočítané z nákupů a prodejů ve výpisu a historických cen akcií a měn (orientačně, bez hotovosti a poplatků). Od začátku používání aplikace jde o skutečně zaznamenané hodnoty.") : "Older values are rebuilt from the statement and historical prices (approximate)."}</p>}
      {showValue && vals.length < 30 && !vals.some((x) => x.bf) && <p className="muted tiny ti-note">{cz ? sk`Hodnotu portfolia si aplikace zapisuje každý den${vals[0] ? sk` (od ${fmtDate(vals[0].d, lang)})` : ""} – čára se bude prodlužovat.` : "Value is recorded daily from now on."}</p>}
      {!flowMonths.length && <p className="muted tiny ti-note">{cz ? sk("Vklady a dividendy po měsících se ukážou po novém nahrání výpisu z XTB.") : "Re-upload the statement to see deposits and dividends by month."}</p>}
      {moments.length > 0 && (
        <>
          <h4 className="mini-title" style={{ marginTop: 12 }}>{cz ? sk("Klíčové okamžiky") : "Key moments"}</h4>
          <ol className="ti-tl">
            {moments.map((m) => (
              <li key={m.title}>
                <span className="ti-tl-ic">{m.ic}</span>
                <div className="ti-tl-body">
                  <div className="ti-tl-head"><b>{m.title}</b><span className="ti-tl-when">{lbl(m.when)}</span></div>
                  <div><span className={m.t || ""}>{m.main}</span>{m.sub && <span className="muted small"> · {m.sub}</span>}</div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

export default function TradesInsights({ portfolio, broker, quotes, sectorOverrides, trades, ccy, lang, pfHistory }) {
  const cz = lang !== "en";
  const accounts = portfolio.brokers || {};
  const sub = { brokers: broker === "all" ? accounts : accounts[broker] ? { [broker]: accounts[broker] } : {} };
  const { rows, total } = buildOverview(sub, quotes, ccy, sectorOverrides);
  if (!rows.length && !trades.length) return <p className="muted">{cz ? sk("Zatím tu nejsou žádná data – nahrajte výpis od brokera.") : "No data yet."}</p>;
  return (
    <div className="ti">
      <TimeMachine accounts={sub.brokers} history={pfHistory} showValue={broker === "all" || Object.keys(accounts).length === 1} trades={trades} ccy={ccy} lang={lang} />
      <MonthMap trades={trades} ccy={ccy} lang={lang} />
      <Movers rows={rows} trades={trades} ccy={ccy} lang={lang} />
      <Sectors rows={rows} total={total} ccy={ccy} lang={lang} />
      <Weights rows={rows} total={total} ccy={ccy} lang={lang} />
    </div>
  );
}
