// "O firmě a výhled" – a Czech write-up of what a company does, its latest deals/contracts,
// what it is building, the last results and the outlook for the next quarter.
// Claude researches it with web search. Needs the Vercel env var ANTHROPIC_API_KEY.
// Only for signed-in users (each report costs money); responses are cached by the CDN.
import Anthropic from "@anthropic-ai/sdk";
import { langNote } from "./analysis.js";

const SYSTEM = `Jsi analytik akcií, který píše pro začínající české investory.
Píšeš česky, srozumitelně a věcně, bez žargonu (odborný pojem vždy krátce vysvětli).
Vycházej z nejnovějších informací, které najdeš na webu (tiskové zprávy firmy, výsledky, prezentace pro investory, seriózní finanční zpravodajství).
U každé důležité informace uveď přibližné datum (měsíc a rok). Když něco nevíš jistě, napiš to. Nic si nevymýšlej.
Nedávej doporučení koupit ani prodat.

Odpověz přesně v tomto formátu (Markdown, jen tyto nadpisy, v tomto pořadí):
## Čím se firma zabývá
3–6 vět: co dělá, jak vydělává peníze, hlavní produkty a zákazníci, v jakých zemích působí.
## Aktuální zakázky, smlouvy a dohody
Odrážky (- ) s nejdůležitějšími novými zakázkami, smlouvami, partnerstvími, akvizicemi z posledních měsíců – s datem a pokud je známá, s hodnotou.
## Co firma chystá
Odrážky: co staví, rozšiřuje, uvádí na trh nebo plánuje v nejbližší době.
## Poslední výsledky
2–4 věty: poslední zveřejněné kvartální výsledky (tržby, zisk, srovnání s očekáváním) a jak na ně reagoval trh.
## Výhled na další kvartál
2–5 vět: co firma sama očekává (guidance), co čekají analytici a kdy budou další výsledky.
## Na co si dát pozor
2–4 odrážky s hlavními riziky.`;

let client = null;

export async function companyAbout(symbol, name, lang) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { error: "not_configured" };
  client ||= new Anthropic({ apiKey: key, maxRetries: 1, timeout: 55_000 });
  const today = new Date().toISOString().slice(0, 10);
  const who = name && name !== symbol ? `${name} (ticker ${symbol})` : `ticker ${symbol}`;

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM + langNote(lang),
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }],
    messages: [{ role: "user", content: `Dnes je ${today}. Připrav rozbor firmy ${who}.` }],
  });

  if (response.stop_reason === "refusal") return { error: "refused" };
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  // the write-up starts at the first heading (drops any "I'll search…" preamble)
  const i = text.indexOf("## ");
  const body = i >= 0 ? text.slice(i) : text;
  if (body.length < 200) return { error: "empty" };

  const sources = [];
  for (const b of response.content) {
    if (b.type !== "web_search_tool_result" || !Array.isArray(b.content)) continue; // an error result is an object
    for (const r of b.content) if (r?.url && !sources.some((s) => s.url === r.url)) sources.push({ url: r.url, title: r.title || r.url });
  }
  return { symbol, date: today, text: body, sources: sources.slice(0, 8) };
}
