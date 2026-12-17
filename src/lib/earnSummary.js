// Short Czech summary of a company's latest quarterly results (Finnhub earnings calendar:
// actual vs. analysts' estimate for EPS and revenue). Used on the home screen and in phone notifications.
const pct = (a, e) => (Number.isFinite(a) && Number.isFinite(e) && e !== 0 ? ((a - e) / Math.abs(e)) * 100 : NaN);
const cz = (n, d = 1) => n.toFixed(d).replace(".", ",");
const money = (v) => {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e9) return `${s}${cz(a / 1e9, 2)} mld. $`;
  if (a >= 1e6) return `${s}${cz(a / 1e6, 0)} mil. $`;
  return `${s}${cz(a, 2)} $`;
};

/** le = { date, quarter, year, epsActual, epsEstimate, revenueActual, revenueEstimate } */
export function earnSummary(le) {
  if (!le) return null;
  const eps = pct(le.epsActual, le.epsEstimate), rev = pct(le.revenueActual, le.revenueEstimate);
  const q = le.quarter ? `Q${le.quarter}${le.year ? ` ${le.year}` : ""}` : "";
  // 👍 both beat (or one beat, the other in line), 👎 both missed, ⚖️ mixed
  const up = [eps, rev].filter((x) => Number.isFinite(x) && x >= 0.5).length, down = [eps, rev].filter((x) => Number.isFinite(x) && x <= -0.5).length;
  const verdict = !Number.isFinite(eps) && !Number.isFinite(rev) ? null : up && !down ? "beat" : down && !up ? "miss" : up && down ? "mixed" : "inline";
  const parts = [];
  if (Number.isFinite(le.epsActual)) parts.push(`zisk na akcii ${cz(le.epsActual, 2)} $${Number.isFinite(le.epsEstimate) ? ` (čekalo se ${cz(le.epsEstimate, 2)} $, ${eps >= 0 ? "+" : "−"}${cz(Math.abs(eps))} %)` : ""}`);
  if (Number.isFinite(le.revenueActual)) parts.push(`tržby ${money(le.revenueActual)}${Number.isFinite(le.revenueEstimate) ? ` (čekalo se ${money(le.revenueEstimate)}, ${rev >= 0 ? "+" : "−"}${cz(Math.abs(rev))} %)` : ""}`);
  const head = { beat: "👍 Lepší, než čekali analytici", miss: "👎 Horší, než čekali analytici", mixed: "⚖️ Smíšené výsledky", inline: "➖ Přesně podle očekávání" }[verdict] || "📊 Výsledky zveřejněny";
  const text = parts.length ? `${parts.join(", ").replace(/^./, (c) => c.toUpperCase())}.` : "Čísla zatím nejsou k dispozici – podrobnosti v rozboru.";
  // numbers stay together with their unit ("+2,5 %", "1,64 $", "94,93 mld. $")
  return { q, verdict, head, text: text.replace(/ (%|\$|mld\.|mil\.)/g, "\u00a0$1"), eps, rev };
}
