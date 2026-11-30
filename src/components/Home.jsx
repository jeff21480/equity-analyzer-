import { useEffect, useMemo, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtPct, tone } from "../lib/format.js";
import { exchangeOf, getOhlc, getLogos, quoteSymbol } from "../data/provider.js";
import MiniArea from "./MiniArea.jsx";
import RowMenu from "./RowMenu.jsx";
import { brokerById } from "../brokers/index.js";
import { fmtNum, parseNum } from "../lib/format.js";
import TickerLogo from "./TickerLogo.jsx";
import { MAG7, EXCHANGES } from "../data/markets.js";
import { upcomingClosures } from "../data/holidays.js";

// Home: stocks from imported statements first (automatic), then the watchlist.
export default function Home({ portfolio, watchTickers, setWatchTickers, quotes, fundamentals, saved, onOpen, buyLevels = {}, setBuyLevel, notes = {}, setNote, alerts = {}, setAlert, onValuate, lang, t }) {
  const H = t.home;
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: null, dir: -1 });
  const [editing, setEditing] = useState(null);

  // holdings across brokers, one tile per ticker
  const holdings = useMemo(() => {
    const m = new Map();
    for (const [id, a] of Object.entries(portfolio.brokers || {})) {
      const acc = { ...a, __id: id };
      for (const p of acc.positions || []) {
        if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, name: p.name, symbol: quoteSymbol(p), currency: p.currency, brokers: [] });
        const h = m.get(p.ticker);
        if (!h.brokers.includes(acc.__id)) h.brokers.push(acc.__id);
      }
    }
    return [...m.values()];
  }, [portfolio]);

  const fair = {};
  for (const s of saved) {
    const k = (s.ticker || s.name || "").toUpperCase().replace(/\.(US)$/, "");
    if (k && !fair[k]) fair[k] = s;
  }

  const heldSet = new Set(holdings.map((h) => h.ticker));
  const watchOnly = watchTickers.filter((tk) => !heldSet.has(tk));
  const shown = new Set([...heldSet, ...watchOnly]);
  // order: my holdings → my watchlist → Magnificent 7 (always present)
  const tiles = [
    ...holdings.map((h) => ({ ...h, held: true })),
    ...watchOnly.map((tk) => ({ ticker: tk, symbol: tk, name: MAG7.find((m) => m.ticker === tk)?.name, held: false })),
    ...MAG7.filter((m) => !shown.has(m.ticker)).map((m) => ({ ticker: m.ticker, symbol: m.ticker, name: m.name, mag7: true })),
  ];

  const [logos, setLogos] = useState({});
  const logoKey = tiles.map((x) => x.symbol).join(",");
  useEffect(() => {
    if (logoKey) getLogos(logoKey.split(",")).then(setLogos);
  }, [logoKey]);

  const [history, setHistory] = useState({});
  const quotesReady = Object.keys(quotes).length > 0;
  useEffect(() => {
    if (!logoKey || !quotesReady) return;
    const prices = Object.fromEntries(Object.entries(quotes).map(([k, q]) => [k, q.price]));
    // the free data plan sends a few charts per minute → ask again for the missing ones
    const all = logoKey.split(",");
    let alive = true, tries = 0, timer;
    const load = (list) => getOhlc(list, prices).then((h) => {
      if (!alive) return;
      setHistory((prev) => ({ ...prev, ...h }));
      const still = list.filter((s) => !(h[s] && h[s].length));
      if (still.length && tries++ < 8) timer = setTimeout(() => load(still), 65_000);
    });
    load(all);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logoKey, quotesReady]);

  const [openAdd, setOpenAdd] = useState(false);
  const [openSearch, setOpenSearch] = useState(false);
  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (tk && !watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
    setOpenAdd(false);
  }

  const gainers = tiles.filter((x) => quotes[x.symbol]?.changePct > 0).length;
  const losers = tiles.filter((x) => quotes[x.symbol]?.changePct < 0).length;

  // enrich, filter, sort
  const enriched = tiles.map((it) => {
    const q = quotes[it.symbol];
    const f = fundamentals[it.symbol] || {};
    const fv = fair[String(it.ticker).toUpperCase()] || fair[String(it.ticker).toUpperCase().replace(/\.[A-Z]+$/, "")];
    const price = q?.price;
    const hist = history[it.symbol];
    const month = hist && hist.length > 1 ? (hist[hist.length - 1][3] / hist[0][0] - 1) * 100 : NaN;
    const de = daysUntil(f.nextEarnings);
    return {
      ...it, q, f, fv, price, day: q?.changePct, month,
      up: fv && price ? (fv.base / price - 1) * 100 : NaN,
      earnSoon: de >= 0 && de <= 5, // show the earnings badge only in the last 5 days
      earnDays: de,
      name: it.name || q?.name,
    };
  });
  const ql = query.trim().toLowerCase();
  let rowsView = ql ? enriched.filter((x) => x.ticker.toLowerCase().includes(ql) || String(x.name || "").toLowerCase().includes(ql)) : enriched;
  if (sort.key) {
    const val = (x) => ({ name: x.name || x.ticker, price: x.price, fv: Number.isFinite(x.up) ? x.up : -Infinity, day: x.day, month: x.month, buy: buyLevels[x.ticker] ? (buyLevels[x.ticker] / x.price - 1) * 100 : -Infinity })[sort.key];
    rowsView = [...rowsView].sort((a, b) => {
      const va = val(a), vb = val(b);
      if (typeof va === "string") return va.localeCompare(vb) * sort.dir;
      return ((Number.isFinite(va) ? va : -Infinity) - (Number.isFinite(vb) ? vb : -Infinity)) * sort.dir;
    });
  }

  const closures = upcomingClosures(EXCHANGES, 3);
  const when = (c) => {
    const d = new Date(c.date + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
    return c.inDays === 0 ? `${H.todayCap} (${d})` : c.inDays === 1 ? `${H.tomorrowCap} (${d})` : d;
  };

  return (
    <>
    {closures.length > 0 && (
      <div className="closure-box">
        {closures.map((c, i) => (
          <div key={i} className="closure-row">
            <span className="closure-ico" aria-hidden="true">{c.closed ? "⛔" : "⏰"}</span>
            <span>
              <b>{when(c)}</b>{" "}
              {c.closed ? H.exClosed(c.ex.label) : H.exEarly(c.ex.label, c.early)}
              {" – "}{c.name[lang] || c.name.cz}
            </span>
          </div>
        ))}
        <div className="muted tiny" style={{ marginTop: 4 }}>{H.holidayNote}</div>
      </div>
    )}
    <section className="card">

      {/* compact toolbar: small buttons; the input appears only after a tap */}
      <div className="wl-mini">
        <button className={`wl-mini-btn add ${openAdd ? "on" : ""}`} onClick={() => setOpenAdd((v) => !v)}>＋ {lang === "en" ? "Add" : "Přidat"}</button>
      </div>
      {openAdd && (
        <form className="wl-add wl-pop" onSubmit={add}>
          <input autoFocus value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder={t.tickerPh} aria-label={t.addTicker} />
          <button className="btn" type="submit" disabled={!input.trim()}>{lang === "en" ? "Add" : "Přidat"}</button>
        </form>
      )}

      {!tiles.length ? (
        <p className="muted">{H.emptyWatch}</p>
      ) : (
        <div className="wl-table">
          <div className="wl-head">
            <span />
            {[["name", H.colTitle], ["price", H.colPrice], ["fv", lang === "en" ? "Fair price" : "Férová cena"], ["day", H.colDay], ["month", H.colMonth]].map(([k, label]) => (
              <button key={k} className={`wl-h wl-h-${k} ${sort.key === k ? "sorted" : ""}`} onClick={() => setSort((x) => ({ key: k, dir: x.key === k ? -x.dir : -1 }))}>
                {label}{sort.key === k ? (sort.dir < 0 ? " ↓" : " ↑") : ""}
              </button>
            ))}
            <span />
          </div>
          <ul className="wl-list">
            {rowsView.map((it) => {
              const lvl = buyLevels[it.ticker];
              const inZone = Number.isFinite(lvl) && Number.isFinite(it.price) && it.price <= lvl;
              const dist = Number.isFinite(lvl) && Number.isFinite(it.price) ? (lvl / it.price - 1) * 100 : NaN;
              // price is above the buy level but within 1 % of it
              const nearZone = !inZone && Number.isFinite(dist) && dist > -1;
              const above = Number.isFinite(lvl) && Number.isFinite(it.price) ? (it.price / lvl - 1) * 100 : NaN;
              return (
                <li key={it.ticker} className={`wl-row2 ${inZone ? "in-zone" : nearZone ? "near-zone" : ""}`}>
                  <TickerLogo ticker={it.ticker} name={it.name} url={logos[it.symbol]} />
                  <div className="wl-id clickable" role="button" tabIndex={0} onClick={() => onOpen({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency }, it.q)} onKeyDown={(e) => e.key === "Enter" && onOpen({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency }, it.q)}>
                    <div className="wl-company">{it.name || it.ticker}</div>
                    <div className="sub">
                      {it.ticker} · {exchangeOf(it.symbol, it.q)}
                      {it.held && <span className="held-badge">{H.inPortfolio}</span>}
                      {it.mag7 && <span className="mag7-badge" title="Magnificent 7">Mag 7</span>}
                    </div>
                    {inZone && (
                      <div className="wl-buy in" title={`${H.colBuy}: ${fmtMoney(lvl, "", lang)}`}>🎯 <b><span className="wl-long">{H.inZone}</span><span className="wl-short">{lang === "en" ? "buy" : "nákup"}</span></b><span className="wl-earn-in"> · {fmtMoney(lvl, it.q?.currency || "", lang)}</span></div>
                    )}
                    {nearZone && (
                      <div className="wl-buy near" title={`${H.colBuy}: ${fmtMoney(lvl, "", lang)}`}>🔔 <b className="wl-long">{lang === "en" ? "Near buy price" : "Blízko nákupní ceny"} </b><span>+{fmtPct(above, lang, 1, false)}</span><span className="wl-earn-in"> · {fmtMoney(lvl, it.q?.currency || "", lang)}</span></div>
                    )}
                    {it.earnSoon && (
                      <div className="wl-earn soon">
                        📣 <b><span className="wl-earn-lbl">{t.earningsShort} </span>{it.earnDays === 0 ? t.home.earnToday : it.earnDays === 1 ? t.home.earnTomorrow : t.home.earnIn.replace("{n}", it.earnDays)}</b>
                        <span className="wl-earn-in"> · {fmtDate(it.f.nextEarnings, lang)}</span>
                      </div>
                    )}
                  </div>
                  <div className="wl-price-c">
                    <div className="wl-price">{it.q ? fmtMoney(it.price, it.q.currency || it.currency || "", lang) : "—"}</div>


                  </div>
                  <div className="wl-fv-c" title={it.fv ? `${it.fv.modelName || ""} · ${it.fv.date || ""}` : (lang === "en" ? "Not valued yet – use the Fair price tab" : "Zatím neoceněno – spočítejte v záložce Férová cena")}>
                    {it.fv && Number.isFinite(it.fv.base) ? (
                      <>
                        <div className="wl-fv-v">{fmtMoney(it.fv.base, "", lang, it.fv.base < 100 ? 2 : 0)}</div>
                        {Number.isFinite(it.up) && <div className={`wl-fv-p ${it.up >= 0 ? "up" : "down"}`}>{it.up >= 0 ? "▲" : "▼"}{fmtPct(Math.abs(it.up), lang, 0, false).replace(" ", "")}</div>}
                      </>
                    ) : <span className="muted">—</span>}
                  </div>
                  <div className="wl-day-c">
                    <span className={`day-pill ${tone(it.day)}`}>{Number.isFinite(it.day) ? `${it.day > 0 ? "↑" : it.day < 0 ? "↓" : ""} ${fmtPct(Math.abs(it.day), lang, 1, false)}` : "—"}</span>
                  </div>
                  <div className="wl-month-c">
                    <MiniArea values={(history[it.symbol] || []).map((c) => c[3])} baseline={history[it.symbol]?.[0]?.[0]} width={140} height={40} />
                    <span className={`day-pill small ${tone(it.month)}`}>{Number.isFinite(it.month) ? `${it.month > 0 ? "↑" : "↓"} ${fmtPct(Math.abs(it.month), lang, 1, false)}` : ""}</span>
                  </div>
                  <div className="wl-act">
                    {(notes[it.ticker]?.thesis || notes[it.ticker]?.note) && <span className="row-ico" title={notes[it.ticker].thesis || notes[it.ticker].note}>📝</span>}
                    {alerts[it.ticker] && <span className="row-ico" title={H.alertSet}>🔔</span>}
                    <RowMenu
                      it={it}
                      note={notes[it.ticker]}
                      alert={alerts[it.ticker]}
                      onSaveNote={(n) => setNote(it.ticker, n.thesis || n.note ? n : null)}
                      onSaveAlert={(a) => setAlert(it.ticker, a ? { ...a, symbol: it.symbol } : null)}
                      onBuyLevel={() => setEditing(it.ticker)}
                      onValuate={() => onValuate({ ticker: it.ticker, name: it.name, currency: it.q?.currency || it.currency || "USD", price: it.price })}
                      onRemove={!it.held && !it.mag7 ? () => setWatchTickers(watchTickers.filter((x) => x !== it.ticker)) : null}
                      brokerName={(id) => brokerById(id)?.name || id}
                      t={t}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {editing && (
            <div className="modal-backdrop" onClick={() => setEditing(null)}>
              <div className="modal card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <div className="section-head">
                  <h2 style={{ fontSize: 17 }}>{H.colBuy} – {editing}</h2>
                  <button className="wl-x" onClick={() => setEditing(null)} aria-label="×">×</button>
                </div>
                <form className="auth-form" onSubmit={(e) => { e.preventDefault(); const v = parseNum(e.currentTarget.elements.lvl.value); setBuyLevel(editing, Number.isFinite(v) && v > 0 ? v : null); setEditing(null); }}>
                  <label>{H.buyQuestion}<input name="lvl" autoFocus defaultValue={Number.isFinite(buyLevels[editing]) ? String(buyLevels[editing]) : ""} inputMode="decimal" placeholder={H.buyPh} /></label>
                  <div className="muted tiny">{H.buyHelp}</div>
                  <button className="btn" type="submit">{t.rowMenu.save}</button>
                </form>
              </div>
            </div>
          )}
          {query && !rowsView.length && <p className="muted small" style={{ padding: 12 }}>{H.noMatch}</p>}
        </div>
      )}
    </section>
    </>
  );
}
