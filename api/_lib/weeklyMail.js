// "📊 Váš týden" – the weekly e-mail: change of the portfolio, a small chart of the week (plain HTML
// table cells, works in every mail client), comparison with S&P 500, best / worst stocks of the week
// and the earnings coming next week. Pure function: data in → HTML out (tested with a sample).
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const T = {
  cz: { week: "Váš týden", value: "Hodnota portfolia", vs: "S&P 500 za týden", better: "o {} p. b. lépe než trh", worse: "o {} p. b. hůře než trh", best: "🚀 Nejvíc rostly", worst: "📉 Nejvíc klesaly", earn: "📅 Příští týden výsledky", chart: "Hodnota portfolia během týdne", open: "Otevřít moje portfolio", foot: "Tento přehled jste si zapnuli v aplikaci Equity Analyzer. Vypnete ho v menu účtu (vaše jméno vpravo nahoře) → „Týdenní přehled e-mailem“. Nejde o investiční doporučení.", days: ["ne", "po", "út", "st", "čt", "pá", "so"] },
  sk: { week: "Váš týždeň", value: "Hodnota portfólia", vs: "S&P 500 za týždeň", better: "o {} p. b. lepšie ako trh", worse: "o {} p. b. horšie ako trh", best: "🚀 Najviac rástli", worst: "📉 Najviac klesali", earn: "📅 Budúci týždeň výsledky", chart: "Hodnota portfólia počas týždňa", open: "Otvoriť moje portfólio", foot: "Tento prehľad ste si zapli v aplikácii Equity Analyzer. Vypnete ho v menu účtu (vaše meno vpravo hore) → „Týždenný prehľad e-mailom“. Nejde o investičné odporúčanie.", days: ["ne", "po", "ut", "st", "št", "pi", "so"] },
  en: { week: "Your week", value: "Portfolio value", vs: "S&P 500 this week", better: "{} pp better than the market", worse: "{} pp worse than the market", best: "🚀 Top gainers", worst: "📉 Biggest losers", earn: "📅 Earnings next week", chart: "Portfolio value during the week", open: "Open my portfolio", foot: "You turned this summary on in Equity Analyzer. Turn it off in the account menu (your name, top right) → “Weekly e-mail summary”. Not investment advice.", days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] },
};
const num = (v, lang, d = 1) => { const s = Math.abs(v).toFixed(d); return lang === "en" ? s : s.replace(".", ","); };
const kc = (v, lang) => `${Math.round(v).toLocaleString(lang === "en" ? "en-US" : "cs-CZ").replace(/\u00a0/g, " ")} Kč`;
const sgn = (v) => (v >= 0 ? "+" : "−");
const GREEN = "#13a04f", RED = "#d92d4b";

/** % change over the last 5 trading days from a list of daily closes (oldest → newest) */
export function weekPct(closes) {
  const c = (closes || []).filter((x) => Number.isFinite(x) && x > 0);
  if (c.length < 2) return NaN;
  const a = c[Math.max(0, c.length - 6)], b = c[c.length - 1];
  return (b / a - 1) * 100;
}

export function weeklyMailHtml({ w, held = new Map(), hist = {}, spx, lang = "cz" }) {
  const L = T[lang] || T.cz;
  const up = w.ch >= 0, col = up ? GREEN : RED;
  // movers: each held stock's week (by its data symbol)
  const movers = [...held.entries()].map(([tk, sym]) => ({ tk, p: weekPct(hist[sym]) })).filter((x) => Number.isFinite(x.p)).sort((a, b) => b.p - a.p);
  const best = movers.filter((x) => x.p > 0).slice(0, 3), worst = movers.filter((x) => x.p < 0).slice(-3).reverse();
  const spxP = weekPct(spx);
  const diff = Number.isFinite(spxP) && Number.isFinite(w.pct) ? w.pct - spxP : NaN;
  // chart: one bar per day, height from the lowest to the highest value of the week
  const pts = (w.week || []).slice(-8);
  const lo = Math.min(...pts.map((x) => x.v)), hi = Math.max(...pts.map((x) => x.v));
  const bar = (v) => Math.round(14 + (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 66);
  const chart = pts.length >= 2 ? `
<p style="margin:18px 0 6px;font-size:13px;color:#666">${esc(L.chart)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:520px"><tr style="vertical-align:bottom">
${pts.map((x, i) => `<td style="padding:0 3px;text-align:center"><div style="height:${bar(x.v)}px;background:${i === pts.length - 1 ? col : "#b9b2ee"};border-radius:5px 5px 0 0"></div></td>`).join("")}
</tr><tr>${pts.map((x) => `<td style="padding:4px 3px 0;text-align:center;font-size:11px;color:#888">${esc(L.days[new Date(x.d + "T12:00:00Z").getUTCDay()])}</td>`).join("")}</tr></table>` : "";
  const list = (title, xs) => (xs.length ? `
<td style="vertical-align:top;padding:0 10px 0 0;width:50%"><p style="margin:0 0 6px;font-weight:bold;font-size:14px">${esc(title)}</p>
${xs.map((x) => `<div style="font-size:14px;line-height:1.7"><b>${esc(x.tk)}</b> <span style="color:${x.p >= 0 ? GREEN : RED};font-weight:bold">${sgn(x.p)}${num(x.p, lang)} %</span></div>`).join("")}</td>` : "");
  const moversBlock = best.length || worst.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:20px 0 0"><tr>${list(L.best, best)}${list(L.worst, worst)}</tr></table>` : "";
  const fmtD = (d) => { const x = new Date(d + "T12:00:00Z"); return `${L.days[x.getUTCDay()]} ${x.getUTCDate()}. ${x.getUTCMonth() + 1}.`; };
  const earn = (w.earnList || []).length ? `
<p style="margin:20px 0 6px;font-weight:bold;font-size:14px">${esc(L.earn)}</p>
${w.earnList.map((x) => `<div style="font-size:14px;line-height:1.7"><b>${esc(x.tk)}</b> – ${esc(fmtD(x.d))}</div>`).join("")}` : "";
  const vs = Number.isFinite(spxP) ? `
<p style="margin:10px 0 0;font-size:14px;color:#444">${esc(L.vs)}: <b style="color:${spxP >= 0 ? GREEN : RED}">${sgn(spxP)}${num(spxP, lang)} %</b>${Number.isFinite(diff) && Math.abs(diff) >= 0.1 ? ` · <span style="color:${diff >= 0 ? GREEN : RED}">${esc((diff >= 0 ? L.better : L.worse).replace("{}", num(diff, lang)))}</span>` : ""}</p>` : "";
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1b1830;max-width:560px;margin:0 auto">
<div style="background:#f3f1ff;border-radius:16px;padding:20px 22px">
<p style="margin:0;font-size:14px;color:#6b4dff;font-weight:bold">📊 ${esc(L.week)}</p>
<p style="margin:6px 0 0;font-size:30px;font-weight:bold;color:${col}">${sgn(w.ch)}${esc(kc(Math.abs(w.ch), lang))} <span style="font-size:20px">(${sgn(w.pct)}${num(w.pct, lang)} %)</span></p>
<p style="margin:6px 0 0;font-size:14px;color:#444">${esc(L.value)}: <b>${esc(kc(w.value, lang))}</b></p>${vs}
</div>${chart}${moversBlock}${earn}
<p style="margin:26px 0 22px"><a href="https://equity-analyzer-omega.vercel.app/" style="display:inline-block;background:#6b4dff;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:bold">${esc(L.open)}</a></p>
<p style="margin:0;color:#777;font-size:12px;line-height:1.4">${esc(L.foot)}</p>
</div>`;
}
