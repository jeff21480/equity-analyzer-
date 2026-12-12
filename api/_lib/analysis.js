// "Analýza firmy" – an in-depth Czech analysis of one company: business & moat, growth,
// financial health, valuation, competition, bull/bear scenarios, risks, what to watch, and a
// 1–10 scorecard. Claude + web search, fed with the key metrics we already have (Finnhub),
// so it needs fewer searches. Needs the Vercel env var ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import { finnhubKey, isUsSymbol, fhStats } from "./finnhub.js";

const SYSTEM = `Jsi zkušený analytik akcií. Píšeš pro české drobné investory, kteří chtějí firmu pochopit do hloubky.
Píšeš česky, věcně a srozumitelně; odborný pojem vždy krátce vysvětli v závorce.
Vycházej z nejnovějších veřejných informací (výsledky, prezentace pro investory, výroční zprávy, seriózní zpravodajství) a z čísel, která dostaneš.
U důležitých informací uveď přibližné datum (měsíc a rok). Když si něčím nejsi jistý, napiš to. Nic si nevymýšlej, žádná čísla nevymýšlej.
Nedávej doporučení koupit ani prodat a neuváděj cílovou cenu.
Buď stručný: každá sekce jen to podstatné, celkem nejvýše asi 900 slov.

Odpověz přesně v tomto formátu (Markdown, jen tyto nadpisy, v tomto pořadí):
## Shrnutí
3–4 věty: co je to za firmu, v jaké je kondici a co je teď hlavní příběh akcie.
## Byznys a konkurenční výhoda
Jak firma vydělává (hlavní segmenty a jejich podíl na tržbách), kdo jsou zákazníci a v čem je její výhoda před konkurencí (značka, technologie, síťový efekt, náklady na změnu dodavatele…). Jak silná a trvalá ta výhoda je.
## Růst
Jak rostly tržby a zisk v posledních letech a čtvrtletích, co růst pohání a jaký výhled dává firma a analytici.
## Finanční zdraví
Marže, volné peněžní toky (FCF), dluh vs. hotovost, likvidita. Je firma finančně silná?
## Ocenění
Je akcie levná nebo drahá? Použij dodané ukazatele (P/E, forward P/E, P/S, EV/EBITDA, PEG…) a porovnej je s historií firmy a s konkurenty. Vysvětli, co trh v ceně očekává.
## Konkurence
Odrážky (- ) se 2–4 hlavními konkurenty a krátkým srovnáním.
## Vedení a akcionáři
Kdo firmu řídí, zpětné odkupy akcií, dividendy, nákupy/prodeje insiderů, případné kontroverze.
## Optimistický scénář
2–4 odrážky: co by se muselo stát, aby se akcii dařilo.
## Pesimistický scénář
2–4 odrážky: co by mohlo akcii poškodit.
## Co sledovat
Odrážky: nejbližší události (datum dalších výsledků, uvedení produktů, regulace…) a ukazatele, které je dobré hlídat.
## Hodnocení
Přesně těchto 5 řádků, každý ve tvaru "- Název: X/10 – krátké zdůvodnění" (X je celé číslo 1–10, vyšší = lepší pro investora):
- Kvalita byznysu: X/10 – …
- Růst: X/10 – …
- Finanční zdraví: X/10 – …
- Ocenění: X/10 – … (10 = velmi levné, 1 = velmi drahé)
- Rizika: X/10 – … (10 = nízká rizika, 1 = vysoká rizika)`;

// Slovak users: the text in Slovak, but the section headings and score names stay exactly as given
// (the app parses them and translates them itself).
export const langNote = (lang) => (lang === "sk"
  ? "\n\nJAZYK: Celý text odpovědi piš SLOVENSKY (spisovná slovenčina), ne česky. Výjimka: nadpisy sekcí (řádky začínající ##) a názvy v sekci Hodnocení (např. „Kvalita byznysu“) napiš přesně česky tak, jak jsou v zadání – aplikace si je přeloží sama."
  : "");

const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

function metricsText(st) {
  if (!st) return "";
  const rows = [
    ["Tržní kapitalizace (mld. USD)", st.marketCap ? r1(st.marketCap / 1e9) : null],
    ["P/E (TTM)", r1(st.pe)], ["Forward P/E", r1(st.fpe)], ["PEG", r1(st.peg)],
    ["P/S", r1(st.ps)], ["P/B", r1(st.pb)], ["EV/EBITDA", r1(st.evEbitda)], ["P/FCF", r1(st.pfcf)],
    ["Hrubá marže %", r1(st.grossMargin)], ["Čistá marže %", r1(st.netMargin)], ["FCF marže %", r1(st.fcfMargin)],
    ["ROE %", r1(st.roe)], ["Růst tržeb meziročně %", r1(st.revGrowth)], ["Růst EPS meziročně %", r1(st.epsGrowth)],
    ["Dluh / vlastní kapitál %", r1(st.debtToEquity)], ["Current ratio", r1(st.currentRatio)],
    ["Dividendový výnos %", r1(st.dividendYield)],
  ].filter(([, v]) => v != null);
  return rows.length ? `\n\nAktuální ukazatele (Finnhub):\n${rows.map(([k, v]) => `- ${k}: ${v}`).join("\n")}` : "";
}

// "- Kvalita byznysu: 8/10 – …" → [{label, score, note}]
export function parseScores(text) {
  const sec = text.split(/^##\s*Hodnocení\s*$/m)[1] || "";
  const out = [];
  for (const line of sec.split("\n")) {
    const m = line.match(/^[-*•]\s*\**([^:*]+?)\**\s*:\s*\**(\d{1,2})\s*\/\s*10\**\s*[–—-]?\s*(.*)$/);
    if (m) out.push({ label: m[1].trim(), score: Math.max(1, Math.min(10, Number(m[2]))), note: m[3].trim() });
  }
  return out;
}

let client = null;

export async function companyAnalysis(symbol, name, lang) {
  const key = String(process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!key) return { error: "not_configured" };
  client ||= new Anthropic({ apiKey: key, maxRetries: 0, timeout: 56_000 });
  const today = new Date().toISOString().slice(0, 10);

  let st = null;
  if (finnhubKey() && isUsSymbol(symbol)) st = await fhStats(symbol).catch(() => null);
  const nm = name || st?.name || "";
  const who = nm && nm !== symbol ? `${nm} (ticker ${symbol})` : `ticker ${symbol}`;

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM + langNote(lang),
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2 }],
    messages: [{ role: "user", content: `Dnes je ${today}. Připrav podrobnou analýzu firmy ${who}.${metricsText(st)}` }],
  });

  if (response.stop_reason === "refusal") return { error: "refused" };
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  const i = text.indexOf("## ");
  const body = i >= 0 ? text.slice(i) : text;
  if (body.length < 300) return { error: "empty" };

  const sources = [];
  for (const b of response.content) {
    if (b.type !== "web_search_tool_result" || !Array.isArray(b.content)) continue;
    for (const r of b.content) if (r?.url && !sources.some((s) => s.url === r.url)) sources.push({ url: r.url, title: r.title || r.url });
  }
  return { symbol, name: nm || null, date: today, text: body, scores: parseScores(body), sources: sources.slice(0, 10), searchErr: searchErrors(response.content) };
}

// web search problems in a response (e.g. "max_uses_exceeded", "too_many_requests", "unavailable") – for diagnostics
function searchErrors(content) {
  const out = [];
  for (const b of content) if (b.type === "web_search_tool_result" && b.content && !Array.isArray(b.content)) out.push(b.content.error_code || "error");
  return out;
}

// Follow-up question about an analysis ("Zeptat se na tuto firmu"). The saved analysis and the
// earlier questions are the context; one quick web search when the question needs fresh facts.
const ASK_SYSTEM = `Jsi analytik akcií, který odpovídá českému drobnému investorovi na doplňující otázky k firmě.
Dostaneš dřívější analýzu firmy a předchozí otázky. Odpovídej česky, srozumitelně, věcně a stručně (nejvýše asi 200 slov), odborné pojmy vysvětli v závorce.
Když otázka potřebuje novější nebo jiné informace než ty v analýze, vyhledej je na webu a uveď přibližné datum.
Nic si nevymýšlej; když něco nevíš, řekni to. Nedávej doporučení koupit ani prodat a neuváděj cílovou cenu.
Když se otázka netýká investování, firmy nebo trhů, zdvořile odpověz, že tady pomáháš jen s otázkami k firmě.
Odpovídej obyčejným textem, případně s odrážkami (- ), bez nadpisů.`;

export async function askAboutCompany(symbol, name, context, question, prev = [], lang) {
  const key = String(process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!key) return { error: "not_configured" };
  client ||= new Anthropic({ apiKey: key, maxRetries: 0, timeout: 56_000 });
  const today = new Date().toISOString().slice(0, 10);
  const who = name && name !== symbol ? `${name} (ticker ${symbol})` : `ticker ${symbol}`;
  const earlier = prev.slice(-4).map((x) => `Otázka: ${x.q}\nOdpověď: ${x.a}`).join("\n\n");
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: ASK_SYSTEM + langNote(lang),
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }],
    messages: [{
      role: "user",
      content: `Dnes je ${today}. Firma: ${who}.\n\n<analyza>\n${context}\n</analyza>${earlier ? `\n\n<predchozi_otazky>\n${earlier}\n</predchozi_otazky>` : ""}\n\nNová otázka: ${question}`,
    }],
  });
  if (response.stop_reason === "refusal") return { error: "refused" };
  // the answer = text after the last search (drops any "let me check…" preamble)
  const blocks = response.content;
  let start = 0;
  blocks.forEach((b, i) => { if (b.type === "web_search_tool_result") start = i + 1; });
  const text = blocks.slice(start).filter((b) => b.type === "text").map((b) => b.text).join("").trim()
    || blocks.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  if (!text) return { error: "empty" };
  const searched = blocks.filter((b) => b.type === "web_search_tool_result").length;
  return { q: question, a: text, at: today, searched, searchErr: searchErrors(blocks) };
}
