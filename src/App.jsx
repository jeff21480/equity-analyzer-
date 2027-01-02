import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { T } from "./i18n.js";
import { KEYS, load, save } from "./lib/storage.js";
import InboxBar, { useInbox, mergeSeen } from "./components/Inbox.jsx";
import EarnAlerts from "./components/EarnAlerts.jsx";
import DayDigest from "./components/DayDigest.jsx";
import { useMorningToday } from "./lib/useMorning.js";
import FloatBack from "./components/FloatBack.jsx";
import { getTheme, setTheme } from "./lib/theme.js";
import FxEffect from "./components/FxEffect.jsx";
import YtdBar from "./components/YtdBar.jsx";
import MorningCard from "./components/MorningCard.jsx";
import { backfill, readCache, saveCache, signature } from "./lib/backfill.js";
import { getQuotes, getFundamentals, getStats, quoteSymbol, FX_PAIRS, setFxFromQuotes, fxRate } from "./data/provider.js";
import { dividendRows } from "./lib/divRows.js";
import { demoFx } from "./data/demo.js";
import { setPrivacy, fmtMoney, fmtPct, fmtSignedMoney, tone } from "./lib/format.js";
import { buildOverview, cashTotal } from "./lib/portfolio.js";
import { sectorOf, industryToSector, sectorLabel } from "./lib/sectors.js";
import { BASKET_SYMBOLS } from "./data/baskets.js";
const SectorPerformance = later(() => import("./components/SectorPerformance.jsx"));
import Watchlist from "./components/Watchlist.jsx";
const Valuation = later(() => import("./components/Valuation.jsx"));
const About = later(() => import("./components/About.jsx"));
const Analyses = later(() => import("./components/Analyses.jsx"));
import Home from "./components/Home.jsx";
const Community = later(() => import("./components/Community.jsx"));
const TradesPage = later(() => import("./components/TradesPage.jsx"));
const CompoundCalc = later(() => import("./components/CompoundCalc.jsx"));
const SmartMoney = later(() => import("./components/SmartMoney.jsx"));
const Heatmap = later(() => import("./components/Heatmap.jsx"));
import ErrorBoundary from "./components/ErrorBoundary.jsx";
const Crypto = later(() => import("./components/Crypto.jsx"));
import { brokerById, STATEMENT_ACCEPT, loadParsers } from "./brokers/index.js";
import { importStatement, recombineStored } from "./lib/importStatement.js";
import Invite, { refCode } from "./components/Invite.jsx";
import InviteTicker from "./components/InviteTicker.jsx";
import { track, setUsageSkip } from "./lib/usage.js";
import InstallPrompt from "./components/InstallPrompt.jsx";
import Welcome from "./components/Welcome.jsx";
import UpdateBanner from "./components/UpdateBanner.jsx";
import { brokerColor, brokerOrder } from "./lib/brokerUi.js";
import Logo from "./components/Logo.jsx";
import MarketBar from "./components/MarketBar.jsx";
import EarningsWeek from "./components/EarningsWeek.jsx";
import MonthSummary from "./components/MonthSummary.jsx";
import { isPreviewFree, setPreviewFree } from "./lib/previewFree.js";
import YearReview from "./components/YearReview.jsx";
import RiskSpread from "./components/RiskSpread.jsx";
import TaxReminder from "./components/TaxReminder.jsx";
import { concentration } from "./lib/concentration.js";
import { premiumLeft } from "./lib/premiumEnd.js";
import PfSearch from "./components/PfSearch.jsx";
import WhyApp from "./components/WhyApp.jsx";
import { demoPortfolio } from "./data/demoPortfolio.js";
import Onboarding, { onboardingSnoozed, snoozeOnboarding } from "./components/Onboarding.jsx";
import AppTour, { tourDone, markTourDone } from "./components/AppTour.jsx";
import CompareStocks from "./components/CompareStocks.jsx";
import { MARKETS, MAG7, WATCH_MARKETS } from "./data/markets.js";
// indices / commodities of the market strip – no company data (earnings, logos) to look up
const INDEX_SYMS = new Set([...MARKETS, ...WATCH_MARKETS].map((m) => m.symbol).filter((s) => s !== "VTI"));
import AuthModal from "./components/AuthModal.jsx";
import AccountMenu from "./components/AccountMenu.jsx";
import GlobalSearch from "./components/GlobalSearch.jsx";
import { assetKind } from "./lib/assetKind.js";
const SupportModal = later(() => import("./components/SupportModal.jsx"));
// portfolio, stock detail & co. – not on the first screen; fetched in the background after start (see prefetch below)
const loadDashboard = () => import("./components/Dashboard.jsx");
const loadPortfolio = () => import("./components/Portfolio.jsx");
const loadStockDetail = () => import("./components/StockDetail.jsx");
const loadDividends = () => import("./components/Dividends.jsx");
const Dashboard = later(loadDashboard);
const Portfolio = later(loadPortfolio);
const StockDetail = later(loadStockDetail);
const PfsBreakdown = later(() => import("./components/PfsBreakdown.jsx"));
const AddBuy = later(() => import("./components/AddBuy.jsx"));
const YearsHelp = later(() => import("./components/YearsHelp.jsx"));
const PremiumModal = later(() => import("./components/PremiumModal.jsx"));
const DivToday = later(() => loadDividends().then((m) => ({ default: m.DivToday })));
const PREFETCH = [loadParsers, loadDashboard, loadPortfolio, loadStockDetail, loadDividends, () => import("./components/PremiumModal.jsx"), () => import("./components/AddBuy.jsx"), () => import("./components/PfsBreakdown.jsx")];
const AdminPanel = later(() => import("./components/AdminPanel.jsx"));
const LegalModal = later(() => import("./components/Legal.jsx"));
import { authConfigured, getSupabase } from "./lib/supabase.js";
import { loadRemote, mergeData, saveRemote } from "./lib/sync.js";
import { downloadBackup, readBackup, restoreInto } from "./lib/backup.js";
import { isPlayApp } from "./lib/playApp.js";
import { sk, setTrLang, loadSk } from "./lib/tr.js";

// pages that are not on the first screen load only when opened → faster start
function later(load) {
  const C = lazy(load);
  return function Later(props) {
    return <Suspense fallback={<div className="lazy-wait" aria-busy="true" />}><C {...props} /></Suspense>;
  };
}

const REFRESH_MS = 60_000;

// invitation link (?ref=<code>): remember who invited this visitor, then tidy the address bar
try {
  const u = new URL(window.location.href);
  const r = (u.searchParams.get("ref") || "").replace(/[^a-z0-9]/gi, "").slice(0, 12);
  if (r) {
    if (!localStorage.getItem("ea_ref_v1")) localStorage.setItem("ea_ref_v1", r);
    u.searchParams.delete("ref");
    window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  }
} catch { /* ignore */ }

function usePersisted(key, initial) {
  const [v, setV] = useState(() => load(key, initial));
  useEffect(() => save(key, v), [key, v]);
  return [v, setV];
}

const TA_KEYS = ["upload", "morning", "events", "bell", "invite", "data", "account"];
const OPEN_TABS = ["home", "about"]; // guests: only a preview of the main page (+ legal info)

export default function App() {
  const [lang, setLang] = usePersisted(KEYS.lang, "cz");
  const [privacy, setPrivacyState] = usePersisted(KEYS.privacy, false);
  // top panel tiles (Portfolio · Měna · Zprávy · Upozornění · Částky · Data · Účet) in the user's own order
  const [taOrder, setTaOrder] = usePersisted("ea_toolbar_order_v1", TA_KEYS);
  const [topPop, setTopPop] = useState(null); // "events" | "sectors" – panels opened from the top bar
  const [taEdit, setTaEdit] = useState(false);
  const taDrag = useRef(null);
  const taKeys = [...taOrder.filter((k) => TA_KEYS.includes(k)), ...TA_KEYS.filter((k) => !taOrder.includes(k))];
  const taMove = (k, to) => setTaOrder(() => { const o = taKeys.filter((x) => x !== k); o.splice(Math.max(0, Math.min(o.length, to)), 0, k); return o; });
  const ta = (k) => ({
    style: { order: taKeys.indexOf(k) },
    ...(taEdit ? {
      draggable: true,
      onDragStart: (e) => { taDrag.current = k; e.dataTransfer.effectAllowed = "move"; },
      onDragOver: (e) => e.preventDefault(),
      onDrop: (e) => { e.preventDefault(); const f = taDrag.current; taDrag.current = null; if (f && f !== k) taMove(f, taKeys.indexOf(k)); },
    } : {}),
  });
  const taArrows = (k) => taEdit && (
    <span className="ta-move">
      <button type="button" onClick={() => taMove(k, taKeys.indexOf(k) - 1)} disabled={taKeys.indexOf(k) === 0} aria-label={sk("Posunout doleva")}>◀</button>
      <button type="button" onClick={() => taMove(k, taKeys.indexOf(k) + 1)} disabled={taKeys.indexOf(k) === taKeys.length - 1} aria-label={sk("Posunout doprava")}>▶</button>
    </span>
  );
  setPrivacy(privacy); // applied before children format any amount
  setTrLang(lang); // Slovak layer: sk() reads the current language
  const [, setSkReady] = useState(0);
  useEffect(() => { if (lang === "sk") loadSk().then(() => setSkReady((n) => n + 1)); }, [lang]);
  const t = sk(T[lang] || T.cz);
  const [tab, setTab] = useState(() => { try { return new URLSearchParams(window.location.search).get("tab") === "community" ? "community" : "home"; } catch { return "home"; } }); // a chat notification opens the Community
  const [openBroker, setOpenBroker] = useState(null);
  const [pfView, setPfView] = useState("stocks");
  const [pfsOpen, setPfsOpen] = useState(null); // "closed" | "overall" | null – details under the summary tiles
  const [addBuyOpen, setAddBuyOpen] = useState(false);
  const [yearsOpen, setYearsOpen] = useState(false);
  const [pfBroker, setPfBroker] = useState(null); // "Moje akcie" filtered to one broker (null = all) // "Moje portfolio" sub-tab: stocks | brokers
  const [realPortfolio, setRealPortfolio] = usePersisted(KEYS.portfolio, { brokers: {} });
  // "Ukázkové portfolio": made-up data shown to a user who has no statement yet – never saved or synced
  const [demoOn, setDemoOn] = useState(false);
  const realHasBrokers = Object.keys(realPortfolio.brokers || {}).length > 0;
  const demo = demoOn && !realHasBrokers;
  const DEMO_PF = useMemo(() => demoPortfolio(), []);
  const portfolio = demo ? DEMO_PF : realPortfolio;
  // an improved statement reader (Tastytrade) → the stored uploads are combined again, no new upload needed
  const tastyV = realPortfolio.brokers?.tastytrade?.recombinedV;
  const hasTasty = !!realPortfolio.brokers?.tastytrade;
  useEffect(() => {
    if (!hasTasty) return;
    const t = setTimeout(() => { recombineStored(realPortfolio, setRealPortfolio).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [hasTasty, tastyV]); // eslint-disable-line react-hooks/exhaustive-deps
  const toastRef = useRef(null);
  const setPortfolio = useCallback((v) => {
    if (!demo) return setRealPortfolio(v);
    // in the sample only a statement upload counts (it adds a broker to the real, empty portfolio)
    const next = typeof v === "function" ? v(realPortfolio) : v;
    if (Object.keys(next?.brokers || {}).length) return setRealPortfolio(next);
    toastRef.current?.(lang === "en" ? "This is a sample portfolio – upload your statement to edit." : sk("Toto je jen ukázka – změny se neukládají. Nahrajte svůj výpis."));
  }, [demo, setRealPortfolio, realPortfolio, lang]);
  const [saved, setSaved] = usePersisted(KEYS.watch, []);
  const [watchTickers, setWatchTickers] = usePersisted(KEYS.watchTickers, []);
  const [watchOrder, setWatchOrder] = usePersisted(KEYS.watchOrder, []);
  const [sectorOverrides, setSectorOverrides] = usePersisted(KEYS.sectors, {});
  // sectors found automatically (Finnhub industry) for tickers the app does not know; the user's own choice wins
  const [autoSectors, setAutoSectors] = usePersisted(KEYS.autoSectors, {});
  const sectorsAll = useMemo(() => ({ ...autoSectors, ...sectorOverrides }), [autoSectors, sectorOverrides]);
  const [riskOverrides, setRiskOverrides] = usePersisted(KEYS.risk, {});
  const [buyLevels, setBuyLevels] = usePersisted(KEYS.buyLevels, {});
  const [targets, setTargets] = usePersisted(KEYS.targets, {});
  const [divGoal, setDivGoal] = usePersisted(KEYS.divGoal, null);
  const [mixGoal, setMixGoal] = usePersisted("ea_mix_goal_v1", null); // 🎯 target allocation { mode, sector: {key: %}, stock: {ticker: %} }
  const setTarget = (tk, v) => setTargets((o) => { const n = { ...o }; if (v == null) delete n[tk]; else n[tk] = v; return n; });
  const [notes, setNotes] = usePersisted(KEYS.notes, {});
  const [alerts, setAlerts] = usePersisted(KEYS.alerts, {});
  const [baseCcy, setBaseCcy] = usePersisted(KEYS.baseCurrency, "CZK");
  const [avatar, setAvatar] = usePersisted(KEYS.avatar, null);
  const [referredBy, setReferredBy] = usePersisted("ea_refby_v1", null); // invitation code of whoever invited this account
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newVersion, setNewVersion] = useState(false); // a newer release is published (shown while the app stays open)
  const [taxArchive, setTaxArchive] = usePersisted("ea_tax_archive_v1", []); // saved yearly tax reports (synced)
  const [analyses, setAnalyses] = usePersisted("ea_analyses_v1", []); // "Moje analýzy" (synced)
  const [analysesRemoved, setAnalysesRemoved] = usePersisted("ea_analyses_removed_v1", {}); // symbol → deleted at (so a deletion wins on other devices)
  const [inboxSeen, setInboxSeen] = usePersisted("ea_inbox_seen_v1", { at: "", keys: [] }); // notifications already seen (synced)
  const [tourSeen, setTourSeen] = usePersisted("ea_tour_seen_v1", null); // date the app tour was first shown (synced → once per account, not per device)
  const [welcomed, setWelcomed] = usePersisted("ea_welcomed_v1", null); // date the welcome message was shown (synced)
  const [weeklyEmail, setWeeklyEmail] = usePersisted("ea_weekly_mail_v1", false); // Sunday e-mail summary (opt-in)
  const [morningOff, setMorningOff] = usePersisted("ea_morning_off_v1", false); // weekday morning push (on by default)
  const [chatOff, setChatOff] = usePersisted("ea_chat_off_v1", false); // Community chat notifications (on by default)
  const [pfHistory, setPfHistory] = usePersisted(KEYS.pfHistory, {});
  const [fundamentals, setFundamentals] = useState({});
  const [quotes, setQuotes] = useState({});
  const [source, setSource] = useState("demo");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [toastMsg, setToastMsg] = useState("");
  const [dcfPreset, setDcfPreset] = useState(null);
  const [dcfReturn, setDcfReturn] = useState(null); // tab to go back to after saving a valuation (e.g. "dashboard")
  const [detail, setDetail] = useState(null); // { stock, quote }
  // phone "back" closes the open stock detail instead of leaving the app
  const detailOpen = !!detail;
  useEffect(() => {
    if (!detailOpen) return;
    window.history.pushState({ eaDetail: true }, "");
    const onPop = () => setDetail(null);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (window.history.state?.eaDetail) window.history.back(); // closed by ✕ – drop our history entry
    };
  }, [detailOpen]);
  const openDetail = (stock, quote) => (guestRef.current ? setAuthModal("signin") : (track("detail"), setDetail({ stock, quote })));
  const guestRef = useRef(false); // read by openDetail (defined before the auth state)
  // user's holding of a ticker across all brokers (lots, qty, average price)
  const holdingFor = (ticker) => {
    const lots = [];
    let qty = 0, cost = 0, currency = null;
    const brokers = [];
    const extra = {};
    for (const [id, acc] of Object.entries(portfolio.brokers || {})) {
      for (const p of acc.positions || []) {
        if (p.ticker !== ticker) continue;
        const bn = id === "manual" ? t.manualTitle : brokerById(id)?.name || id;
        brokers.push(bn);
        currency = currency || p.currency;
        if (Number.isFinite(p.qty) && Number.isFinite(p.avgPrice)) { qty += p.qty; cost += p.qty * p.avgPrice; }
        for (const l of p.lots || []) lots.push({ ...l, broker: bn });
        // fund / bond without a market price: statement data for its own detail
        if (p.noQuote) Object.assign(extra, { offline: true, isin: p.isin, category: p.category, maturity: p.maturity, ter: p.ter, price: p.statementPrice,
          paidIncome: (extra.paidIncome || 0) + (p.paidIncome || 0), reportDate: acc.reportDate, accountFees: acc.accountFees || [] });
      }
    }
    if (!brokers.length) return null;
    return { lots, qty, avgPrice: qty ? cost / qty : NaN, currency: currency || "USD", brokers, ...extra };
  };
  const toastTimer = useRef(null);
  // link "…/?add=AAPL,MSFT" adds those tickers to Oblíbené (watchlist), then cleans the address bar
  useEffect(() => {
    const u = new URL(window.location.href);
    const raw = u.searchParams.get("add");
    if (!raw) return;
    const tks = raw.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9.\-/]{1,12}$/.test(x)).slice(0, 50);
    u.searchParams.delete("add");
    window.history.replaceState(window.history.state, "", u.pathname + (u.search || "") + u.hash);
    if (!tks.length) return;
    let added = 0;
    setWatchTickers((w) => { const n = [...w]; for (const tk of tks) if (!n.includes(tk)) { n.push(tk); added++; } return n; });
    setTimeout(() => toast(added ? `Přidáno do Oblíbených: ${added}` : "Všechny už v Oblíbených jsou"), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // daily snapshot of the whole portfolio (CZK) for the "Vývoj portfolia" chart – only from live prices
  useEffect(() => {
    if (source === "demo" || demo || !Object.keys(portfolio.brokers || {}).length) return;
    const { total } = buildOverview(portfolio, quotes, "CZK", sectorsAll, riskOverrides);
    if (!(total.value > 0)) return;
    const d = new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const spy = quotes.SPY && !quotes.SPY.demo ? quotes.SPY.price : undefined;
    setPfHistory((h) => {
      const cur = h[key];
      if (cur && Math.abs(cur.v - total.value) / total.value < 0.001 && (cur.spy || !spy)) return h;
      const rl = Object.values(portfolio.brokers || {}).reduce((s, acc) => { const k = fxRate(acc.accountCurrency, "CZK"); return s + (acc.trades || []).reduce((t, x) => t + (Number.isFinite(x.pl) ? x.pl * k : 0), 0); }, 0);
      const next = { ...h, [key]: { v: Math.round(total.value), inv: Number.isFinite(total.invested) ? Math.round(total.invested) : null, rl: Math.round(rl), ...(spy ? { spy } : cur?.spy ? { spy: cur.spy } : {}), ...(Number.isFinite(fxRate("USD", "CZK")) ? { usd: +fxRate("USD", "CZK").toFixed(4) } : {}) } };
      const keys = Object.keys(next).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - 1500))) delete next[k];
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, source, portfolio, demo]);

  // portfolio value back in time, rebuilt from the statements + historical prices (once per statement change)
  const [backfilled, setBackfilled] = useState(null);
  const bfSig = signature(portfolio);
  const bfReady = source !== "demo" && Object.keys(quotes).length > 0;
  useEffect(() => {
    if (!bfReady || !Object.keys(portfolio.brokers || {}).length) return;
    const cached = readCache(bfSig);
    if (cached) { setBackfilled(cached); return; }
    let alive = true;
    backfill(portfolio, quotes).then((r) => { if (alive && r?.points) { setBackfilled(r.points); saveCache(bfSig, r.points); } }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bfSig, bfReady]);
  // real daily snapshots win over the rebuilt values
  const historyAll = useMemo(() => (backfilled ? { ...backfilled, ...pfHistory } : pfHistory), [backfilled, pfHistory]);

  // ---------- account & cloud sync ----------
  const [user, setUser] = useState(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [premiumOpen, setPremiumOpen] = useState(() => { try { return new URLSearchParams(window.location.search).has("premium"); } catch { return false; } });
  useEffect(() => { const f = () => setSupportOpen(true); window.addEventListener("ea-support", f); return () => window.removeEventListener("ea-support", f); }, []);
  useEffect(() => { const f = () => setPremiumOpen(true); window.addEventListener("ea-premium", f); return () => window.removeEventListener("ea-premium", f); }, []);
  useEffect(() => { const f = () => setInviteOpen(true); window.addEventListener("ea-invite", f); return () => window.removeEventListener("ea-invite", f); }, []);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [legal, setLegal] = useState(null); // "privacy" | "terms"
  useEffect(() => {
    const h = (e) => setLegal(e.detail || "privacy");
    window.addEventListener("ea-legal", h);
    return () => window.removeEventListener("ea-legal", h);
  }, []);
  const [adminOpen, setAdminOpen] = useState(false);
  const [isAdminReal, setIsAdmin] = useState(false);
  const previewFree = isPreviewFree(); // 👁 administrator looks at the app as an ordinary non-paying user
  const isAdmin = isAdminReal && !previewFree;
  const [adminOpenMsgs, setAdminOpenMsgs] = useState(0);
  // people the administrator allowed (Správa aplikace → Povolit AI analýzy) – also unlimited saved valuations
  const [theme, setThemeState] = useState(getTheme);
  const [aiAllowed, setAiAllowed] = useState(null);
  const [accessInfo, setAccessInfo] = useState(null); // the whole /api/stats?access answer (credits for the profile menu)
  // 👑 Premium status from the server ({paid, until, beta, active, month, year, ...}); null = not known yet
  const [plan, setPlan] = useState(null);
  const [invited, setInvited] = useState(0); // new members who came through my invitation (+5 valuations each)
  const [invitedSeen, setInvitedSeen] = usePersisted("ea_invited_seen_v1", null);
  const [refPaid, setRefPaid] = useState(0); // invited people who paid Premium (+1 month of Premium each)
  const [refPaidSeen, setRefPaidSeen] = usePersisted("ea_refpaid_seen_v1", null);
  useEffect(() => {
    if (!user) { setAiAllowed(null); return; }
    let live = true;
    getSupabase().then((sb) => sb?.auth.getSession()).then(async (r) => {
      const token = r?.data?.session?.access_token;
      if (!token) return;
      const d = await fetch("/api/stats?access=1&symbol=-", { headers: { Authorization: `Bearer ${token}` } }).then((x) => x.json()).catch(() => null);
      if (live && d && !d.error) setAccessInfo(d);
      if (live && d) { setAiAllowed(d.allowed === true); if (typeof d.invited === "number") setInvited(d.invited); if (typeof d.refPaid === "number") setRefPaid(d.refPaid); if (d.premium) setPlan({ ...d.premium, account: d.pay?.account || "", code: d.pay?.code || "", auto: d.pay?.auto === true }); }
    });
    return () => { live = false; };
  }, [user]);
  // usage statistics: which tab is open (counted once a day per person; the administrator is not counted)
  useEffect(() => { setUsageSkip(isAdminReal); }, [isAdminReal]);
  useEffect(() => {
    const id = setTimeout(() => track(`tab:${tab}`), 2500); // wait so the administrator check finishes first
    return () => clearTimeout(id);
  }, [tab, user]);

  // administrator? (decided in the database – public.is_admin(); nobody else gets the 🛡️ icon)
  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    let alive = true;
    getSupabase().then((sb) => sb?.rpc("is_admin")).then((r) => {
      if (!alive || !r || r.error || r.data !== true) return;
      setIsAdmin(true);
      try { if (new URLSearchParams(window.location.search).has("admin")) setAdminOpen(true); } catch { /* ignore */ }
      getSupabase().then((sb) => sb.from("support_messages").select("id", { count: "exact", head: true }).eq("done", false))
        .then((c) => alive && setAdminOpenMsgs(c?.count || 0)).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [user]);
  const [authReady, setAuthReady] = useState(false); // session checked → only then lock things for guests
  const [authModal, setAuthModal] = useState(null); // null | "signin" | "newpass"
  // guests (not signed in) see only a preview of the main page (and the about page); everything else asks to register
  const isLocked = (k) => authConfigured() && authReady && !user && !OPEN_TABS.includes(k);
  const guest = authConfigured() && authReady && !user;
  // links from the intro page (/uvod): ?signup=1 opens "Založit účet" for visitors
  useEffect(() => {
    if (!guest) return;
    try {
      const u = new URL(window.location.href);
      if (!u.searchParams.has("signup")) return;
      u.searchParams.delete("signup");
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
      setAuthModal("signup");
    } catch { /* ignore */ }
  }, [guest]);
  guestRef.current = guest;
  // guest opens the app → the sign-in panel right away (once per visit; closed = they can look at the preview)
  useEffect(() => {
    if (!guest) return;
    try { if (sessionStorage.getItem("ea_guest_prompted")) return; sessionStorage.setItem("ea_guest_prompted", "1"); } catch { /* private mode */ }
    setAuthModal((m) => m || "signin");
  }, [guest]);
  const cz = lang !== "en";
  const [syncState, setSyncState] = useState("off"); // off | syncing | saved | error
  const syncedFor = useRef(null); // user id whose data has been merged
  const saveTimer = useRef(null);

  const snapshot = useCallback(
    () => ({ portfolio: realPortfolio, saved, watchTickers, watchOrder, sectorOverrides, riskOverrides, buyLevels, ...(Object.keys(targets || {}).length ? { targets } : {}), ...(divGoal ? { divGoal } : {}), ...(mixGoal ? { mixGoal } : {}), notes, alerts, baseCcy, lang, avatar, pfHistory, ...(weeklyEmail ? { weeklyEmail: true } : {}), ...(morningOff ? { morningOff: true } : {}), ...(chatOff ? { chatOff: true } : {}), ...(welcomed ? { welcomed } : {}), ...(tourSeen ? { tourSeen } : {}), ...(inboxSeen?.keys?.length ? { inboxSeen } : {}), ...(taxArchive?.length ? { taxArchive } : {}), ...(analyses?.length ? { analyses } : {}), ...(Object.keys(analysesRemoved || {}).length ? { analysesRemoved } : {}), ...(referredBy ? { referredBy } : {}) }),
    [realPortfolio, saved, watchTickers, watchOrder, sectorOverrides, riskOverrides, buyLevels, targets, divGoal, mixGoal, notes, alerts, baseCcy, lang, avatar, pfHistory, referredBy, weeklyEmail, morningOff, chatOff, welcomed, tourSeen, inboxSeen, taxArchive, analyses, analysesRemoved]
  );
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;

  function applyData(d) {
    if (d.portfolio) setRealPortfolio(d.portfolio);
    if (d.saved) setSaved(d.saved);
    if (d.watchTickers) setWatchTickers(d.watchTickers);
    if (Array.isArray(d.watchOrder)) setWatchOrder(d.watchOrder);
    if (d.sectorOverrides) setSectorOverrides(d.sectorOverrides);
    if (d.riskOverrides) setRiskOverrides(d.riskOverrides);
    if (d.buyLevels) setBuyLevels(d.buyLevels);
    if (d.targets) setTargets(d.targets);
    if (d.divGoal) setDivGoal(d.divGoal);
    if (d.mixGoal) setMixGoal(d.mixGoal);
    if (d.notes) setNotes(d.notes);
    if (d.alerts) setAlerts(d.alerts);
    if (d.baseCcy) setBaseCcy(d.baseCcy);
    if (d.avatar !== undefined) setAvatar(d.avatar);
    if (d.pfHistory) setPfHistory(d.pfHistory);
    if (d.referredBy) setReferredBy(d.referredBy);
    setWeeklyEmail(d.weeklyEmail === true);
    setMorningOff(d.morningOff === true);
    setChatOff(d.chatOff === true);
    if (d.welcomed) setWelcomed(d.welcomed);
    if (d.tourSeen) setTourSeen(d.tourSeen);
    if (Array.isArray(d.taxArchive)) setTaxArchive(d.taxArchive);
    if (Array.isArray(d.analyses)) setAnalyses(d.analyses);
    if (d.analysesRemoved) setAnalysesRemoved(d.analysesRemoved);
    if (d.inboxSeen?.keys) setInboxSeen((cur) => mergeSeen(cur, d.inboxSeen));
  }

  // 💾 backup: download all own data / add data from a backup file (merged – nothing is deleted)
  function backupNow() {
    track("backup");
    downloadBackup(snapRef.current());
    toast(lang === "en" ? "💾 Backup downloaded – keep the file somewhere safe." : sk("💾 Záloha stažena – soubor si uložte na bezpečné místo."));
  }
  async function restoreBackup(file) {
    try {
      const { data, savedAt } = readBackup(await file.text());
      applyData(restoreInto(snapRef.current(), data));
      track("restore");
      const d = savedAt ? savedAt.split("-").reverse().map(Number).join(". ") : "";
      toast(lang === "en" ? `✅ Backup ${savedAt} restored – its data was added to yours.` : sk`✅ Záloha z ${d} obnovena – data se přidala k těm současným.`);
    } catch {
      toast(lang === "en" ? "This file is not an Equity Analyzer backup." : sk("Tento soubor není záloha z Equity Analyzeru."));
    }
  }

  useEffect(() => {
    if (!authConfigured()) return;
    let unsub = null;
    getSupabase().then((sb) => {
      sb.auth.getSession().then(({ data }) => { setUser(data.session?.user || null); setAuthReady(true); });
      const { data } = sb.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") setAuthModal("newpass");
        setUser(session?.user || null);
      });
      unsub = data.subscription;
    });
    return () => unsub?.unsubscribe();
  }, []);

  // after sign-in: merge this device's data with the account, then upload
  useEffect(() => {
    if (!user || syncedFor.current === user.id) return;
    let cancelled = false;
    (async () => {
      setSyncState("syncing");
      try {
        const remote = await loadRemote(user.id);
        if (cancelled) return;
        const merged = remote ? mergeData(remote, snapRef.current()) : snapRef.current();
        // a new account that came through an invitation link remembers the inviter's code
        try {
          const ref = localStorage.getItem("ea_ref_v1");
          const fresh = Date.now() - new Date(user.created_at || 0) < 3 * 864e5;
          if (ref && fresh && !merged.referredBy && ref !== refCode(user)) {
            merged.referredBy = ref;
            // let the administrator know (shows up in Správa → Zprávy od uživatelů)
            getSupabase().then((sb) => sb?.from("support_messages").insert({ user_id: user.id, reply_to: null,
              message: `🎁 [automatická zpráva] Nový uživatel se přidal přes pozvánku. Kód pozvánky: ${ref} – kdo pozval, uvidíte ve Správa → Registrovaní („přišel na pozvánku od“).` })).catch(() => {});
          }
        } catch { /* ignore */ }
        applyData(merged);
        await saveRemote(user.id, merged);
        syncedFor.current = user.id;
        setSyncState("saved");
      } catch (e) {
        console.error(e);
        setSyncState("error");
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // every change is saved to the account (debounced)
  useEffect(() => {
    if (!user || syncedFor.current !== user.id) return;
    clearTimeout(saveTimer.current);
    setSyncState("syncing");
    saveTimer.current = setTimeout(() => {
      saveRemote(user.id, snapRef.current())
        .then(() => setSyncState("saved"))
        .catch(() => setSyncState("error"));
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realPortfolio, saved, watchTickers, watchOrder, sectorOverrides, riskOverrides, buyLevels, targets, divGoal, mixGoal, notes, alerts, baseCcy, avatar, pfHistory, weeklyEmail, morningOff, chatOff, referredBy, welcomed, tourSeen, inboxSeen, taxArchive, analyses, analysesRemoved]);

  function onSignedOut(clearLocal) {
    syncedFor.current = null;
    setUser(null);
    setSyncState("off");
    if (clearLocal) {
      setRealPortfolio({ brokers: {} }); setDemoOn(false);
      setSaved([]); setWeeklyEmail(false); setReferredBy(null); setWelcomed(null); setTourSeen(null); setInboxSeen({ at: "", keys: [] }); setTaxArchive([]); setAnalyses([]); setAnalysesRemoved({});
      setWatchTickers([]);
      setWatchOrder([]);
      setSectorOverrides({});
      setRiskOverrides({});
      setBuyLevels({});
      setTargets({});
      setDivGoal(null);
      setNotes({});
      setAlerts({});
    }
  }

  const toast = useCallback((msg, ms = 2600) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), ms);
  }, []);
  toastRef.current = toast;

  // all symbols we need prices for + last known prices (for demo fallback)
  const { symbols, hints } = useMemo(() => {
    // order = priority when the data plan limits how many prices load at once:
    // holdings → currencies → market tiles → watched stocks → Magnificent 7
    const s = new Set();
    const h = {};
    for (const acc of Object.values(portfolio.brokers || {})) {
      for (const p of acc.positions || []) {
        const sym = quoteSymbol(p);
        s.add(sym);
        if (Number.isFinite(p.statementPrice)) h[sym] = p.statementPrice;
      }
    }
    for (const pair of FX_PAIRS) { s.add(pair); h[pair] = demoFx()[pair.split("/")[0]]; }
    for (const m of MARKETS) { s.add(m.symbol); h[m.symbol] = m.demo; }
    for (const m of WATCH_MARKETS) s.add(m.symbol); // Oblíbené: BTC, ETH, S&P 500, Nasdaq, VIX, oil
    for (const tk of watchTickers) s.add(tk);
    for (const m of MAG7) s.add(m.ticker);
    s.add("SPY"); // benchmark for the portfolio history chart
    for (const b of BASKET_SYMBOLS) s.add(b); // sector / theme ETFs – lowest priority
    return { symbols: [...s], hints: h };
  }, [portfolio, watchTickers]);

  // tickers for the earnings strip: everything held at brokers + manually watched
  const earnTickers = useMemo(() => {
    const s = new Set();
    for (const acc of Object.values(portfolio.brokers || {})) for (const p of acc.positions || []) s.add(quoteSymbol(p));
    for (const tk of watchTickers) s.add(tk);
    return [...s];
  }, [portfolio, watchTickers]);
  // quarterly results published in the last 14 days for held / watched stocks → "Události" lights up until opened
  const [earnSeen, setEarnSeen] = usePersisted("ea_earn_seen_v1", []);
  const earnKeys = useMemo(() => {
    const out = [];
    for (const sym of earnTickers) {
      const f = fundamentals[sym];
      const le = f?.lastEarnings;
      if (!le?.date || f.demo) continue;
      const ago = (Date.now() - Date.parse(le.date + "T12:00:00")) / 864e5;
      if (ago > -1 && ago <= 14) out.push(`${sym}:${le.date}`);
    }
    return out;
  }, [earnTickers, fundamentals]);
  const earnNewKeys = earnKeys.filter((k) => !earnSeen.includes(k));
  const morningToday = useMorningToday(user && !demoOn ? user : null); // today's 5 AI morning news (home tile + Přehled dne)
  const [dayOpenReq, setDayOpenReq] = useState(0); // "Zprávy" in the top bar → opens the "Přehled dne" tile
  const [earnNewShown, setEarnNewShown] = useState(null); // keys marked "NOVÉ" while the panel is open
  // home screen card: results from the last 4 days not yet seen / closed
  const earnAlerts = useMemo(() => earnNewKeys.map((key) => {
    const i = key.lastIndexOf(":"), sym = key.slice(0, i), le = fundamentals[sym]?.lastEarnings;
    if (!le || (Date.now() - Date.parse(le.date + "T12:00:00")) / 864e5 > 4) return null;
    return { key, symbol: sym, ticker: sym.replace(/\.US$/, ""), name: quotes[sym]?.name || fundamentals[sym]?.name || "", le };
  }).filter(Boolean), [earnNewKeys.join("|"), fundamentals, quotes]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeEarn = (keys) => setEarnSeen((s) => [...keys, ...s.filter((k) => !keys.includes(k))].slice(0, 200));

  // "Upozornění" on the main screen
  const inboxStocks = useMemo(() => {
    const m = new Map();
    for (const acc of Object.values(realPortfolio.brokers || {})) for (const p of acc.positions || []) if (!m.has(p.ticker)) m.set(p.ticker, { ticker: p.ticker, symbol: quoteSymbol(p), name: p.name, held: true });
    for (const tk of [...watchTickers, ...Object.keys(alerts || {}), ...Object.keys(buyLevels || {})]) if (!m.has(tk)) m.set(tk, { ticker: tk, symbol: alerts?.[tk]?.symbol || tk, name: tk, held: false });
    return [...m.values()];
  }, [realPortfolio, watchTickers, alerts, buyLevels]);
  // invitation bonus notice (one per new member count, so it shows once)
  const inviteNotes = useMemo(() => (invited > 0 ? [{
    key: `live:ref:${invited}`,
    title: lang === "en" ? "🎉 A new member joined through your invitation" : sk("🎉 Na vaši pozvánku se přidal nový člen"),
    body: lang === "en" ? `You get +5 free fair-value estimates (now ${5 + 5 * invited} in total). Thank you!` : sk`Získáváte +5 výpočtů férové ceny zdarma (teď celkem ${5 + 5 * invited}). Děkujeme!`,
  }] : []), [invited, lang]);
  // 👑 an invited person paid for Premium → one month of Premium for me
  const refNotes = useMemo(() => (refPaid > 0 ? [...inviteNotes, {
    key: `live:refpaid:${refPaid}`,
    title: lang === "en" ? "👑 Your invited friend got Premium" : sk("👑 Váš pozvaný si pořídil Premium"),
    body: lang === "en" ? "Thank you! You get one month of Premium free." : sk("Děkujeme! Máte měsíc Premium zdarma navíc."),
  }] : inviteNotes), [inviteNotes, refPaid, lang]);
  useEffect(() => {
    if (refPaid > (refPaidSeen ?? 0)) {
      toast(lang === "en" ? "👑 Your invited friend got Premium – one month of Premium free for you!" : sk("👑 Váš pozvaný si pořídil Premium – máte měsíc Premium zdarma!"));
      setRefPaidSeen(refPaid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refPaid]);
  useEffect(() => {
    if (invited > (invitedSeen ?? 0)) {
      toast(lang === "en" ? `🎉 A new member joined through your invitation – +5 fair-value estimates!` : sk`🎉 Na vaši pozvánku se přidal nový člen – máte +5 výpočtů férové ceny!`);
      setInvitedSeen(invited);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invited]);
  // new messages in the Community chat (from others, since the chat was last opened)
  const [chatNew, setChatNew] = useState([]); // [{ id, at, body, nick }]
  const [chatSeenAt, setChatSeenAt] = useState(() => { try { return localStorage.getItem("ea_chat_seen_v1") || ""; } catch { return ""; } });
  useEffect(() => {
    if (!user || !authConfigured()) { setChatNew([]); return; }
    let alive = true;
    const load = async () => {
      const sb = await getSupabase();
      if (!sb || !alive) return;
      // first run: only messages from now on count as new
      let since = chatSeenAt;
      if (!since) { since = new Date().toISOString(); try { localStorage.setItem("ea_chat_seen_v1", since); } catch { /* ignore */ } setChatSeenAt(since); return; }
      const { data } = await sb.from("chat_messages").select("id,user_id,body,created_at").gt("created_at", since).neq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
      if (!alive || !data) return;
      const ids = [...new Set(data.map((m) => m.user_id))];
      let nicks = {};
      if (ids.length) {
        const { data: ps } = await sb.from("community_profiles").select("user_id,nickname").in("user_id", ids);
        nicks = Object.fromEntries((ps || []).map((x) => [x.user_id, x.nickname]));
      }
      if (alive) setChatNew(data.map((m) => ({ id: m.id, at: m.created_at, body: String(m.body || ""), nick: nicks[m.user_id] || "?" })));
    };
    load().catch(() => {});
    const id = setInterval(() => load().catch(() => {}), 60_000);
    const onFocus = () => load().catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => { alive = false; clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [user, chatSeenAt]);
  // a new chat message while the app is open → short pop-up (once per message)
  const chatToastId = useRef(null);
  useEffect(() => {
    const m = chatNew[0];
    if (!m || chatOff || tab === "community") return;
    if (chatToastId.current === m.id) return;
    const first = chatToastId.current === null && Date.now() - Date.parse(m.at) > 10 * 60_000; // old unread ones on start → only the badge
    chatToastId.current = m.id;
    if (first) return;
    const text = m.body.length > 80 ? m.body.slice(0, 80) + "…" : m.body;
    toast(`💬 ${m.nick}: ${text}`, 7000);
  }, [chatNew]); // eslint-disable-line react-hooks/exhaustive-deps
  // opening the Community tab = messages read
  useEffect(() => {
    if (tab !== "community" || !user) return;
    const now = new Date().toISOString();
    try { localStorage.setItem("ea_chat_seen_v1", now); } catch { /* ignore */ }
    setChatSeenAt(now); setChatNew([]);
  }, [tab, user]);
  const chatNotes = useMemo(() => {
    if (!chatNew.length) return refNotes;
    const m = chatNew[0], n = chatNew.length, en = lang === "en";
    const text = m.body.length > 90 ? m.body.slice(0, 90) + "…" : m.body;
    return [...refNotes, {
      key: `live:chat:${m.id}`,
      title: en ? `💬 ${n} new message${n > 1 ? "s" : ""} in the Community` : n === 1 ? sk("💬 Nová zpráva v Komunitě") : sk`💬 ${n} ${n < 5 ? sk("nové zprávy") : sk("nových zpráv")} v Komunitě`,
      body: `${m.nick}: ${text}`,
      onClick: () => { setInboxOpen(false); goTab("community"); },
    }];
  }, [chatNew, refNotes, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // 👑 paid Premium ends within 7 days → a notice and a card on Home with "Prodloužit"
  const premLeft = plan?.paid ? premiumLeft(plan.until, new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" })) : null;
  const premSoon = premLeft != null && premLeft <= 7 && !previewFree;
  const premNotes = useMemo(() => {
    if (!premSoon) return chatNotes;
    const en = lang === "en";
    const when = premLeft === 0 ? (en ? "today" : sk("dnes")) : premLeft === 1 ? (en ? "tomorrow" : sk("zítra")) : en ? `in ${premLeft} days` : premLeft <= 4 ? sk`za ${premLeft} dny` : sk`za ${premLeft} dní`;
    return [...chatNotes, {
      key: `live:premend:${plan.until}:${premLeft <= 1 ? 1 : 7}`,
      title: en ? `👑 Your Premium ends ${when}` : sk`👑 Vaše Premium končí ${when}`,
      body: en ? "Extend it so you keep the AI analyses and other Premium features." : sk("Prodlužte ho, ať vám zůstanou AI analýzy a další funkce Premium."),
      onClick: () => { setInboxOpen(false); setPremiumOpen(true); },
    }];
  }, [chatNotes, premSoon, premLeft, plan?.until, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // ⚖️ too much money in one stock / sector → one notice per situation and month
  const concNotes = useMemo(() => {
    const chatNotes = premNotes;
    if (demo || !user) return chatNotes;
    const c = concentration(buildOverview(portfolio, quotes, baseCcy, sectorsAll, riskOverrides).rows);
    if (!c || c.level === "ok") return chatNotes;
    const en = lang === "en", i = c.issues[0];
    const what = i.kind === "stock" ? i.id : (en ? `Sector ${sectorLabel(i.id, lang)}` : sk`Sektor ${sectorLabel(i.id, lang)}`);
    return [...chatNotes, {
      key: `live:conc:${c.key}:${new Date().toISOString().slice(0, 7)}`,
      title: en ? `⚖️ ${what} is ${Math.round(i.pct)} % of your portfolio` : sk`⚖️ ${what} tvoří ${Math.round(i.pct)} % portfolia`,
      body: en ? "A large share in one place raises the risk. Have a look at the spread on the Watchlist." : sk("Velký podíl na jednom místě zvyšuje riziko. Podívejte se na rozložení na úvodní stránce."),
      onClick: () => { setInboxOpen(false); goTab("home"); },
    }];
  }, [premNotes, demo, user, portfolio, quotes, baseCcy, sectorsAll, riskOverrides, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const inbox = useInbox({ user, stocks: inboxStocks, quotes, buyLevels, targets, alerts, fundamentals, lang, seen: inboxSeen, setSeen: setInboxSeen, extra: concNotes });
  // the strip can be hidden with ✕; it comes back by itself when something new arrives (or via the 🔔 in the header)
  const [inboxHidden, setInboxHiddenRaw] = useState(() => { try { return localStorage.getItem("ea_inbox_hidden_v1") === "1"; } catch { return false; } });
  const setInboxHidden = (v) => { setInboxHiddenRaw(v); try { localStorage.setItem("ea_inbox_hidden_v1", v ? "1" : "0"); } catch { /* private mode */ } };
  const [inboxOpen, setInboxOpen] = useState(() => { try { return new URLSearchParams(window.location.search).has("inbox"); } catch { return false; } });

  // last REAL quote per symbol (also kept across app starts). When the free data plan
  // skips a symbol this round, we show its last real price instead of an invented demo one
  // – otherwise the portfolio total jumps up and down between refreshes.
  const liveRef = useRef(null);
  if (liveRef.current === null) {
    try { liveRef.current = JSON.parse(localStorage.getItem("ea_lastLiveQuotes") || "{}"); } catch { liveRef.current = {}; }
  }
  // positions that have only a ticker instead of a company name (added by hand, some statements):
  // take the name from the price data, or ask /api/stats once per session
  const nameTried = useRef(new Set());
  useEffect(() => {
    const need = [];
    for (const acc of Object.values(realPortfolio.brokers || {})) for (const p of acc.positions || []) {
      const n = String(p.name || "").trim().toUpperCase();
      if (!n || n === String(p.ticker || "").toUpperCase() || n === String(p.brokerSymbol || "").toUpperCase()) need.push(quoteSymbol(p));
    }
    const todo = [...new Set(need)];
    if (!todo.length) return;
    (async () => {
      const found = {};
      for (const sym of todo) {
        const qn = quotes[sym] && !quotes[sym].demo && quotes[sym].name;
        if (qn) { found[sym] = qn; continue; }
        if (nameTried.current.has(sym) || Object.keys(found).length > 8) continue;
        nameTried.current.add(sym);
        try { const st = await getStats(sym); if (st && !st.demo && st.name) found[sym] = st.name; } catch { /* next session */ }
      }
      const clean = Object.fromEntries(Object.entries(found).map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => v && v.toUpperCase() !== k.toUpperCase()));
      if (!Object.keys(clean).length) return;
      setRealPortfolio((pf) => {
        let changed = false;
        const brokers = Object.fromEntries(Object.entries(pf.brokers || {}).map(([id, acc]) => [id, { ...acc, positions: (acc.positions || []).map((p) => {
          const nm = clean[quoteSymbol(p)], n = String(p.name || "").trim().toUpperCase();
          if (!nm || (n && n !== String(p.ticker || "").toUpperCase() && n !== String(p.brokerSymbol || "").toUpperCase())) return p;
          changed = true;
          return { ...p, name: nm };
        }) }]));
        return changed ? { ...pf, brokers } : pf;
      });
    })();
  }, [realPortfolio, quotes]);

  const refresh = useCallback(async () => {
    const r = await getQuotes(symbols, hints);
    const live = liveRef.current, today = new Date().toDateString();
    const merged = { ...r.quotes };
    for (const [sym, q] of Object.entries(r.quotes)) {
      if (q && !q.demo) live[sym] = { ...q, _at: Date.now() };
      else if (live[sym]) {
        const old = live[sym];
        // from an earlier day → the price is still the best we have, but its "today" change is not
        merged[sym] = new Date(old._at).toDateString() === today ? old : { ...old, previousClose: NaN, change: NaN, changePct: NaN };
      }
    }
    try { localStorage.setItem("ea_lastLiveQuotes", JSON.stringify(live)); } catch { /* storage full / private mode */ }
    setFxFromQuotes(merged);
    setQuotes(merged);
    setSource(r.source);
    setUpdatedAt(new Date());
  }, [symbols, hints]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  // price alerts: fire once when a level is crossed (while the app is open)
  const firedRef = useRef({});
  useEffect(() => {
    for (const [tk, a] of Object.entries(alerts)) {
      const q = quotes[a.symbol || tk];
      if (!q || !Number.isFinite(q.price)) continue;
      const hitAbove = Number.isFinite(a.above) && q.price >= a.above;
      const hitBelow = Number.isFinite(a.below) && q.price <= a.below;
      const key = `${tk}|${hitAbove ? "a" : ""}${hitBelow ? "b" : ""}`;
      if ((hitAbove || hitBelow) && !firedRef.current[key]) {
        firedRef.current[key] = true;
        const msg = t.rowMenu.alertFired(tk, q.price.toFixed(2), hitAbove ? a.above : a.below, hitAbove);
        toast(msg);
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Equity Analyzer", { body: msg, icon: "/icon-192-v2.png" });
        } catch { /* ignore */ }
      }
      if (!hitAbove && !hitBelow) { delete firedRef.current[`${tk}|a`]; delete firedRef.current[`${tk}|b`]; delete firedRef.current[`${tk}|ab`]; }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, alerts]);

  // new version check: when the app comes back to the foreground → reload to the new version at once;
  // while it stays open on screen (every 5 min) → only offer it ("Je tu nová verze – Obnovit"), no surprise reload
  useEffect(() => {
    const mine = [...document.scripts].map((x) => x.src).find((src) => /\/assets\/index-[^/]+\.js$/.test(src));
    if (!mine) return; // dev server
    let busy = false;
    const check = async (e) => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const html = await (await fetch(`/?v=${Date.now()}`, { cache: "no-store" })).text();
        const m = html.match(/\/assets\/index-[^"']+\.js/);
        if (m && !mine.endsWith(m[0])) { if (e === "timer") setNewVersion(true); else window.location.reload(); }
      } catch { /* offline – try later */ }
      busy = false;
    };
    const id = setInterval(() => check("timer"), 5 * 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    check();
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, []);

  // buy levels: pop-up once when the price gets within 1 % of the level (or below it)
  const buyFiredRef = useRef({});
  useEffect(() => {
    for (const [tk, lvl] of Object.entries(buyLevels || {})) {
      const q = quotes[tk] || quotes[`${tk}.US`];
      if (!q || !Number.isFinite(q.price) || !Number.isFinite(lvl)) continue;
      const near = q.price <= lvl * 1.01;
      if (near && !buyFiredRef.current[tk]) {
        buyFiredRef.current[tk] = true;
        const msg = q.price <= lvl
          ? (lang === "en" ? `🎯 ${tk} reached your buy price ${lvl} (now ${q.price.toFixed(2)})` : sk`🎯 ${tk} je na vaší nákupní ceně ${lvl} (teď ${q.price.toFixed(2)})`)
          : (lang === "en" ? `🔔 ${tk} is within 1 % of your buy price ${lvl} (now ${q.price.toFixed(2)})` : sk`🔔 ${tk} je do 1 % od vaší nákupní ceny ${lvl} (teď ${q.price.toFixed(2)})`);
        toast(msg);
        try { if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Equity Analyzer", { body: msg, icon: "/icon-192-v2.png" }); } catch { /* ignore */ }
      }
      if (!near && q.price > lvl * 1.02) delete buyFiredRef.current[tk]; // re-arm after moving away
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, buyLevels]);

  // earnings / dividends – slow-changing, fetched when the symbol list changes
  const symbolsKey = symbols.join(",");
  const quotesReady = Object.keys(quotes).length > 0;
  useEffect(() => {
    if (!quotesReady) return;
    const prices = Object.fromEntries(Object.entries(quotes).map(([k, q]) => [k, q.price]));
    getFundamentals(symbols.filter((s) => !s.includes("/") && !INDEX_SYMS.has(s)), prices).then((r) => setFundamentals(r.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsKey, quotesReady]);

  // look up the sector of held tickers that are still "Nezařazeno"
  useEffect(() => {
    const unknown = [];
    for (const acc of Object.values(portfolio.brokers || {})) for (const p of acc.positions || []) {
      const sym = quoteSymbol(p);
      if (sectorOf(p.brokerSymbol || p.ticker, sectorsAll, p.category, p.name) === "unknown" && !(sym.toUpperCase() in autoSectors)) unknown.push(sym);
    }
    if (!unknown.length) return;
    fetch(`/api/logo?sectors=1&symbols=${encodeURIComponent([...new Set(unknown)].slice(0, 30).join(","))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setAutoSectors((o) => {
          const n = { ...o };
          for (const sym of unknown) n[sym.toUpperCase()] = industryToSector(d.industries?.[sym]) || null; // null = asked, not found
          return n;
        });
      }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolio]);
  const setSectorOverride = (symbol, sector) =>
    setSectorOverrides((o) => ({ ...o, [String(symbol).toUpperCase()]: sector }));
  const setRiskOverride = (symbol, risk) =>
    setRiskOverrides((o) => ({ ...o, [String(symbol).toUpperCase()]: Number(risk) }));

  // without the administrator's permission at most FREE_DCF saved valuations (a new one of an already saved ticker only replaces it)
  const FREE_DCF = 5 + 5 * invited;
  // Premium locks only once the server says the beta is over and this person has not paid
  const premiumLocked = Boolean(user) && !isAdmin && plan?.active === false;
  const dcfUnlimited = isAdmin || aiAllowed === true || plan?.paid === true;
  function saveDcf(item) {
    const tkU = String(item.ticker || "").toUpperCase();
    const replaces = tkU && saved.some((x) => String(x.ticker || "").toUpperCase() === tkU);
    if (!dcfUnlimited && !replaces && saved.length >= FREE_DCF) return false;
    // a new valuation of the same ticker replaces the older one (keeps the list up to date)
    setSaved((s) => [item, ...s.filter((x) => !item.ticker || String(x.ticker || "").toUpperCase() !== String(item.ticker).toUpperCase())]);
    const tk = (item.ticker || "").toUpperCase();
    if (tk) setWatchTickers((w) => (w.includes(tk) ? w : [...w, tk]));
    return true;
  }

  // leaving the valuation any other way forgets where it came from
  useEffect(() => { if (tab !== "dcf") setDcfReturn(null); }, [tab]);

  // after switching a drawer, scroll so the tab strip sits at the very top and the content starts right under it
  const navRef = useRef(null);
  const toContent = (k) => requestAnimationFrame(() => requestAnimationFrame(() => {
    window.scrollTo({ top: 0 });
    if (!navRef.current) return;
    navRef.current.querySelector(".tab.active")?.scrollIntoView({ inline: "center", block: "nearest" });
  }));

  const [gsOpen, setGsOpen] = useState(false); // 🔍 search across the app
  useEffect(() => {
    const k = (e) => {
      const typing = e.target.closest?.("input, textarea, select, [contenteditable=true]");
      if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setGsOpen((v) => !v); }
      else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setGsOpen(true); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const [lastSub, setLastSub] = useState({}); // last opened page inside Trh / Nástroje
  function goTab(k) {
    if (k === "market" || k === "tools") k = { market: "heat", tools: "dcf" }[k];
    { const g = ["heat", "sectors", "crypto", "smart"].includes(k) ? "market" : ["dcf", "analyses", "compare", "calc"].includes(k) ? "tools" : null; if (g) setLastSub((m) => ({ ...m, [g]: k })); }
    // "portfolio" (brokers) now lives inside the "My portfolio" tab
    if (k === "watchlist") k = "home"; // the main list is the watchlist now
    if (k === "news") { setTab("home"); setOpenBroker(null); setDayOpenReq((n) => n + 1); toContent("home"); return; } // news live in "Přehled dne"
    if (isLocked(k === "portfolio" ? "dashboard" : k)) { setAuthModal("signin"); return; } // guests: register first
    if (k === "portfolio") { setTab("dashboard"); setPfView("brokers"); setOpenBroker(null); toContent("dashboard"); return; }
    if (k === "dashboard") setPfView("stocks");
    setTab(k);
    setOpenBroker(null);
    toContent(k);
  }
  const openBrokerDetail = (id) => { setOpenBroker(id); toContent("dashboard"); };

  const brokerCount = Object.keys(portfolio.brokers || {}).length;
  // one broker at a time by default (the first one); "all" = Dohromady (each broker in its own block)
  const pfIds = brokerOrder(portfolio.brokers);
  // an opened broker detail (e.g. Revolut) drives the summary bar, so its tiles match the statement below
  const pfSel = openBroker && portfolio.brokers?.[openBroker] ? openBroker : pfBroker === "all" && pfIds.length > 1 ? "all" : pfBroker && portfolio.brokers?.[pfBroker] ? pfBroker : pfIds.length > 1 ? "all" : pfIds[0] || null; // default: all brokers together
  const pfBrokerOk = pfSel && pfSel !== "all";
  const pfPortfolio = pfBrokerOk ? { ...portfolio, brokers: { [pfSel]: portfolio.brokers[pfSel] } } : portfolio;
  const hasBrokers = brokerCount > 0;
  const [rmBroker, setRmBroker] = useState(null);
  const [pfTileOpen, setPfTileOpen] = useState(false); // Moje portfolio: a broker tile is open (its numbers + actions below the tiles)
  const [pfSect, setPfSect] = useState(null); // Moje portfolio: open section tile (perf | mix | div | tax)
  useEffect(() => { if (tab === "dashboard") { setPfTileOpen(false); setPfSect(null); } }, [tab]); // entering Moje portfolio → only the tiles
  const pfFolded = !pfTileOpen && !pfSect && !openBroker && pfView === "stocks";

  // focus mode: an opened tile (Watchlist list or a broker) fills the page – no top bar, menu, other tiles or cards
  const [wlFocus, setWlFocus] = useState(false);
  const homeFocus = tab === "home" && wlFocus && !guest;
  const [trFocus, setTrFocus] = useState(false);
  const focusOn = homeFocus || (tab === "trades" && trFocus) || (tab === "dashboard" && hasBrokers && (pfTileOpen || pfSect) && pfView === "stocks" && !openBroker);
  useEffect(() => { if (focusOn) window.scrollTo({ top: 0 }); }, [focusOn]);
  // first-run guide: signed in, cloud data merged, still no statement → show the 3-step upload guide
  const [obOpen, setObOpen] = useState(false);
  // welcome message: once for a new account (registered in the last 14 days), before the upload guide
  const synced = !!user && syncState === "saved" && syncedFor.current === user.id;
  const showWelcome = synced && !welcomed && Date.now() - new Date(user.created_at || 0) < 14 * 864e5;
  // feedback request: once, about a week after the welcome (this browser)
  const [fbAsked, setFbAsked] = usePersisted("ea_fb_asked_v1", false);
  const fbAsk = synced && !fbAsked && !feedbackOpen && !obOpen && !!welcomed && Date.now() - new Date(welcomed) > 6 * 864e5 && tab === "home";
  const closeWelcome = () => setWelcomed(new Date().toISOString().slice(0, 10));
  // 🧭 app tour: once per user, after the welcome and the upload guide are out of the way
  const [tourOpen, setTourOpen] = useState(false);
  useEffect(() => {
    if (!user || !synced || showWelcome || obOpen || tourOpen || tourSeen || tourDone(user.id)) return;
    // only for a fresh account (older accounts know the app); remembered as soon as it is shown – never again on any device
    if (Date.now() - new Date(user.created_at || 0) > 30 * 864e5) { setTourSeen(new Date().toISOString().slice(0, 10)); markTourDone(user.id); return; }
    const id = setTimeout(() => { setTourOpen(true); setTourSeen(new Date().toISOString().slice(0, 10)); markTourDone(user.id); }, 1500);
    return () => clearTimeout(id);
  }, [user, synced, showWelcome, obOpen, tourSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeTour = () => { setTourOpen(false); if (user) markTourDone(user.id); };
  useEffect(() => {
    if (synced && !showWelcome && !realHasBrokers && !demoOn && !onboardingSnoozed(user.id)) setObOpen(true);
  }, [user, syncState, realHasBrokers, demoOn, showWelcome]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Nahrát nový výpis" right in the portfolio summary
  const stmtRef = useRef(null);
  const stmtFor = useRef(null);
  const [stmtBusy, setStmtBusy] = useState(false);
  const [staleSnooze, setStaleSnooze] = usePersisted("ea_stale_snooze_v1", {}); // broker → statement date the reminder was dismissed for
  function pickStatement(id) { stmtFor.current = id; if (stmtRef.current) { stmtRef.current.value = ""; stmtRef.current.click(); } }
  async function onStatement(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    const b = brokerById(stmtFor.current);
    if (!files.length || !(b?.parse || b?.parseFile)) return;
    setStmtBusy(true);
    try {
      const res = await importStatement(b, files.length > 1 ? files : files[0], setPortfolio);
      toast(res.note || t.importOk(res.positions.length), res.note ? 12000 : undefined);
    } catch (err) {
      toast(`${t.importFail}${err?.message && err.message !== "0" ? ": " + err.message : ""}`);
    } finally { setStmtBusy(false); }
  } // broker waiting for "Skutečně odebrat"
  // display currency – offered where the money is (Moje portfolio, Watchlist → Moje akcie), not in the top bar
  // "Částky" (hide amounts) lives next to the currency switch in Moje akcie and Moje portfolio, not in the top bar
  const eyeBtn = (
        <button className={`eye-btn eye-mini ${privacy ? "on" : ""}`} onClick={() => setPrivacyState(!privacy)} aria-pressed={privacy}
          title={privacy ? (lang === "en" ? "Show amounts" : sk("Zobrazit částky")) : (lang === "en" ? "Hide amounts (for showing the app to others)" : sk("Skrýt částky (když aplikaci ukazujete ostatním)"))}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
            {privacy && <line x1="3" y1="3" x2="21" y2="21" />}
          </svg>
          <span className="ta-txt">{privacy ? (lang === "en" ? "Amounts hidden" : sk("Částky skryty")) : (lang === "en" ? "Amounts" : sk("Částky"))}</span>
        </button>
  );
  const ccySwitch = (
    <div className="seg ccy-mini" role="group" aria-label={t.displayCcy} title={t.displayCcy}>
      {["CZK", "USD", "EUR"].map((c) => <button key={c} className={baseCcy === c ? "active" : ""} onClick={() => setBaseCcy(c)}>{c}</button>)}
    </div>
  );
  const pfHeader = tab === "dashboard" && hasBrokers ? ((actions, extra) => {
          const { rows, total } = buildOverview(pfPortfolio, quotes, baseCcy, sectorsAll, riskOverrides);
          const brokerIds = brokerOrder(portfolio.brokers);
          const tickers = new Map();
          // "krypto" = real coins only; bitcoin miners / treasury firms (MSTR, IREN…) are stocks even in the crypto sector
          for (const r of rows) if (!tickers.has(r.ticker)) tickers.set(r.ticker, assetKind(r));
          const kinds = [...tickers.values()];
          const etf = kinds.filter((k) => k === "etf").length, crypto = kinds.filter((k) => k === "crypto").length, metals = kinds.filter((k) => k === "commodities").length, bonds = kinds.filter((k) => k === "bond").length;
          const cfd = kinds.filter((k) => k === "cfd").length, opts = kinds.filter((k) => k === "option").length;
          const stocks = kinds.length - etf - bonds - crypto - metals - cfd - opts;
          const cz = lang !== "en";
          return (
            <div className="pf-summary">
              {demo && (
                <div className="demo-bar">
                  <div><b>👀 {cz ? sk("Ukázkové portfolio") : "Sample portfolio"}</b> – {cz ? sk("vymyšlená data, abyste viděli, co aplikace umí. Nahrajte svůj výpis a uvidíte svoje čísla.") : "made-up data. Upload your statement to see your own numbers."}</div>
                  <div className="demo-btns">
                    {user && <button className="btn small" onClick={() => { setDemoOn(false); setObOpen(true); }}>📄 {cz ? sk("Nahrát můj výpis") : "Upload my statement"}</button>}
                    <button className="btn secondary small" onClick={() => { setDemoOn(false); setPfView("brokers"); }}>{cz ? sk("Zavřít ukázku") : "Close sample"}</button>
                  </div>
                </div>
              )}
              {!demo && (() => {
                // reminder: a statement older than 30 days → numbers (positions, cash) are out of date
                const stale = brokerIds.filter((id) => id !== "manual").map((id) => {
                  const a = portfolio.brokers?.[id] || {};
                  const d = a.reportDate || a.importedAt;
                  const days = d ? Math.floor((Date.now() - new Date(String(d).slice(0, 10) + "T12:00:00")) / 864e5) : 0;
                  return { id, days, d: String(d || "").slice(0, 10) };
                }).filter((x) => x.days > 30 && staleSnooze[x.id] !== x.d);
                if (!stale.length) return null;
                return stale.map((x) => (
                  <div key={x.id} className="stale-bar">
                    <div>📄 <b>{cz ? sk`Výpis z ${brokerById(x.id)?.name || x.id} je ${x.days} dní starý.` : `Your ${brokerById(x.id)?.name || x.id} statement is ${x.days} days old.`}</b> {cz ? sk("Nahrajte nový, ať máte aktuální pozice, hotovost i výsledky.") : "Upload a new one to keep positions, cash and results current."}</div>
                    <div className="demo-btns">
                      <button className="btn small" disabled={stmtBusy} onClick={() => pickStatement(x.id)}>📄 {cz ? sk("Nahrát nový výpis") : "Upload statement"}</button>
                      <button className="btn secondary small" onClick={() => setStaleSnooze((s) => ({ ...s, [x.id]: x.d }))}>{cz ? sk("Teď ne") : "Not now"}</button>
                    </div>
                  </div>
                ));
              })()}
              <div className="pfs-top">
                <h2>{cz ? sk("Moje portfolio") : "My portfolio"}</h2>
                <div className="pfs-tools">
                {eyeBtn}
                {ccySwitch}
                {actions}
                </div>
              </div>
              <input ref={stmtRef} type="file" accept={STATEMENT_ACCEPT} multiple hidden onChange={onStatement} />
              {(() => {
                // one big tile per broker (+ Σ Dohromady); a tile opens the broker's view and its actions
                const bName = (id) => brokerById(id)?.name || id;
                const sumOf = (id) => buildOverview(id === "all" ? portfolio : { ...portfolio, brokers: { [id]: portfolio.brokers[id] } }, quotes, baseCcy, sectorsAll, riskOverrides).total;
                const tilesIds = [...(brokerIds.length > 1 ? ["all"] : []), ...brokerIds];
                const pick = (id) => {
                  setPfView("stocks"); setOpenBroker(null);
                  setPfSect(null);
                  if (pfSel === id && pfTileOpen) { setPfTileOpen(false); return; }
                  setPfBroker(id); setPfTileOpen(true);
                };
                const pickSect = (k) => {
                  setPfView("stocks"); setOpenBroker(null); setPfTileOpen(false);
                  if (pfSect === k) { setPfSect(null); return; }
                  setPfBroker(brokerIds.length > 1 ? "all" : brokerIds[0]); setPfSect(k);
                };
                const SECTS = [
                  ["perf", "📈", cz ? sk("Výkonnost") : "Performance", cz ? sk("Vývoj hodnoty, měsíc, rok, výhled") : "Value over time, month, year, outlook", "#22c55e"],
                  ["mix", "🧩", cz ? sk("Rozložení a riziko") : "Allocation & risk", cz ? sk("Sektory, rozložení, zdraví, měny") : "Sectors, spread, health, currencies", "#38bdf8"],
                  ["div", "💰", cz ? sk("Dividendy") : "Dividends", cz ? sk("Příjem z dividend a cíl") : "Dividend income and goal", "#f59e0b"],
                  ["tax", "🧾", cz ? sk("Daně") : "Taxes", cz ? sk("Časový test a daňový přehled") : "Holding test and tax report", "#f472b6"],
                ];
                const sel = pfSel;
                const a = sel && sel !== "all" ? portfolio.brokers?.[sel] : null;
                const date = a?.reportDate || a?.importedAt;
                return (
                  <>
                  <div className={`pfb-tiles${focusOn ? " focus" : ""}`}>
                    {tilesIds.map((id) => {
                      const tt = sumOf(id);
                      const on = sel === id && pfTileOpen;
                      const n = id === "all" ? null : (portfolio.brokers?.[id]?.positions || []).length;
                      return (
                        <div key={id} className={`pfb-tile${on ? " on" : ""}`} style={{ "--bk": id === "all" ? "#a78bfa" : brokerColor(id) }}
                          role="button" tabIndex={0} aria-expanded={on} onClick={() => pick(id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(id); } }}>
                          <div className="pfb-h"><span className="pfb-name">{id === "all" ? <>Σ {cz ? sk("Dohromady") : "Together"}</> : <><i />{bName(id)}</>}</span><em className="pfb-x">{on ? (cz ? sk("✕ Zavřít") : "✕ Close") : "▾"}</em></div>
                          <b className="pfb-val">{Number.isFinite(tt?.value) ? fmtMoney(tt.value, baseCcy, lang, 0) : "—"}</b>
                          <span className="pfb-sub">
                            {Number.isFinite(tt?.pl) && <span className={tone(tt.pl)}>{fmtSignedMoney(tt.pl, baseCcy, lang, 0)}{Number.isFinite(tt.plPct) && <em className={`pfb-pct ${tone(tt.plPct)}`} title={cz ? sk("Zisk / ztráta v % z investované částky") : "Profit / loss in % of the amount invested"}>{fmtPct(tt.plPct, lang, 1)}</em>}</span>}
                            <span className="muted">{(() => { const k = id === "all" ? brokerIds.length : n; const few = k >= 2 && k <= 4; return id === "all" ? (cz ? (few ? sk`${k} brokeři` : sk`${k} brokerů`) : `${k} brokers`) : (cz ? (k === 1 ? sk("1 pozice") : few ? sk`${k} pozice` : sk`${k} pozic`) : `${k} positions`); })()}</span>
                          </span>
                          {(() => { const c = cashTotal(id === "all" ? Object.values(portfolio.brokers || {}) : [portfolio.brokers?.[id]], baseCcy); return c >= 1 && Number.isFinite(tt?.value) ? (
                            <span className="pfb-cash" title={cz ? sk("Volná hotovost na účtu podle posledního výpisu – broker ji ukazuje v celkovém zůstatku") : "Free cash on the account (last statement) – the broker includes it in the balance"}>
                              💵 {cz ? sk("+ hotovost") : "+ cash"} {fmtMoney(c, baseCcy, lang, 0)}<br /><b>{cz ? sk("S hotovostí") : "With cash"} {fmtMoney(tt.value + c, baseCcy, lang, 0)}</b>
                            </span>) : null; })()}
                        </div>
                      );
                    })}
                  </div>
                  {!pfTileOpen && <div className={`pfb-tiles pfb-sects${focusOn ? " focus" : ""}`}>
                    {SECTS.map(([k, ic, name, sub, col]) => {
                      const on = pfSect === k;
                      return (
                        <div key={k} className={`pfb-tile pfb-sect${on ? " on" : ""}`} style={{ "--bk": col }} role="button" tabIndex={0} aria-expanded={on}
                          onClick={() => pickSect(k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickSect(k); } }}>
                          <div className="pfb-h"><span className="pfb-name">{ic} {name}</span><em className="pfb-x">{on ? (cz ? sk("✕ Zavřít") : "✕ Close") : "▾"}</em></div>
                          <span className="pfb-sub muted">{sub}</span>
                        </div>
                      );
                    })}
                  </div>}
                  {pfTileOpen && sel && (
                    <div className="pfb-panel" style={{ "--bk": sel === "all" ? "#a78bfa" : brokerColor(sel) }}>
                      <div className="pfb-panel-t">{sel === "all" ? <>Σ {cz ? sk("Všichni brokeři dohromady") : "All brokers together"}</> : bName(sel)}
                        {date && <span className="muted small"> · {cz ? sk("výpis k") : "statement as of"} {new Date(String(date).slice(0, 10) + "T12:00:00").toLocaleDateString(cz ? sk("cs-CZ") : "en-US")}</span>}</div>
                      <div className="pfb-acts">
                        {!demo && <button className="pfs-up-btn pfs-addbuy" onClick={() => setAddBuyOpen({ broker: sel !== "all" ? sel : null, mode: "buy" })}>➕ {cz ? sk("Nákup / prodej") : "Buy / sell"}</button>}
                        {!demo && (sel === "all" ? brokerIds : [sel]).filter((id) => id !== "manual").map((id) => (
                          <button key={id} className="pfs-up-btn" disabled={stmtBusy} onClick={() => pickStatement(id)}>
                            📄 {stmtBusy ? (cz ? sk("Nahrávám…") : "Uploading…") : sel === "all" ? (cz ? sk`Nahrát nový výpis ${bName(id)}` : `Upload new ${bName(id)} statement`) : (cz ? sk("Nahrát nový výpis") : "Upload new statement")}
                          </button>
                        ))}
                        {!demo && (sel === "all" ? brokerIds.some((id) => brokerById(id)?.years) : brokerById(sel)?.years) && <button className="link-btn pfs-years" onClick={() => setYearsOpen(true)}>📅 {cz ? sk("Jak nahrát další roky?") : "How to add more years?"}</button>}
                        {sel !== "all" && <button className="pfb-rm" onClick={() => setRmBroker(sel)}>✕ {cz ? sk("Odebrat brokera") : "Remove broker"}</button>}
                      </div>
                      {!demo && <p className="pfb-help">{cz ? sk("📄 Nový výpis nahrajte, když chcete mít aktuální pozice, hotovost a výsledky. ➕ Nákup nebo prodej zapíšete ručně i bez výpisu. Pod tímto rámečkem je vše, co u brokera máte – akcie, výsledky, dividendy a daně.") : "📄 Upload a new statement to refresh positions, cash and results. ➕ Add a purchase or sale by hand without a statement. Everything you hold at this broker is below."}</p>}
                    </div>
                  )}
                  {pfFolded && <p className="pfb-hint muted small">{cz ? sk("👆 Nahoře brokeři (akcie a nahrávání výpisů), dole přehledy celého portfolia.") : "👆 Brokers on top (stocks and statement uploads), portfolio overviews below."}</p>}
                  </>
                );
              })()}
              {!pfFolded && <>
              {rmBroker && portfolio.brokers?.[rmBroker] && (
                <div className="pfs-confirm">
                  <span>{cz ? sk`Odebrat brokera ${brokerById(rmBroker)?.name || rmBroker} a všechna jeho data (pozice, obchody)?` : `Remove ${brokerById(rmBroker)?.name || rmBroker} and all its data?`}</span>
                  <button className="btn small pf-confirm-yes" onClick={() => {
                    const id = rmBroker, name = brokerById(id)?.name || id;
                    setRmBroker(null);
                    if (pfBroker === id) setPfBroker(null);
                    setPortfolio((p) => { const b = { ...p.brokers }; delete b[id]; return { ...p, brokers: b, removedBrokers: { ...(p.removedBrokers || {}), [id]: new Date().toISOString() } }; });
                    toast(cz ? sk`${name} odebrán` : `${name} removed`);
                  }}>{cz ? sk("Skutečně odebrat") : "Really remove"}</button>
                  <button className="btn secondary small" onClick={() => setRmBroker(null)}>{cz ? sk("Zrušit") : "Cancel"}</button>
                </div>
              )}
              {(() => {
                // realised P/L from closed trades (net after fees, base currency) and dividends per year
                const accs = Object.entries(pfPortfolio.brokers || {});
                // the tiles show THIS year (closed trades sold this year); all years are in the breakdown below
                const curYear = new Date().getFullYear();
                const inYear = (x) => String(x.closeTime || "").slice(0, 4) === String(curYear);
                const realisedAll = accs.reduce((sum, [, acc]) => { const k = fxRate(acc.accountCurrency, baseCcy); return sum + (acc.trades || []).reduce((t, x) => t + (Number.isFinite(x.pl) ? x.pl * k : 0), 0); }, 0);
                const realised = accs.reduce((sum, [, acc]) => { const k = fxRate(acc.accountCurrency, baseCcy); return sum + (acc.trades || []).filter(inYear).reduce((t, x) => t + (Number.isFinite(x.pl) ? x.pl * k : 0), 0); }, 0);
                const hasTrades = accs.some(([, acc]) => (acc.trades || []).length);
                const divs = dividendRows(rows, fundamentals);
                const divYear = divs.reduce((t, r) => t + (r.annual || 0), 0);
                const divDemo = divs.some((r) => r.annual > 0 && r.f?.demo);
                const overall = (Number.isFinite(total.pl) ? total.pl : 0) + (hasTrades ? realised : 0);
                const cashNow = cashTotal(accs.map(([, acc]) => acc), baseCcy);
                return (
                  <>
                  {!pfSect && <PfSearch portfolio={portfolio} quotes={quotes} baseCcy={baseCcy} lang={lang} onOpen={(st) => openDetail(st, quotes[st.symbol] || quotes[st.ticker])} />}
                  {(!pfSect || pfSect === "perf") && <YtdBar portfolio={pfPortfolio} quotes={quotes} baseCcy={baseCcy} lang={lang} year={curYear} hasTrades={hasTrades} />}
                  <div className="pfs-grid pfs-grid6">
                    <div><span>{cz ? sk("Hodnota") : "Value"}</span><b>{fmtMoney(total.value, baseCcy, lang, 0)}</b>
                      <em>{kinds.length} {cz ? sk("pozic") : "positions"} · {[stocks && `${stocks} ${cz ? sk("akcií") : "stocks"}`, etf && `${etf} ETF`, bonds && `${bonds} ${cz ? sk("dluhopisy") : "bonds"}`, crypto && `${crypto} ${cz ? sk("krypto") : "crypto"}`, metals && `${metals} ${cz ? (metals === 1 ? sk("kov") : sk("kovy")) : "metals"}`, cfd && `${cfd} CFD`, opts && `${opts} ${cz ? sk("opce") : "options"}`].filter(Boolean).join(" · ")}</em>
                      {rows.some((r) => r.fxFee > 0) && <em className="pfs-cash" title={cz ? sk("XTB převádí hodnotu akcií v cizí měně na koruny s poplatkem 0,5 % – hodnota i zisk jsou proto po jeho odečtení, stejně jako v XTB.") : "After XTB's 0.5 % currency conversion fee"}>{cz ? sk("po měnovém poplatku XTB 0,5 %") : "after XTB 0.5 % FX fee"}</em>}
                      {cashNow > 0 && <em className="pfs-cash" title={cz ? sk("Volná hotovost na účtech u brokerů podle posledního výpisu") : "Free cash at brokers (last statement)"}>💵 {cz ? sk("+ hotovost") : "+ cash"} {fmtMoney(cashNow, baseCcy, lang, 0)} = <b>{fmtMoney(total.value + cashNow, baseCcy, lang, 0)}</b> {cz ? sk("celkem") : "total"}</em>}</div>
                    <div><span>{cz ? sk("Dnes") : "Today"}</span><b className={tone(total.dayPct)}>{fmtPct(total.dayPct, lang)}</b>
                      <em className={tone(total.day)}>{fmtSignedMoney(total.day, baseCcy, lang, 0)}{total.dayCount > 0 && total.dayCount < total.count && <span className="muted" title={cz ? sk("U ostatních pozic zatím nemáme dnešní cenu") : "No price for today yet for the rest"}> · {cz ? sk`z ${total.dayCount}/${total.count} pozic` : `${total.dayCount}/${total.count} pos.`}</span>}</em></div>
                    <div><span>{cz ? sk("Otevřené pozice") : "Open positions"}</span><b className={tone(total.pl)}>{fmtSignedMoney(total.pl, baseCcy, lang, 0)}</b>
                      <em className={tone(total.plPct)}>{fmtPct(total.plPct, lang)} {cz ? sk("nerealizovaně") : "unrealised"}</em></div>
                    {hasTrades && <div className={`pfs-click${pfsOpen === "closed" ? " on" : ""}`} role="button" tabIndex={0} aria-expanded={pfsOpen === "closed"} onClick={() => setPfsOpen((v) => (v === "closed" ? null : "closed"))} onKeyDown={(e) => e.key === "Enter" && setPfsOpen((v) => (v === "closed" ? null : "closed"))}><span>{cz ? sk("Uzavřené obchody") : "Closed trades"} {curYear} {pfsOpen === "closed" ? "▴" : "▾"}</span><b className={tone(realised)}>{fmtSignedMoney(realised, baseCcy, lang, 0)}</b>
                      <em>{cz ? sk("prodeje letos, po poplatcích") : "sold this year, after fees"}</em></div>}
                    <div className={`pfs-overall pfs-click${pfsOpen === "overall" ? " on" : ""}`} role="button" tabIndex={0} aria-expanded={pfsOpen === "overall"} onClick={() => setPfsOpen((v) => (v === "overall" ? null : "overall"))} onKeyDown={(e) => e.key === "Enter" && setPfsOpen((v) => (v === "overall" ? null : "overall"))}><span>{cz ? sk("Celkový výsledek") : "Overall result"} {hasTrades ? curYear : ""} {pfsOpen === "overall" ? "▴" : "▾"}</span><b className={tone(overall)}>{!Number.isFinite(total.pl) && !hasTrades ? "—" : fmtSignedMoney(overall, baseCcy, lang, 0)}</b>
                      <em>{hasTrades ? (cz ? sk("otevřené + uzavřené letos") : "open + closed this year") : (cz ? sk("zatím jen otevřené") : "open only")}</em></div>
                    {(!pfSect || pfSect === "perf") && !demoOn && <FxEffect portfolio={pfPortfolio} quotes={quotes} baseCcy={baseCcy} lang={lang} />}
                    <div><span>{cz ? sk("Dividendy za rok") : "Dividends / year"}</span><b className={divYear > 0 ? "up" : ""}>{divYear > 0 ? `≈ ${fmtMoney(divYear, baseCcy, lang, 0)}` : "—"}</b>
                      <em>{divYear > 0 ? `${fmtPct((divYear / (total.value || 1)) * 100, lang, 2, false)} ${cz ? sk("výnos") : "yield"} · ≈ ${fmtMoney(divYear / 12, baseCcy, lang, 0)} / ${cz ? sk("měs.") : "mo"}${divDemo ? (cz ? sk(" · odhad") : " · est.") : ""}` : (cz ? sk("žádné dividendové akcie") : "no dividend payers")}</em></div>
                  </div>
                  {pfsOpen && <PfsBreakdown mode={pfsOpen === "closed" && !hasTrades ? "overall" : pfsOpen} rows={rows} accs={accs} baseCcy={baseCcy} lang={lang} onClose={() => setPfsOpen(null)} portfolio={portfolio} taxLocked={premiumLocked} year={curYear} realisedAll={realisedAll} />}
                  </>
                );
              })()}
              {!demoOn && <DivToday stocks={rows} baseCcy={baseCcy} lang={lang} />}
              {(pfView === "brokers" || openBroker) && (
                <button className="pfs-back" onClick={() => { setPfView("stocks"); setOpenBroker(null); }}>← {lang === "en" ? "Back to my stocks" : sk("Zpět na moje akcie")}</button>
              )}
              {extra}
              </>}
            </div>
          );
        }) : null;
  // 6 main tabs; "Trh" and "Nástroje" group several pages under a second row of pills
  const TAB_GROUPS = { market: ["heat", "sectors", "crypto", "smart"], tools: ["dcf", "analyses", "compare", "calc"] };
  const navItems = ["home", "dashboard", "trades", "market", "tools", "community"];
  const groupOf = (k) => Object.keys(TAB_GROUPS).find((g) => TAB_GROUPS[g].includes(k)) || null;
  const curGroup = groupOf(tab);
  const tabs = ["home", "dashboard", "trades", ...TAB_GROUPS.market, ...TAB_GROUPS.tools, "community"]; // swipe order

  // phone: swipe left/right anywhere on the content to move to the next/previous tab
  const swipeRef = useRef(null);
  const [slide, setSlide] = useState("");
  function scrollsSideways(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 4) { const ox = getComputedStyle(n).overflowX; if (ox === "auto" || ox === "scroll") return true; }
    }
    return false;
  }
  const onSwipeStart = (e) => {
    const tch = e.touches[0];
    const el = e.target;
    if (e.touches.length !== 1 || el.closest?.("input, textarea, select, svg:not(.mini-area):not(.hm-svg), canvas, .wl3-grip, .wl3-list.editing, .no-swipe, [role=dialog]") || scrollsSideways(el)) { swipeRef.current = null; return; }
    swipeRef.current = { x: tch.clientX, y: tch.clientY, t: Date.now() };
  };
  const onSwipeEnd = (e) => {
    const st = swipeRef.current; swipeRef.current = null;
    if (!st) return;
    const tch = e.changedTouches[0];
    const dx = tch.clientX - st.x, dy = tch.clientY - st.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - st.t > 700) return;
    const open = tabs.filter((k) => !isLocked(k)); // guests swipe only between the open tabs
    const i = open.indexOf(tab), j = dx < 0 ? i + 1 : i - 1;
    if (i < 0 || j < 0 || j >= open.length) return;
    setSlide(dx < 0 ? "from-right" : "from-left");
    goTab(open[j]);
  };

  // after the first screen is up, fetch the other screens quietly → they open without waiting
  useEffect(() => {
    const go = () => PREFETCH.forEach((f, i) => setTimeout(() => f().catch(() => {}), i * 300));
    const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 4000 }) : go()), 2500);
    return () => clearTimeout(t);
  }, []);
  // 📄 "Nahrát portfolio" on the main page: first statement → upload guide; more brokers → the broker list
  const uploadPortfolio = () => {
    track("upload_cta");
    if (!user) { setAuthModal("signup"); return; }
    if (!realHasBrokers) { setDemoOn(false); setObOpen(true); return; }
    setDemoOn(false); goTab("portfolio"); // the broker list view
    // the portfolio page may still be loading → ask it to open the broker list a few times
    for (const ms of [150, 600, 1200]) setTimeout(() => window.dispatchEvent(new Event("ea-add-broker")), ms);
  };
  return (
    <div className="app" onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
      {previewFree && (
        <div className="preview-bar" role="status">
          <span>👁 <b>{lang === "en" ? "Test view" : sk("Testovací pohled")}</b> – {lang === "en" ? "you see the app as an ordinary non-paying user after 1 Jan 2027." : sk("vidíte aplikaci jako běžný neplatící uživatel po 1. 1. 2027.")}</span>
          <button className="btn small" onClick={() => setPreviewFree(false)}>{lang === "en" ? "End test view" : sk("Ukončit")}</button>
        </div>
      )}
      {tab === "home" && !focusOn && (
      <div className="top-panel">
      <header className="topbar">
        <div className="tb-row1">
          <div className="brand">
            <Logo />
            <div>
              <h1>Equity Analyzer</h1>
              <div className="sub">{t.appSub}</div>
            </div>
          </div>
          {/* language + my account: always visible in the top right corner */}
          <div className="tb-right">
          {authConfigured() && <div className="tb-acc"><AccountMenu onTour={() => { setTourOpen(true); goTab("home"); }} avatar={avatar} setAvatar={setAvatar} lang={lang} user={user} syncState={syncState} onLogin={() => setAuthModal("signin")} onSignedOut={onSignedOut} toast={toast} t={t} onInvite={() => { track("invite"); setInviteOpen(true); }} onFeedback={() => setFeedbackOpen(true)} onPremium={() => setPremiumOpen(true)} weeklyEmail={!!weeklyEmail} setWeeklyEmail={setWeeklyEmail} morningOn={!morningOff} setMorningOn={(v) => setMorningOff(!v)} chatOn={!chatOff} setChatOn={(v) => setChatOff(!v)} onBackup={backupNow} onRestore={restoreBackup} onAbout={() => goTab("about")} dcfLeft={dcfUnlimited ? null : Math.max(0, FREE_DCF - saved.length)} accessInfo={accessInfo} isAdmin={isAdmin} onAnalyses={() => goTab("analyses")} /></div>}
          <div className="seg tb-lang" aria-label={t.langLabel}>
            <button className={lang === "cz" ? "active" : ""} onClick={() => setLang("cz")}>CZ</button>
            <button className={lang === "sk" ? "active" : ""} onClick={() => setLang("sk")}>SK</button>
            <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
          </div>
          </div>
        </div>
        <MarketBar quotes={quotes} lang={lang} t={t} watchTickers={earnTickers} fundamentals={fundamentals} onOpen={openDetail} />
        <div className={`top-actions2${taEdit ? " ta-edit-on" : ""}`}>
          <div className={`ta-group ta-upload${taEdit ? " ta-editing" : ""}`} {...ta("upload")}>{taArrows("upload")}
            <span className="ta-label">{lang === "en" ? "Portfolio" : sk("Portfolio")}</span>
            <button className="btn small up-btn" onClick={uploadPortfolio} title={lang === "en" ? "Upload a statement from your broker" : sk("Nahrát výpis od brokera")}>
              📄 {realHasBrokers ? (lang === "en" ? "Upload statement" : sk("Nahrát výpis")) : (lang === "en" ? "Upload portfolio" : sk("Nahrát portfolio"))}
            </button>
          </div>
          {user && !demoOn && (
            <div className={`ta-group ta-morning${taEdit ? " ta-editing" : ""}`} {...ta("morning")}>{taArrows("morning")}
              <span className="ta-label">{lang === "en" ? "News" : sk("Zprávy")}</span>
              <MorningCard onOpenDigest={() => { goTab("home"); setDayOpenReq((n) => n + 1); }} locked={premiumLocked} portfolio={portfolio} quotes={quotes} fundamentals={fundamentals} lang={lang} onOpen={(...a) => openDetail(...a)} user={user} morningOff={morningOff} />
            </div>
          )}
          <div className={`ta-group ta-events${taEdit ? " ta-editing" : ""}`} {...ta("events")}>{taArrows("events")}
            <span className="ta-label">{lang === "en" ? "Events" : sk("Události")}</span>
            <button className={`mc-pill${topPop === "events" ? " on" : ""}${earnNewKeys.length ? " has-new" : ""}`} aria-expanded={topPop === "events"} onClick={() => {
              if (topPop !== "events") { setEarnNewShown(new Set(earnNewKeys)); if (earnNewKeys.length) setEarnSeen([...earnKeys, ...earnSeen.filter((k) => !earnKeys.includes(k))].slice(0, 200)); }
              setTopPop((v) => (v === "events" ? null : "events"));
            }} title={earnNewKeys.length ? (lang === "en" ? "New quarterly results" : sk("Nové kvartální výsledky")) : undefined}>📅 <span className="mc-pill-l">{lang === "en" ? "Events" : sk("Události")}</span>{earnNewKeys.length > 0 && <span className="ev-dot">{earnNewKeys.length}</span>}</button>
          </div>
          {topPop && (
            <div className="modal-backdrop" onClick={() => setTopPop(null)}>
              <div className="modal card top-pop" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <div className="section-head">
                  <h2 style={{ fontSize: 18, margin: 0 }}>{topPop === "events" ? `📅 ${lang === "en" ? "Events" : sk("Události")}` : `📊 ${lang === "en" ? "Sectors today" : sk("Sektory dnes")}`}</h2>
                  <button className="wl-x" onClick={() => setTopPop(null)} aria-label="×">×</button>
                </div>
                <div>
                {topPop === "events" && !guest && <EarningsWeek portfolio={portfolio} watchTickers={watchTickers} fundamentals={fundamentals} lang={lang} onOpen={(st) => { setTopPop(null); openDetail(st, quotes[st.symbol] || quotes[st.ticker]); }} />}
                {topPop === "sectors" ? <SectorPerformance quotes={quotes} lang={lang} onOpen={(...a) => { setTopPop(null); openDetail(...a); }} /> : <Watchlist section="events" earnNew={earnNewShown}
            onOpen={(...a) => { setTopPop(null); openDetail(...a); }}
            watchTickers={watchTickers}
            setWatchTickers={setWatchTickers}
            saved={saved}
            setSaved={setSaved}
            quotes={quotes}
            fundamentals={fundamentals}
            portfolio={portfolio}
            sectorOverrides={sectorsAll}
            displayCcy={baseCcy}
            lang={lang}
            t={t}
            onLoadSaved={(it) => { setTopPop(null); setDcfPreset({ ...it }); goTab("dcf"); }}
          />}
                </div>
              </div>
            </div>
          )}
          <div className={`ta-group ta-bell${taEdit ? " ta-editing" : ""}`} {...ta("bell")}>{taArrows("bell")}
            <span className="ta-label">{lang === "en" ? "Alerts" : sk("Upozornění")}</span>
            <button className={`btn secondary small ib-hbtn${inboxOpen ? " on" : ""}`} aria-expanded={inboxOpen} onClick={() => { goTab("home"); setInboxHidden(false); setInboxOpen((o) => !o); }} aria-label={lang === "en" ? "Notifications" : sk("Upozornění")} title={lang === "en" ? "Notifications" : sk("Upozornění")}>🔔<span className="ta-txt">{lang === "en" ? "Alerts" : sk("Upozornění")}</span>{inbox.unread > 0 && <span className="fresh-dot">{inbox.unread > 9 ? "9+" : inbox.unread}</span>}</button>
          </div>
          {user && !demoOn && (
            <div className={`ta-group ta-invite${taEdit ? " ta-editing" : ""}`} {...ta("invite")}>{taArrows("invite")}
              <span className="ta-label">{lang === "en" ? "Invite" : sk("Pozvánka")}</span>
              <button className="btn secondary small invite-top-btn" onClick={() => { track("top:invite"); setInviteOpen(true); }} title={lang === "en" ? "Invite a friend – how it works" : sk("Pozvat kamaráda – návod")}>🎁 <span className="inv-short">{lang === "en" ? "Invite" : sk("Pozvat")}</span><span className="ta-txt inv-long">{lang === "en" ? " a friend" : sk(" kamaráda")}</span></button>
            </div>
          )}
          <div className={`ta-group ta-data${taEdit ? " ta-editing" : ""}`} {...ta("data")}>{taArrows("data")}
            <span className="ta-label">{t.dataLabel}</span>
            <div className="ta-row">
              <span className={`data-badge ${source}`} title={source === "demo" ? t.dataDemoTip : source === "partial" ? (lang === "en" ? "Some prices are live, the rest are demo values (data plan limit)." : sk("Část cen je živá, zbytek ukázkový (limit datového tarifu).")) : ""}>
                <span className="dot" /> {source === "live" ? t.dataLive : source === "partial" ? (lang === "en" ? "Partly live" : sk("Částečně živá")) : t.dataDemo}
              </span>
              <button className="btn secondary small" onClick={refresh} title={updatedAt ? `${t.updated} ${updatedAt.toLocaleTimeString()}` : ""} aria-label={t.refresh}>↻<span className="ta-txt">{lang === "en" ? "Refresh" : sk("Obnovit")}</span></button>
            </div>
          </div>
          {authConfigured() && (
            <div className={`ta-group ta-account${taEdit ? " ta-editing" : ""}`} {...ta("account")}>{taArrows("account")}
              <span className="ta-label">{t.accountLabel}</span>
              <div className="ta-acc-row">
              {isAdminReal && !previewFree && (
                <button className="btn secondary small" onClick={() => setPreviewFree(true)} title={lang === "en" ? "See the app as an ordinary non-paying user" : sk("Zobrazit aplikaci jako běžný neplatící uživatel")} aria-label={lang === "en" ? "View as a user" : sk("Pohled uživatele")}>👁<span className="ta-txt">{lang === "en" ? "As user" : sk("Jako uživatel")}</span></button>
              )}
              {isAdmin && (
                <button className="btn secondary small admin-btn" onClick={() => setAdminOpen(true)} title={lang === "en" ? "Admin" : sk("Správa aplikace")} aria-label={lang === "en" ? "Admin" : sk("Správa aplikace")}>
                  🛡️ <span className="admin-btn-label">{lang === "en" ? "Admin" : sk("Správa")}</span>{adminOpenMsgs > 0 && <span className="fresh-dot">{adminOpenMsgs}</span>}
                </button>
              )}
              {user && <button className="btn secondary small theme-btn" onClick={() => { setTourOpen(true); goTab("home"); }} title={lang === "en" ? "App tour – what is where" : sk("Prohlídka aplikace – co kde najdete")} aria-label={lang === "en" ? "App tour" : sk("Prohlídka aplikace")}>🧭</button>}
              <button className="btn secondary small theme-btn" onClick={() => { const n = theme === "light" ? "dark" : "light"; setThemeState(n); setTheme(n); track(`theme:${n}`); }}
                title={theme === "light" ? (lang === "en" ? "Night mode (dark)" : sk("Noční režim (tmavý)")) : (lang === "en" ? "Day mode (light)" : sk("Denní režim (světlý)"))}
                aria-label={theme === "light" ? (lang === "en" ? "Night mode" : sk("Noční režim")) : (lang === "en" ? "Day mode" : sk("Denní režim"))}>{theme === "light" ? "🌙" : "☀️"}</button>
              <button className="btn secondary small" onClick={() => setSupportOpen(true)} title={lang === "en" ? "Contact support" : sk("Napsat podpoře")} aria-label={lang === "en" ? "Contact support" : sk("Napsat podpoře")}>💬<span className="ta-txt">{lang === "en" ? "Support" : sk("Podpora")}</span></button>
              </div>
            </div>
          )}
          <div className="ta-group ta-arrange" style={{ order: 99 }}>
            <button type="button" className={`btn secondary small ta-arrange-btn${taEdit ? " on" : ""}`} onClick={() => setTaEdit((v) => !v)}
              title={lang === "en" ? "Rearrange these tiles" : sk("Přeskládat tyto dlaždice")} aria-pressed={taEdit}>
              {taEdit ? (lang === "en" ? "✓ Done" : sk("✓ Hotovo")) : <>⇄<span className="ta-arrange-lbl">{lang === "en" ? "Rearrange" : sk("Přeskládat")}</span></>}
            </button>
            {taEdit && taKeys.join() !== TA_KEYS.join() && <button type="button" className="link-btn ta-reset" onClick={() => setTaOrder(TA_KEYS)}>{lang === "en" ? "Default" : sk("Původní")}</button>}
          </div>
        </div>
      </header>
      </div>
      )}

      {!focusOn && <nav className={`tabs2${tab === "home" ? " attached" : ""}`} ref={navRef}>
        {navItems.map((k) => (
          <button key={k} className={`tab ${tab === k || curGroup === k ? "active" : ""} ${isLocked(TAB_GROUPS[k]?.[0] || k) ? "locked" : ""}`} onClick={() => goTab(TAB_GROUPS[k] ? (curGroup === k ? tab : lastSub[k] || TAB_GROUPS[k][0]) : k)} title={isLocked(k) ? (cz ? sk("Po registraci zdarma") : "Free after sign-up") : undefined}>
            {isLocked(TAB_GROUPS[k]?.[0] || k) && <span className="tab-lock" aria-hidden="true">🔒</span>}{t.tabs[k]}{k === "community" && chatNew.length > 0 && tab !== "community" && <span className="tab-badge">{chatNew.length > 9 ? "9+" : chatNew.length}</span>}
          </button>
        ))}
        {!guest && <button className="tab tab-search" onClick={() => setGsOpen(true)} title={cz ? sk("Hledat (Ctrl+K)") : "Search (Ctrl+K)"} aria-label={cz ? sk("Hledat") : "Search"}>🔍<span className="tab-search-l"> {cz ? sk("Hledat") : "Search"}</span></button>}
      </nav>}
      {!guest && <GlobalSearch open={gsOpen} onClose={() => setGsOpen(false)} lang={lang} portfolio={portfolio} watchTickers={watchTickers} saved={saved} analyses={analyses}
        onOpenStock={(st) => openDetail(st, quotes[st.symbol] || quotes[st.ticker])}
        onGo={(g) => {
          if (g.dcf) { setDcfPreset({ ...g.dcf }); goTab("dcf"); return; }
          if (g.day) { goTab("news"); return; }
          if (g.pop) { setTopPop(g.pop); return; }
          if (g.upload) { uploadPortfolio(); return; }
          if (g.premium) { setPremiumOpen(true); return; }
          if (g.support) { setSupportOpen(true); return; }
          goTab(g.tab);
          if (g.sect) setTimeout(() => setPfSect(g.sect), 60);
        }}
        sections={[
          ["home", "⭐", "Watchlist", "oblibene hot moje akcie seznam", { tab: "home" }],
          ["day", "📰", cz ? sk("Přehled dne") : "Daily overview", "zpravy novinky briefing signaly ranni news", { day: true }],
          ["events", "📅", cz ? sk("Události") : "Events", "vysledky earnings dividendy kalendar terminy", { pop: "events" }],
          ["pf", "💼", cz ? sk("Moje portfolio") : "My portfolio", "brokeri pozice akcie hodnota", { tab: "dashboard" }],
          ["perf", "📈", cz ? sk("Výkonnost portfolia") : "Performance", "vyvoj vykonnost graf mesic rok vyhled", { tab: "dashboard", sect: "perf" }],
          ["mix", "🧩", cz ? sk("Rozložení a riziko") : "Allocation & risk", "sektory rozlozeni riziko zdravi meny diverzifikace", { tab: "dashboard", sect: "mix" }],
          ["div", "💰", cz ? sk("Dividendy") : "Dividends", "dividendy prijem pasivni cil", { tab: "dashboard", sect: "div" }],
          ["tax", "🧾", cz ? sk("Daně") : "Taxes", "dane danove priznani casovy test dan", { tab: "dashboard", sect: "tax" }],
          ["upl", "📄", cz ? sk("Nahrát výpis od brokera") : "Upload statement", "vypis nahrat import broker pdf csv", { upload: true }],
          ["trades", "🔁", cz ? sk("Obchody") : "Trades", "obchody nakupy prodeje denik journal", { tab: "trades" }],
          ["heat", "🗺️", cz ? sk("Mapa trhu") : "Market map", "trh mapa heatmapa", { tab: "heat" }],
          ["sectors", "📊", cz ? sk("Sektory dnes") : "Sectors today", "sektory trh temata", { tab: "sectors" }],
          ["crypto", "🪙", cz ? sk("Krypto") : "Crypto", "krypto bitcoin btc eth", { tab: "crypto" }],
          ["smart", "🐳", cz ? sk("Chytré peníze") : "Smart money", "chytre penize investori insideri buffett", { tab: "smart" }],
          ["dcf", "🧮", cz ? sk("Odhad hodnoty") : "Fair value", "ferova cena odhad hodnoty dcf valuace", { tab: "dcf" }],
          ["an", "📑", cz ? sk("Analýzy") : "Analyses", "analyzy rozbor ai", { tab: "analyses" }],
          ["compare", "⚖️", cz ? sk("Srovnání akcií") : "Compare stocks", "srovnani porovnani akcii vedle sebe versus vs", { tab: "compare" }],
          ["calc", "🧮", cz ? sk("Kalkulačka složeného úročení") : "Compound calculator", "kalkulacka uroceni slozene sporeni", { tab: "calc" }],
          ["comm", "👥", cz ? sk("Komunita") : "Community", "komunita chat diskuze", { tab: "community" }],
          ["prem", "👑", "Premium", "premium predplatne platba", { premium: true }],
          ["sup", "💬", cz ? sk("Napsat podpoře") : "Contact support", "podpora pomoc kontakt", { support: true }],
          ["about", "ℹ️", cz ? sk("O aplikaci") : "About", "o aplikaci informace", { tab: "about" }],
        ].map(([id, icon, label, words, go]) => ({ id, icon, label, words, go }))} />}
      {!focusOn && curGroup && <nav className="subtabs" aria-label={t.tabs[curGroup]}>
        {TAB_GROUPS[curGroup].map((k) => (
          <button key={k} className={`subtab${tab === k ? " on" : ""}`} onClick={() => goTab(k)}>{t.tabs[k]}</button>
        ))}
      </nav>}

      <main className={`swipe-main ${slide} ${guest && tab === "home" ? "guest-preview" : ""}`} onAnimationEnd={(e) => e.target === e.currentTarget && setSlide("")}
        onClickCapture={(e) => {
          // guest preview: the main page can be looked at and scrolled, but any click asks to register
          if (!guest || tab !== "home") return;
          e.preventDefault(); e.stopPropagation(); setAuthModal(e.target.closest?.(".guest-bar .btn, .up-cta-btn") ? "signup" : "signin");
        }}>
       <ErrorBoundary lang={lang} resetKey={tab}>
        {tab === "home" && guest && (
          <><WhyApp lang={lang} />
          <div className="guest-bar">
            <span>👀 {cz ? sk("Prohlížíte si náhled. Pro otevření akcií, krypta, portfolia a dalších funkcí se přihlaste, nebo si založte účet – je to zdarma.") : "This is a preview. Sign up for free to use the app."}</span>
            <button className="btn small">{cz ? sk("Založit účet") : "Sign up"}</button>
          </div></>
        )}
        {tab === "home" && !homeFocus && !realHasBrokers && !demoOn && (
          <section className="card up-cta">
            <div className="up-cta-ic" aria-hidden="true">📄</div>
            <div className="up-cta-txt">
              <h3>{cz ? sk("Nahrajte své portfolio") : "Upload your portfolio"}</h3>
              <p>{cz ? sk("Stačí výpis od brokera – XTB, Trading 212, Revolut (akcie i krypto), eToro, Degiro, Tastytrade nebo Fio. Za 2 minuty uvidíte, kolik jste vydělali, dividendy, daně i srovnání s trhem.") : "A statement from your broker is enough – XTB, Trading 212, Revolut (stocks and crypto), eToro, Degiro, Tastytrade or Fio. In 2 minutes you see your profit, dividends, taxes and how you compare with the market."}</p>
            </div>
            <button className="btn up-cta-btn" onClick={(e) => { if (guest) return; e.stopPropagation(); uploadPortfolio(); }}>📄 {cz ? sk("Nahrát portfolio") : "Upload portfolio"}</button>
          </section>
        )}
        {tab === "home" && !homeFocus && earnAlerts.length > 0 && <EarnAlerts items={earnAlerts} lang={lang} onClose={(k) => closeEarn([k])} onCloseAll={() => closeEarn(earnAlerts.map((x) => x.key))} onOpen={(it) => openDetail({ ticker: it.ticker, symbol: it.symbol, name: it.name || it.ticker }, quotes[it.symbol])} />}
        {tab === "home" && !homeFocus && inboxOpen && <InboxBar inbox={inbox} open={inboxOpen} setOpen={setInboxOpen} onHide={() => { inbox.markSeen(); setInboxOpen(false); setInboxHidden(true); }} user={user} lang={lang} onOpenStock={(st) => openDetail(st, quotes[st.symbol] || quotes[st.ticker])} />}
        {tab === "home" && !homeFocus && premSoon && (
          <section className="card prem-end">
            <span>👑 {lang === "en" ? <>Your Premium ends <b>{premLeft === 0 ? "today" : premLeft === 1 ? "tomorrow" : `in ${premLeft} days`}</b> ({plan.until.split("-").reverse().join(". ")}).</> : <>{sk("Vaše Premium končí")} <b>{premLeft === 0 ? sk("dnes") : premLeft === 1 ? sk("zítra") : premLeft <= 4 ? sk`za ${premLeft} dny` : sk`za ${premLeft} dní`}</b> ({plan.until.split("-").reverse().map(Number).join(". ")}).</>}</span>
            {!isPlayApp() && <button className="btn small" onClick={() => setPremiumOpen(true)}>{lang === "en" ? "Extend" : sk("Prodloužit")}</button>}
          </section>
        )}
        {tab === "home" && !homeFocus && !guest && !demo && <TaxReminder portfolio={portfolio} lang={lang} onOpenTax={() => { goTab("dashboard"); setTimeout(() => setPfSect("tax"), 60); }} />}
        {tab === "home" && (
          <Home onFocus={setWlFocus} openDayReq={dayOpenReq} morningNews={premiumLocked ? null : morningToday} dayPanel={!guest ? <DayDigest morning={morningToday} locked={premiumLocked} user={user} portfolio={portfolio} watchTickers={watchTickers} quotes={quotes} fundamentals={fundamentals} saved={saved} buyLevels={buyLevels} lang={lang} onOpen={(...a) => openDetail(...a)} /> : null} baseCcy={baseCcy} ccySwitch={<>{eyeBtn}{ccySwitch}</>} sectorOverrides={sectorsAll} onOpen={openDetail} portfolio={portfolio} pfHistory={historyAll}
            notes={notes}
            setNote={(tk, n) => setNotes((o) => { const x = { ...o }; if (n == null) delete x[tk]; else x[tk] = n; return x; })}
            alerts={alerts}
            setAlert={(tk, a) => {
              setAlerts((o) => { const x = { ...o }; if (a == null) delete x[tk]; else x[tk] = a; return x; });
              if (a && typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
            }}
            onValuate={(p) => { setDcfPreset({ ...p, price: Number.isFinite(p.price) ? Math.round(p.price * 100) / 100 : null, base: null }); setDcfReturn(tab); goTab("dcf"); }}
            targets={targets} setTarget={setTarget} buyLevels={buyLevels} setBuyLevel={(tk, v) => setBuyLevels((o) => { const n = { ...o }; if (v == null) delete n[tk]; else n[tk] = v; return n; })} watchTickers={watchTickers} setWatchTickers={setWatchTickers} watchOrder={watchOrder} setWatchOrder={setWatchOrder} quotes={quotes} fundamentals={fundamentals} saved={saved} lang={lang} t={t} goTab={goTab}
          />
        )}
        {tab === "community" && <Community user={user} avatar={avatar} portfolio={realPortfolio} quotes={quotes} baseCcy={baseCcy} lang={lang} isAdmin={isAdmin} onOpen={openDetail} onLogin={() => setAuthModal("signin")} toast={toast} />}
        {tab === "trades" && <TradesPage onFocus={setTrFocus} portfolio={portfolio} setPortfolio={setPortfolio} toast={toast} quotes={quotes} sectorOverrides={sectorsAll} displayCcy={baseCcy} lang={lang} t={t} goTab={goTab} pfHistory={historyAll} />}
        {tab === "dashboard" && hasBrokers && (pfView === "brokers" || openBroker) && <section className="card pf-head-card">{pfHeader(null)}</section>}
        {tab === "dashboard" && hasBrokers && pfFolded && <section className="card pf-head-card">{pfHeader(
          <button className="pfs-ico pfs-add" onClick={() => { setPfView("brokers"); setTimeout(() => window.dispatchEvent(new Event("ea-add-broker")), 60); }} title={lang === "en" ? "Add broker" : sk("Přidat brokera")} aria-label={lang === "en" ? "Add broker" : sk("Přidat brokera")}>＋</button>
        )}</section>}
        {tab === "dashboard" && hasBrokers && pfView === "stocks" && !openBroker && !pfFolded && (
          <Dashboard mixGoal={mixGoal} setMixGoal={demo ? null : setMixGoal} only={pfSect} perfExtra={!demo && <>
            <YearReview portfolio={portfolio} quotes={quotes} baseCcy={baseCcy} pfHistory={historyAll} lang={lang} toast={toast} onOpen={(st) => openDetail(st, quotes[st.symbol] || quotes[st.ticker])} />
            <MonthSummary portfolio={portfolio} quotes={quotes} baseCcy={baseCcy} pfHistory={historyAll} lang={lang} onOpen={(st) => openDetail(st, quotes[st.symbol] || quotes[st.ticker])} />
          </>} mixExtra={!demo && <RiskSpread portfolio={portfolio} quotes={quotes} baseCcy={baseCcy} sectorOverrides={sectorsAll} lang={lang} onDetails={() => document.querySelector(".an-health")?.scrollIntoView({ behavior: "smooth", block: "start" })} />} divGoal={divGoal} setDivGoal={setDivGoal} targets={targets} setTarget={setTarget} taxLocked={premiumLocked} taxArchive={taxArchive} setTaxArchive={setTaxArchive} grouped={pfSel === "all"} onSectorChange={setSectorOverride} header={pfHeader} pfHistory={historyAll} fullPortfolio={portfolio} saved={saved} toast={toast} onAddBroker={() => { setPfView("brokers"); setTimeout(() => window.dispatchEvent(new Event("ea-add-broker")), 60); }} onRemoveBroker={(id, name) => {
            if (!window.confirm(lang === "en" ? `Remove ${name} and all its data (positions, trades)?` : sk`Odebrat brokera ${name} a všechna jeho data (pozice, obchody)?`)) return;
            setPortfolio((p) => { const b = { ...p.brokers }; delete b[id]; return { ...p, brokers: b, removedBrokers: { ...(p.removedBrokers || {}), [id]: new Date().toISOString() } }; });
            toast(lang === "en" ? `${name} removed` : sk`${name} odebrán`);
          }} onRemovePosition={(ticker) => {
            setPortfolio((p) => ({
              ...p,
              removedPositions: { ...(p.removedPositions || {}), [ticker]: new Date().toISOString() },
              brokers: Object.fromEntries(Object.entries(p.brokers || {}).map(([id, acc]) => [id, { ...acc, positions: (acc.positions || []).filter((x) => x.ticker !== ticker) }])),
            }));
            toast(lang === "en" ? `${ticker} removed` : sk`${ticker} odebrána z portfolia`);
          }} onAddBuy={demo ? null : (id, mode) => setAddBuyOpen({ broker: id || null, mode: mode || "buy" })} onAvgChange={(brokerId, r, v) => {
            const avg = Number(String(v).replace(/\s/g, "").replace(",", "."));
            if (!Number.isFinite(avg) || avg <= 0) { toast(lang === "en" ? "Enter a number, e.g. 85.50" : sk("Zadejte číslo, např. 85,50")); return; }
            const key = r.brokerSymbol || r.ticker;
            setPortfolio((p) => { const acc = p.brokers?.[brokerId]; if (!acc) return p;
              return { ...p, brokers: { ...p.brokers, [brokerId]: { ...acc, positions: (acc.positions || []).map((x) => ((x.brokerSymbol || x.ticker) === key || x.ticker === r.ticker ? { ...x, avgPrice: avg, avgManual: true, investedAcc: undefined } : x)) } } }; });
            toast(lang === "en" ? `${r.ticker}: purchase price saved` : sk`${r.ticker}: nákupní cena uložena`);
          }} onOpenBroker={(id) => openBrokerDetail(id)} onOpen={openDetail} portfolio={pfPortfolio} quotes={quotes} sectorOverrides={sectorsAll} riskOverrides={riskOverrides} watchTickers={watchTickers} fundamentals={fundamentals} baseCcy={baseCcy} lang={lang} t={t} goTab={goTab} />
        )}
        {tab === "dashboard" && (!hasBrokers || pfView === "brokers" || openBroker) && (
          <div id="my-brokers" className="my-brokers-wrap">
          <Portfolio
            onDemo={!realHasBrokers ? () => { setDemoOn(true); setPfView("stocks"); setOpenBroker(null); } : null}
            portfolio={portfolio}
            setPortfolio={setPortfolio}
            quotes={quotes}
            sectorOverrides={sectorsAll}
            setSectorOverride={setSectorOverride}
            riskOverrides={riskOverrides}
            setRiskOverride={setRiskOverride}
            displayCcy={baseCcy}
            onOpen={openDetail}
            lang={lang}
            t={t}
            toast={toast}
            openBroker={openBroker}
            setOpenBroker={(id) => { if (id) { setPfView("brokers"); openBrokerDetail(id); } else { setOpenBroker(null); setPfView("brokers"); } }}
            onRemoveBroker={(id, name) => {
              if (!window.confirm(lang === "en" ? `Remove ${name} and all its data (positions, trades)?` : sk`Odebrat brokera ${name} a všechna jeho data (pozice, obchody)?`)) return;
              setPortfolio((p) => { const b = { ...p.brokers }; delete b[id]; return { ...p, brokers: b, removedBrokers: { ...(p.removedBrokers || {}), [id]: new Date().toISOString() } }; });
              toast(lang === "en" ? `${name} removed` : sk`${name} odebrán`);
            }}
          />
          </div>
        )}
        {tab === "dcf" && <><Valuation lang={lang} toast={toast} onSave={saveDcf} saveLimit={dcfUnlimited ? null : { used: saved.length, max: FREE_DCF }} preset={dcfPreset} backLabel={dcfReturn ? ({ dashboard: cz ? sk("Moje portfolio") : "My portfolio", home: "Watchlist", crypto: cz ? sk("Krypto") : "Crypto", trades: cz ? sk("Obchody") : "Trades", smart: cz ? sk("Chytré peníze") : "Smart money" }[dcfReturn] || (cz ? sk("zpět") : "back")) : null} onBack={dcfReturn ? () => { const r = dcfReturn; setDcfReturn(null); goTab(r); } : null} quotes={quotes} fundamentals={fundamentals} /><Watchlist section="saved"
            onOpen={openDetail}
            watchTickers={watchTickers}
            setWatchTickers={setWatchTickers}
            saved={saved}
            setSaved={setSaved}
            quotes={quotes}
            fundamentals={fundamentals}
            portfolio={portfolio}
            sectorOverrides={sectorsAll}
            displayCcy={baseCcy}
            lang={lang}
            t={t}
            onLoadSaved={(it) => { setDcfPreset({ ...it }); goTab("dcf"); }}
          /></>}
        {tab === "analyses" && <Analyses list={analyses} setList={setAnalyses} setRemoved={setAnalysesRemoved} portfolio={portfolio} quotes={quotes} sectorOverrides={sectorsAll} displayCcy={baseCcy} lang={lang} />}
        {tab === "sectors" && <SectorPerformance quotes={quotes} lang={lang} onOpen={openDetail} />}
        {tab === "heat" && <Heatmap lang={lang} t={t} onOpen={openDetail} />}
        {tab === "crypto" && <Crypto lang={lang} />}
        {tab === "smart" && <SmartMoney portfolio={portfolio} watchTickers={watchTickers} setWatchTickers={setWatchTickers} lang={lang} t={t} toast={toast} />}
        {tab === "compare" && <CompareStocks lang={lang} sectorOverrides={sectorsAll} onOpen={(st) => openDetail(st, quotes[st.symbol])}
          suggestions={[...watchTickers, ...Object.values(portfolio.brokers || {}).flatMap((a) => (a?.positions || []).map((p) => p.ticker))]} />}
        {tab === "calc" && <CompoundCalc lang={lang} t={t} displayCcy={baseCcy} />}
        {tab === "about" && <About lang={lang} t={t} />}
       </ErrorBoundary>
      </main>

      {detail && (
       <ErrorBoundary lang={lang} overlay resetKey={detail.stock.ticker} onBack={() => setDetail(null)}>
        <StockDetail
          stock={detail.stock}
          sectorOverrides={sectorsAll}
          holding={holdingFor(detail.stock.ticker)}
          alert={alerts[detail.stock.ticker]}
          onSaveAlert={guest ? null : (a) => {
            const st = detail.stock;
            setAlerts((o) => { const x = { ...o }; if (a == null) delete x[st.ticker]; else x[st.ticker] = { ...a, symbol: st.symbol || st.ticker }; return x; });
            if (a && typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
            toast(a ? (lang === "en" ? "🔔 Price alert saved" : sk("🔔 Hlídání ceny uloženo")) : (lang === "en" ? "Price alert removed" : sk("Hlídání ceny zrušeno")));
          }}
          target={targets[detail.stock.ticker]}
          onSetTarget={(v) => setTarget(detail.stock.ticker, v)}
          onEditHolding={demo ? null : (fn) => setPortfolio((pf) => ({ ...pf, brokers: Object.fromEntries(Object.entries(pf.brokers || {}).map(([id, acc]) => [id, { ...acc, positions: (acc.positions || []).map((p) => (p.ticker === detail.stock.ticker && p.noQuote ? fn(p) : p)) }])) }))}
          nextEarnings={(fundamentals[detail.stock.symbol] || fundamentals[detail.stock.ticker])?.nextEarnings}
          fair={(() => { const k = String(detail.stock.ticker || "").toUpperCase().replace(/\.(US)$/, ""); return saved.find((x) => (x.ticker || x.name || "").toUpperCase().replace(/\.(US)$/, "") === k && Number.isFinite(x.base)) || null; })()}
          quote={quotes[detail.stock.symbol || detail.stock.ticker] || detail.quote}
          inWatch={watchTickers.includes(detail.stock.ticker)}
          onToggleWatch={() => setWatchTickers((w) => (w.includes(detail.stock.ticker) ? w.filter((x) => x !== detail.stock.ticker) : [...w, detail.stock.ticker]))}
          onValuate={() => { const q = quotes[detail.stock.symbol || detail.stock.ticker] || detail.quote; setDcfPreset({ ticker: detail.stock.ticker, name: detail.stock.name, currency: q?.currency || "USD", price: Number.isFinite(q?.price) ? Math.round(q.price * 100) / 100 : null, base: null }); setDcfReturn(tab === "dcf" ? null : tab); setDetail(null); goTab("dcf"); }}
          onClose={() => setDetail(null)}
          lang={lang}
          t={t}
        />
       </ErrorBoundary>
      )}
      <footer className="app-footer">
        <span className="muted tiny">Equity Analyzer · {t.footerNote}</span>
        <button className="link-btn" onClick={() => goTab("about")}>ℹ️ {lang === "en" ? "About" : sk("O aplikaci")}</button>
        {authConfigured() && <button className="link-btn" onClick={() => setSupportOpen(true)}>💬 {lang === "en" ? "Contact support" : sk("Napsat podpoře")}</button>}
        <button className="link-btn" onClick={() => setLegal("terms")}>{lang === "en" ? "Terms of use" : sk("Podmínky použití")}</button>
        <button className="link-btn" onClick={() => setLegal("privacy")}>{lang === "en" ? "Privacy" : sk("Ochrana osobních údajů")}</button>
      </footer>

      {premiumOpen && <PremiumModal lang={lang} plan={plan} user={user} onPlan={setPlan} onClose={() => setPremiumOpen(false)} />}
      {supportOpen && <SupportModal user={user} avatar={avatar} lang={lang} toast={toast} onClose={() => setSupportOpen(false)} />}
      {feedbackOpen && <SupportModal feedback user={user} avatar={avatar} lang={lang} toast={toast} onClose={() => { setFeedbackOpen(false); setFbAsked(true); }} />}
      {fbAsk && <div className="card install-pop fb-pop" role="dialog">
        <span style={{ fontSize: 26 }}>💡</span>
        <div style={{ flex: 1, minWidth: 180 }}><b>{lang === "en" ? "How do you like the app?" : sk("Jak se vám aplikace zatím líbí?")}</b>
          <div className="muted small">{lang === "en" ? "Tell us in a few words what you like and what you don't." : sk("Napište nám pár slovy, co se vám líbí a co ne. Moc nám to pomůže.")}</div></div>
        <button className="btn small" onClick={() => { setFbAsked(true); setFeedbackOpen(true); }}>{lang === "en" ? "Write" : sk("Napsat")}</button>
        <button className="btn small secondary" onClick={() => setFbAsked(true)}>{lang === "en" ? "Not now" : sk("Teď ne")}</button>
      </div>}
      <InstallPrompt user={user} lang={lang} />
      {yearsOpen && !demo && <YearsHelp ids={brokerOrder(portfolio.brokers)} lang={lang} busy={stmtBusy} onUpload={pickStatement} onClose={() => setYearsOpen(false)} />}
      {addBuyOpen && !demo && <AddBuy portfolio={portfolio} setPortfolio={setPortfolio} lang={lang} t={t} toast={toast} broker={addBuyOpen.broker} mode={addBuyOpen.mode} baseCcy={baseCcy} onClose={() => setAddBuyOpen(false)} />}
      {user && !inviteOpen && <InviteTicker lang={lang} left={dcfUnlimited ? null : Math.max(0, FREE_DCF - saved.length)} onOpen={() => { track("ticker:invite"); setInviteOpen(true); }} />}
      {inviteOpen && user && <Invite user={user} lang={lang} toast={toast} refPaid={refPaid} onClose={() => setInviteOpen(false)} />}
      {adminOpen && isAdmin && <AdminPanel lang={lang} onOpenCount={setAdminOpenMsgs} onClose={() => setAdminOpen(false)} />}
      {newVersion && <UpdateBanner lang={lang} onLater={() => setNewVersion(false)} />}
      {showWelcome && <Welcome lang={lang} hasBrokers={realHasBrokers} onClose={() => { closeWelcome(); if (!realHasBrokers) snoozeOnboarding(user.id); }}
        onFeedback={() => { closeWelcome(); if (!realHasBrokers) snoozeOnboarding(user.id); setFeedbackOpen(true); }}
        onUpload={() => { closeWelcome(); setObOpen(true); }}
        onDemo={() => { closeWelcome(); setDemoOn(true); setPfView("stocks"); setOpenBroker(null); goTab("dashboard"); }} />}
      {tourOpen && user && !showWelcome && !obOpen && <AppTour lang={lang} goTab={goTab} onClose={closeTour} />}
      {obOpen && user && !showWelcome && <Onboarding user={user} setPortfolio={setRealPortfolio} onDemo={() => { setObOpen(false); setDemoOn(true); setPfView("stocks"); setOpenBroker(null); goTab("dashboard"); }} lang={lang} t={t} onClose={() => setObOpen(false)} onDone={() => { setObOpen(false); goTab("dashboard"); }} />}
      {authModal && <AuthModal mode={authModal} onClose={() => setAuthModal(null)} lang={lang} t={t}
        intro={guest && (authModal === "signin" || authModal === "signup") ? <WhyApp lang={lang} compact /> : null}
        note={guest && (authModal === "signin" || authModal === "signup") ? (cz ? sk("Přihlaste se do svého účtu – pak se vám otevře celá aplikace (akcie, krypto, portfolio, obchody, odhad hodnoty…). Nemáte účet? Založte si ho zdarma – klikněte nahoře na „Registrovat“.") : "Sign in to your account to use the whole app. No account? Sign up for free.") : null} />}
      {legal && <LegalModal doc={legal} lang={lang} onSwitch={setLegal} onClose={() => setLegal(null)} />}
      <FloatBack lang={lang} />
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}
