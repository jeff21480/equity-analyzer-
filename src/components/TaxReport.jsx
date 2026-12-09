import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { taxReport, taxYears, YEAR_LIMIT_CZK } from "../lib/tax.js";
import { BROKERS } from "../brokers/index.js";
import { fmtDate, fmtMoney, fmtNum, fmtSignedMoney, tone } from "../lib/format.js";

// "Podklady k daňovému přiznání": one year of sales (příloha č. 2) and dividends (příloha č. 3), with a CSV export.
export default function TaxReport({ portfolio, lang }) {
  const cz = lang !== "en";
  const years = taxYears(portfolio);
  const [year, setYear] = useState(years[0]);
  const [all, setAll] = useState(false);
  const [printing, setPrinting] = useState(false);
  // "Stáhnout PDF": the print view below + the browser's print dialog ("Uložit jako PDF")
  useEffect(() => {
    if (!printing) return;
    const title = document.title;
    document.title = `dane-podklady-${year}`;
    document.body.classList.add("printing-tax");
    const done = () => { document.body.classList.remove("printing-tax"); document.title = title; setPrinting(false); };
    window.addEventListener("afterprint", done, { once: true });
    // on phones print() may return before the dialog is done → clean up only on "afterprint"
    const t = setTimeout(() => window.print(), 150);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-tax"); document.title = title; };
  }, [printing, year]);
  const hasTrades = Object.values(portfolio.brokers || {}).some((a) => (a.trades || []).length);
  if (!hasTrades) return null;
  const r = taxReport(portfolio, year);
  const czk = (v) => fmtMoney(v, "CZK", lang, 0);
  const held = (d) => (d == null ? "—" : d >= 365 ? `${(d / 365.25).toFixed(1).replace(".", ",")} r.` : `${d} d.`);
  const shown = all ? r.sales : r.sales.slice(0, 8);
  const taxable = r.sales.filter((s) => !s.exempt);

  function exportCsv() {
    const n = (v) => (Number.isFinite(v) ? v.toFixed(2).replace(".", ",") : "");
    const d = (x) => (x ? String(x).slice(0, 10) : "");
    const lines = [
      `Podklady k daňovému přiznání ${year} – Equity Analyzer (orientační, ověřte s výpisem brokera)`,
      "",
      "Datum nákupu;Datum prodeje;Akcie;Počet ks;Příjem z prodeje (Kč);Výdaj – nákupní cena a poplatky (Kč);Výsledek (Kč);Časový test 3 roky",
      ...r.sales.map((s) => [d(s.open), d(s.close), s.ticker, n(s.qty), n(s.proceeds), n(s.cost), n(s.result), s.exempt ? "splněn – osvobozeno" : "nesplněn"].join(";")),
      "",
      `Prodeje mimo časový test – příjmy;${n(r.proceedsTaxable)}`,
      `Prodeje mimo časový test – výdaje;${n(r.costTaxable)}`,
      `Prodeje mimo časový test – výsledek;${n(r.resultTaxable)}`,
      `Limit 100 000 Kč dodržen;${r.underLimit ? "ano – prodeje jsou osvobozené" : "ne – uvést v příloze č. 2"}`,
      `Prodeje osvobozené časovým testem – příjmy;${n(r.proceedsExempt)}`,
      "",
      r.dividends.known ? `Dividendy hrubě (Kč);${n(r.dividends.gross)}` : "Dividendy;nahrajte výpis znovu pro rozpis",
      r.dividends.known ? `Sražená daň (Kč);${n(r.dividends.tax)}` : "",
    ];
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dane-podklady-${year}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <section className="card an-taxrep">
      <div className="section-head" style={{ marginBottom: 6 }}>
        <h3 className="card-title" style={{ margin: 0 }}>📄 {cz ? "Podklady k daňovému přiznání" : "Tax return summary (CZ)"}</h3>
        <div className="tr-dl">
          <button className="btn small" onClick={() => (printing ? window.print() : setPrinting(true))}>📄 {cz ? "Stáhnout PDF" : "Download PDF"}</button>
          <button className="btn secondary small" onClick={exportCsv}>⬇ {cz ? "Excel" : "CSV"}</button>
        </div>
      </div>
      <div className="tr-years">
        {years.map((y) => <button key={y} className={y === year ? "on" : ""} onClick={() => setYear(y)}>{y}</button>)}
      </div>

      <div className={`tr-verdict ${!taxable.length || r.underLimit ? "ok" : "todo"}`}>
        {!r.sales.length ? (
          <p>{cz ? `V roce ${year} jste podle nahraných výpisů nic neprodal – za prodeje akcií nic nepřiznáváte.` : `No sales in ${year}.`}</p>
        ) : !taxable.length ? (
          <p>✅ {cz ? `Všechny prodeje v roce ${year} splnily časový test (držba přes 3 roky) – jsou osvobozené a do přiznání je neuvádíte.` : "All sales passed the 3-year test."}</p>
        ) : r.underLimit ? (
          <p>✅ {cz ? `Příjmy z prodejů mimo časový test jsou ${czk(r.proceedsTaxable)} – to je do limitu ${czk(YEAR_LIMIT_CZK)}, takže jsou osvobozené a do přiznání je neuvádíte. Pozor: limit platí za všechny vaše prodeje cenných papírů dohromady, i u brokerů, které tu nemáte.` : "Under the 100,000 CZK limit – exempt."}</p>
        ) : (
          <>
            <p>📝 {cz ? `Příjmy z prodejů mimo časový test (${czk(r.proceedsTaxable)}) přesáhly limit ${czk(YEAR_LIMIT_CZK)} – prodeje uvedete v příloze č. 2 přiznání (ostatní příjmy podle § 10, prodej cenných papírů):` : "Over the limit – declare in příloha č. 2:"}</p>
            <div className="tr-boxes">
              <div><span>{cz ? "Příjmy" : "Income"}</span><b>{czk(r.proceedsTaxable)}</b></div>
              <div><span>{cz ? "Výdaje" : "Expenses"}</span><b>{czk(r.costTaxable)}</b></div>
              <div><span>{cz ? "Rozdíl" : "Difference"}</span><b className={tone(r.resultTaxable)}>{fmtSignedMoney(r.resultTaxable, "CZK", lang, 0)}</b></div>
            </div>
            {r.resultTaxable < 0 && <p className="muted small">{cz ? "Celkově jste na prodejích prodělal – ztrátu lze započíst jen proti ziskům z jiných prodejů ve stejném roce, ne proti mzdě. Daň z prodejů tedy neplatíte." : "Overall loss – no tax on sales."}</p>}
          </>
        )}
        {r.proceedsExempt > 0 && taxable.length > 0 && <p className="muted small">{cz ? `Prodeje osvobozené časovým testem (${czk(r.proceedsExempt)}) se do limitu ani do přiznání nepočítají.` : ""}</p>}
      </div>

      {r.sales.length > 0 && String(r.sales[0].close).slice(5, 10) > "02-15" && (
        <p className="tr-warn">⚠️ {cz ? `Nahrané výpisy obsahují prodeje v roce ${year} až od ${fmtDate(r.sales[0].close, lang)}. Pokud jste prodával i dřív, stáhněte z XTB výpis za celý rok (od 1. 1.), jinak budou čísla neúplná.` : `Sales only from ${fmtDate(r.sales[0].close, lang)} – upload a full-year statement.`}</p>
      )}

      <div className="tr-div">
        <b>💸 {cz ? `Dividendy ${year}` : `Dividends ${year}`}</b>
        {r.dividends.known && !(r.dividends.gross > 0) ? (
          <span className="muted">{cz ? "podle nahraných výpisů jste v tomto roce žádné dividendy nedostal (pokud výpis pokrývá celý rok)." : "no dividends in the uploaded statements."}</span>
        ) : r.dividends.known ? (
          <span>{cz ? `hrubě ${czk(r.dividends.gross)}, v zahraničí sraženo ${czk(r.dividends.tax)}. Zahraniční dividendy se uvádějí v hrubé výši v příloze č. 3 (podle států) – sraženou daň si tam započtete.` : `gross ${czk(r.dividends.gross)}, withheld ${czk(r.dividends.tax)}`}</span>
        ) : (
          <span className="muted">{cz ? "Rozpis dividend po měsících uvidíte po novém nahrání výpisu (XTB, Trading 212, eToro a CSV z Revolutu)." : "Re-upload the statement to see dividends."}</span>
        )}
      </div>

      {r.sales.length > 0 && (
        <div className="table-wrap">
          <table className="positions tr-table">
            <thead><tr>
              <th>{cz ? "Prodej" : "Sold"}</th><th>{cz ? "Akcie" : "Stock"}</th><th className="num">{cz ? "Držba" : "Held"}</th>
              <th className="num">{cz ? "Příjem" : "Proceeds"}</th><th className="num">{cz ? "Výdaj" : "Cost"}</th><th className="num">{cz ? "Výsledek" : "Result"}</th><th>{cz ? "Daň" : "Tax"}</th>
            </tr></thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={i}>
                  <td>{fmtDate(s.close, lang)}</td>
                  <td><b>{s.ticker}</b></td>
                  <td className="num">{held(s.heldDays)}</td>
                  <td className="num">{czk(s.proceeds)}</td>
                  <td className="num">{czk(s.cost)}</td>
                  <td className={`num ${tone(s.result)}`}>{fmtSignedMoney(s.result, "CZK", lang, 0)}</td>
                  <td>{s.exempt ? <span className="up small">✓ {cz ? "3 roky" : "3 yrs"}</span> : <span className="muted small">{cz ? "počítá se" : "counts"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.sales.length > 8 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? "Zobrazit méně" : "Show less") : (cz ? `Zobrazit všech ${r.sales.length} prodejů` : `Show all ${r.sales.length}`)}</button>}
      <p className="muted tiny" style={{ marginTop: 8 }}>
        {cz
          ? `Orientační podklad z nahraných výpisů. ${rateNote(r, cz)} Údaje si ověřte s daňovým výpisem od brokera; nejde o daňové poradenství.`
          : "Informational only, not tax advice."}
      </p>
      {printing && createPortal(<TaxPrint r={r} year={year} lang={lang} />, document.body)}
    </section>
  );
}

function rateNote(r, cz) {
  const list = Object.entries(r.rates || {});
  if (!cz) return "";
  const base = "Obchody na účtech v korunách jsou přepočtené kurzem brokera v den obchodu (jak je uvádí výpis).";
  if (!list.length) return base;
  const uni = list.filter(([, x]) => x.unified).map(([c, x]) => `${c} ${String(x.k).replace(".", ",")} Kč`);
  const cur = list.filter(([, x]) => !x.unified).map(([c]) => c);
  return `${base} Účty vedené v cizí měně jsou přepočtené ${uni.length ? `jednotným kurzem za rok ${r.year} (${uni.join(", ")})` : ""}${uni.length && cur.length ? " a " : ""}${cur.length ? `dnešním kurzem ČNB (${cur.join(", ")}) – jednotný kurz za rok ${r.year} zatím nebyl vyhlášen, finanční správa ho zveřejní v lednu` : ""}.`;
}

// The printable / PDF version of the report (only visible while printing).
function TaxPrint({ r, year, lang }) {
  const cz = lang !== "en";
  const czk = (v) => (Number.isFinite(v) ? fmtMoney(v, "CZK", lang, 0) : "—");
  const taxable = r.sales.filter((s) => !s.exempt);
  const bname = (id) => BROKERS.find((b) => b.id === id)?.name || id;
  const d = (x) => (x ? fmtDate(x, lang) : "—");
  return (
    <div className="tax-print">
      <h1>{cz ? `Podklady k daňovému přiznání za rok ${year}` : `Tax return summary ${year}`}</h1>
      <p className="tp-sub">{cz ? "Prodej akcií (§ 10 – příloha č. 2) a dividendy ze zahraničí (§ 8 – příloha č. 3)" : ""} · Equity Analyzer · {cz ? "vytvořeno" : "created"} {fmtDate(new Date().toISOString(), lang)}</p>

      <h2>1. {cz ? "Prodeje akcií" : "Sales"}</h2>
      {!r.sales.length ? <p>{cz ? `V roce ${year} podle nahraných výpisů žádné prodeje – nic se nepřiznává.` : "No sales."}</p>
        : !taxable.length ? <p>✅ {cz ? "Všechny prodeje splnily časový test (držba přes 3 roky) – jsou osvobozené a do přiznání se neuvádějí." : "All exempt."}</p>
        : r.underLimit ? <p>✅ {cz ? `Příjmy z prodejů mimo časový test jsou ${czk(r.proceedsTaxable)}, tedy do limitu ${czk(YEAR_LIMIT_CZK)} – jsou osvobozené a do přiznání se neuvádějí (limit platí za všechny prodeje cenných papírů dohromady, i u jiných brokerů).` : "Under the limit."}</p>
        : <>
          <p>📝 {cz ? `Příjmy z prodejů mimo časový test přesáhly limit ${czk(YEAR_LIMIT_CZK)} – uveďte je v příloze č. 2, oddíl 2 (ostatní příjmy podle § 10, druh příjmu: prodej cenných papírů):` : ""}</p>
          <table className="tp-sum"><tbody>
            <tr><td>{cz ? "Příjmy" : "Income"}</td><td>{czk(r.proceedsTaxable)}</td></tr>
            <tr><td>{cz ? "Výdaje (nákupní cena a poplatky)" : "Expenses"}</td><td>{czk(r.costTaxable)}</td></tr>
            <tr><td><b>{cz ? "Rozdíl" : "Difference"}</b></td><td><b>{czk(r.resultTaxable)}</b></td></tr>
          </tbody></table>
          {r.resultTaxable < 0 && <p>{cz ? "Celkově ztráta – daň z prodejů neplatíte (ztrátu nelze odečíst od mzdy)." : ""}</p>}
        </>}
      {r.proceedsExempt > 0 && <p>{cz ? `Prodeje osvobozené časovým testem: ${czk(r.proceedsExempt)} (neuvádějí se).` : ""}</p>}

      <h2>2. {cz ? "Dividendy" : "Dividends"}</h2>
      {r.dividends.known
        ? (r.dividends.gross > 0
          ? <table className="tp-sum"><tbody>
              <tr><td>{cz ? "Dividendy hrubě" : "Gross"}</td><td>{czk(r.dividends.gross)}</td></tr>
              <tr><td>{cz ? "Daň sražená v zahraničí" : "Withheld"}</td><td>{czk(r.dividends.tax)}</td></tr>
            </tbody></table>
          : <p>{cz ? "Podle nahraných výpisů žádné dividendy." : "None."}</p>)
        : <p>{cz ? "Rozpis dividend není k dispozici – nahrajte výpis znovu." : "Not available."}</p>}
      {r.dividends.gross > 0 && <p className="tp-note">{cz ? "Zahraniční dividendy se uvádějí v hrubé výši v příloze č. 3 (zvlášť za každý stát). Sraženou daň si lze započíst – u USA nejvýše 15 % (při podepsaném formuláři W-8BEN)." : ""}</p>}

      {r.sales.length > 0 && <>
        <h2>3. {cz ? "Seznam prodejů" : "All sales"}</h2>
        <table className="tp-list">
          <thead><tr><th>{cz ? "Nákup" : "Bought"}</th><th>{cz ? "Prodej" : "Sold"}</th><th>{cz ? "Akcie" : "Stock"}</th><th>Broker</th><th className="n">{cz ? "Ks" : "Qty"}</th><th className="n">{cz ? "Příjem" : "Proceeds"}</th><th className="n">{cz ? "Výdaj" : "Cost"}</th><th className="n">{cz ? "Výsledek" : "Result"}</th><th>{cz ? "3 roky" : "3 yrs"}</th></tr></thead>
          <tbody>{r.sales.map((s, i) => (
            <tr key={i}><td>{d(s.open)}</td><td>{d(s.close)}</td><td><b>{s.ticker}</b></td><td>{bname(s.brokerId)}</td><td className="n">{fmtNum(s.qty, lang, 4)}</td><td className="n">{czk(s.proceeds)}</td><td className="n">{czk(s.cost)}</td><td className="n">{czk(s.result)}</td><td>{s.exempt ? (cz ? "ano" : "yes") : (cz ? "ne" : "no")}</td></tr>
          ))}</tbody>
        </table>
      </>}
      <p className="tp-note">{rateNote(r, cz)} {cz ? "Orientační podklad sestavený z nahraných výpisů brokerů – nejde o daňové poradenství. Údaje si ověřte s ročním daňovým výpisem od brokera, případně s daňovým poradcem." : "Informational only, not tax advice."}</p>
    </div>
  );
}
