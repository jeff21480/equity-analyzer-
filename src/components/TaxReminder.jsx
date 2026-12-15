// "🧾 Daňové přiznání za rok …" on Home – from 15 January until the electronic deadline, only for people
// who sold shares or received dividends last year. Says whether the uploaded statements suggest the sales
// are taxable (over the 100 000 Kč limit, without the 3-year time test) and leads to the tax summary.
// Informational only – not tax advice.
import { useMemo, useState } from "react";
import { taxReport } from "../lib/tax.js";
import { taxSeason, czDate } from "../lib/taxDeadline.js";
import { fmtMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const CLOSED = "ea_tax_rem_closed_v1";
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function TaxReminder({ portfolio, lang, onOpenTax, today = localDay() }) {
  const en = lang === "en";
  const s = taxSeason(today);
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(CLOSED); } catch { return null; } });
  const rep = useMemo(() => { if (!s) return null; try { return taxReport(portfolio, s.year); } catch { return null; } }, [portfolio, s?.year]);
  if (!s || !rep) return null;
  const tag = `${s.year}:${s.stage}`;
  const sales = rep.sales.length, divs = rep.dividends?.gross > 0;
  if (!sales && !divs) return null; // nothing from last year in the statements
  if (closed === tag) return null;
  const overLimit = !rep.underLimit && rep.proceedsTaxable > 0;
  const m = (v) => fmtMoney(v, "CZK", lang, 0);
  const left = s.stage === "last" ? s.toOnline : s.toPaper;
  const close = () => { try { localStorage.setItem(CLOSED, tag); } catch { /* private mode */ } setClosed(tag); };
  return (
    <section className={`card tax-rem ${s.stage}`}>
      <div className="ms-head">
        <h3>🧾 {en ? `Tax return for ${s.year}` : sk`Daňové přiznání za rok ${s.year}`}</h3>
        <button className="wl-x" onClick={close} aria-label={en ? "Close" : sk("Zavřít")} title={en ? "Hide for now" : sk("Skrýt do další připomínky")}>×</button>
      </div>
      <div className="tr-dates">
        <div className={s.stage !== "last" ? "on" : "past"}><span>{en ? "On paper" : sk("Papírově")}</span><b>{czDate(s.paper)}</b></div>
        <div className={s.stage === "last" ? "on" : ""}><span>{en ? "Electronically" : sk("Elektronicky")}</span><b>{czDate(s.online)}</b></div>
        <div><span>{en ? "With a tax adviser" : sk("S daňovým poradcem")}</span><b>{czDate(s.adviser)}</b></div>
      </div>
      <p className="tr-left">⏳ {en ? `${left} days left` : left === 1 ? sk("Zbývá 1 den") : left < 5 ? sk`Zbývají ${left} dny` : sk`Zbývá ${left} dní`}{s.stage === "last" ? (en ? " (electronic filing)" : sk(" (elektronické podání)")) : ""}.</p>
      <ul className="tr-points">
        {sales > 0 && (overLimit
          ? <li>📈 {en ? <>Share sales without the 3-year time test: <b>{m(rep.proceedsTaxable)}</b> – over the 100 000 Kč limit, the result ({m(rep.resultTaxable)}) probably belongs in the return.</> : <>{sk("Prodeje akcií bez časového testu:")} <b>{m(rep.proceedsTaxable)}</b> – {sk("nad limitem 100 000 Kč, výsledek")} ({m(rep.resultTaxable)}) {sk("nejspíš patří do přiznání.")}</>}</li>
          : <li>✅ {en ? "By the uploaded statements, your share sales look tax-free (3-year time test or under the 100 000 Kč limit)." : sk("Podle nahraných výpisů vypadají vaše prodeje akcií jako osvobozené (časový test 3 let nebo limit 100 000 Kč).")}</li>)}
        {divs && <li>💰 {en ? <>Foreign dividends <b>{m(rep.dividends.gross)}</b> – they are usually declared in the return.</> : <>{sk("Zahraniční dividendy")} <b>{m(rep.dividends.gross)}</b> – {sk("ty se v přiznání obvykle uvádějí.")}</>}</li>}
      </ul>
      <div className="rs-foot">
        {onOpenTax && <button className="btn small" onClick={onOpenTax}>📄 {en ? "Open the tax summary" : sk("Otevřít podklady k přiznání")}</button>}
        <span className="muted tiny">{en ? "Only from the uploaded statements; information, not tax advice." : sk("Jen podle nahraných výpisů; pro informaci, nejde o daňové poradenství.")}</span>
      </div>
    </section>
  );
}
