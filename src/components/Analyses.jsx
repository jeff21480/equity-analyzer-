// "Analýzy" tab: the user types a ticker (or taps one of their stocks), AI prepares an in-depth
// analysis with a 1–10 scorecard, and every analysis is kept in "Moje analýzy" in this browser.
import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { buildOverview } from "../lib/portfolio.js";
import { quoteSymbol } from "../data/provider.js";
import { Md } from "./CompanyAbout.jsx";
import { isPlayApp } from "../lib/playApp.js";
import { spayd } from "../lib/spayd.js";
import { sk } from "../lib/tr.js";

const MAX = 40;
const base = (s) => String(s || "").replace(/\.US$/, ""); // the list lives in App (saved in this browser + synced to the account)

const scoreColor = (s) => (s >= 7 ? "var(--green, #22c55e)" : s >= 5 ? "#eab308" : "var(--red, #ef4444)");

function Scorecard({ scores, cz }) {
  if (!scores?.length) return null;
  const avg = scores.reduce((a, s) => a + s.score, 0) / scores.length;
  return (
    <div className="an-scores">
      <div className="an-avg" style={{ borderColor: scoreColor(avg) }}>
        <b style={{ color: scoreColor(avg) }}>{avg.toFixed(1)}</b><span>/10</span>
        <small>{cz ? sk("celkem") : "overall"}</small>
      </div>
      <div className="an-bars">
        {scores.map((s) => (
          <div key={s.label} className="an-bar" title={s.note}>
            <span className="an-lbl">{sk(s.label)}</span>
            <span className="an-track"><span style={{ width: `${s.score * 10}%`, background: scoreColor(s.score) }} /></span>
            <b>{s.score}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

const avgOf = (scores) => (scores?.length ? scores.reduce((a, x) => a + x.score, 0) / scores.length : null);
const fmtD = (d, cz) => new Date(d).toLocaleDateString(cz ? sk("cs-CZ") : "en-US", { day: "numeric", month: "numeric", year: "2-digit" });
const arrow = (d) => (d > 0 ? <span className="an-up">▲ +{d % 1 ? d.toFixed(1) : d}</span> : d < 0 ? <span className="an-down">▼ {d % 1 ? d.toFixed(1) : d}</span> : <span className="muted">=</span>);

// how the scores changed between the earlier analyses of the same company and now
function History({ item, cz }) {
  const past = (item.history || []).filter((h) => h.scores?.length);
  if (!past.length || !item.scores?.length) return null;
  const cols = [...past.slice(-3), { date: item.date, scores: item.scores, now: true }];
  const last = cols[cols.length - 2];
  const labels = item.scores.map((x) => x.label);
  const val = (c, l) => c.scores.find((x) => x.label === l)?.score;
  return (
    <details className="an-hist" open>
      <summary>📈 {cz ? sk("Vývoj hodnocení") : "Score history"}</summary>
      <div className="an-table-wrap">
        <table className="an-table">
          <thead><tr><th></th>{cols.map((c, i) => <th key={i}>{c.now ? (cz ? sk("Teď") : "Now") : fmtD(c.date, cz)}</th>)}<th>{cz ? sk("Změna") : "Change"}</th></tr></thead>
          <tbody>
            {labels.map((l) => {
              const a = val(last, l), b = val(cols[cols.length - 1], l);
              return <tr key={l}><td>{sk(l)}</td>{cols.map((c, i) => <td key={i}>{val(c, l) ?? "–"}</td>)}<td>{a != null && b != null ? arrow(b - a) : ""}</td></tr>;
            })}
            <tr className="an-total"><td>{cz ? sk("Celkem") : "Overall"}</td>{cols.map((c, i) => <td key={i}>{avgOf(c.scores)?.toFixed(1)}</td>)}<td>{arrow(Math.round((avgOf(item.scores) - avgOf(last.scores)) * 10) / 10)}</td></tr>
          </tbody>
        </table>
      </div>
    </details>
  );
}

// two saved analyses side by side
function Compare({ list, a, b, setA, setB, cz }) {
  const A = list.find((x) => x.symbol === a), B = list.find((x) => x.symbol === b);
  const labels = [...new Set([...(A?.scores || []), ...(B?.scores || [])].map((x) => x.label))];
  const v = (X, l) => X?.scores?.find((x) => x.label === l)?.score;
  const cell = (mine, other) => <td className={mine != null && other != null && mine > other ? "an-win" : ""}>{mine ?? "–"}</td>;
  const pick = (val, set) => (
    <select value={val || ""} onChange={(e) => set(e.target.value)}>
      {list.map((x) => <option key={x.symbol} value={x.symbol}>{base(x.symbol)}{x.name ? ` – ${x.name}` : ""}</option>)}
    </select>
  );
  const ta = avgOf(A?.scores), tb = avgOf(B?.scores);
  return (
    <div className="an-compare">
      <div className="an-pick">{pick(a, setA)}<span>vs</span>{pick(b, setB)}</div>
      {A && B && (
        <div className="an-table-wrap">
          <table className="an-table">
            <thead><tr><th></th><th>{base(A.symbol)}</th><th>{base(B.symbol)}</th></tr></thead>
            <tbody>
              {labels.map((l) => <tr key={l}><td>{sk(l)}</td>{cell(v(A, l), v(B, l))}{cell(v(B, l), v(A, l))}</tr>)}
              <tr className="an-total"><td>{cz ? sk("Celkem") : "Overall"}</td>{cell(ta != null ? Math.round(ta * 10) / 10 : null, tb)}{cell(tb != null ? Math.round(tb * 10) / 10 : null, ta)}</tr>
            </tbody>
          </table>
        </div>
      )}
      {A && B && (
        <div className="an-cmp-notes">
          {labels.map((l) => {
            const na = A.scores?.find((x) => x.label === l)?.note, nb = B.scores?.find((x) => x.label === l)?.note;
            return (na || nb) ? <div key={l} className="small"><b>{sk(l)}:</b> <span className="muted">{base(A.symbol)}</span> {na || "–"} · <span className="muted">{base(B.symbol)}</span> {nb || "–"}</div> : null;
          })}
          <p className="muted tiny">{cz ? sk`Porovnání vychází z analýz ze dne ${fmtD(A.date, cz)} a ${fmtD(B.date, cz)}. Zelené je lepší hodnocení.` : "Green = better score."}</p>
        </div>
      )}
    </div>
  );
}

// the text without the "## Hodnocení" section (it is shown as the scorecard + notes)
function splitText(text) {
  const [main, rest] = text.split(/^##\s*Hodnocení\s*$/m);
  return { main: main.trim(), rest: rest?.trim() || "" };
}

// big USD numbers → "12,3 mld." / "850 mil."
function money(v, cz) {
  if (v == null) return "–";
  const a = Math.abs(v), loc = cz ? sk("cs-CZ") : "en-US";
  const f = (x) => x.toLocaleString(loc, { maximumFractionDigits: 1 });
  if (a >= 1e9) return `${f(v / 1e9)} ${cz ? sk("mld.") : "B"}`;
  if (a >= 1e6) return `${f(v / 1e6)} ${cz ? sk("mil.") : "M"}`;
  return f(v);
}

// 5-year numbers from the SEC filings (deep analysis only)
function Facts({ item, cz }) {
  const a = item.facts?.annual || [];
  if (!a.length) return null;
  const rows = [
    [cz ? sk("Tržby") : "Revenue", (y) => money(y.revenue, cz)],
    [cz ? sk("Čistý zisk") : "Net income", (y) => money(y.netIncome, cz)],
    [cz ? sk("Volné cash flow") : "Free cash flow", (y) => money(y.fcf, cz)],
    ["EPS", (y) => (y.eps == null ? "–" : y.eps.toLocaleString(cz ? sk("cs-CZ") : "en-US", { maximumFractionDigits: 2 }))],
    [cz ? sk("Počet akcií") : "Shares", (y) => money(y.shares, cz)],
    [cz ? sk("Hotovost") : "Cash", (y) => money(y.cash, cz)],
    [cz ? sk("Dluh") : "Debt", (y) => money(y.debt, cz)],
  ].filter(([, f]) => a.some((y) => f(y) !== "–"));
  const L = item.links || {};
  const links = [
    L.k10 && [cz ? sk("Výroční zpráva 10-K") : "Annual report 10-K", L.k10],
    L.q10 && [cz ? sk("Čtvrtletní zpráva 10-Q") : "Quarterly report 10-Q", L.q10],
    L.release && [cz ? sk("Tisková zpráva k výsledkům") : "Earnings release", L.release],
  ].filter(Boolean);
  return (
    <details className="an-facts" open>
      <summary>📊 {cz ? sk("Čísla z oficiálních výkazů (SEC), v USD") : "Numbers from official SEC filings (USD)"}</summary>
      <div className="an-table-wrap">
        <table className="an-table">
          <thead><tr><th></th>{a.map((y) => <th key={y.end}>{y.end.slice(0, 4)}</th>)}</tr></thead>
          <tbody>{rows.map(([label, f]) => <tr key={label}><td>{label}</td>{a.map((y) => <td key={y.end}>{f(y)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {links.length > 0 && <div className="an-links small">{links.map(([t, l]) => <a key={t} href={l.url} target="_blank" rel="noopener noreferrer">📄 {t}{l.date ? ` (${new Date(l.date).toLocaleDateString(cz ? sk("cs-CZ") : "en-US")})` : ""}</a>)}</div>}
    </details>
  );
}

// the deep analysis is paid: price, QR payment, contact the administrator
// "👀 Ukázka hloubkové analýzy": what the paid deep analysis contains (illustrative, fictional company)
const SAMPLE = {
  symbol: "UKAZ", name: "Ukázková firma", deep: true, date: "2026-12-01",
  scores: [["Kvalita byznysu", 8, "silná značka a opakované příjmy"], ["Růst", 7, "tržby rostou o 15–20 % ročně"], ["Finanční zdraví", 8, "víc hotovosti než dluhu"], ["Ocenění", 4, "akcie je spíše drahá"], ["Rizika", 6, "závislost na dvou velkých zákaznících"]].map(([label, score, note]) => ({ label, score, note })),
  facts: { annual: [2021, 2022, 2023, 2024, 2025].map((y, i) => ({ end: `${y}-12-31`, revenue: 4.2e9 * Math.pow(1.17, i), netIncome: 0.42e9 * Math.pow(1.24, i), fcf: 0.5e9 * Math.pow(1.22, i), eps: 1.05 * Math.pow(1.27, i), shares: 400e6 - i * 5e6, cash: 1.8e9 + i * 0.3e9, debt: 1.2e9 - i * 0.1e9 })) },
  links: {},
  text: `## V kostce
- Firma prodává software pro účetnictví malým firmám, **80 % tržeb** tvoří předplatné.
- Tržby rostou o **17 % ročně**, marže se zlepšují.
- Hlavní otázka: udrží růst, když zpomalí ekonomika?
## Rizika, která firma sama uvádí ve výroční zprávě
- **Závislost na partnerech:** dva největší distributoři přinášejí 30 % tržeb.
- **Kybernetická bezpečnost:** únik dat zákazníků by poškodil důvěru.
- **Konkurence velkých hráčů**, kteří nabízejí podobné služby levněji.
## Soudní spory a vyšetřování
- Firma uvádí jednu hromadnou žalobu kvůli poplatkům; podle vedení **bez podstatného dopadu**.
## Dluh, hotovost a ředění akcií
- Čistá hotovost **1,4 mld. USD**, dluh klesá.
- Počet akcií za 5 let **klesl o 5 %** díky zpětným odkupům.
## Ocenění a orientační vnitřní hodnota
| Scénář | Předpoklady | Hodnota (USD) |
|---|---|---|
| Pesimistický | růst 8 %, P/E 18 | 52 |
| Základní | růst 14 %, P/E 24 | 78 |
| Optimistický | růst 20 %, P/E 30 | 110 |
## Insideři
- Za 6 měsíců **2 nákupy** ředitele (0,8 mil. USD), žádné velké prodeje.
## Závěr analýzy
- **Silné stránky:** opakované příjmy, čistá hotovost
- **Slabé stránky a rizika:** závislost na partnerech, vysoké ocenění
- **Ocenění:** cena je blízko základního scénáře – spíše férová až dražší
- **Pro koho se hodí:** růstový investor na 3+ roky
- **Klíčová otázka:** udrží firma růst nad 10 %?`,
};

function DeepSample({ cz, onClose }) {
  const rows = [
    ["Shrnutí a hodnocení 1–10", true, true],
    ["Informace z webu (zprávy, výsledky)", true, true],
    ["Oficiální výkazy firmy (10-K, 10-Q) – AI je přečte", false, true],
    ["Tabulka čísel za 5 let (tržby, zisk, cash flow, dluh)", false, true],
    ["Rizika a soudní spory přímo z výkazů", false, true],
    ["Výhled vedení a co čekají analytici", false, true],
    ["Ředění akcií, zpětné odkupy, dluh", false, true],
    ["Nákupy a prodeje akcií vedením (insideři)", false, true],
    ["Vnitřní hodnota ve 3 scénářích", false, true],
    ["Závěr: silné a slabé stránky, pro koho se hodí", false, true],
    ["Rozsah", "1–2 strany", "4–6 stran"],
  ];
  const cell = (v) => (v === true ? "✅" : v === false ? "—" : v);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card deep-sample" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>👀 {cz ? sk("Co obsahuje hloubková analýza") : "What the deep analysis contains"}</h2>
          <button className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <p className="small">{cz ? sk("Hloubková analýza není obyčejné shrnutí. AI si přečte oficiální výkazy, které firma odevzdává americkému úřadu SEC, spočítá čísla za 5 let a připraví podrobný report, jaký jinde dostanete jen od placených analytiků.") : "The deep analysis is not a simple summary: AI reads the official SEC filings, computes 5 years of numbers and writes a detailed report."}</p>
        <div className="an-table-wrap">
          <table className="an-table deep-cmp">
            <thead><tr><th></th><th>🔬 {cz ? sk("Běžná") : "Normal"}</th><th>📑 {cz ? sk("Hloubková") : "Deep"}</th></tr></thead>
            <tbody>{rows.map(([t, a, b]) => <tr key={t}><td>{t}</td><td>{cell(a)}</td><td>{cell(b)}</td></tr>)}</tbody>
          </table>
        </div>
        <h3 className="deep-sample-h">📄 {cz ? sk("Ukázka reportu") : "Sample report"}</h3>
        <div className="deep-sample-badge">⚠️ {cz ? sk("Ilustrační ukázka – smyšlená firma a vymyšlená čísla, jen aby bylo vidět, jak report vypadá.") : "Illustrative sample – fictional company and made-up numbers."}</div>
        <article className="an-doc">
          <div className="an-doc-head"><div><h3>{sk(SAMPLE).name} ({sk(SAMPLE).symbol})</h3><span className="muted tiny">📑 {cz ? sk("Hloubková analýza") : "Deep analysis"}</span></div></div>
          <Scorecard scores={sk(SAMPLE).scores} cz={cz} />
          <Facts item={sk(SAMPLE)} cz={cz} />
          <Md text={sk(SAMPLE).text} />
        </article>
        <p className="muted tiny">{cz ? sk("Skutečný report je delší – obsahuje i byznys a segmenty, konkurenční výhodu, vedení firmy, poslední výsledky, konkurenty a scénáře vývoje.") : "The real report is longer."}</p>
        <div className="an-pay-actions">
          <button className="btn small" onClick={() => { onClose(); window.dispatchEvent(new Event("ea-support")); }}>💬 {cz ? sk("Chci hloubkovou analýzu – napsat správci") : "I want a deep analysis – contact the administrator"}</button>
          <button className="btn small secondary" onClick={onClose}>{cz ? sk("Zavřít") : "Close"}</button>
        </div>
      </div>
    </div>
  );
}

function DeepPay({ pay, cz, onClose, onPaid, getToken, onSample }) {
  const [check, setCheck] = useState(null); // null | "busy" | "none" | "wait" | "failed"
  async function verify() {
    setCheck("busy");
    try {
      const token = await getToken();
      const r = await fetch("/api/stats?deep=claim&symbol=-", { headers: { Authorization: `Bearer ${token}` } });
      const d = await r.json().catch(() => null);
      if (d?.added > 0) { onPaid(d.deep, d.added); return; }
      setCheck(d?.error === "bank_busy" ? "wait" : d && !d.error ? "none" : "failed");
    } catch { setCheck("failed"); }
  }
  const [qr, setQr] = useState(null);
  const box = useRef(null);
  useEffect(() => { box.current?.scrollIntoView?.({ behavior: "smooth", block: "center" }); }, []);
  const price = pay?.price || 100;
  const msg = `Hloubkova analyza EA ${pay?.code || ""}`.trim();
  const play = isPlayApp(); // Google Play app: no payments offered here
  const code = pay?.account && !play ? spayd({ account: pay.account, amount: price, message: msg }) : null;
  useEffect(() => {
    if (!code) return;
    let live = true;
    import("qrcode").then((m) => m.toDataURL(code, { margin: 1, width: 220 })).then((u) => { if (live) setQr(u); }).catch(() => {});
    return () => { live = false; };
  }, [code]);
  return (
    <div className="an-locked an-pay" ref={box}>
      <b>🔒 {cz ? sk("Hloubková analýza je placená") : "The deep analysis is paid"}</b>
      {play ? <p className="small">{cz ? sk("Hloubková analýza čte oficiální výkazy firmy a připravuje velmi podrobný rozbor. V aplikaci z Obchodu Google Play ji nelze zakoupit.") : "The deep analysis reads the official filings and prepares a very detailed write-up. It cannot be purchased in the Google Play app."}</p> : <p className="small">{cz
        ? sk`Hloubková analýza čte oficiální výkazy firmy a připravuje velmi podrobný rozbor, což stojí hodně výpočtu AI. Proto není zdarma.${code ? (pay?.auto ? sk(" Po zaplacení přes QR kód se vám odemkne automaticky.") : sk(" Po přijetí platby vám ji správce odemkne.")) : sk(" Pokud o ni máte zájem, napište správci a domluvíte se.")}`
        : `The deep analysis reads the official filings and needs a lot of AI computing, so it is not free.${code ? " It is unlocked after your payment." : " If you are interested, contact the administrator."}`}</p>}
      {code && (
        <div className="an-pay-box">
          {qr ? <img src={qr} alt={cz ? sk("QR platba") : "QR payment"} width="180" height="180" /> : <div className="an-pay-qr muted tiny">QR…</div>}
          <div className="small">
            <div>{cz ? sk("Částka") : "Amount"}: <b>{price} {cz ? "Kč" : "CZK"}</b> <span className="muted tiny">{cz ? sk`(1 analýza; za 2 pošlete ${2 * price} Kč)` : `(1 analysis; ${2 * price} CZK for 2)`}</span></div>
            <div>{cz ? sk("Číslo účtu") : "Account"}: <b>{pay.account}</b></div>
            <div>{cz ? sk("Zpráva pro příjemce") : "Message"}: <b>{msg}</b></div>
            <p className="muted tiny">{cz ? sk`QR kód naskenujte v aplikaci své banky (nebo údaje opište). Zprávu prosím nechte beze změny, podle ní se pozná, komu analýzu odemknout.${pay?.auto ? sk(" Po zaplacení klepněte na „Mám zaplaceno – ověřit platbu“ a analýza se odemkne sama.") : ""}` : "Scan the QR code in your banking app. Please keep the message unchanged – it identifies you."}</p>
          {pay?.auto && <p className="small pay-instant">⚡ {cz ? sk("Chcete to mít hned? V bance zvolte okamžitou platbu – peníze dorazí za pár vteřin a pak stačí kliknout na „Mám zaplaceno“. Běžný převod z jiné banky trvá obvykle několik hodin, o víkendu až do pondělí.") : "Want it right away? Choose an instant payment in your bank – it arrives in seconds, then click “I paid”. A standard transfer from another bank usually takes a few hours (over the weekend until Monday)."}</p>}
          </div>
        </div>
      )}
      {code && pay?.auto && (
        <>
          <button className="btn" disabled={check === "busy"} onClick={verify}>{check === "busy" ? "⏳ " : "✅ "}{cz ? sk("Mám zaplaceno – ověřit platbu") : "I paid – check my payment"}</button>
          {check === "none" && <p className="small an-err">{cz ? sk("Platbu zatím nevidíme. Okamžitá platba dorazí za pár minut, běžný převod mezi bankami někdy až další pracovní den. Zkuste to prosím později a zkontrolujte, že ve zprávě je váš kód.") : "Payment not found yet. Instant payments take minutes, normal transfers up to the next business day. Please try later and check the message contains your code."}</p>}
          {check === "wait" && <p className="small an-err">{cz ? sk("Banka dovoluje ověření jen jednou za 30 sekund. Zkuste to prosím za chvilku.") : "The bank allows one check per 30 seconds. Please retry shortly."}</p>}
          {check === "failed" && <p className="small an-err">{cz ? sk("Ověření se teď nepovedlo. Zkuste to později nebo napište správci.") : "The check failed. Try later or contact the administrator."}</p>}
        </>
      )}
      <div className="an-pay-actions">
        {onSample && <button className="btn small secondary" onClick={onSample}>👀 {cz ? sk("Ukázka – co dostanu") : "Sample – what I get"}</button>}
        {!play && <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-support"))}>💬 {cz ? sk("Napsat správci") : "Contact the administrator"}</button>}
        <button className="btn small secondary" onClick={onClose}>{cz ? sk("Zavřít") : "Close"}</button>
      </div>
    </div>
  );
}

// one line of the "what I have left" box with an ⓘ that unfolds a short explanation
function QuotaRow({ st, icon, label, info }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="an-quota-row">
      <div className="an-quota-line">
        <span className={`au-st ${st[0]}`}>{st[1]}</span>{icon} <b>{label}</b> {st[2]}
        <button className={`an-info ${open ? "on" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Info">ⓘ</button>
      </div>
      {open && <div className="an-quota-info small">{info}</div>}
    </div>
  );
}

export default function Analyses({ list = [], setList, setRemoved, portfolio, quotes, sectorOverrides, displayCcy, lang }) {
  const cz = lang !== "en";
  const [input, setInput] = useState("");
  const [openSym, setOpenSym] = useState(() => list[0]?.symbol || null);
  const [busy, setBusy] = useState(null); // symbol being analysed
  const [err, setErr] = useState(null);
  const [access, setAccess] = useState(null); // null = checking, true / false
  const [info, setInfo] = useState(null); // { deep: credits (-1 = administrator), pay: { account, price, code } }
  const [payOpen, setPayOpen] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [cmp, setCmp] = useState(null); // null = closed, else [symbolA, symbolB]
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askErr, setAskErr] = useState(null);
  const [stage, setStage] = useState(0); // deep analysis step 1–3 (0 = normal analysis)

  // only the administrator and people the administrator allowed may use the AI analyses
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const sb = await getSupabase();
        const token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
        if (!token) { if (live) setAccess(false); return; }
        const r = await fetch("/api/stats?access=1&symbol=-", { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json().catch(() => null);
        if (live) { setAccess(d ? d.allowed === true : true); if (d) setInfo(d); } // unknown → let the server decide on "Analyzovat"
      } catch { if (live) setAccess(true); }
    })();
    return () => { live = false; };
  }, []);

  const mine = useMemo(() => {
    try {
      const { rows } = buildOverview(portfolio, quotes, displayCcy, sectorOverrides);
      const m = new Map();
      for (const r of rows) if (!m.has(r.ticker) && !String(quoteSymbol(r)).includes("/")) m.set(r.ticker, { ticker: r.ticker, name: r.name, symbol: quoteSymbol(r) });
      return [...m.values()].slice(0, 16);
    } catch { return []; }
  }, [portfolio, quotes, displayCcy, sectorOverrides]);

  async function getToken() {
    const sb = await getSupabase();
    let token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
    if (!token && sb) token = (await sb.auth.refreshSession().catch(() => null))?.data?.session?.access_token || null;
    return token;
  }

  async function ask(e) {
    e.preventDefault();
    const q = question.trim();
    if (!cur || q.length < 3 || asking) return;
    setAsking(true); setAskErr(null);
    try {
      const token = await getToken();
      if (!token) { setAskErr("login"); return; }
      const r = await fetch(`/api/stats?ask=1&symbol=${encodeURIComponent(base(cur.symbol))}${lang === "sk" ? "&lang=sk" : ""}`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, name: cur.name || "", context: cur.text, prev: (cur.qa || []).slice(-4) }),
      });
      const d = r.headers.get("content-type")?.includes("json") ? await r.json() : { error: r.status === 504 ? "timeout" : "failed" };
      if (d.error === "not_allowed") setAccess(false);
      if (d.error || !d.a) { setAskErr(d.error === "timeout" ? "timeout" : "failed"); return; }
      const sym = cur.symbol;
      setList((l) => (l || []).map((x) => (x.symbol === sym ? { ...x, qa: [...(x.qa || []), { q: d.q, a: d.a, at: d.at, ...(d.searchErr?.length ? { searchErr: d.searchErr } : {}) }].slice(-20) } : x)));
      setQuestion("");
    } catch { setAskErr("failed"); } finally { setAsking(false); }
  }

  async function analyse(sym, name) {
    sym = String(sym || "").trim().toUpperCase().replace(/\s+/g, "").replace(/\.US$/, ""); // "APP.US" → "APP"
    if (!sym || busy) return;
    setErr(null);
    setBusy(sym);
    try {
      const sb = await getSupabase();
      let token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
      if (!token && sb) token = (await sb.auth.refreshSession().catch(() => null))?.data?.session?.access_token || null;
      if (!token) { setErr("login"); return; }
      const day = new Date().toISOString().slice(0, 10);
      const r = await fetch(`/api/stats?analysis=1&symbol=${encodeURIComponent(sym)}&name=${encodeURIComponent(name || "")}&v=${day}${lang === "sk" ? "&lang=sk" : ""}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = r.headers.get("content-type")?.includes("json") ? await r.json() : { error: r.status === 504 ? "timeout" : "failed" };
      if (d.error === "not_allowed") setAccess(false);
      if (d.error || !d.text) { setErr(d.error === "not_allowed" ? "not_allowed" : d.error === "month_limit" ? "month_limit" : d.error === "not_configured" ? "off" : d.error === "login" ? "server_login" : d.error === "timeout" ? "timeout" : "failed"); return; }
      if (d.trialUsed) setInfo((i) => ({ ...(i || {}), trial: false }));
      const prev = list.find((x) => base(x.symbol) === sym);
      // keep the earlier scores (score history) and the questions already asked
      const history = prev?.scores?.length && prev.date !== d.date ? [...(prev.history || []), { date: prev.date, scores: prev.scores }].slice(-8) : prev?.history || [];
      const item = { ...d, symbol: sym, name: d.name || name || null, savedAt: Date.now(), history, qa: prev?.qa || [] };
      setList((cur) => [item, ...(cur || []).filter((x) => base(x.symbol) !== sym)].slice(0, MAX));
      setRemoved((r) => { if (!r?.[sym]) return r; const n = { ...r }; delete n[sym]; return n; });
      setOpenSym(sym);
    } catch { setErr("failed"); } finally { setBusy(null); }
  }

  // "Hloubková analýza": 1) SEC data + documents, 2) three parts written in parallel, 3) summary + scores
  async function deepAnalyse(sym, name) {
    sym = String(sym || "").trim().toUpperCase().replace(/\s+/g, "").replace(/\.US$/, "");
    if (!sym || busy) return;
    setErr(null);
    if (info && info.deep === 0) { setPayOpen(true); return; } // paid – no credit left
    setPayOpen(false); setBusy(sym); setStage(1);
    const code = (d, r) => (d?.error === "no_credit" ? "no_credit" : d?.error === "not_allowed" ? "not_allowed" : d?.error === "not_configured" ? "off" : d?.error === "login" ? "server_login" : r?.status === 504 || d?.error === "timeout" ? "timeout" : "failed");
    const call = async (step, token, body) => {
      const r = await fetch(`/api/stats?deep=${step}&symbol=${encodeURIComponent(sym)}${lang === "sk" ? "&lang=sk" : ""}`, body
        ? { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : { headers: { Authorization: `Bearer ${token}` } });
      const d = r.headers.get("content-type")?.includes("json") ? await r.json() : null;
      if (!d || d.error) { const e = new Error("step"); e.code = code(d, r); throw e; }
      return d;
    };
    try {
      const token = await getToken();
      if (!token) { setErr("login"); return; }
      const data = await call("data", token);
      setStage(2);
      const parts = await Promise.all(["business", "finance", "outlook"].map((part) => call("part", token, { part, data })));
      setStage(3);
      const nm = data.name || name || "";
      const fin = await call("final", token, { name: nm, parts: parts.map((p) => p.text) });
      if (typeof fin.left === "number") setInfo((i) => ({ ...(i || {}), deep: fin.left }));
      const prev = list.find((x) => base(x.symbol) === sym);
      const date = new Date().toISOString();
      const history = prev?.scores?.length && String(prev.date).slice(0, 10) !== date.slice(0, 10) ? [...(prev.history || []), { date: prev.date, scores: prev.scores }].slice(-8) : prev?.history || [];
      const seen = new Set();
      const sources = parts.flatMap((p) => p.sources || []).filter((s) => s?.url && !seen.has(s.url) && seen.add(s.url));
      const item = {
        symbol: sym, name: nm || null, date, deep: true, us: data.us !== false,
        text: [fin.summary, ...parts.map((p) => p.text), fin.conclusion, fin.rating].filter(Boolean).join("\n\n"),
        scores: fin.scores || [], sources,
        facts: { annual: data.annual || [], quarters: data.quarters || [], balance: data.balance || null }, links: data.links || {},
        savedAt: Date.now(), history, qa: prev?.qa || [],
      };
      setList((l) => [item, ...(l || []).filter((x) => base(x.symbol) !== sym)].slice(0, MAX));
      setRemoved((r) => { if (!r?.[sym]) return r; const n = { ...r }; delete n[sym]; return n; });
      setOpenSym(sym);
    } catch (e) {
      const c = e?.code || "failed";
      if (c === "no_credit") { setInfo((i) => ({ ...(i || {}), deep: 0 })); setPayOpen(true); return; }
      setErr(c === "failed" ? "deep_failed" : c);
    } finally { setBusy(null); setStage(0); }
  }

  function remove(sym) {
    const next = list.filter((x) => x.symbol !== sym);
    setList(next);
    setRemoved((r) => ({ ...(r || {}), [sym]: Date.now() }));
    if (openSym === sym) setOpenSym(next[0]?.symbol || null);
  }

  const locked = access === false && !info?.trial;
  const cur = list.find((x) => x.symbol === openSym);
  const parts = cur ? splitText(cur.text) : null;
  const errText = {
    not_allowed: "",
    month_limit: cz ? sk("Tento měsíc jste vyčerpali AI analýzy, které Premium obsahuje. Další budou zase od 1. dne příštího měsíce.") : "You have used this month's AI analyses included in Premium. More from the 1st of next month.",
    login: cz ? sk("Analýzy jsou dostupné po přihlášení.") : "Sign in to use analyses.",
    off: cz ? sk("Analýzy zatím nejsou zapnuté (chybí klíč k AI na serveru).") : "Not enabled (no AI key on the server).",
    server_login: cz ? sk("Server vaše přihlášení neověřil. Zkuste se odhlásit a znovu přihlásit.") : "The server could not verify your sign-in. Please sign out and in again.",
    timeout: cz ? sk("Analýza trvala moc dlouho. Zkuste to prosím znovu.") : "Took too long – please try again.",
    deep_failed: cz ? sk("Hloubkovou analýzu se teď nepodařilo dokončit. Zkuste to prosím znovu, nebo použijte běžnou analýzu.") : "The deep analysis could not be finished. Please retry or use the normal analysis.",
    failed: cz ? sk("Analýzu se teď nepodařilo připravit. Zkontrolujte zkratku akcie a zkuste to znovu.") : "Could not prepare the analysis. Check the ticker and retry.",
  };

  return (
    <section className="card analyses">
      <h2 className="card-title">🔬 {cz ? sk("Analýza firmy") : "Company analysis"}</h2>
      <p className="muted small">{cz ? sk("Napište zkratku akcie (ticker) a AI připraví podrobný rozbor: byznys, růst, finanční zdraví, ocenění, konkurenci, scénáře, rizika a celkové hodnocení.") : "Type a ticker and AI prepares an in-depth analysis with a scorecard."}</p>
      {locked && (
        <div className="an-locked">
          <b>🔒 {cz ? sk("AI analýzy jsou součástí Premium") : "AI analyses are part of Premium"}</b>
          <p className="small">{info && info.trial === false && (cz ? sk("Analýzu zdarma na vyzkoušení jste už využili. ") : "You have used your free trial analysis. ")}{cz ? sk("S Premium máte 10 běžných analýz každý měsíc. Hloubkovou analýzu si můžete koupit samostatně i bez Premium – napište ticker a klikněte na „Hloubková“.") : "Premium includes 10 normal analyses a month. A deep analysis can be bought separately, even without Premium – type a ticker and click “Deep”."}</p>
          {info?.premium?.beta && <p className="small muted">{cz ? sk("AI analýzy nejsou součástí bezplatné bety, protože každá stojí peníze za výpočet. Když si Premium zaplatíte už teď, analýzy máte hned a předplatné se začne počítat až od 1. 1. 2027.") : "AI analyses are not part of the free beta. If you pay for Premium now, you get them right away and your subscription starts counting on 1 Jan 2027."}</p>}
          <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-premium"))}>👑 {cz ? sk("Pořídit Premium") : "Get Premium"}</button>
        </div>
      )}
      {info && (() => {
        const normal = info.admin || access === true ? ["ok", "✅", cz ? sk("bez omezení") : "unlimited"]
          : info.trial ? ["gift", "🎁", cz ? sk("1 analýza zdarma na vyzkoušení") : "1 free trial analysis"]
          : ["no", "🔒", cz ? sk("vyčerpáno") : "used up"];
        const deep = info.admin || info.deep < 0 ? ["ok", "✅", cz ? sk("bez omezení") : "unlimited"]
          : info.deep > 0 ? ["ok", "✅", cz ? sk`zbývá ${info.deep}` : `${info.deep} left`]
          : ["no", "🔒", info.pay?.code ? (cz ? sk`zamčeno – koupíte za ${info.pay?.price || 99} Kč` : `locked – buy for CZK ${info.pay?.price || 99}`) : (cz ? sk("zamčeno") : "locked")];
        const askMore = normal[0] === "no" || deep[0] === "no";
        return (
          <div className="an-quota">
            <QuotaRow st={normal} icon="🔬" label={cz ? sk("Běžná analýza:") : "Normal analysis:"}
              info={cz ? sk("Rychlý přehled firmy za ~1 minutu: čím se zabývá, růst, finanční zdraví, ocenění, konkurence, rizika a hodnocení 1–10. Vychází z ukazatelů a nejnovějších zpráv z webu. Rozsah 1–2 strany.") : "A quick overview in ~1 minute from key metrics and the latest news, with a 1–10 scorecard. 1–2 pages."} />
            <QuotaRow st={deep} icon="📑" label={cz ? sk("Hloubková analýza:") : "Deep analysis:"}
              info={<>{cz ? sk("Důkladný report za 2–3 minuty: AI přečte oficiální výkazy firmy (výroční a čtvrtletní zprávu), připraví tabulku čísel za 5 let, rizika a soudní spory z výkazů, výhled vedení, ředění akcií a dluh, nákupy a prodeje vedení, vnitřní hodnotu ve 3 scénářích a závěr. Rozsah 4–6 stran. Nejlépe funguje u amerických firem.") : "A thorough report in 2–3 minutes from the official filings: 5 years of numbers, risks and lawsuits, guidance, dilution and debt, insider trades, 3 value scenarios and a conclusion. 4–6 pages."} <button className="link-btn" onClick={() => setSampleOpen(true)}>👀 {cz ? sk("Ukázka a srovnání") : "Sample and comparison"}</button></>} />
            {askMore && !locked && (
              <div className="an-quota-more">
                {info?.premium?.paid ? <>
                  <span className="small">ℹ️ {cz ? sk("Chcete další analýzy? Aplikace funguje dál, jen je potřeba je odemknout – napište správci.") : "Want more analyses? The app keeps working, they just need to be unlocked – contact the administrator."}</span>
                  <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-support"))}>💬 {cz ? sk("Napsat správci") : "Contact the administrator"}</button>
                </> : <>
                  <span className="small">ℹ️ {cz ? sk("Chcete další analýzy? S Premium máte 10 běžných analýz měsíčně, hloubkovou si koupíte samostatně.") : "Want more analyses? Premium includes 10 a month; deep analyses are bought separately."}</span>
                  <button className="btn small" onClick={() => window.dispatchEvent(new Event("ea-premium"))}>👑 {cz ? sk("Pořídit Premium") : "Get Premium"}</button>
                </>}
              </div>
            )}
          </div>
        );
      })()}
      {<><form className="an-form an-main-form" onSubmit={(e) => { e.preventDefault(); if (locked) window.dispatchEvent(new Event("ea-premium")); else analyse(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder={cz ? sk("např. AAPL, NVDA, MSFT") : "e.g. AAPL, NVDA"} aria-label="Ticker" maxLength={20} disabled={!!busy} />
        <button className="btn" type="submit" disabled={!!busy || !input.trim()}>{locked ? "🔒" : "✨"} {cz ? sk("Analyzovat") : "Analyse"}</button>
        <button className="btn secondary" type="button" disabled={!!busy || !input.trim()} onClick={() => deepAnalyse(input)}>📑 {cz ? sk("Hloubková") : "Deep"}{info?.deep === 0 ? " 🔒" : ""}</button>
      </form>
      {sampleOpen && <DeepSample cz={cz} onClose={() => setSampleOpen(false)} />}
      {payOpen && <DeepPay pay={info?.pay} cz={cz} getToken={getToken} onSample={() => setSampleOpen(true)} onClose={() => setPayOpen(false)} onPaid={(deep) => { setInfo((i) => ({ ...(i || {}), deep })); setPayOpen(false); }} />}
      {mine.length > 0 && (
        <div className="an-chips">
          <span className="muted tiny">{cz ? sk("Moje akcie:") : "My stocks:"}</span>
          {mine.map((m) => <button key={m.ticker} className={`chip ${busy && busy === String(m.symbol || m.ticker).toUpperCase().replace(/\.US$/, "") ? "on" : ""}`} disabled={!!busy} onClick={() => { setInput(String(m.ticker).toUpperCase()); analyse(m.symbol || m.ticker, m.name); }}>{m.ticker}</button>)}
        </div>
      )}</>}
      {busy && !stage && <p className="muted small about-wait">⏳ {cz ? sk`AI analyzuje ${busy}… hledá nejnovější informace, může to trvat až minutu.` : `Analysing ${busy}… up to a minute.`}</p>}
      {busy && stage > 0 && (
        <div className="an-steps small">
          <b>📑 {cz ? sk`Hloubková analýza ${busy}` : `Deep analysis of ${busy}`}</b>
          {[cz ? sk("Stahuji oficiální výkazy a čísla") : "Downloading filings and numbers", cz ? sk("AI čte dokumenty a píše 3 části rozboru") : "AI reads the documents and writes 3 parts", cz ? sk("Shrnutí a hodnocení") : "Summary and scores"].map((t, i) => (
            <div key={i} className={i + 1 < stage ? "done" : i + 1 === stage ? "now" : ""}>{i + 1 < stage ? "✅" : i + 1 === stage ? "⏳" : "▫️"} {i + 1}/3 {t}</div>
          ))}
          <span className="muted tiny">{cz ? sk("Celé to trvá 2–3 minuty. Nechte prosím aplikaci otevřenou.") : "Takes 2–3 minutes. Please keep the app open."}</span>
        </div>
      )}
      {err && errText[err] && <p className="an-err small">{errText[err]}</p>}

      {list.length > 0 && (
        <>
          <div className="an-sub-row">
            <h3 className="an-sub">{cz ? sk("Moje analýzy") : "My analyses"}</h3>
            {list.length >= 2 && <button className={`btn small secondary ${cmp ? "on" : ""}`} onClick={() => setCmp(cmp ? null : [list[0].symbol, list[1].symbol])}>⚖️ {cmp ? (cz ? sk("Zavřít porovnání") : "Close") : (cz ? sk("Porovnat firmy") : "Compare")}</button>}
          </div>
          <div className="an-list">
            {list.map((x) => {
              const avg = x.scores?.length ? x.scores.reduce((a, s) => a + s.score, 0) / x.scores.length : null;
              return (
                <div key={x.symbol} className="an-item-w">
                  <button className={`an-item ${x.symbol === openSym ? "active" : ""}`} onClick={() => setOpenSym(x.symbol)}>
                    <b>{x.deep ? "📑 " : ""}{base(x.symbol)}</b>
                    {avg != null && <span className="an-mini" style={{ color: scoreColor(avg) }}>{avg.toFixed(1)}</span>}
                    <small>{new Date(x.date).toLocaleDateString(cz ? sk("cs-CZ") : "en-US")}</small>
                  </button>
                  <button className="an-x" title={cz ? sk("Odstranit analýzu") : "Remove analysis"} aria-label={cz ? sk`Odstranit analýzu ${base(x.symbol)}` : `Remove ${base(x.symbol)}`}
                    onClick={() => { if (confirm(cz ? sk`Smazat analýzu ${base(x.symbol)}?` : `Delete ${base(x.symbol)}?`)) remove(x.symbol); }}>×</button>
                </div>
              );
            })}
          </div>
          {cmp && <Compare list={list} a={cmp[0]} b={cmp[1]} setA={(v) => setCmp([v, cmp[1]])} setB={(v) => setCmp([cmp[0], v])} cz={cz} />}
        </>
      )}

      {cur && !cmp && (
        <article className="an-doc">
          <div className="an-doc-head">
            <div>
              <h3>{cur.name ? `${cur.name} (${base(cur.symbol)})` : base(cur.symbol)}</h3>
              <span className="muted tiny">{cur.deep ? (cz ? sk("📑 Hloubková analýza ze dne") : "📑 Deep analysis from") : (cz ? sk("Analýza ze dne") : "Analysis from")} {new Date(cur.date).toLocaleDateString(cz ? sk("cs-CZ") : "en-US")}</span>
            </div>
            <div className="an-actions">
              <button className="btn small secondary" disabled={!!busy} onClick={() => analyse(cur.symbol, cur.name)}>🔄 {cz ? sk("Aktualizovat") : "Refresh"}</button>
              {<button className="btn small secondary" disabled={!!busy} onClick={() => deepAnalyse(cur.symbol, cur.name)}>📑 {cur.deep ? (cz ? sk("Znovu hloubkově") : "Deep again") : (cz ? sk("Hloubková") : "Deep")}{info?.deep === 0 ? " 🔒" : ""}</button>}
              <button className="btn small secondary" onClick={() => { if (confirm(cz ? sk`Smazat analýzu ${base(cur.symbol)}?` : `Delete ${base(cur.symbol)}?`)) remove(cur.symbol); }}>🗑️</button>
            </div>
          </div>
          <Scorecard scores={cur.scores} cz={cz} />
          <History item={cur} cz={cz} />
          {cur.deep && cur.us === false && <p className="muted tiny">{cz ? sk("Firma není z USA, proto nebyly k dispozici oficiální výkazy SEC – rozbor vychází z ukazatelů a webu.") : "Not a US company – no SEC filings, the analysis uses metrics and the web."}</p>}
          {parts.rest && <details className="an-why"><summary>{cz ? sk("Proč takové hodnocení") : "Why these scores"}</summary><Md text={parts.rest} /></details>}
          {cur.deep && <Facts item={cur} cz={cz} />}
          <Md text={parts.main} />
          {cur.sources?.length > 0 && (
            <details className="about-src">
              <summary>{cz ? sk("Zdroje") : "Sources"} ({cur.sources.length})</summary>
              <ul>{cur.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul>
            </details>
          )}
          <div className="an-ask">
            <h4>💬 {cz ? sk("Zeptat se na tuto firmu") : "Ask about this company"}</h4>
            {(cur.qa || []).map((x, i) => (
              <div key={i} className="an-qa">
                <div className="an-q">
                  <span>❓ {x.q}</span>
                  <button className="an-qdel" title={cz ? sk("Smazat otázku") : "Delete question"} aria-label={cz ? sk("Smazat otázku") : "Delete question"}
                    onClick={() => { if (confirm(cz ? sk("Smazat tuto otázku a odpověď?") : "Delete this question and answer?")) { const sym = cur.symbol; setList((l) => (l || []).map((y) => (y.symbol === sym ? { ...y, qa: (y.qa || []).filter((_, j) => j !== i) } : y))); } }}>🗑️</button>
                </div>
                <Md text={x.a} />
                {x.searchErr?.length > 0 && <div className="muted tiny">{cz ? sk("Hledání na webu selhalo") : "Web search failed"}: {x.searchErr.join(", ")}</div>}
              </div>
            ))}
            {access !== false && (
              <form className="an-form" onSubmit={ask}>
                <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={500} disabled={asking}
                  placeholder={cz ? sk("např. Jak je na tom proti konkurenci? Co čekat od dalších výsledků?") : "e.g. How does it compare to competitors?"} aria-label={cz ? sk("Otázka") : "Question"} />
                <button className="btn" type="submit" disabled={asking || question.trim().length < 3}>{asking ? "⏳" : (cz ? sk("Zeptat se") : "Ask")}</button>
              </form>
            )}
            {asking && <p className="muted small about-wait">⏳ {cz ? sk("AI připravuje odpověď…") : "Thinking…"}</p>}
            {askErr && <p className="an-err small">{askErr === "login" ? errText.login : askErr === "timeout" ? errText.timeout : (cz ? sk("Odpověď se teď nepodařilo připravit. Zkuste to prosím znovu.") : "Could not answer – please retry.")}</p>}
          </div>
          <p className="muted tiny">{cz ? sk("Analýzu připravila AI z veřejných zdrojů. Může obsahovat chyby a není to investiční doporučení.") : "AI analysis from public sources. May contain errors – not investment advice."}</p>
        </article>
      )}
    </section>
  );
}
