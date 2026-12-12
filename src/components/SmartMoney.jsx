import { useEffect, useMemo, useState } from "react";
import { INVESTORS } from "../data/investors.js";
import { getFresh, getInsiders, getSuperinvestor, quoteSymbol } from "../data/provider.js";
import { fmtDate, fmtNum, fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];
const OTHER = "#6b6880";

function usd(v, lang) {
  const a = Math.abs(v);
  const cz = lang !== "en";
  if (a >= 1e12) return `${fmtNum(v / 1e12, lang, 2)} ${cz ? sk("bil.") : "T"} $`;
  if (a >= 1e9) return `${fmtNum(v / 1e9, lang, 1)} ${cz ? sk("mld.") : "B"} $`;
  if (a >= 1e6) return `${fmtNum(v / 1e6, lang, 1)} ${cz ? sk("mil.") : "M"} $`;
  if (a >= 1e3) return `${fmtNum(v / 1e3, lang, 0)} ${cz ? sk("tis.") : "K"} $`;
  return `${fmtNum(v, lang, 0)} $`;
}
const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const label = (h) => h.ticker || h.name;

export default function SmartMoney({ portfolio, watchTickers, setWatchTickers, lang, t, toast }) {
  const S = t.smart;
  const [view, setView] = useState("investors"); // investors | buying | insiders
  const [data, setData] = useState({}); // cik -> result
  const [status, setStatus] = useState("idle"); // idle | loading | ready | not_configured
  const [open, setOpen] = useState(null);
  const [query, setQuery] = useState("");
  // fast filings (13D/13G, Form 4) – loaded right away so the list can flag fresh buys
  const [fresh, setFresh] = useState({ loading: true });
  const [freshFor, setFreshFor] = useState(null); // cik filter in the "fresh" view
  useEffect(() => {
    let alive = true;
    getFresh(INVESTORS.map((i) => i.cik)).then((r) => alive && setFresh({ loading: false, ...r })).catch(() => alive && setFresh({ loading: false, error: "failed" }));
    return () => { alive = false; };
  }, []);
  // investors with a buy / new stake in the last 30 days
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const recentBuys = {};
  for (const [cik, items] of Object.entries(fresh.fresh || {})) {
    const n = items.filter((x) => x.date >= since30 && (x.kind === "stake" || x.type === "buy")).length;
    if (n) recentBuys[cik.replace(/^0+/, "")] = n;
  }
  const freshCount = Object.values(recentBuys).reduce((a, b) => a + b, 0);

  useEffect(() => {
    setStatus("loading");
    let cancelled = false;
    (async () => {
      const results = {};
      // a few at a time to stay well under the SEC rate limit
      for (let i = 0; i < INVESTORS.length; i += 3) {
        const batch = await Promise.all(INVESTORS.slice(i, i + 3).map((inv) => getSuperinvestor(inv.cik).catch(() => ({ error: "failed" }))));
        if (cancelled) return;
        if (batch.some((r) => r.error === "not_configured")) { setStatus("not_configured"); return; }
        batch.forEach((r, j) => { results[INVESTORS[i + j].cik] = r; });
        setData({ ...results });
      }
      setStatus("ready");
    })();
    return () => { cancelled = true; };
  }, []);

  const list = INVESTORS
    .map((inv) => ({ ...inv, d: data[inv.cik] }))
    .filter((x) => !query || `${x.person} ${x.fund}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (b.d?.total || 0) - (a.d?.total || 0));

  function addToWatch(holdings) {
    const tks = holdings.map((h) => h.ticker).filter(Boolean);
    const next = [...new Set([...watchTickers, ...tks])];
    setWatchTickers(next);
    toast(S.added(next.length - watchTickers.length));
  }

  const notReady = status === "not_configured";

  return (
    <section className="card smart">
      <div className="section-head">
        <div>
          <h2>{S.title}</h2>
          <div className="muted small">{S.desc}</div>
        </div>
        <div className="seg">
          {["investors", "fresh", "buying", "insiders"].map((k) => (
            <button key={k} className={view === k ? "active" : ""} onClick={() => { setView(k); setOpen(null); setFreshFor(null); }}>{S.views[k]}{k === "fresh" && freshCount > 0 && <span className="fresh-dot">{freshCount}</span>}</button>
          ))}
        </div>
      </div>

      {notReady && <div className="hint-box" style={{ marginBottom: 12 }}>{S.notConfigured}</div>}

      {view === "investors" && !open && (
        <>
          <div className="wl-toolbar">
            <div className="wl-search"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={S.search} /></div>
          </div>
          <div className="si-list">
            <div className="si-head">
              <span>#</span><span>{S.colInvestor}</span><span className="num">{S.colAum}</span><span className="num">{S.colPos}</span><span>{S.colTop}</span><span>{S.colActivity}</span><span />
            </div>
            {list.map((x, i) => (
              <button key={x.cik} className="si-row" onClick={() => x.d && !x.d.error && setOpen(x.cik)} disabled={!x.d || x.d.error}>
                <span className="si-rank">{i + 1}</span>
                <span className="si-who">
                  <span className="si-av" aria-hidden="true">{initials(x.person)}</span>
                  <span>
                    <b>{x.person}</b>
                    {recentBuys[x.cik.replace(/^0+/, "")] > 0 && (
                      <span className="fresh-flag" role="link" tabIndex={0} title={lang === "en" ? "Large buy reported in the last 30 days – click for details" : sk("V posledních 30 dnech ohlásil velký nákup – klikněte pro detail")}
                        onClick={(e) => { e.stopPropagation(); setFreshFor(x.cik); setView("fresh"); setOpen(null); }}>
                        🔔 {lang === "en" ? "New buy" : sk("Nový nákup")}
                      </span>
                    )}
                    <span className="sub">{x.fund} · {sk(x.style[lang] || x.style.cz)}</span>
                  </span>
                </span>
                <span className="num strong">{x.d?.total ? usd(x.d.total, lang) : x.d?.error || notReady || status === "ready" ? "—" : <span className="skeleton" />}</span>
                <span className="num">{x.d?.positions ?? ""}</span>
                <span className="si-chips">{(x.d?.holdings || []).slice(0, 3).map((h) => <span key={h.cusip} className="chip">{label(h)}</span>)}</span>
                <span className="si-act">
                  {x.d?.activity && (
                    <>
                      <span className="up">+{x.d.activity.new + x.d.activity.add}</span>
                      <span className="down">−{x.d.activity.trim + x.d.activity.sold}</span>
                    </>
                  )}
                </span>
                <span className="link-arrow">→</span>
              </button>
            ))}
          </div>
          <p className="muted tiny" style={{ marginTop: 10 }}>{S.lagNote}</p>
        </>
      )}

      {view === "investors" && open && data[open] && (
        <InvestorDetail inv={INVESTORS.find((x) => x.cik === open)} d={data[open]} onBack={() => setOpen(null)} onAdd={addToWatch} lang={lang} S={S} />
      )}

      {view === "buying" && <WhatTheyBuy data={data} lang={lang} S={S} onAdd={addToWatch} loading={status === "loading"} />}

      {view === "fresh" && <Fresh lang={lang} state={fresh} only={freshFor} onAll={() => setFreshFor(null)} onAdd={(tks) => addToWatch(tks.map((ticker) => ({ ticker })))} />}
      {view === "insiders" && <Insiders portfolio={portfolio} watchTickers={watchTickers} lang={lang} S={S} />}
    </section>
  );
}

function InvestorDetail({ inv, d, onBack, onAdd, lang, S }) {
  const top = d.holdings.slice(0, 7);
  const rest = 100 - top.reduce((s, h) => s + h.weight, 0);
  const segs = [...top.map((h, i) => ({ k: h.cusip, label: label(h), w: h.weight, c: COLORS[i] })), ...(rest > 0.5 ? [{ k: "other", label: S.other, w: rest, c: OTHER }] : [])];
  const a = d.activity;
  const tot = a.bought + a.soldValue || 1;
  const badge = { new: S.chNew, add: S.chAdd, trim: S.chTrim, same: "", sold: S.chSold };
  return (
    <div>
      <button className="link-btn" onClick={onBack}>← {S.back}</button>
      <div className="si-hero">
        <span className="si-av big" aria-hidden="true">{initials(inv.person)}</span>
        <div>
          <h2 style={{ margin: 0 }}>{inv.person}</h2>
          <div className="muted small">{d.name} · {sk(inv.style[lang] || inv.style.cz)}</div>
          <div className="si-aum">{usd(d.total, lang)} <span className="muted small">{S.asOf(fmtDate(d.period, lang), fmtDate(d.filed, lang))}</span></div>
        </div>
        <div className="si-stats">
          <div><span className="muted tiny">{S.colPos}</span><b>{d.positions}</b></div>
          <div><span className="muted tiny">{S.top5}</span><b>{fmtPct(d.top5, lang, 1, false)}</b></div>
          <div><span className="muted tiny">{S.valueChange}</span><b className={d.total >= d.prevTotal ? "up" : "down"}>{d.prevTotal ? fmtPct((d.total / d.prevTotal - 1) * 100, lang, 1) : "—"}</b></div>
        </div>
      </div>

      <div className="si-grid">
        <div className="panel">
          <h3 className="card-title">{S.allocation}</h3>
          <div className="alloc-bar" role="img" aria-label={S.allocation}>
            {segs.map((s) => <span key={s.k} style={{ width: `${s.w}%`, background: s.c }} title={`${s.label} ${fmtPct(s.w, lang, 1, false)}`} />)}
          </div>
          <ul className="alloc-legend">
            {segs.map((s) => (
              <li key={s.k}><i style={{ background: s.c }} /><span>{s.label}</span><b>{fmtPct(s.w, lang, 1, false)}</b></li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 className="card-title">{S.activityTitle(d.prevPeriod ? fmtDate(d.prevPeriod, lang) : "—", fmtDate(d.period, lang))}</h3>
          <div className="flow-bar"><span className="b" style={{ width: `${(a.bought / tot) * 100}%` }} /><span className="s" /></div>
          <div className="flow-legend">
            <span><i className="b" /> {S.bought}: <b>{usd(a.bought, lang)}</b></span>
            <span><i className="s" /> {S.soldV}: <b>{usd(a.soldValue, lang)}</b></span>
          </div>
          <div className="act-grid">
            <div><b className="up">{a.new}</b><span>{S.chNew}</span></div>
            <div><b className="up">{a.add}</b><span>{S.chAdd}</span></div>
            <div><b className="down">{a.trim}</b><span>{S.chTrim}</span></div>
            <div><b className="down">{a.sold}</b><span>{S.chSold}</span></div>
          </div>
          <p className="muted tiny">{S.flowNote}</p>
        </div>
      </div>

      <div className="section-head" style={{ marginTop: 16 }}>
        <h3 className="card-title" style={{ margin: 0 }}>{S.holdings}</h3>
        <button className="btn small" onClick={() => onAdd(d.holdings.slice(0, 10))}>☆ {S.follow10}</button>
      </div>
      <div className="table-wrap">
        <table className="positions">
          <thead><tr><th>{S.colStock}</th><th className="num">{S.colWeight}</th><th className="num">{S.colValue}</th><th className="num">{S.colShares}</th><th>{S.colChange}</th></tr></thead>
          <tbody>
            {[...d.holdings, ...d.sold].map((h) => (
              <tr key={h.cusip + h.change}>
                <td><div className="tk">{h.ticker || "—"}</div><div className="sub">{h.name}</div></td>
                <td className="num">{h.change === "sold" ? "—" : fmtPct(h.weight, lang, 1, false)}</td>
                <td className="num">{h.change === "sold" ? "—" : usd(h.value, lang)}</td>
                <td className="num">{h.change === "sold" ? fmtNum(h.shares, lang, 0) : fmtNum(h.shares, lang, 0)}</td>
                <td>{badge[h.change] && <span className={`ch-badge ${h.change}`}>{badge[h.change]}{h.change === "add" || h.change === "trim" ? ` ${fmtPct((h.shares / h.prevShares - 1) * 100, lang, 0)}` : ""}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WhatTheyBuy({ data, lang, S, onAdd, loading }) {
  const rows = useMemo(() => {
    const m = new Map();
    for (const inv of INVESTORS) {
      const d = data[inv.cik];
      if (!d || d.error) continue;
      for (const h of d.holdings) {
        if (h.change !== "new" && h.change !== "add") continue;
        const k = h.ticker || h.cusip;
        const cur = m.get(k) || { key: k, ticker: h.ticker, name: h.name, who: [], value: 0 };
        cur.who.push({ person: inv.person, change: h.change });
        cur.value += (h.shares - h.prevShares) * (h.value / (h.shares || 1));
        m.set(k, cur);
      }
    }
    return [...m.values()].sort((a, b) => b.who.length - a.who.length || b.value - a.value).slice(0, 40);
  }, [data]);
  if (!rows.length) return <p className="muted">{loading ? S.loading : S.noneYet}</p>;
  return (
    <>
      <p className="muted small">{S.buyingDesc}</p>
      <div className="table-wrap">
        <table className="positions">
          <thead><tr><th>{S.colStock}</th><th className="num">{S.colInvestors}</th><th>{S.colWho}</th><th className="num">{S.colBought}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td><div className="tk">{r.ticker || "—"}</div><div className="sub">{r.name}</div></td>
                <td className="num strong">{r.who.length}</td>
                <td className="who-cell">{r.who.map((w) => <span key={w.person} className={`ch-badge ${w.change}`}>{w.person}{w.change === "new" ? " ★" : ""}</span>)}</td>
                <td className="num">{usd(r.value, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn small" style={{ marginTop: 10 }} onClick={() => onAdd(rows.slice(0, 10))}>☆ {S.follow10}</button>
      <p className="muted tiny" style={{ marginTop: 8 }}>{S.newStar}</p>
    </>
  );
}

function Insiders({ portfolio, watchTickers, lang, S }) {
  const [state, setState] = useState({ loading: true });
  const [filter, setFilter] = useState("buy");
  const tickers = useMemo(() => {
    const s = new Set();
    for (const acc of Object.values(portfolio.brokers || {})) for (const p of acc.positions || []) if (!/\.(DE|NL|UK|FR|PL|CZ|DK)$/i.test(quoteSymbol(p))) s.add(p.ticker);
    for (const tk of watchTickers) s.add(tk);
    return [...s].slice(0, 20);
  }, [portfolio, watchTickers]);

  useEffect(() => {
    if (!tickers.length) { setState({ loading: false, insiders: {} }); return; }
    setState({ loading: true });
    getInsiders(tickers).then((r) => setState({ loading: false, ...r })).catch(() => setState({ loading: false, error: "failed" }));
  }, [tickers.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.loading) return <p className="muted">{S.loadingInsiders(tickers.length)}</p>;
  if (state.error === "not_configured") return null;
  if (state.error) return <p className="muted">{S.failed}</p>;
  const all = Object.entries(state.insiders || {}).flatMap(([tk, list]) => list.map((x) => ({ ...x, tk })));
  const rows = all.filter((x) => filter === "all" || x.type === filter).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <>
      <div className="section-head" style={{ marginBottom: 8 }}>
        <p className="muted small" style={{ margin: 0 }}>{S.insidersDesc}</p>
        <div className="seg">
          {["buy", "sell", "all"].map((k) => <button key={k} className={filter === k ? "active" : ""} onClick={() => setFilter(k)}>{S.insFilter[k]}</button>)}
        </div>
      </div>
      {!rows.length ? <p className="muted">{S.noInsiders}</p> : (
        <div className="table-wrap">
          <table className="positions">
            <thead><tr><th>{S.colDate}</th><th>{S.colStock}</th><th>{S.colInsider}</th><th>{S.colType}</th><th className="num">{S.colShares}</th><th className="num">{S.colPrice}</th><th className="num">{S.colValue}</th><th /></tr></thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={i}>
                  <td>{fmtDate(x.date, lang)}</td>
                  <td className="tk">{x.tk}</td>
                  <td><div>{x.owner}</div><div className="sub">{x.role}</div></td>
                  <td><span className={`ch-badge ${x.type === "buy" ? "new" : "sold"}`}>{x.type === "buy" ? S.buy : S.sell}</span></td>
                  <td className="num">{fmtNum(x.shares, lang, 0)}</td>
                  <td className="num">{x.price ? `${fmtNum(x.price, lang, 2)} $` : "—"}</td>
                  <td className="num strong">{x.value ? usd(x.value, lang) : "—"}</td>
                  <td><a className="link-btn" href={x.url} target="_blank" rel="noopener noreferrer">SEC ↗</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted tiny" style={{ marginTop: 8 }}>{S.insiderNote}</p>
    </>
  );
}

// "Čerstvé nákupy": what the tracked investors filed in the last ~4 months between 13F reports
function Fresh({ lang, state, only, onAll, onAdd }) {
  const cz = lang !== "en";
  if (state.loading) return <p className="muted">{cz ? sk("Načítám čerstvá podání superinvestorů od SEC…") : "Loading recent investor filings from the SEC…"}</p>;
  if (state.error === "not_configured") return null;
  if (state.error) return <p className="muted">{cz ? sk("Data od SEC se teď nepodařilo načíst. Zkuste to za chvíli.") : "Could not load SEC data. Try again shortly."}</p>;
  const who = Object.fromEntries(INVESTORS.map((i) => [i.cik.replace(/^0+/, ""), i]));
  const rows = Object.entries(state.fresh || {})
    .filter(([cik]) => !only || cik.replace(/^0+/, "") === only.replace(/^0+/, ""))
    .flatMap(([cik, list]) => list.map((x) => ({ ...x, inv: who[cik.replace(/^0+/, "")] })))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const what = (x) => x.kind === "trade"
    ? { cls: x.type === "buy" ? "new" : "sold", txt: x.type === "buy" ? (cz ? sk("Koupil") : "Bought") : (cz ? sk("Prodal") : "Sold") }
    : { cls: x.amended ? "add" : "new", txt: x.amended ? (cz ? sk("Změna podílu > 5 %") : "Stake change > 5 %") : (cz ? sk("Nový podíl > 5 %") : "New stake > 5 %") };
  return (
    <>
      <p className="muted small" style={{ marginTop: 0 }}>
        {cz
          ? sk("Velké nákupy a prodeje superinvestorů za poslední 4 měsíce – dřív než ve čtvrtletní zprávě 13F. Podíl nad 5 % firmy musí ohlásit do pár dní (formulář 13D/13G), obchody vlastníka nad 10 % do 2 pracovních dnů (Form 4). Menší nákupy se objeví až ve čtvrtletní zprávě.")
          : "Large buys and sells by the investors in the last 4 months – before the quarterly 13F. A stake above 5 % must be reported within days (13D/13G), trades of a >10 % owner within 2 business days (Form 4). Smaller buys appear only in the quarterly 13F."}
      </p>
      {only && (
        <p className="small" style={{ margin: "0 0 10px" }}>
          {cz ? sk("Jen ") : "Only "}<b>{who[only.replace(/^0+/, "")]?.person}</b> · <button className="link-btn" style={{ padding: 0 }} onClick={onAll}>{cz ? sk("zobrazit všechny investory") : "show all investors"}</button>
        </p>
      )}
      {!rows.length ? <p className="muted">{cz ? sk("Za poslední 4 měsíce žádné takové podání.") : "No such filings in the last 4 months."}</p> : (
        <ul className="fresh-list">
          {rows.map((x, i) => {
            const w = what(x);
            return (
              <li key={i} className="fresh-row">
                <span className="fr-date">{fmtDate(x.date, lang)}</span>
                <span className="fr-inv"><b>{x.inv?.person || "—"}</b><span className="sub">{x.inv?.fund}</span></span>
                <span className="fr-act"><span className={`ch-badge ${w.cls}`}>{w.txt}</span></span>
                <span className="fr-co">{x.ticker && <span className="tk">{x.ticker}</span>}<span className="sub">{x.company}</span></span>
                <span className="fr-val num strong">{x.value ? usd(x.value, lang) : ""}</span>
                <span className="fr-links">
                  {x.ticker && <button className="link-btn" onClick={() => onAdd([x.ticker])}>＋ Watchlist</button>}
                  <a className="link-btn" href={x.url} target="_blank" rel="noopener noreferrer">SEC ↗</a>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
