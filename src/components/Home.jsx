import { useEffect, useMemo, useRef, useState } from "react";
import { daysUntil, fmtDate, fmtMoney, fmtPct, tone } from "../lib/format.js";
import { exchangeOf, getOhlc, getLogos, quoteSymbol } from "../data/provider.js";
import MiniArea from "./MiniArea.jsx";
import RowMenu from "./RowMenu.jsx";
import { TargetLine, TargetDialog } from "./TargetPrice.jsx";
import { brokerById } from "../brokers/index.js";
import { fmtNum, parseNum } from "../lib/format.js";
import TickerLogo from "./TickerLogo.jsx";
import { assetKind, KIND_ORDER } from "../lib/assetKind.js";
import { WATCH_MARKETS, MAG7, EXCHANGES, exchangeForSymbol, exchangeStatus } from "../data/markets.js";
import { buildOverview } from "../lib/portfolio.js";
import { fmtSignedMoney } from "../lib/format.js";
import { upcomingClosures } from "../data/holidays.js";
import { sk } from "../lib/tr.js";
import ExtLine from "./ExtLine.jsx";
import PlBreakdown from "./PlBreakdown.jsx";

// Home: stocks from imported statements first (automatic), then the watchlist.
// own icons for the list chips (crown / flame / rising chart)
const ICON_CROWN = (
  <svg viewBox="0 0 24 24" width="16" height="16"><defs><linearGradient id="icCr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe27a" /><stop offset="1" stopColor="#e0a020" /></linearGradient></defs>
    <path d="M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5z" fill="url(#icCr)" stroke="#b07810" strokeWidth="1" strokeLinejoin="round" /><circle cx="12" cy="15" r="1.6" fill="#d23c6e" /></svg>
);
const ICON_FLAME = (
  <svg viewBox="0 0 24 24" width="16" height="16"><defs><linearGradient id="icFl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ff3d7f" /><stop offset=".55" stopColor="#ff8a1f" /><stop offset="1" stopColor="#ffd23f" /></linearGradient></defs>
    <path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 0 2 .8 3 1.8 3.3C11 8 10.5 5 12 2z" fill="url(#icFl)" /><path d="M12 13c1.5 1.2 2.2 2.3 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-1.3.9-2.4 2.2-3.6z" fill="#fff3c4" /></svg>
);
const ICON_CHART = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4v16h16" stroke="currentColor" strokeWidth="1.8" opacity=".6" /><path d="M7 15l4-4 3 3 5-6" stroke="#22c58b" strokeWidth="2.2" /><path d="M15.5 8H19v3.5" stroke="#22c58b" strokeWidth="2.2" /></svg>
);

export default function Home({ onFocus, dayPanel, openDayReq = 0, morningNews = null, extraSectors, extraEvents, baseCcy = "CZK", sectorOverrides, portfolio, watchTickers, setWatchTickers, watchOrder = [], setWatchOrder, quotes, fundamentals, saved, onOpen: onOpenRaw, buyLevels = {}, setBuyLevel, targets = {}, setTarget, notes = {}, setNote, alerts = {}, setAlert, onValuate, pfHistory, ccySwitch, lang, t }) {
  const H = t.home;
  const onOpen = (...a) => { if (!editOrderRef.current && !suppressClick.current) onOpenRaw(...a); };
  const editOrderRef = useRef(null);
  const suppressClick = useRef(false); // a long-press drag just ended → ignore the click that follows
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSortRaw] = useState(() => { try { return JSON.parse(localStorage.getItem("ea_watch_sort_v1")) || { key: null, dir: -1 }; } catch { return { key: null, dir: -1 }; } });
  // the chosen sort stays after closing the app (e.g. "by position size" keeps re-ordering itself)
  const setSort = (v) => setSortRaw((x) => { const n = typeof v === "function" ? v(x) : v; try { localStorage.setItem("ea_watch_sort_v1", JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const [editing, setEditing] = useState(null);
  const [tgtEdit, setTgtEdit] = useState(null); // row whose target (sell) price is being edited
  const [list, setList] = useState("fav"); // fav | hot | mine | day
  const [shut, setShut] = useState(true); // big tiles: every visit starts with only the tiles
  useEffect(() => { onFocus?.(!shut); }, [shut]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onFocus?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (openDayReq > 0 && dayPanel) { setList("day"); setShut(false); } }, [openDayReq]); // eslint-disable-line react-hooks/exhaustive-deps
  const [extra, setExtra] = useState(null); // "sectors" | "events" | null – small drawers above the list
  // tiny coin prices (FLOKI 0.00012) → significant digits instead of "0,000"
  const mm = (v) => Math.abs(v) > 0 && Math.abs(v) < 1
    ? v.toLocaleString(lang === "en" ? "en-US" : sk("cs-CZ"), { maximumSignificantDigits: 4 })
    : v.toLocaleString(lang === "en" ? "en-US" : sk("cs-CZ"), { minimumFractionDigits: v < 10 ? 3 : 2, maximumFractionDigits: v < 10 ? 3 : 2 });
  const [sortOpen, setSortOpen] = useState(false);

  // holdings across brokers, one tile per ticker
  const holdings = useMemo(() => {
    const m = new Map();
    for (const [id, a] of Object.entries(portfolio.brokers || {})) {
      const acc = { ...a, __id: id };
      for (const p of acc.positions || []) {
        if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, name: p.name, symbol: quoteSymbol(p), currency: p.currency, brokers: [],
          // funds / bonds without a market price (Erste…) → the price from the statement
          ...(p.noQuote ? { q0: { price: p.statementPrice, currency: p.currency, changePct: NaN, offline: true } } : {}) });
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
  // order: my holdings → my watchlist (companies the user adds himself)
  const tiles = [
    ...holdings.map((h) => ({ ...h, held: true })),
    ...watchOnly.map((tk) => ({ ticker: tk, symbol: tk, name: MAG7.find((m) => m.ticker === tk)?.name, held: false })),
  ];
  void shown;
  // fixed rows on top of "Oblíbené": Bitcoin, Ethereum, S&P 500, Nasdaq, VIX, oil
  const marketTiles = WATCH_MARKETS.map((m) => ({ ticker: m.ticker, symbol: m.symbol, name: (lang === "en" && m.nameEn) || m.name, market: m }));

  // "Hot": today's top gainers of the S&P 500 / Nasdaq-100 (server, Yahoo) + rising stocks from my list
  const [movers, setMovers] = useState(null);
  useEffect(() => {
    let alive = true; // loaded always: the "Hot" tile lists today's risers even while folded
    const load = () => fetch("/api/quotes?movers=1").then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!alive) return;
      const mv = d?.movers || [];
      setMovers(mv);
      if (mv.length) getLogos(mv.map((m) => m.symbol)).then((l) => alive && setLogos((o) => ({ ...o, ...l })));
    }).catch(() => alive && setMovers([]));
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  // user's own order (drag & drop in "Upravit pořadí"); tickers not in it keep the default order after them
  const [editOrder, setEditOrder] = useState(null); // array of tickers while editing, else null
  const [liveDrag, setLiveDrag] = useState(false); // long-press drag outside the edit mode
  const order = editOrder || watchOrder;
  if (order.length) {
    const pos = new Map(order.map((tk, i) => [tk, i]));
    const def = new Map(tiles.map((x, i) => [x.ticker, i]));
    tiles.sort((a, b) => (pos.get(a.ticker) ?? 1e4 + def.get(a.ticker)) - (pos.get(b.ticker) ?? 1e4 + def.get(b.ticker)));
  }
  const editing2 = !!editOrder && !liveDrag;
  editOrderRef.current = editOrder;
  const listRef = useRef(null);
  const drag = useRef(null);
  const [dragTk, setDragTk] = useState(null);
  function startEdit() {
    setList("fav"); setSort({ key: null, dir: -1 }); setSortOpen(false); setOpenAdd(false);
    setEditOrder(tiles.map((x) => x.ticker));
  }
  function finishEdit() { setWatchOrder?.(editOrder); setEditOrder(null); }
  function move(tk, delta) {
    setEditOrder((o) => { const i = o.indexOf(tk), j = i + delta; if (i < 0 || j < 0 || j >= o.length) return o; const n = [...o]; n.splice(i, 1); n.splice(j, 0, tk); return n; });
  }
  function onGrip(e, tk) {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = tk;
    setDragTk(tk);
  }
  // move the dragged stock to the row under the finger (works on filtered lists too)
  function reorderTo(y) {
    const tk = drag.current;
    if (!tk || !listRef.current) return;
    const rows = [...listRef.current.querySelectorAll("li[data-tk]")];
    let target = rows[rows.length - 1];
    for (const r of rows) { const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { target = r; break; } }
    const to = target?.dataset.tk;
    if (to && to !== tk) setEditOrder((o) => { if (!o) return o; const i = o.indexOf(tk), j = o.indexOf(to); if (i < 0 || j < 0) return o; const n = [...o]; n.splice(i, 1); n.splice(j, 0, tk); return n; });
    // keep scrolling while dragging near the screen edge
    if (y < 80) window.scrollBy(0, -12); else if (y > window.innerHeight - 80) window.scrollBy(0, 12);
  }
  function onGripMove(e) { reorderTo(e.clientY); }
  // hold a row for a moment, then drag it up or down – no need to open "Upravit pořadí"
  const lp = useRef(null);
  const canLiveDrag = list !== "hot" && !sort.key && !query.trim() && !editOrder;
  function cancelPress() { if (lp.current) { clearTimeout(lp.current.timer); lp.current = null; } }
  function onRowDown(e, tk) {
    if (!canLiveDrag || !tiles.some((x) => x.ticker === tk) || (e.button ?? 0) > 0 || e.target.closest("button, a, input, select, .wl3-grip, .wl3-plus")) return;
    cancelPress();
    lp.current = { x: e.clientX, y: e.clientY, timer: setTimeout(() => startLiveDrag(tk), 450) };
  }
  function onRowMove(e) { if (lp.current && Math.hypot(e.clientX - lp.current.x, e.clientY - lp.current.y) > 8) cancelPress(); }
  function startLiveDrag(tk) {
    lp.current = null;
    try { navigator.vibrate?.(15); } catch { /* not supported */ }
    suppressClick.current = true;
    setEditOrder(tiles.map((x) => x.ticker));
    setLiveDrag(true);
    drag.current = tk;
    setDragTk(tk);
    const tm = (ev) => { if (ev.cancelable) ev.preventDefault(); if (ev.touches[0]) reorderTo(ev.touches[0].clientY); };
    const pm = (ev) => { if (ev.pointerType !== "touch") reorderTo(ev.clientY); };
    const end = () => {
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
      window.removeEventListener("pointerup", end);
      const o = editOrderRef.current;
      if (o) setWatchOrder?.(o);
      drag.current = null;
      setDragTk(null);
      setEditOrder(null);
      setLiveDrag(false);
      setTimeout(() => { suppressClick.current = false; }, 350);
    };
    window.addEventListener("touchmove", tm, { passive: false });
    window.addEventListener("pointermove", pm);
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    window.addEventListener("pointerup", end);
  }
  function onGripUp() { drag.current = null; setDragTk(null); }

  const [logos, setLogos] = useState({});
  const logoKey = tiles.map((x) => x.symbol).join(",");
  useEffect(() => {
    if (logoKey) getLogos(logoKey.split(",")).then((l) => setLogos((o) => ({ ...o, ...l })));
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

  // portfolio total + profit/loss per held ticker (all brokers together, in the base currency)
  const overview = heldSet.size ? buildOverview(portfolio, quotes, baseCcy, sectorOverrides) : null;
  const total = overview?.total;
  const plBy = {};
  const sizeBy = {}; // position value in the base currency (all brokers together)
  const dayBy = {}; // today's gain/loss in the base currency
  for (const r of overview?.rows || []) {
    if (Number.isFinite(r.dayChangeAcc)) dayBy[r.ticker] = (dayBy[r.ticker] || 0) + r.dayChangeAcc;
    if (Number.isFinite(r.plAcc)) plBy[r.ticker] = (plBy[r.ticker] || 0) + r.plAcc;
    if (Number.isFinite(r.valueAcc)) sizeBy[r.ticker] = (sizeBy[r.ticker] || 0) + r.valueAcc;
  }
  // before the US open: the "day" numbers are yesterday's → pre-market move per stock in the base currency
  const extDayBy = {};
  for (const r of overview?.rows || []) {
    const x = quotes[quoteSymbol(r)]?.ext;
    if (x?.session === "pre" && Number.isFinite(x.changePct) && Number.isFinite(r.valueAcc)) extDayBy[r.ticker] = (extDayBy[r.ticker] || 0) + r.valueAcc * (x.changePct / 100);
  }
  const preOn = Object.keys(extDayBy).length > 0;
  const extDay = Object.values(extDayBy).reduce((a, b) => a + b, 0);
  const extDayPct = total?.value > 0 ? (extDay / total.value) * 100 : NaN;
  // what each holding is: stock / ETF / crypto / commodity (same rules as the portfolio summary)
  // my average purchase price per share (all brokers together, same currency only)
  const buyBy = {};
  for (const r of overview?.rows || []) {
    if (!(r.qty > 0) || !(r.avgPrice > 0)) continue;
    const b = (buyBy[r.ticker] ||= { cost: 0, qty: 0, ccy: r.currency, mixed: false });
    if (b.ccy !== r.currency) { b.mixed = true; continue; }
    b.cost += r.avgPrice * r.qty; b.qty += r.qty;
    if (r.price > 0) b.px = r.price; // current price in the position currency → lets us show the buy price in the quote's currency
  }
  // average buy price in the same currency as the price shown next to it (Revolut crypto: bought in CZK, quoted in USD)
  const buyOf = (it) => {
    const b = buyBy[it.ticker]; if (!b?.qty) return null;
    const avg = b.cost / b.qty, qc = it.q?.currency;
    if (qc && qc !== b.ccy && b.px > 0 && it.price > 0) return { avg: avg * (it.price / b.px), ccy: qc, orig: avg, origCcy: b.ccy };
    return { avg, ccy: b.ccy };
  };
  const kindBy = {};
  for (const r of overview?.rows || []) if (!kindBy[r.ticker]) kindBy[r.ticker] = assetKind(r);
  const kindN = { stock: 0, etf: 0, bond: 0, crypto: 0, commodities: 0, cfd: 0, option: 0 };
  for (const tk of heldSet) kindN[kindBy[tk] || "stock"]++;
  const kindLabel = (k, n) => lang === "en"
    ? { stock: `📈 Stocks (${n})`, etf: `🧺 ETFs (${n})`, bond: `📜 Bonds (${n})`, crypto: `🪙 Crypto (${n})`, commodities: `🥇 Commodities (${n})`, cfd: `⚡ Leverage / CFD (${n}) – not owned, borrowed money`, option: `🎯 Options (${n}) – contracts, not shares` }[k]
    : { stock: sk`📈 Akcie (${n})`, etf: sk`🧺 ETF a fondy (${n})`, bond: sk`📜 Dluhopisy (${n})`, crypto: sk`🪙 Krypto (${n})`, commodities: sk`🥇 Komodity a kovy (${n})`, cfd: sk`⚡ Na páku / CFD (${n}) – nevlastníte, obchod s pákou`, option: sk`🎯 Opce (${n}) – kontrakty, ne nakoupené akcie` }[k];
  const plbOk = list === "mine" && heldSet.size > 0 && !!overview; // "Z čeho je můj zisk" only in Moje akcie
  const sizeSum = Object.values(sizeBy).reduce((a, b) => a + b, 0);
  const cols = list === "mine" && heldSet.size > 0; // desktop table columns: value · gain/loss · weight
  const tbl = !cols; // other lists on a wide screen: today's move per share · price · min · max · chart
  const compact = (v) => {
    const a = Math.abs(v), sign = v > 0 ? "+" : v < 0 ? "−" : "";
    const [n, u] = a >= 1e6 ? [a / 1e6, "M"] : a >= 1e3 ? [a / 1e3, "K"] : [a, ""];
    return sign + n.toLocaleString(lang === "en" ? "en-US" : sk("cs-CZ"), { maximumFractionDigits: n >= 100 || !u ? 0 : 1 }) + u;
  };

  // enrich, filter, sort
  // one row per instrument: BTC (Revolut crypto, BTC-USD) and the Bitcoin tile (BTC/USD) are the same coin
  const dupKey = (x) => { const u = String(x.symbol || x.ticker).toUpperCase(); const c = /^([A-Z0-9]+)[-/](USDT?|EUR)$/.exec(u); return c ? `C:${c[1]}` : u.replace(/\.US$/, ""); };
  const hotTiles = (() => {
    const seen = new Set();
    const out = [];
    for (const m of movers || []) { const k = dupKey(m); if (!seen.has(k)) { seen.add(k); out.push({ ticker: m.symbol, symbol: m.symbol, name: m.name, q0: m, mover: true, held: heldSet.has(m.symbol) }); } }
    for (const x of tiles) { const k = dupKey(x); if (!seen.has(k)) { seen.add(k); out.push(x); } }
    return out;
  })();
  const favTiles = (() => { const mk = new Set(marketTiles.map(dupKey)); return [...marketTiles, ...tiles.filter((x) => !mk.has(dupKey(x)))]; })();
  const source = list === "hot" ? hotTiles : list === "fav" && !editing2 ? favTiles : tiles;
  const enriched = source.map((it) => {
    const q = quotes[it.symbol] || it.q0;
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
  if (list === "mine") rowsView = rowsView.filter((x) => x.held);
  if (list === "hot") rowsView = [...rowsView].filter((x) => Number.isFinite(x.day) && x.day > 0).sort((a, b) => b.day - a.day).slice(0, 20);
  const fixedTop = rowsView.filter((x) => x.market);
  if (sort.key && list !== "hot") rowsView = rowsView.filter((x) => !x.market);
  if (sort.key && list !== "hot") {
    const val = (x) => ({ name: x.name || x.ticker, price: x.price, fv: Number.isFinite(x.up) ? x.up : -Infinity, day: x.day, month: x.month, size: Number.isFinite(sizeBy[x.ticker]) ? sizeBy[x.ticker] : -Infinity, buy: buyLevels[x.ticker] ? (buyLevels[x.ticker] / x.price - 1) * 100 : -Infinity })[sort.key];
    rowsView = [...rowsView].sort((a, b) => {
      const va = val(a), vb = val(b);
      if (typeof va === "string") return va.localeCompare(vb) * sort.dir;
      if (sort.key === "size" && Number.isFinite(va) !== Number.isFinite(vb)) return Number.isFinite(va) ? -1 : 1; // stocks I don't hold always last
      return ((Number.isFinite(va) ? va : -Infinity) - (Number.isFinite(vb) ? vb : -Infinity)) * sort.dir;
    });
    rowsView = [...fixedTop, ...rowsView]; // markets always stay on top
  }
  // Moje akcie: stocks, ETFs, crypto and commodities in their own groups (each keeps the chosen order)
  const grouped = list === "mine" && !editOrder && KIND_ORDER.filter((k) => kindN[k] > 0).length > 1;
  if (grouped) rowsView = [...rowsView].sort((a, b) => KIND_ORDER.indexOf(kindBy[a.ticker] || "stock") - KIND_ORDER.indexOf(kindBy[b.ticker] || "stock"));

  const closures = upcomingClosures(EXCHANGES, 3);
  // ✕ hides the notice until a new holiday comes up (the key = the dates shown)
  const closKey = [...new Set(closures.map((c) => c.date))].join(",");
  const [closHidden, setClosHidden] = useState(() => { try { return localStorage.getItem("ea_closures_hidden_v1") || ""; } catch { return ""; } });
  const hideClosures = () => { try { localStorage.setItem("ea_closures_hidden_v1", closKey); } catch { /* private mode */ } setClosHidden(closKey); };
  const when = (c) => {
    const d = new Date(c.date + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
    return c.inDays === 0 ? `${H.todayCap} (${d})` : c.inDays === 1 ? `${H.tomorrowCap} (${d})` : d;
  };

  return (
    <>
    {closures.length > 0 && shut && closHidden !== closKey && (
      <div className="closure-box">
        <button type="button" className="closure-x" onClick={hideClosures} aria-label={lang === "en" ? "Close" : sk("Zavřít")} title={lang === "en" ? "Close" : sk("Zavřít")}>✕</button>
        {closures.map((c, i) => (
          <div key={i} className="closure-row">
            <span className="closure-ico" aria-hidden="true">{c.closed ? "⛔" : "⏰"}</span>
            <span>
              <b>{when(c)}</b>{" "}
              {c.closed ? H.exClosed(c.ex.label) : H.exEarly(c.ex.label, c.early)}
              {(c.name?.[lang] || c.name?.cz) ? <>{" – "}{sk(c.name[lang] || c.name.cz)}</> : null}
            </span>
          </div>
        ))}
        <div className="muted tiny" style={{ marginTop: 4 }}>{H.holidayNote}</div>
      </div>
    )}
    <section className="card">

      <div className="wl3-topline">
      {(extraSectors || extraEvents || plbOk) && (
        <div className="wl3-extra-tabs">
          {extraSectors && <button className={extra === "sectors" ? "on" : ""} onClick={() => setExtra((v) => (v === "sectors" ? null : "sectors"))}>📊 {lang === "en" ? "Sectors today" : sk("Sektory dnes")} <i>{extra === "sectors" ? "▴" : "▾"}</i></button>}
          {extraEvents && <button className={extra === "events" ? "on" : ""} onClick={() => setExtra((v) => (v === "events" ? null : "events"))}>📅 {lang === "en" ? "Upcoming events" : sk("Události")} <i>{extra === "events" ? "▴" : "▾"}</i></button>}
          {plbOk && <button className={extra === "plb" ? "on" : ""} onClick={() => setExtra((v) => (v === "plb" ? null : "plb"))}>🧩 {lang === "en" ? "Where my profit comes from" : sk("Z čeho je můj zisk")} <i>{extra === "plb" ? "▴" : "▾"}</i></button>}
        </div>
      )}
      {(() => {
        if (!heldSet.size || list !== "mine" || shut) return null; // portfolio totals only in "Moje akcie"
        return (
          <>
          <div className="wl3-total">
            <b>{fmtMoney(total.value, baseCcy, lang, 0)}</b>
            <span>{lang === "en" ? "Gain:" : sk("Zisk:")} <em className={tone(total.pl)}>{fmtSignedMoney(total.pl, baseCcy, lang, 0)}{Number.isFinite(total.plPct) ? ` (${fmtPct(total.plPct, lang)})` : ""}</em></span>
            {preOn && <span className={`wl3-today wl3-pre ${tone(extDay)}`} title={lang === "en" ? "Estimate from pre-market prices of US stocks" : sk("Odhad podle předburzovních cen amerických akcií")}>🌅 {lang === "en" ? "Pre-market" : sk("Před otevřením")} {Number.isFinite(extDayPct) ? `${extDayPct > 0 ? "▲" : extDayPct < 0 ? "▼" : ""} ${fmtPct(Math.abs(extDayPct), lang, 2, false)}` : "—"} <small>· {fmtSignedMoney(extDay, baseCcy, lang, 0)}</small></span>}
            <span className={`wl3-today ${tone(total.day)}${preOn ? " wl3-past" : ""}`}>{preOn ? (lang === "en" ? "Yesterday" : sk("Včera")) : lang === "en" ? "Today" : sk("Dnes")} {Number.isFinite(total.dayPct) ? `${total.dayPct > 0 ? "▲" : total.dayPct < 0 ? "▼" : ""} ${fmtPct(Math.abs(total.dayPct), lang, 2, false)}` : "—"} <small>· {fmtSignedMoney(total.day, baseCcy, lang, 0)}</small></span>
            {ccySwitch}
          </div>
          </>
        );
      })()}
      </div>
      {extra === "plb" && plbOk && <div className="wl3-extra"><PlBreakdown rows={overview.rows} total={total} portfolio={portfolio} ccy={baseCcy} pfHistory={pfHistory} lang={lang} /></div>}
      {extra === "sectors" && <div className="wl3-extra">{extraSectors}</div>}
      {extra === "events" && <div className="wl3-extra">{extraEvents}</div>}
      <div className={`wl3-tiles${shut ? "" : " focus"}`}>
        {(() => {
          const nStocks = (n) => (lang === "en" ? `${n} ${n === 1 ? "stock" : "stocks"}` : n === 1 ? sk("1 akcie") : n >= 2 && n <= 4 ? sk`${n} akcie` : sk`${n} akcií`);
          const hotL = hotTiles.filter((x) => (quotes[x.symbol] || x.q0)?.changePct > 0).slice(0, 20);
          // preview on a closed tile: the stocks ordered from today's biggest riser down
          const dayOf = (x) => { const q = quotes[x.symbol] || x.q0; return Number.isFinite(q?.changePct) ? q.changePct : NaN; };
          const ranked = (arr) => arr.map((x) => ({ x, d: dayOf(x) })).filter((r) => Number.isFinite(r.d)).sort((a, b) => b.d - a.d);
          const pRow = ({ x, d }) => (
            <li key={x.ticker}>
              {x.market ? <span className="wl3-pv-mk" style={{ background: x.market.color }}>{x.market.icon}</span> : <TickerLogo ticker={x.ticker} symbol={x.symbol} name={x.name} url={logos[x.symbol]} size={20} />}
              <b>{String(x.ticker).replace(/\.[A-Z]+$/, "").replace(/\/USD$/, "")}</b>
              <em className={d > 0 ? "up" : d < 0 ? "down" : ""}>{`${d > 0 ? "+" : d < 0 ? "−" : ""}${fmtPct(Math.abs(d), lang, 2, false)}`}</em>
            </li>
          );
          const PV = 6;
          const previewList = (arr) => { const r = ranked(arr); return r.length ? <><ul className="wl3-pv">{r.slice(0, PV).map(pRow)}</ul>{r.length > PV && <span className="wl3-pv-more">{lang === "en" ? `+${r.length - PV} more` : r.length - PV === 1 ? sk("a 1 další") : r.length - PV < 5 ? sk`a ${r.length - PV} další` : sk`a ${r.length - PV} dalších`}</span>}</> : null; };
          const mineR = ranked(tiles.filter((x) => x.held));
          const ups = mineR.filter((r) => r.d > 0).slice(0, 4), downs = mineR.filter((r) => r.d < 0).reverse().slice(0, 4);
          const previews = {
            fav: previewList(favTiles.filter((x) => !x.market)), // markets (BTC, S&P 500…) stay in the opened list
            hot: previewList(hotL),
            mine: mineR.length ? (
              <div className="wl3-pv2">
                <div><span className="wl3-pv-h up">↗ {lang === "en" ? "Rising" : sk("Rostou")}</span>{ups.length ? <ul className="wl3-pv">{ups.map(pRow)}</ul> : <span className="wl3-pv-more">—</span>}</div>
                <div><span className="wl3-pv-h down">↘ {lang === "en" ? "Falling" : sk("Klesají")}</span>{downs.length ? <ul className="wl3-pv">{downs.map(pRow)}</ul> : <span className="wl3-pv-more">—</span>}</div>
              </div>
            ) : null,
            day: morningNews?.length ? (
              <>
                <span className="wl3-pv-h">☀️ {lang === "en" ? "This morning's news" : sk("Ranní zprávy")}</span>
                <ul className="wl3-pv wl3-pv-news">
                  {morningNews.slice(0, 5).map((x, i) => (
                    <li key={i}><span className={`wl3-pv-t ${x.tone === "pos" ? "up" : x.tone === "neg" ? "down" : ""}`}>{x.tone === "pos" ? "▲" : x.tone === "neg" ? "▼" : "•"}</span><span>{x.tk ? <b>{x.tk} </b> : null}{x.s}</span></li>
                  ))}
                </ul>
              </>
            ) : (
              <ul className="wl3-pv wl3-pv-day">
                <li>🧭 <span>{lang === "en" ? "Briefing of the day" : sk("Briefing dne")}</span></li>
                <li>📰 <span>{lang === "en" ? "News about my stocks" : sk("Zprávy o mých akciích")}</span></li>
                <li>📡 <span>{lang === "en" ? "Signals for my stocks" : sk("Signály mých akcií")}</span></li>
              </ul>
            ),
          };
          return [
            ["fav", ICON_CROWN, lang === "en" ? "Favourites" : sk("Oblíbené"), nStocks(favTiles.length)],
            ["hot", ICON_FLAME, "Hot", nStocks(hotL.length)],
            ["mine", ICON_CHART, lang === "en" ? "My stocks" : sk("Moje akcie"), kindN.etf + kindN.bond + kindN.crypto + kindN.commodities + kindN.cfd + kindN.option ? [kindN.stock && nStocks(kindN.stock), kindN.etf && `${kindN.etf} ETF`, kindN.bond && (lang === "en" ? `${kindN.bond} bonds` : sk`${kindN.bond} dluhop.`), kindN.crypto && (lang === "en" ? `${kindN.crypto} crypto` : sk`${kindN.crypto} krypto`), kindN.commodities && (lang === "en" ? `${kindN.commodities} commod.` : sk`${kindN.commodities} komod.`), kindN.cfd && `${kindN.cfd} CFD`, kindN.option && (lang === "en" ? `${kindN.option} options` : sk`${kindN.option} opce`)].filter(Boolean).join(" · ") : nStocks(heldSet.size)],
            ...(dayPanel ? [["day", <span key="i" style={{ fontSize: 26 }}>📰</span>, lang === "en" ? "Today" : sk("Přehled dne"), lang === "en" ? "briefing · news · signals" : sk("briefing · zprávy · signály")]] : []),
          ].map(([k, ic, l, sub]) => {
            const open = list === k && !shut;
            const other = !shut && list !== k; // another tile is open → this one shrinks on phones
            const toggle = () => {
              if (list === k && !shut) { setShut(true); return; }
              setList(k); setShut(false); setSortOpen(false); setOpenAdd(false);
              // opened list: "Moje akcie" from the biggest position down, the others from today's biggest riser down
              if (k === "mine") setSort({ key: "size", dir: -1 });
              else if (k !== "day") setSort({ key: "day", dir: -1 });
            };
            return (
              <div key={k} className={`wl3-tile${open ? " on" : ""}${other ? " other" : ""}`} role="button" tabIndex={0} aria-expanded={open}
                onClick={toggle} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>
                <div className="wl3-tile-h">
                  <span className="wl3-ic" aria-hidden="true">{ic}</span>
                  <span className="wl3-tile-t"><span className="wl3-tile-l">{l}</span><span className="wl3-tile-s">{sub}</span></span>
                  {!open && <i aria-hidden="true">{lang === "en" ? "Open ▾" : sk("Otevřít ▾")}</i>}
                </div>
                {shut && previews[k]}
              </div>
            );
          });
        })()}
        {/* the opened list: "Zavřít" outside the tile, on the right – it never covers the tile's text */}
        {!shut && <button type="button" className="wl3-close-out" onClick={() => setShut(true)}>{lang === "en" ? "Close ▴" : sk("Zavřít ▴")}</button>}
      </div>
      {!shut && list === "day" && <div className="wl3-day">{dayPanel}</div>}
      {!shut && list !== "day" && <>
      <div className="wl3-tools">
        <div className="wl3-sort">
          <button onClick={() => setSortOpen((v) => !v)} disabled={list === "hot" || editing2}>⇅ {lang === "en" ? "Sort" : sk("Seřadit")}{sort.key ? `: ${{ name: H.colTitle, price: H.colPrice, day: H.colDay, month: H.colMonth, fv: lang === "en" ? "Estimate" : sk("Odhad"), size: lang === "en" ? "Position size" : sk("Velikost pozice") }[sort.key]} ${sort.dir < 0 ? "↓" : "↑"}` : ""}</button>
          {sortOpen && (
            <div className="wl3-sort-pop card">
              {[[null, lang === "en" ? "Default" : sk("Výchozí")], ["size", lang === "en" ? "Position size" : sk("Velikost pozice")], ["name", H.colTitle], ["day", H.colDay], ["price", H.colPrice], ["fv", lang === "en" ? "Value estimate" : sk("Odhad hodnoty")], ["month", H.colMonth]].map(([k, l]) => (
                <button key={l} className={sort.key === k ? "on" : ""} onClick={() => { setSort((x) => ({ key: k, dir: x.key === k && k ? -x.dir : -1 })); setSortOpen(false); }}>{l}{sort.key === k && k ? (sort.dir < 0 ? " ↓" : " ↑") : ""}</button>
              ))}
            </div>
          )}
        </div>
        {editing2 ? (
          <button className="wl3-add on" onClick={finishEdit}>✓ {lang === "en" ? "Done" : sk("Hotovo")}</button>
        ) : (
          <div className="wl3-tools-r">
            <button onClick={startEdit}>✎ {lang === "en" ? "Reorder" : sk("Upravit pořadí")}</button>
            <button className={`wl3-add ${openAdd ? "on" : ""}`} onClick={() => setOpenAdd((v) => !v)}>＋ {lang === "en" ? "Add" : sk("Přidat")}</button>
          </div>
        )}
      </div>
      {openAdd && (
        <form className="wl-add wl-pop" onSubmit={add}>
          <input autoFocus value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder={t.tickerPh} aria-label={t.addTicker} />
          <button className="btn" type="submit" disabled={!input.trim()}>{lang === "en" ? "Add" : sk("Přidat")}</button>
        </form>
      )}

      {!tiles.length ? (
        <p className="muted">{H.emptyWatch}</p>
      ) : (
        <div className="wl3">
          {editing2 && <p className="wl3-hint">{lang === "en" ? "Drag ≡ to move a stock, or use the arrows." : sk("Chyť ≡ a přetáhni akcii, kam chceš. Nebo použij šipky.")}</p>}
          {cols && !editing2 && (
            <div className="wl3-head" aria-hidden="true">
              <span /><span>{lang === "en" ? "Stock" : sk("Akcie")}</span><span>{lang === "en" ? "Price" : sk("Cena")}</span>
              <span className="wl3-cols"><span>{preOn ? (lang === "en" ? "Yesterday" : sk("Včera")) : lang === "en" ? "Change" : sk("Změna")}</span><span>{preOn ? (lang === "en" ? "🌅 Pre-market" : sk("🌅 Před otevř.")) : lang === "en" ? "Today" : sk("Dnes")}</span><span>{lang === "en" ? "Value" : sk("Hodnota")}</span><span>{lang === "en" ? "Gain / loss" : sk("Zisk / ztráta")}</span><span>{lang === "en" ? "Weight" : sk("Podíl")}</span></span><span />
            </div>
          )}
          {tbl && !editing2 && (
            <div className="wl3-head tbl" aria-hidden="true">
              <span /><span>{lang === "en" ? "Stock" : sk("Akcie")}</span><span>{lang === "en" ? "Chart" : sk("Graf")}</span><span>{lang === "en" ? "Price" : sk("Cena")}</span>
              <span className="wl3-cols"><span>{lang === "en" ? "Change" : sk("Změna")}</span><span>{lang === "en" ? "Today" : sk("Dnes")}</span><span>Min</span><span>Max</span></span><span />
            </div>
          )}
          <ul className={`wl3-list ${editing2 ? "editing" : ""} ${cols ? "with-cols" : "with-tbl"}`} ref={listRef}>
            {rowsView.map((it, ri) => {
              const kk = kindBy[it.ticker] || "stock";
              const gHead = grouped && (ri === 0 || (kindBy[rowsView[ri - 1].ticker] || "stock") !== kk)
                ? <li key={"g-" + kk} className="wl3-grp">{kindLabel(kk, kindN[kk])}</li> : null;
              const lvl = buyLevels[it.ticker];
              const inZone = Number.isFinite(lvl) && Number.isFinite(it.price) && it.price <= lvl;
              const dist = Number.isFinite(lvl) && Number.isFinite(it.price) ? (lvl / it.price - 1) * 100 : NaN;
              // price is above the buy level but within 1 % of it
              const nearZone = !inZone && Number.isFinite(dist) && dist > -1;
              const above = Number.isFinite(lvl) && Number.isFinite(it.price) ? (it.price / lvl - 1) * 100 : NaN;
              return [gHead,
                <li key={it.ticker} data-tk={it.ticker}
                  onPointerDown={(e) => onRowDown(e, it.ticker)} onPointerMove={onRowMove} onPointerUp={cancelPress} onPointerCancel={cancelPress}
                  onContextMenu={(e) => { if (canLiveDrag || liveDrag) e.preventDefault(); }}
                  className={`wl3-row ${it.mover && !it.held ? "has-plus" : ""} ${dragTk === it.ticker ? (liveDrag ? "dragging live" : editing2 ? "dragging" : "") : ""} ${inZone ? "in-zone" : nearZone ? "near-zone" : ""}`}>
                  <div className="wl3-ico" onClick={() => !it.market && onOpen({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency }, it.q)}>
                    {it.market
                      ? <span className="wl3-mkt" style={{ background: it.market.color, fontSize: it.market.icon.length > 2 ? 13 : 22 }}>{it.market.icon}</span>
                      : <TickerLogo ticker={it.ticker} symbol={it.symbol} name={it.name} url={logos[it.symbol]} size={48} />}
                    {(() => {
                      const exId = /\//.test(it.symbol) ? null : exchangeForSymbol(it.symbol);
                      const ex = EXCHANGES.find((e) => e.id === exId);
                      const open = /\//.test(it.symbol) ? true : ex ? exchangeStatus(ex).open : false;
                      return <span className={`wl3-dot ${open ? "on" : ""}`} title={open ? (lang === "en" ? "Market open" : sk("Burza otevřená")) : (lang === "en" ? "Market closed" : sk("Burza zavřená"))} />;
                    })()}
                  </div>
                  <div className="wl3-main clickable" role="button" tabIndex={0} onClick={() => !it.market && onOpen({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency }, it.q)} onKeyDown={(e) => !it.market && e.key === "Enter" && onOpen({ ticker: it.ticker, symbol: it.symbol, name: it.name, currency: it.currency }, it.q)}>
                    <div className="wl3-name">
                      <b>{it.name || it.ticker}</b>
                      <span className="wl3-tkline"><span className="wl3-pill">{it.ticker.replace(/\.[A-Z]+$/, "")}</span>
                      {it.fv && Number.isFinite(it.fv.base) && (
                        <span className={`wl3-fvp ${it.up >= 0 ? "up" : "down"}`} title={`${lang === "en" ? "My fair value estimate" : sk("Můj odhad férové ceny")} · ${it.fv.modelName || ""} · ${it.fv.date || ""}`}>
                          {lang === "en" ? "My fair" : sk("Moje férová")} <b>{fmtMoney(it.fv.base, it.fv.currency || it.q?.currency || "", lang, it.fv.base < 100 ? 2 : 0)}</b>{Number.isFinite(it.up) && <em> {it.up > 0 ? "+" : it.up < 0 ? "−" : ""}{fmtPct(Math.abs(it.up), lang, 0, false)}</em>}
                        </span>
                      )}</span>
                    </div>
                    <div className="wl3-sub">
                      <span className={`wl3-chg ${tone(it.day)}`}>{Number.isFinite(it.day) ? `${it.day > 0 ? "+" : ""}${fmtPct(it.day, lang, 2, false).replace(/\s/g, "")}` : "—"}</span>
                      {list === "mine" && it.held && Number.isFinite(plBy[it.ticker]) && <span className={`wl3-pl ${plBy[it.ticker] >= 0 ? "up" : "down"}`} title={lang === "en" ? `Profit/loss on the position (${baseCcy})` : sk`Zisk/ztráta na pozici (${baseCcy})`}>{compact(plBy[it.ticker])}</span>}
                    </div>
                    {it.fv && Number.isFinite(it.fv.base) && <div className={`wl3-fv wl3-fv-m ${it.up >= 0 ? "up" : "down"}`} title={`${it.fv.modelName || ""} · ${it.fv.date || ""}`}>{lang === "en" ? "My fair" : sk("Moje férová")} {fmtMoney(it.fv.base, "", lang, it.fv.base < 100 ? 2 : 0)}{Number.isFinite(it.up) ? ` (${it.up > 0 ? "+" : it.up < 0 ? "−" : ""}${fmtPct(Math.abs(it.up), lang, 0, false)})` : ""}</div>}
                    {it.q?.ext && Number.isFinite(it.q.ext.price) && <ExtLine x={it.q.ext} lang={lang} mm={mm} />}
                    {inZone && <div className="wl-buy in">🎯 <b>{H.inZone}</b> · {fmtMoney(lvl, it.q?.currency || "", lang)}</div>}
                    {nearZone && <div className="wl-buy near">🔔 <b>{lang === "en" ? "Near buy price" : sk("Blízko nákupní ceny")}</b> +{fmtPct(above, lang, 1, false)} · {fmtMoney(lvl, it.q?.currency || "", lang)}</div>}
                    {it.held && <TargetLine price={it.price} target={targets[it.ticker]} ccy={it.q?.currency || ""} lang={lang} />}
                    {it.earnSoon && <div className="wl-earn soon">📣 <b>{t.earningsShort} {it.earnDays === 0 ? t.home.earnToday : it.earnDays === 1 ? t.home.earnTomorrow : t.home.earnIn.replace("{n}", it.earnDays)}</b> · {fmtDate(it.f.nextEarnings, lang)}</div>}
                  </div>
                  {list !== "mine" && <div className="wl3-spark"><MiniArea values={(history[it.symbol] || []).map((c) => c[3])} baseline={history[it.symbol]?.[0]?.[0]} width={110} height={34} /></div>}
                  <div className="wl3-price">
                    <b>{it.q ? mm(it.price) : "—"}<small>{it.q?.currency || it.currency || ""}</small>
                    {list === "mine" && it.held && buyBy[it.ticker]?.qty > 0 && (
                      <span className={`wl3-buy ${Number.isFinite(it.price) && (it.q?.currency || buyOf(it).ccy) === buyOf(it).ccy ? (it.price >= buyOf(it).avg ? "up" : "down") : ""}`} title={(lang === "en" ? "My average purchase price per share" : sk("Moje průměrná nákupní cena za kus")) + (buyOf(it).orig ? ` · ${mm(buyOf(it).orig)} ${buyOf(it).origCcy}` : "")}>
                        {lang === "en" ? "Bought" : sk("Nákup")} {mm(buyOf(it).avg)} {buyOf(it).ccy}
                      </span>
                    )}
                    </b>
                    {Number.isFinite(it.q?.low) && Number.isFinite(it.q?.high)
                      ? <span className="wl3-mm"><span>Min: {mm(it.q.low)}</span><span>Max: {mm(it.q.high)}</span></span>
                      : <span className="wl3-mm"><span>{exchangeOf(it.symbol, it.q)}</span></span>}
                  </div>
                  {tbl && !editing2 && (() => {
                    const ch = Number.isFinite(it.q?.previousClose) && it.q.previousClose > 0 && Number.isFinite(it.price) ? it.price - it.q.previousClose : Number(it.q?.change);
                    const ccy = it.q?.currency || "";
                    const chTxt = !Number.isFinite(ch) ? "—" : Math.abs(ch) > 0 && Math.abs(ch) < 0.01 ? `${ch > 0 ? "+" : "−"}${mm(Math.abs(ch))} ${ccy}`.trim() : fmtSignedMoney(ch, ccy, lang, Math.abs(ch) >= 100 ? 0 : 2);
                    return (
                      <div className="wl3-cols">
                        <span><em className={`wl3-dp ${it.day >= 0 ? "up" : "down"}`}>{Number.isFinite(it.day) ? `${it.day >= 0 ? "↑" : "↓"} ${it.day > 0 ? "+" : it.day < 0 ? "−" : ""}${fmtPct(Math.abs(it.day), lang, 2, false)}` : "—"}</em></span>
                        <span className={`wl3-plc ${tone(ch)}`}>{chTxt}</span>
                        <span className="wl3-mmc">{Number.isFinite(it.q?.low) ? mm(it.q.low) : "—"}</span>
                        <span className="wl3-mmc">{Number.isFinite(it.q?.high) ? mm(it.q.high) : "—"}</span>
                      </div>
                    );
                  })()}
                  {cols && !editing2 && (() => {
                    const v = sizeBy[it.ticker], pl = plBy[it.ticker];
                    const cost = Number.isFinite(v) && Number.isFinite(pl) ? v - pl : NaN;
                    const plPct = cost > 0 ? (pl / cost) * 100 : NaN;
                    return (
                      <div className="wl3-cols">
                        <span><em className={`wl3-dp ${it.day >= 0 ? "up" : "down"}`}>{Number.isFinite(it.day) ? `${it.day >= 0 ? "↑" : "↓"} ${it.day > 0 ? "+" : it.day < 0 ? "−" : ""}${fmtPct(Math.abs(it.day), lang, 2, false)}` : "—"}</em></span>
                        {preOn && Number.isFinite(extDayBy[it.ticker])
                          ? <span className={`wl3-plc ${tone(extDayBy[it.ticker])}`} title={lang === "en" ? "Pre-market" : sk("Před otevřením")}>{fmtSignedMoney(extDayBy[it.ticker], baseCcy, lang, 0)}</span>
                          : <span className={`wl3-plc ${tone(dayBy[it.ticker])}`}>{Number.isFinite(dayBy[it.ticker]) ? fmtSignedMoney(dayBy[it.ticker], baseCcy, lang, 0) : "—"}</span>}
                        <span className="wl3-val">{Number.isFinite(v) ? fmtMoney(v, baseCcy, lang, 0) : "—"}</span>
                        <span className={`wl3-plc ${tone(pl)}`}>{Number.isFinite(pl) ? fmtSignedMoney(pl, baseCcy, lang, 0) : "—"}{Number.isFinite(plPct) && <small className={`wl3-plp ${pl >= 0 ? "up" : "down"}`}>{pl >= 0 ? "▲" : "▼"} {fmtPct(Math.abs(plPct), lang, 1, false)}</small>}</span>
                        <span className="wl3-wt">{Number.isFinite(v) && sizeSum > 0 ? fmtPct((v / sizeSum) * 100, lang, 1, false) : "—"}</span>
                      </div>
                    );
                  })()}
                  {editing2 ? (
                    <div className="wl3-grip-cell">
                      <button className="wl3-arrow" aria-label="↑" onClick={() => move(it.ticker, -1)}>▲</button>
                      <span className="wl3-grip" role="button" aria-label={lang === "en" ? "Drag" : sk("Přetáhnout")} onPointerDown={(e) => onGrip(e, it.ticker)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>≡</span>
                      <button className="wl3-arrow" aria-label="↓" onClick={() => move(it.ticker, 1)}>▼</button>
                    </div>
                  ) : (
                  it.market ? <div className="wl-act" /> : <div className="wl-act">
                    {it.mover && !it.held && (watchTickers.includes(it.ticker)
                      ? <span className="wl3-added" title={lang === "en" ? "In favourites" : sk("V oblíbených")}>✓</span>
                      : <button className="wl3-plus" title={lang === "en" ? "Add to favourites" : sk("Přidat do oblíbených")} aria-label={lang === "en" ? `Add ${it.ticker} to favourites` : sk`Přidat ${it.ticker} do oblíbených`}
                          onClick={(e) => { e.stopPropagation(); setWatchTickers([...watchTickers, it.ticker]); }}>＋</button>)}
                    {(notes[it.ticker]?.thesis || notes[it.ticker]?.note) && <span className="row-ico" title={notes[it.ticker].thesis || notes[it.ticker].note}>📝</span>}
                    {alerts[it.ticker] && <span className="row-ico" title={H.alertSet}>🔔</span>}
                    <RowMenu
                      it={it}
                      note={notes[it.ticker]}
                      alert={alerts[it.ticker]}
                      onSaveNote={(n) => setNote(it.ticker, n.thesis || n.note ? n : null)}
                      onSaveAlert={(a) => setAlert(it.ticker, a ? { ...a, symbol: it.symbol } : null)}
                      onBuyLevel={() => setEditing(it.ticker)}
                      onTarget={it.held && setTarget ? () => setTgtEdit(it) : null}
                      earnings={it.market ? undefined : it.f?.demo ? null : it.f?.nextEarnings || null}
                      lang={lang}
                      onValuate={() => onValuate({ ticker: it.ticker, name: it.name, currency: it.q?.currency || it.currency || "USD", price: it.price })}
                      onRemove={!it.held && !it.mag7 && !it.mover ? () => setWatchTickers(watchTickers.filter((x) => x !== it.ticker)) : null}
                      brokerName={(id) => brokerById(id)?.name || id}
                      t={t}
                    />
                  </div>
                  )}
                </li>,
              ];
            })}
          </ul>
          {tgtEdit && <TargetDialog ticker={tgtEdit.ticker} price={tgtEdit.price} ccy={tgtEdit.q?.currency || ""} value={targets[tgtEdit.ticker]} onSave={(v) => setTarget(tgtEdit.ticker, v)} onClose={() => setTgtEdit(null)} lang={lang} />}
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
      </>}
    </section>
    </>
  );
}

