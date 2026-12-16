// "👑 Premium": what is free and what Premium adds, with prices, and paying for it (QR payment to the
// administrator's Fio account with the message "EAP <code>", checked by /api/stats?premium=claim).
// Until the end of the beta (plan.from, 1. 1. 2027) everything is free and nothing is locked.
import { useEffect, useState } from "react";
import { sk } from "../lib/tr.js";
import { getSupabase } from "../lib/supabase.js";
import { spayd } from "../lib/spayd.js";
import { isPlayApp } from "../lib/playApp.js";

export const PREMIUM_PRICE = { month: 129, year: 990 };

const FREE_CZ = [
  "Portfolio od všech brokerů v korunách",
  "Zisk, uzavřené obchody, srovnání s S&P 500",
  "Dividendy a kalendář výplat",
  "Časový test 3 roky a limit 100 000 Kč",
  "Watchlist a upozornění na cenu",
  "5 uložených odhadů férové ceny",
  "1 AI analýza akcie na vyzkoušení",
  "Komunita investorů",
];
const PRO_CZ = [
  "Podklady k daňovému přiznání (PDF a Excel, přílohy č. 2 a 4)",
  "📰 Ranní novinky o vašich akciích",
  "AI analýzy akcií – 10 měsíčně",
  "Neomezené odhady férové ceny",
  "Přednostní podpora",
];
const FREE_EN = ["Portfolio from all brokers in one place", "Profit, closed trades, S&P 500 comparison", "Dividends and payout calendar", "3-year tax test and the CZK 100,000 limit", "Watchlist and price alerts", "5 saved fair-value estimates", "1 AI stock analysis to try", "Investor community"];
const PRO_EN = ["Tax return documents (PDF and Excel)", "📰 Morning news about your stocks", "AI stock analyses – 10 a month", "Unlimited fair-value estimates", "Priority support"];

export default function PremiumModal({ lang, onClose, plan = null, user = null, onPlan }) {
  const cz = lang !== "en";
  const price = { month: plan?.month || PREMIUM_PRICE.month, year: plan?.year || PREMIUM_PRICE.year };
  const deep = { base: plan?.deep || 99, pro: plan?.deepPro || 69 };
  const free = cz ? FREE_CZ.map((x) => sk(x)) : FREE_EN;
  const pro = cz ? PRO_CZ.map((x) => sk(x)) : PRO_EN;
  const fmt = (n) => n.toLocaleString(cz ? sk("cs-CZ") : "en-GB");
  const save = Math.round((1 - price.year / (price.month * 12)) * 100);
  const play = isPlayApp(); // Google Play app: no payments offered here
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card premium-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 19 }}>👑 Premium</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        {plan?.paid
          ? <div className="pm-beta pm-paid">👑 {cz ? sk`Máte Premium do ${fmtDay(plan.until, cz)}. Děkujeme!` : `You have Premium until ${fmtDay(plan.until, cz)}. Thank you!`}</div>
          : plan?.beta === false
            ? null
            : <div className="pm-beta">🎉 {cz ? sk`Během zkušebního provozu (beta) máte všechny funkce Premium zdarma – do ${fmtDay(lastBetaDay(plan?.from), cz)}.` : `During the beta all Premium features are free – until ${fmtDay(lastBetaDay(plan?.from), cz)}.`}</div>}
        <div className="pm-plans">
          <div className="pm-plan">
            <h3>{cz ? sk("Zdarma") : "Free"}</h3>
            <div className="pm-price">0 {cz ? "Kč" : "CZK"}</div>
            <ul>{free.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div className="pm-plan pro">
            <h3>👑 Premium</h3>
            {!play && <div className="pm-price">{fmt(price.month)} {cz ? "Kč" : "CZK"} <small>/ {cz ? sk("měsíc") : "month"}</small></div>}
            {!play && <div className="muted small">{cz ? sk`nebo ${fmt(price.year)} Kč ročně (ušetříte ${save} %)` : `or ${fmt(price.year)} CZK a year (save ${save} %)`}</div>}
            <ul>
              <li><b>{cz ? sk("Vše ze Zdarma, navíc:") : "Everything in Free, plus:"}</b></li>
              {pro.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </div>
        {play
          ? <p className="muted small" style={{ margin: "10px 0 0" }}>{cz ? sk("V aplikaci z Obchodu Google Play nelze Premium zakoupit. Pokud ho už máte, je tu odemčené automaticky.") : "Premium cannot be purchased in the Google Play app. If you already have it, it is unlocked here automatically."}</p>
          : <>
        <p className="muted small" style={{ margin: "10px 0 0" }}>🔬 {cz ? sk`Hloubková analýza (podrobný rozbor firmy ve více krocích) není součástí Premium – platí se zvlášť: ${deep.base} Kč, pro členy Premium ${deep.pro} Kč.` : `The in-depth analysis is not part of Premium – it is paid separately: CZK ${deep.base}, CZK ${deep.pro} for Premium members.`}</p>
        {user && plan?.account ? <PremiumPay plan={plan} price={price} cz={cz} fmt={fmt} onPlan={onPlan} />
          : <p className="muted tiny" style={{ margin: "6px 0 0" }}>{user
            ? (cz ? sk("Placení spustíme po skončení bety – včas vám dáme vědět. Premium podpoří další vývoj aplikace.") : "Payments start after the beta – we will let you know in time.")
            : (cz ? sk("Pro zakoupení Premium se nejdřív přihlaste.") : "Sign in to get Premium.")}</p>}
          </>}
        {!play && <a className="link-btn" href="/uvod" target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 8, padding: 0 }}>{cz ? sk("Co všechno aplikace umí →") : "What the app can do →"}</a>}
      </div>
    </div>
  );
}

const fmtDay = (d, cz) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { day: "numeric", month: "numeric", year: "numeric" }) : "");
const lastBetaDay = (from) => { const d = new Date((from || "2027-01-01") + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

// QR payment + "Mám zaplaceno – ověřit platbu"
function PremiumPay({ plan, price, cz, fmt, onPlan }) {
  const [kind, setKind] = useState("year");
  const [qr, setQr] = useState(null);
  const [check, setCheck] = useState(null); // null | "busy" | "none" | "wait" | "failed" | {added, until}
  const amount = price[kind];
  const msg = `Premium EAP ${plan.code}`;
  const code = spayd({ account: plan.account, amount, message: msg });
  useEffect(() => {
    let live = true;
    setQr(null);
    import("qrcode").then((m) => m.toDataURL(code, { margin: 1, width: 220 })).then((u) => { if (live) setQr(u); }).catch(() => {});
    return () => { live = false; };
  }, [code]);
  async function verify() {
    setCheck("busy");
    try {
      const sb = await getSupabase();
      const token = sb ? (await sb.auth.getSession())?.data?.session?.access_token : null;
      const r = await fetch("/api/stats?premium=claim&symbol=-", { headers: { Authorization: `Bearer ${token}` } });
      const d = await r.json().catch(() => null);
      if (d?.added > 0) { setCheck(d); onPlan?.({ ...plan, paid: true, active: true, until: d.until }); return; }
      setCheck(d?.error === "bank_busy" ? "wait" : d && !d.error ? "none" : "failed");
    } catch { setCheck("failed"); }
  }
  const label = { month: cz ? sk("1 měsíc") : "1 month", year: cz ? sk("1 rok") : "1 year" };
  return (
    <div className="pm-pay">
      <h3 style={{ margin: "14px 0 6px", fontSize: 16 }}>{plan.paid ? (cz ? sk("Prodloužit Premium") : "Extend Premium") : (cz ? sk("Pořídit Premium") : "Get Premium")}</h3>
      <div className="tr-years pm-kind">
        {["year", "month"].map((k) => <button key={k} className={k === kind ? "on" : ""} onClick={() => setKind(k)}>{label[k]} · {fmt(price[k])} {cz ? "Kč" : "CZK"}</button>)}
      </div>
      <div className="an-pay-box">
        {qr ? <img src={qr} alt={cz ? sk("QR platba") : "QR payment"} width="160" height="160" /> : <div className="an-pay-qr muted tiny">QR…</div>}
        <div className="small">
          <div>{cz ? sk("Částka") : "Amount"}: <b>{fmt(amount)} {cz ? "Kč" : "CZK"}</b></div>
          <div>{cz ? sk("Číslo účtu") : "Account"}: <b>{plan.account}</b></div>
          <div>{cz ? sk("Zpráva pro příjemce") : "Message"}: <b>{msg}</b></div>
          <p className="muted tiny">{cz ? sk("QR kód naskenujte v aplikaci své banky (nebo údaje opište). Zprávu prosím nechte beze změny – podle ní se pozná, komu Premium zapnout. Premium se neprodlužuje samo, nic vám nebude strháváno.") : "Scan the QR code in your banking app. Keep the message unchanged – it identifies you. Premium does not renew automatically."}</p>
          {plan.auto && <p className="small pay-instant">⚡ {cz ? sk("Chcete to mít hned? V bance zvolte okamžitou platbu – peníze dorazí za pár vteřin a pak stačí kliknout na „Mám zaplaceno“. Běžný převod z jiné banky trvá obvykle několik hodin, o víkendu až do pondělí.") : "Want it right away? Choose an instant payment in your bank – it arrives in seconds, then click “I paid”. A standard transfer from another bank usually takes a few hours (over the weekend until Monday)."}</p>}
        </div>
      </div>
      {plan.auto && <button className="btn" disabled={check === "busy"} onClick={verify}>{check === "busy" ? "⏳ " : "✅ "}{cz ? sk("Mám zaplaceno – ověřit platbu") : "I paid – check my payment"}</button>}
      {check?.added > 0 && <p className="small" style={{ color: "var(--up, #16a34a)" }}>🎉 {cz ? sk`Platba přijata – Premium máte do ${fmtDay(check.until, cz)}.` : `Payment received – Premium until ${fmtDay(check.until, cz)}.`}</p>}
      {check?.refBonus && <p className="small" style={{ color: "var(--up, #16a34a)" }}>🎁 {cz ? sk("Přišli jste na pozvánku, proto máte měsíc Premium navíc zdarma. Měsíc dostal i ten, kdo vás pozval.") : "You came through an invitation, so you get one extra month free – and so does the person who invited you."}</p>}
      {check === "none" && <p className="small an-err">{cz ? sk("Platbu zatím nevidíme. Okamžitá platba dorazí za pár minut, běžný převod mezi bankami někdy až další pracovní den. Zkuste to prosím později a zkontrolujte, že ve zprávě je váš kód.") : "Payment not found yet. Please try later and check the message contains your code."}</p>}
      {check === "wait" && <p className="small an-err">{cz ? sk("Banka dovoluje ověření jen jednou za 30 sekund. Zkuste to prosím za chvilku.") : "The bank allows one check per 30 seconds. Please retry shortly."}</p>}
      {check === "failed" && <p className="small an-err">{cz ? sk("Ověření se teď nepovedlo. Zkuste to později nebo napište správci.") : "The check failed. Try later or contact the administrator."}</p>}
      <p className="muted tiny" style={{ margin: "6px 0 0" }}>🎁 {cz ? sk("Pozvěte kamaráda: když si zaplatí Premium, dostanete vy i on měsíc zdarma. Odkaz najdete v menu účtu → Pozvat kamaráda.") : "Invite a friend: when they pay for Premium, you both get a month free. Your link is in the account menu → Invite a friend."}</p>
      {plan.beta && <p className="muted tiny" style={{ margin: "6px 0 0" }}>{cz ? sk`Teď v betě máte vše zdarma. Pokud zaplatíte už nyní, předplatné se začne počítat až od ${fmtDay(plan.from, cz)}.` : `Everything is free during the beta. If you pay now, your Premium starts on ${fmtDay(plan.from, cz)}.`}</p>}
    </div>
  );
}
