import { useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { sectorLabel } from "../lib/sectors.js";
import { fmtMoney, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";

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
  const names = cz ? MONTHS_CZ : MONTHS_EN;
  const lbl = (k) => `${names[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
  const short = (v) => {
    const a = Math.abs(v);
    const s = v < 0 ? "−" : "+";
    return a >= 1e6 ? `${s}${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}${Math.round(a / 1e3)}k` : `${s}${Math.round(a)}`;
  };
  return (
    <section className="ti-card">
      <h3 className="ti-h">🗓️ {cz ? "Mapa měsíců" : "Month map"} <span className="muted small">{cz ? "· uzavřené obchody, výsledek v penězích" : "· closed trades, result in money"}</span></h3>
      <div className="ti-kpis">
        <div><span>{cz ? "Nejlepší měsíc" : "Best month"}</span><b className="up">{fmtSignedMoney(best[1], ccy, lang, 0)}</b><em>{lbl(best[0])}</em></div>
        <div><span>{cz ? "Nejhorší měsíc" : "Worst month"}</span><b className={tone(worst[1])}>{fmtSignedMoney(worst[1], ccy, lang, 0)}</b><em>{lbl(worst[0])}</em></div>
        <div><span>{cz ? "Průměr na měsíc" : "Monthly average"}</span><b className={tone(avg)}>{fmtSignedMoney(avg, ccy, lang, 0)}</b><em>{cz ? `z ${vals.length} měsíců s obchody` : `${vals.length} months traded`}</em></div>
        <div><span>{cz ? "V plusu" : "Positive"}</span><b>{pos} / {vals.length}</b><div className="ti-ratio"><i style={{ width: `${(pos / vals.length) * 100}%` }} /></div></div>
      </div>
      <div className="ti-map-wrap">
        <div className="ti-map">
          <div className="ti-mh" />
          {names.map((n) => <div key={n} className="ti-mh">{n}</div>)}
          <div className="ti-mh">{cz ? "Rok" : "Year"}</div>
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
      <div className="ti-mv-head">{kind === "up" ? (cz ? "🚀 Tahouni" : "🚀 Lifted") : (cz ? "⚓ Brzdy" : "⚓ Dragged")}</div>
      {items.length ? items.map((x) => (
        <div key={x.tk} className="ti-mv-row">
          <b>{x.tk}</b>
          <div className="ti-mv-bar"><i style={{ width: `${Math.max(4, (Math.abs(x.v) / max) * 100)}%` }} /></div>
          <span className={tone(x.v)}>{fmtSignedMoney(x.v, ccy, lang, 0)}</span>
        </div>
      )) : <p className="muted small">{cz ? "Nic tu není." : "Nothing here."}</p>}
    </div>
  );
  return (
    <section className="ti-card">
      <div className="ti-h-row">
        <h3 className="ti-h">⚖️ {cz ? "Tahouni a brzdy" : "Lifted & dragged"}</h3>
        <div className="ti-seg">
          <button className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>{cz ? "Celkem" : "Total"}</button>
          <button className={mode === "day" ? "on" : ""} onClick={() => setMode("day")}>{cz ? "Dnes" : "Today"}</button>
        </div>
      </div>
      <p className="muted small ti-note">{mode === "all" ? (cz ? "Otevřené pozice (nerealizovaný zisk) + už uzavřené obchody dohromady, podle akcie." : "Open positions plus closed trades, per stock.") : (cz ? "Dnešní pohyb otevřených pozic." : "Today's move of open positions.")}</p>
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
      <h3 className="ti-h">🧩 {cz ? "Sektory a jejich výsledek" : "Sectors and their result"}</h3>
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
      <h3 className="ti-h">⏳ {cz ? "Při nákupu × dnes" : "At purchase × today"}</h3>
      <p className="muted small ti-note">{cz ? "Jakou váhu měla akcie, když jste ji koupil (podle zaplacené částky), a jakou má dnes. Příspěvek = o kolik procent pohnula celým portfoliem." : "Weight by amount paid vs weight today; contribution = effect on the whole portfolio."}</p>
      <div className="table-wrap">
        <table className="positions ti-w">
          <thead><tr>
            <th>{cz ? "Akcie" : "Stock"}</th>
            <th>{cz ? "Váha: nákup → dnes" : "Weight: buy → now"}</th>
            <th className="num">{cz ? "Příspěvek" : "Contribution"}</th>
            <th className="num">{cz ? "z toho měna" : "of which FX"}</th>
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
      {list.length > 10 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? "Zobrazit méně" : "Show less") : (cz ? `Zobrazit všech ${list.length}` : `Show all ${list.length}`)}</button>}
    </section>
  );
}

export default function TradesInsights({ portfolio, broker, quotes, sectorOverrides, trades, ccy, lang }) {
  const cz = lang !== "en";
  const accounts = portfolio.brokers || {};
  const sub = { brokers: broker === "all" ? accounts : accounts[broker] ? { [broker]: accounts[broker] } : {} };
  const { rows, total } = buildOverview(sub, quotes, ccy, sectorOverrides);
  if (!rows.length && !trades.length) return <p className="muted">{cz ? "Zatím tu nejsou žádná data – nahrajte výpis od brokera." : "No data yet."}</p>;
  return (
    <div className="ti">
      <MonthMap trades={trades} ccy={ccy} lang={lang} />
      <Movers rows={rows} trades={trades} ccy={ccy} lang={lang} />
      <Sectors rows={rows} total={total} ccy={ccy} lang={lang} />
      <Weights rows={rows} total={total} ccy={ccy} lang={lang} />
    </div>
  );
}
