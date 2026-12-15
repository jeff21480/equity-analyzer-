// ✉️ Welcome e-mail after registration + one reminder after a week when nothing was uploaded yet.
// Only these two e-mails, each at most once per account (remembered in admin_notified).
const APP = "https://equity-analyzer-omega.vercel.app";
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const T = {
  cz: {
    wSubject: "Vítejte v Equity Analyzer 👋",
    wHi: "Dobrý den,",
    wIntro: "děkujeme, že jste se zaregistrovali. Equity Analyzer vám ukáže všechny vaše akcie na jednom místě: kolik jste vydělali, kolik dividend vám přišlo, jakou daň zaplatíte a jak si vedete proti trhu.",
    wHow: "Jak začít (zabere to asi 2 minuty):",
    wSteps: ["Otevřete aplikaci a přihlaste se.", "Vyberte svého brokera (XTB, Trading 212, Revolut, eToro, Degiro, Tastytrade). Ukážeme vám po bodech, kde si výpis stáhnout.", "Nahrajte soubor a hned uvidíte svoje čísla."],
    wMore: "Co dalšího aplikace umí: watchlist s upozorněním na cenu, ranní novinky k vašim akciím, podklady k daňovému přiznání a odhad férové ceny akcií.",
    wBtn: "Otevřít aplikaci",
    wFoot: "Vaše portfolio vidíte jen vy. Tento e-mail posíláme jen jednou po registraci. Nejde o investiční ani daňové doporučení.",
    nSubject: "Nahrajte výpis a uvidíte svoje čísla",
    nIntro: "před týdnem jste se zaregistrovali do Equity Analyzer, ale zatím v něm nemáte žádný výpis od brokera.",
    nWhy: "Stačí jeden soubor a hned uvidíte:",
    nList: ["kolik jste na akciích celkem vydělali (i po poplatcích),", "kolik dividend vám přišlo a kolik ještě přijde,", "jestli budete platit daň z prodejů,", "jak si vedete proti indexu S&P 500."],
    nBtn: "Nahrát výpis",
    nFoot: "Toto je jediná připomínka, další už neposíláme. Nejde o investiční ani daňové doporučení.",
  },
  sk: {
    wSubject: "Vitajte v Equity Analyzer 👋",
    wHi: "Dobrý deň,",
    wIntro: "ďakujeme, že ste sa zaregistrovali. Equity Analyzer vám ukáže všetky vaše akcie na jednom mieste: koľko ste zarobili, koľko dividend vám prišlo, akú daň zaplatíte a ako si vediete oproti trhu.",
    wHow: "Ako začať (zaberie to asi 2 minúty):",
    wSteps: ["Otvorte aplikáciu a prihláste sa.", "Vyberte svojho brokera (XTB, Trading 212, Revolut, eToro, Degiro, Tastytrade). Ukážeme vám po bodoch, kde si výpis stiahnuť.", "Nahrajte súbor a hneď uvidíte svoje čísla."],
    wMore: "Čo ďalšie aplikácia vie: watchlist s upozornením na cenu, ranné novinky k vašim akciám, podklady k daňovému priznaniu a odhad férovej ceny akcií.",
    wBtn: "Otvoriť aplikáciu",
    wFoot: "Vaše portfólio vidíte len vy. Tento e-mail posielame len raz po registrácii. Nejde o investičné ani daňové odporúčanie.",
    nSubject: "Nahrajte výpis a uvidíte svoje čísla",
    nIntro: "pred týždňom ste sa zaregistrovali do Equity Analyzer, ale zatiaľ v ňom nemáte žiadny výpis od brokera.",
    nWhy: "Stačí jeden súbor a hneď uvidíte:",
    nList: ["koľko ste na akciách celkovo zarobili (aj po poplatkoch),", "koľko dividend vám prišlo a koľko ešte príde,", "či budete platiť daň z predajov,", "ako si vediete oproti indexu S&P 500."],
    nBtn: "Nahrať výpis",
    nFoot: "Toto je jediná pripomienka, ďalšie už neposielame. Nejde o investičné ani daňové odporúčanie.",
  },
  en: {
    wSubject: "Welcome to Equity Analyzer 👋",
    wHi: "Hello,",
    wIntro: "thank you for signing up. Equity Analyzer shows all your stocks in one place: how much you made, the dividends you received, the tax you will pay and how you compare with the market.",
    wHow: "How to start (takes about 2 minutes):",
    wSteps: ["Open the app and sign in.", "Pick your broker (XTB, Trading 212, Revolut, eToro, Degiro, Tastytrade). We show you step by step where to download the statement.", "Upload the file and see your numbers right away."],
    wMore: "What else it does: a watchlist with price alerts, morning news about your stocks, tax return data and fair-value estimates of stocks.",
    wBtn: "Open the app",
    wFoot: "Only you can see your portfolio. We send this e-mail only once after registration. Not investment or tax advice.",
    nSubject: "Upload a statement and see your numbers",
    nIntro: "you signed up for Equity Analyzer a week ago, but there is no broker statement in it yet.",
    nWhy: "One file is enough to see:",
    nList: ["how much you made on stocks in total (after fees),", "the dividends you received and the ones still coming,", "whether you will pay tax on your sales,", "how you compare with the S&P 500."],
    nBtn: "Upload a statement",
    nFoot: "This is the only reminder, we won't send more. Not investment or tax advice.",
  },
};
const langOf = (l) => (l === "sk" || l === "en" ? l : "cz");

function wrap(inner, btn, foot) {
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1b1830;max-width:560px">${inner}
<p style="margin:22px 0"><a href="${APP}/" style="display:inline-block;background:#6b4dff;color:#fff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:bold">${esc(btn)}</a></p>
<p style="margin:0;color:#777;font-size:12px;line-height:1.4">${esc(foot)}</p></div>`;
}

export function welcomeMail(lang) {
  const t = T[langOf(lang)];
  const html = wrap(`<h2 style="margin:0 0 12px;font-size:20px">${esc(t.wSubject)}</h2>
<p style="margin:0 0 6px">${esc(t.wHi)}</p><p style="margin:0 0 14px">${esc(t.wIntro)}</p>
<p style="margin:0 0 6px"><b>${esc(t.wHow)}</b></p><ol style="margin:0 0 14px;padding-left:22px">${t.wSteps.map((s) => `<li style="margin:0 0 4px">${esc(s)}</li>`).join("")}</ol>
<p style="margin:0">${esc(t.wMore)}</p>`, t.wBtn, t.wFoot);
  return { subject: t.wSubject, html };
}

export function nudgeMail(lang) {
  const t = T[langOf(lang)];
  const html = wrap(`<h2 style="margin:0 0 12px;font-size:20px">${esc(t.nSubject)}</h2>
<p style="margin:0 0 6px">${esc(t.wHi)}</p><p style="margin:0 0 14px">${esc(t.nIntro)}</p>
<p style="margin:0 0 6px"><b>${esc(t.nWhy)}</b></p><ul style="margin:0;padding-left:22px">${t.nList.map((s) => `<li style="margin:0 0 4px">${esc(s)}</li>`).join("")}</ul>`, t.nBtn, t.nFoot);
  return { subject: t.nSubject, html };
}

// welcome only for accounts made after this feature started; reminder 7–10 days after registration
export const WELCOME_FROM = "2026-12-15T00:00:00Z";
/** which e-mail (if any) an account should get now: "welcome" | "nudge" | null */
export function mailDue(u, { now = Date.now(), hasPortfolio = false, sent = new Set() } = {}) {
  if (!u?.email || !u.email_confirmed_at || !u.created_at || u.created_at < WELCOME_FROM) return null;
  const age = (now - new Date(u.created_at).getTime()) / 864e5;
  if (age < 0) return null;
  if (!sent.has(`mail:welcome:${u.id}`)) return age <= 3 ? "welcome" : null;
  if (!hasPortfolio && age >= 7 && age <= 10 && !sent.has(`mail:nudge:${u.id}`)) return "nudge";
  return null;
}
