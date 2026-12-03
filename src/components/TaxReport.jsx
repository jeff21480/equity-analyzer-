import { useState } from "react";
import { taxReport, taxYears, YEAR_LIMIT_CZK } from "../lib/tax.js";
import { fmtDate, fmtMoney, fmtSignedMoney, tone } from "../lib/format.js";

// "Podklady k daňovému přiznání": one year of sales (příloha č. 2) and dividends (příloha č. 3), with a CSV export.
export default function TaxReport({ portfolio, lang }) {
  const cz = lang !== "en";
  const years = taxYears(portfolio);
  const [year, setYear] = useState(years[0]);
  const [all, setAll] = useState(false);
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
        <button className="btn secondary small" onClick={exportCsv}>⬇ {cz ? "Stáhnout do Excelu" : "Download CSV"}</button>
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
          ? "Orientační podklad z nahraných výpisů, přepočet kurzy brokera v den obchodu. Do přiznání můžete použít i jednotný roční kurz – výsledek se pak mírně liší. Údaje si ověřte s daňovým výpisem od brokera; nejde o daňové poradenství."
          : "Informational only, not tax advice."}
      </p>
    </section>
  );
}
