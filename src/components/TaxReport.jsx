import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { taxReport, taxYears, YEAR_LIMIT_CZK, CRYPTO_RULES_FROM, UNIFIED_RATES } from "../lib/tax.js";
import { loadCnbYear, makeRateOn } from "../lib/cnb.js";
import { BROKERS } from "../brokers/index.js";
import { COUNTRY_NAMES } from "../lib/divTax.js";
import { fmtDate, fmtMoney, fmtNum, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// "Podklady k daňovému přiznání": one year of sales (příloha č. 2) and foreign dividends by country (příloha č. 4, § 16a), with PDF and CSV export.
// archive: saved reports [{ id, year, savedAt, r }] (synced with the account), setArchive: updater
function TaxEstimate({ result, cz }) {
  if (!(result > 0)) return null;
  const tax = Math.round(result * 0.15);
  return (
    <div className="tr-est">
      <div>🧮 <b>{cz ? sk("Odhad daně z prodejů") : "Estimated tax on sales"}: {fmtMoney(tax, "CZK", cz ? "cs" : "en", 0)}</b> <span className="muted">{cz ? sk("(15 % z rozdílu)") : "(15 % of the difference)"}</span></div>
      <div className="muted tiny">{cz ? sk("Jen pro představu. Pokud vaše příjmy za rok celkem (mzda + tyto zisky) přesáhnou 36násobek průměrné mzdy, část nad tím se daní 23 %. Daň naopak sníží nezdanitelné částky a slevy (např. sleva na poplatníka), pokud jste je nevyčerpal jinde. Nejde o daňové poradenství.") : "Rough idea only: income above 36× the average wage is taxed at 23 %; allowances and credits lower the tax. Not tax advice."}</div>
    </div>
  );
}

// Other fees of the year (not tied to one sale) – shown for information, never counted in the tax estimate
function OtherFees({ fees, year, cz, lang }) {
  const [open, setOpen] = useState(false);
  if (!fees) return null;
  const byType = {};
  for (const f of fees.items) {
    const k = `${f.brokerId}|${f.type}`;
    const t = (byType[k] ||= { brokerId: f.brokerId, type: f.type, n: 0, sum: 0 });
    t.n++; t.sum += f.amount;
  }
  const groups = Object.values(byType).sort((a, b) => b.sum - a.sum);
  const bn = (id) => BROKERS.find((b) => b.id === id)?.name || id;
  return (
    <div className="tr-fees">
      <div className="tr-bh">🧾 {cz ? sk`Ostatní poplatky u brokerů za rok ${year}` : `Other broker fees in ${year}`}{fees.items.length > 0 && <>: <b>{fmtMoney(fees.total, "CZK", lang, 0)}</b></>}</div>
      {!fees.known ? (
        <p className="muted small">{cz ? sk("Rozpis uvidíte po novém nahrání výpisu (XTB, CSV z Revolutu) – starší nahrání poplatky jednotlivě neukládalo.") : "Upload your statement again (XTB, Revolut CSV) to see the list."}</p>
      ) : !fees.items.length ? (
        <p className="muted small">{cz ? sk("Podle nahraných výpisů vám letos žádné další poplatky nestrhli.") : "No other fees this year in the uploaded statements."}</p>
      ) : (
        <>
          <div className="tr-fee-list">
            {groups.map((g) => (
              <div key={`${g.brokerId}|${g.type}`}><span><b>{bn(g.brokerId)}</b> · {g.type} <span className="muted">({g.n}×)</span></span><b>{fmtMoney(g.sum, "CZK", lang, 0)}</b></div>
            ))}
          </div>
          <button type="button" className="link-btn small" onClick={() => setOpen((v) => !v)}>{open ? (cz ? sk("Skrýt jednotlivé poplatky") : "Hide items") : (cz ? sk`Zobrazit jednotlivé poplatky (${fees.items.length})` : `Show items (${fees.items.length})`)}</button>
          {open && (
            <div className="tr-fee-items">
              {fees.items.map((f, i) => <div key={i}><span>{fmtDate(f.date, lang)} · {bn(f.brokerId)} · {f.type}</span><span>{fmtMoney(f.amount, "CZK", lang, 2)}</span></div>)}
            </div>
          )}
        </>
      )}
      <p className="muted tiny">{cz ? sk("Jen pro informaci – do odhadu daně se nepočítají. Poplatky přímo za nákup a prodej (komise, převod měny u obchodu) už jsou ve výdajích. Jestli lze odečíst i tyto, posoudí daňový poradce. Pozor: položka „commission“ může být komise za obchod, která už je ve výdajích započtená.") : "For information only – not in the tax estimate."}</p>
    </div>
  );
}

export default function TaxReport({ portfolio, lang, archive = [], setArchive, toast, locked = false }) {
  // after the beta the downloads are a Premium feature (the overview stays free)
  const gate = (fn) => (...a) => (locked ? window.dispatchEvent(new Event("ea-premium")) : fn(...a));
  const cz = lang !== "en";
  const years = taxYears(portfolio);
  const [year, setYear] = useState(years[0]);
  const [all, setAll] = useState(false);
  const [printing, setPrinting] = useState(null); // { r, year, savedAt? } being printed
  // foreign-currency accounts (e.g. Tastytrade in USD): daily ČNB rates or the unified yearly rate
  const foreign = Object.values(portfolio.brokers || {}).some((a) => a.accountCurrency && a.accountCurrency !== "CZK" && (a.trades || []).length);
  const [modeBy, setModeBy] = useState({}); // year → "daily" | "unified" chosen by the user
  const mode = modeBy[year] || (UNIFIED_RATES[year] ? "unified" : "daily");
  const [cnb, setCnb] = useState({}); // year → ČNB daily rates
  useEffect(() => {
    if (!foreign || mode !== "daily") return;
    let alive = true;
    // purchases may be from earlier years → their rates too (up to 4 years back)
    const ys = [year, year - 1, year - 2, year - 3, year - 4].filter((y) => !(y in cnb));
    Promise.all(ys.map((y) => loadCnbYear(y).then((r) => [y, r]))).then((list) => {
      if (alive) setCnb((c) => ({ ...c, ...Object.fromEntries(list) }));
    });
    return () => { alive = false; };
  }, [foreign, mode, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const rateOn = cnb[year] ? makeRateOn(cnb) : null;
  const opts = { mode: rateOn ? mode : "unified", rateOn };
  // "Stáhnout PDF": the print view below + the browser's print dialog ("Uložit jako PDF")
  useEffect(() => {
    if (!printing) return;
    const title = document.title;
    document.title = `dane-podklady-${printing.year}${printing.savedAt ? `-ulozeno-${printing.savedAt.slice(0, 10)}` : ""}`;
    document.body.classList.add("printing-tax");
    const done = () => { document.body.classList.remove("printing-tax"); document.title = title; setPrinting(null); };
    window.addEventListener("afterprint", done, { once: true });
    // on phones print() may return before the dialog is done → clean up only on "afterprint"
    const t = setTimeout(() => window.print(), 150);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-tax"); document.title = title; };
  }, [printing]);
  // "Stáhnout PDF" from the overall-result breakdown at the top of the page
  useEffect(() => {
    const h = (e) => {
      if (e.detail) e.detail.handled = true;
      if (locked) { window.dispatchEvent(new Event("ea-premium")); return; }
      const y = e.detail?.year ?? year;
      setYear(y); setPrinting({ r: taxReport(portfolio, y, y === year ? opts : {}), year: y });
    };
    window.addEventListener("ea-tax-pdf", h);
    return () => window.removeEventListener("ea-tax-pdf", h);
  }, [portfolio, locked, year, mode, cnb]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasTrades = Object.values(portfolio.brokers || {}).some((a) => (a.trades || []).length);
  if (!hasTrades && !archive.length) return null;
  const r = taxReport(portfolio, year, opts);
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
      ...(r.crypto?.sales?.length ? [
        "",
        "Kryptoměny – datum nákupu;Datum prodeje;Mince;Množství;Příjem z prodeje (Kč);Výdaj – nákupní cena a poplatky (Kč);Výsledek (Kč);Časový test 3 roky",
        ...r.crypto.sales.map((x) => [d(x.open), d(x.close), x.ticker, n(x.qty), n(x.proceeds), n(x.cost), n(x.result), x.exempt ? "splněn – osvobozeno" : "nesplněn"].join(";")),
        `Kryptoměny mimo časový test – příjmy;${n(r.crypto.proceedsTaxable)}`,
        `Kryptoměny mimo časový test – výsledek;${n(r.crypto.resultTaxable)}`,
        r.crypto.rules ? `Limit 100 000 Kč pro kryptoměny dodržen;${r.crypto.underLimit ? "ano – prodeje jsou osvobozené" : "ne – uvést v příloze č. 2"}` : `Kryptoměny;pro roky před ${CRYPTO_RULES_FROM} platila jiná pravidla – ověřte s daňovým poradcem`,
      ] : []),
      "",
      r.dividends.known ? `Dividendy hrubě (Kč);${n(r.dividends.gross)}` : "Dividendy;nahrajte výpis znovu pro rozpis",
      r.dividends.known ? `Sražená daň (Kč);${n(r.dividends.tax)}` : "",
      ...(r.dividends.countries.length ? [
        "",
        "Dividendy podle států (příloha č. 4);Hrubě (Kč);Sraženo v zahraničí (Kč);Lze započíst (Kč);Daň ČR 15 % (Kč);Doplatit (Kč)",
        ...r.dividends.countries.map((c) => [COUNTRY_NAMES[c.country] || c.country, n(c.gross), n(c.tax), n(c.credit), n(c.czTax), c.domestic ? "česká – srážková daň, neuvádí se" : n(c.toPay)].join(";")),
        `Odhad daně k doplacení celkem;${n(r.dividends.toPay)}`,
        "",
        "Datum;Akcie;Stát;Hrubě (Kč);Sraženo (Kč)",
        ...r.dividends.list.map((x) => [x.date, x.ticker, COUNTRY_NAMES[x.country] || x.country, n(x.gross), n(x.tax)].join(";")),
      ] : []),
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
        <h3 className="card-title" style={{ margin: 0 }}>📄 {cz ? sk("Podklady k daňovému přiznání") : "Tax return summary (CZ)"}</h3>
        <div className="tr-dl">
          <button className="btn small" onClick={gate(() => (printing ? window.print() : setPrinting({ r, year })))}>{locked ? "🔒" : "📄"} {cz ? sk("Stáhnout PDF") : "Download PDF"}</button>
          <button className="btn secondary small" onClick={gate(exportCsv)}>{locked ? "🔒" : "⬇"} {cz ? sk("Excel") : "CSV"}</button>
        </div>
      </div>
      {Object.keys(portfolio.brokers || {}).length > 1 && <p className="muted small" style={{ margin: "0 0 6px" }}>{cz ? sk("Za všechny vaše brokery dohromady – limity i daň se počítají ze součtu.") : "All your brokers together."}</p>}
      <div className="tr-years">
        {years.map((y) => <button key={y} className={y === year ? "on" : ""} onClick={() => setYear(y)}>{y}</button>)}
      </div>
      {foreign && (
        <div className="tr-rate">
          <span className="muted small">{cz ? sk("Přepočet obchodů v dolarech / eurech:") : "Converting USD / EUR trades:"}</span>
          <div className="tr-years tr-rate-sw">
            <button className={mode === "daily" ? "on" : ""} onClick={() => setModeBy((m) => ({ ...m, [year]: "daily" }))}>{cz ? sk("denní kurz ČNB") : "ČNB daily rate"}</button>
            <button className={mode === "unified" ? "on" : ""} onClick={() => setModeBy((m) => ({ ...m, [year]: "unified" }))}>{cz ? sk("jednotný kurz") : "unified rate"}{!UNIFIED_RATES[year] ? (cz ? sk(" (zatím dnešní)") : " (today's for now)") : ""}</button>
          </div>
          {mode === "daily" && !rateOn && <span className="muted tiny">{cz ? sk("Načítám kurzy ČNB…") : "Loading ČNB rates…"}</span>}
        </div>
      )}

      <div className={`tr-verdict ${!taxable.length || r.underLimit ? "ok" : "todo"}`}>
        {!r.sales.length ? (
          <p>{cz ? sk`Podle nahraných výpisů nemáte v roce ${year} žádné prodeje – za prodeje akcií nic nepřiznáváte.` : `No sales in ${year}.`}</p>
        ) : !taxable.length ? (
          <p>✅ {cz ? sk`Všechny prodeje v roce ${year} splnily časový test (držba přes 3 roky) – jsou osvobozené a do přiznání je neuvádíte.` : "All sales passed the 3-year test."}</p>
        ) : r.underLimit ? (
          <p>✅ {cz ? sk`Příjmy z prodejů mimo časový test jsou ${czk(r.proceedsTaxable)} – to je do limitu ${czk(YEAR_LIMIT_CZK)}, takže jsou osvobozené a do přiznání je neuvádíte. Pozor: limit platí za všechny vaše prodeje cenných papírů dohromady, i u brokerů, které tu nemáte.` : "Under the 100,000 CZK limit – exempt."}</p>
        ) : (
          <>
            <p>📝 {cz ? sk`Příjmy z prodejů mimo časový test (${czk(r.proceedsTaxable)}) přesáhly limit ${czk(YEAR_LIMIT_CZK)} – prodeje uvedete v příloze č. 2 přiznání (ostatní příjmy podle § 10, prodej cenných papírů):` : "Over the limit – declare in příloha č. 2:"}</p>
            <div className="tr-boxes">
              <div><span>{cz ? sk("Příjmy") : "Income"}</span><b>{czk(r.proceedsTaxable)}</b></div>
              <div><span>{cz ? sk("Výdaje") : "Expenses"}</span><b>{czk(r.costTaxable)}</b></div>
              <div><span>{cz ? sk("Rozdíl") : "Difference"}</span><b className={tone(r.resultTaxable)}>{fmtSignedMoney(r.resultTaxable, "CZK", lang, 0)}</b></div>
            </div>
            <TaxEstimate result={r.resultTaxable} cz={cz} />
            {r.resultTaxable < 0 && <p className="muted small">{cz ? sk("Celkově jsou vaše prodeje ve ztrátě – ztrátu lze započíst jen proti ziskům z jiných prodejů ve stejném roce, ne proti mzdě. Daň z prodejů tedy neplatíte.") : "Overall loss – no tax on sales."}</p>}
          </>
        )}
        {r.proceedsExempt > 0 && taxable.length > 0 && <p className="muted small">{cz ? sk`Prodeje osvobozené časovým testem (${czk(r.proceedsExempt)}) se do limitu ani do přiznání nepočítají.` : ""}</p>}
        {taxable.length > 0 && (() => {
          // per broker: lets the user check that every account (and its losses) is in the total
          const by = {};
          for (const x of taxable) {
            const b = (by[x.brokerId] ||= { id: x.brokerId, n: 0, win: 0, loss: 0, result: 0, first: x.close, last: x.close });
            b.n++; b.result += Number.isFinite(x.result) ? x.result : 0;
            if (x.result > 0) b.win += x.result; else if (x.result < 0) b.loss += x.result;
            if (String(x.close) < String(b.first)) b.first = x.close;
            if (String(x.close) > String(b.last)) b.last = x.close;
          }
          const list = Object.values(by).sort((p, q) => q.n - p.n);
          const bn = (id) => BROKERS.find((b) => b.id === id)?.name || id;
          return (
            <div className="tr-brokers">
              <div className="tr-bh">{cz ? sk("Z čeho se rozdíl skládá – podle brokerů") : "What the difference is made of – by broker"}</div>
              {list.map((b) => (
                <div key={b.id} className="tr-br">
                  <div><b>{bn(b.id)}</b> <span className="muted">· {b.n} {cz ? sk("prodejů") : "sales"} · {fmtDate(b.first, lang)} – {fmtDate(b.last, lang)}</span></div>
                  <div className="tr-br-n">
                    <span className="up">{cz ? sk("zisky") : "gains"} {fmtSignedMoney(b.win, "CZK", lang, 0)}</span>
                    <span className="down">{cz ? sk("ztráty") : "losses"} {fmtSignedMoney(b.loss, "CZK", lang, 0)}</span>
                    <b className={tone(b.result)}>= {fmtSignedMoney(b.result, "CZK", lang, 0)}</b>
                  </div>
                  {String(b.first).slice(5, 10) > "02-15" && <div className="tr-warn tiny">⚠️ {cz ? sk`Prodeje od tohoto brokera začínají až ${fmtDate(b.first, lang)} – pokud jste prodával i dřív, nahrajte výpis za celý rok.` : `Sales start only on ${fmtDate(b.first, lang)} – upload a full-year statement.`}</div>}
                </div>
              ))}
              <div className="muted tiny">{cz ? sk("Ztráty z prodejů jsou v rozdílu už odečtené. Nepočítají se akcie, které stále držíte (ztráta „na papíře“), ani prodeje po 3 letech držby.") : "Losses from sales are already deducted. Shares you still hold and sales after 3 years are not included."}</div>
            </div>
          );
        })()}
      </div>

      <OtherFees fees={r.fees} year={year} cz={cz} lang={lang} />

      {r.sales.length > 0 && String(r.sales[0].close).slice(5, 10) > "02-15" && (
        <p className="tr-warn">⚠️ {cz ? sk`Nahrané výpisy obsahují prodeje v roce ${year} až od ${fmtDate(r.sales[0].close, lang)}. Pokud máte i dřívější prodeje, stáhněte z XTB výpis za celý rok (od 1. 1.), jinak budou čísla neúplná.` : `Sales only from ${fmtDate(r.sales[0].close, lang)} – upload a full-year statement.`}</p>
      )}

      <CryptoTax c={r.crypto} year={year} lang={lang} czk={czk} />

      <div className="tr-div">
        <b>💸 {cz ? sk`Dividendy ${year}` : `Dividends ${year}`}</b>
        {r.dividends.known && !(r.dividends.gross > 0) ? (
          <span className="muted">{cz ? sk("podle nahraných výpisů vám v tomto roce nepřišly žádné dividendy (pokud výpis pokrývá celý rok).") : "no dividends in the uploaded statements."}</span>
        ) : r.dividends.known ? (
          <span>{cz ? sk`hrubě ${czk(r.dividends.gross)}, v zahraničí sraženo ${czk(r.dividends.tax)}.` : `gross ${czk(r.dividends.gross)}, withheld ${czk(r.dividends.tax)}`}</span>
        ) : (
          <span className="muted">{cz ? sk("Rozpis dividend uvidíte po novém nahrání výpisu (XTB, Trading 212, eToro a CSV z Revolutu).") : "Re-upload the statement to see dividends."}</span>
        )}
      </div>
      {r.dividends.gross > 0 && <DivCountries d={r.dividends} lang={lang} czk={czk} />}

      {r.sales.length > 0 && (
        <div className="table-wrap">
          <table className="positions tr-table">
            <thead><tr>
              <th>{cz ? sk("Prodej") : "Sold"}</th><th>{cz ? sk("Akcie") : "Stock"}</th><th className="num">{cz ? sk("Držba") : "Held"}</th>
              <th className="num">{cz ? sk("Příjem") : "Proceeds"}</th><th className="num">{cz ? sk("Výdaj") : "Cost"}</th><th className="num">{cz ? sk("Výsledek") : "Result"}</th><th>{cz ? sk("Daň") : "Tax"}</th>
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
                  <td>{s.exempt ? <span className="up small">✓ {cz ? sk("3 roky") : "3 yrs"}</span> : <span className="muted small">{cz ? sk("počítá se") : "counts"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.sales.length > 8 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? (cz ? sk("Zobrazit méně") : "Show less") : (cz ? sk`Zobrazit všech ${r.sales.length} prodejů` : `Show all ${r.sales.length}`)}</button>}
      <p className="muted tiny" style={{ marginTop: 8 }}>
        {cz
          ? sk`Orientační podklad z nahraných výpisů. ${rateNote(r, cz)} Údaje si ověřte s daňovým výpisem od brokera; nejde o daňové poradenství.`
          : "Informational only, not tax advice."}
      </p>
      {setArchive && <TaxArchive archive={archive} lang={lang} czk={czk}
        onSave={() => {
          // a frozen copy of this year's numbers: it does not change when statements change later
          const item = { id: `${year}-${Date.now()}`, year, savedAt: new Date().toISOString(), r: JSON.parse(JSON.stringify(r)) };
          setArchive((a) => [item, ...(Array.isArray(a) ? a : [])].slice(0, 30));
          toast?.(cz ? sk`Podklady za rok ${year} uložené do archivu` : "Saved to the archive");
        }}
        onPdf={gate((x) => setPrinting({ r: x.r, year: x.year, savedAt: x.savedAt }))}
        onDelete={(x) => { if (window.confirm(cz ? sk`Smazat z archivu podklady za rok ${x.year} uložené ${fmtDate(x.savedAt, lang)}?` : "Delete?")) setArchive((a) => a.filter((y) => y.id !== x.id)); }}
        canSave={hasTrades} year={year} />}
      {printing && createPortal(<TaxPrint r={printing.r} year={printing.year} savedAt={printing.savedAt} lang={lang} />, document.body)}
    </section>
  );
}

function rateNote(r, cz) {
  const list = Object.entries(r.rates || {});
  if (!cz) return "";
  const base = sk("Obchody na účtech v korunách jsou přepočtené kurzem brokera v den obchodu (jak je uvádí výpis).");
  if (!list.length) return base;
  const day = list.filter(([, x]) => x.daily).map(([c]) => c);
  if (day.length) return sk`${base} Účty vedené v cizí měně (${day.join(", ")}) jsou přepočtené denním kurzem ČNB: příjem kurzem ke dni prodeje, výdaj kurzem ke dni každého nákupu (párování FIFO).`;
  const uni = list.filter(([, x]) => x.unified).map(([c, x]) => `${c} ${String(x.k).replace(".", ",")} Kč`);
  const cur = list.filter(([, x]) => !x.unified).map(([c]) => c);
  return sk`${base} Účty vedené v cizí měně jsou přepočtené ${uni.length ? sk`jednotným kurzem za rok ${r.year} (${uni.join(", ")})` : ""}${uni.length && cur.length ? sk(" a ") : ""}${cur.length ? sk`dnešním kurzem ČNB (${cur.join(", ")}) – jednotný kurz za rok ${r.year} zatím nebyl vyhlášen, finanční správa ho zveřejní v lednu` : ""}.`;
}

// The printable / PDF version of the report (only visible while printing).
function TaxPrint({ r, year, lang, savedAt }) {
  const cz = lang !== "en";
  const czk = (v) => (Number.isFinite(v) ? fmtMoney(v, "CZK", lang, 0) : "—");
  const taxable = r.sales.filter((s) => !s.exempt);
  const bname = (id) => BROKERS.find((b) => b.id === id)?.name || id;
  const d = (x) => (x ? fmtDate(x, lang) : "—");
  return (
    <div className="tax-print">
      <h1>{cz ? sk`Podklady k daňovému přiznání za rok ${year}` : `Tax return summary ${year}`}</h1>
      <p className="tp-sub">{cz ? sk("Prodej akcií (§ 10 – příloha č. 2) a dividendy ze zahraničí (§ 8, samostatný základ daně § 16a – příloha č. 4)") : ""} · Equity Analyzer · {savedAt ? (cz ? sk`uloženo do archivu ${fmtDate(savedAt, lang)}` : `archived ${fmtDate(savedAt, lang)}`) : `${cz ? sk("vytvořeno") : "created"} ${fmtDate(new Date().toISOString(), lang)}`}</p>

      <h2>1. {cz ? sk("Prodeje akcií") : "Sales"}</h2>
      {!r.sales.length ? <p>{cz ? sk`V roce ${year} podle nahraných výpisů žádné prodeje – nic se nepřiznává.` : "No sales."}</p>
        : !taxable.length ? <p>✅ {cz ? sk("Všechny prodeje splnily časový test (držba přes 3 roky) – jsou osvobozené a do přiznání se neuvádějí.") : "All exempt."}</p>
        : r.underLimit ? <p>✅ {cz ? sk`Příjmy z prodejů mimo časový test jsou ${czk(r.proceedsTaxable)}, tedy do limitu ${czk(YEAR_LIMIT_CZK)} – jsou osvobozené a do přiznání se neuvádějí (limit platí za všechny prodeje cenných papírů dohromady, i u jiných brokerů).` : "Under the limit."}</p>
        : <>
          <p>📝 {cz ? sk`Příjmy z prodejů mimo časový test přesáhly limit ${czk(YEAR_LIMIT_CZK)} – uveďte je v příloze č. 2, oddíl 2 (ostatní příjmy podle § 10, druh příjmu: prodej cenných papírů):` : ""}</p>
          <table className="tp-sum"><tbody>
            <tr><td>{cz ? sk("Příjmy") : "Income"}</td><td>{czk(r.proceedsTaxable)}</td></tr>
            <tr><td>{cz ? sk("Výdaje (nákupní cena a poplatky)") : "Expenses"}</td><td>{czk(r.costTaxable)}</td></tr>
            <tr><td><b>{cz ? sk("Rozdíl") : "Difference"}</b></td><td><b>{czk(r.resultTaxable)}</b></td></tr>
          </tbody></table>
          {r.resultTaxable < 0 && <p>{cz ? sk("Celkově ztráta – daň z prodejů neplatíte (ztrátu nelze odečíst od mzdy).") : ""}</p>}
        </>}
      {r.proceedsExempt > 0 && <p>{cz ? sk`Prodeje osvobozené časovým testem: ${czk(r.proceedsExempt)} (neuvádějí se).` : ""}</p>}

      {r.crypto?.sales?.length > 0 && <>
        <h2>{cz ? sk("Prodeje kryptoměn") : "Crypto sales"}</h2>
        <CryptoTax c={r.crypto} year={year} lang={lang} czk={czk} print />
      </>}

      <h2>2. {cz ? sk("Dividendy ze zahraničí") : "Foreign dividends"}</h2>
      {r.dividends.known
        ? (r.dividends.gross > 0
          ? <>
            <table className="tp-sum"><tbody>
              <tr><td>{cz ? sk("Dividendy hrubě") : "Gross"}</td><td>{czk(r.dividends.gross)}</td></tr>
              <tr><td>{cz ? sk("Daň sražená v zahraničí") : "Withheld"}</td><td>{czk(r.dividends.tax)}</td></tr>
              {r.dividends.countries.length > 0 && <tr><td><b>{cz ? sk("Odhad daně k doplacení v ČR") : "Czech tax to pay (est.)"}</b></td><td><b>{czk(r.dividends.toPay)}</b></td></tr>}
            </tbody></table>
            {r.dividends.countries.length > 0 && <DivCountries d={r.dividends} lang={lang} czk={czk} print />}
          </>
          : <p>{cz ? sk("Podle nahraných výpisů žádné dividendy.") : "None."}</p>)
        : <p>{cz ? sk("Rozpis dividend není k dispozici – nahrajte výpis znovu.") : "Not available."}</p>}
      {r.dividends.list.length > 0 && <>
        <h2>{cz ? sk("Seznam dividend") : "All dividends"}</h2>
        <table className="tp-list">
          <thead><tr><th>{cz ? sk("Datum") : "Date"}</th><th>{cz ? sk("Akcie") : "Stock"}</th><th>{cz ? sk("Stát") : "Country"}</th><th>Broker</th><th className="n">{cz ? sk("Hrubě") : "Gross"}</th><th className="n">{cz ? sk("Sraženo") : "Withheld"}</th></tr></thead>
          <tbody>{r.dividends.list.map((x, i) => (
            <tr key={i}><td>{d(x.date)}</td><td><b>{x.ticker}</b></td><td>{sk(COUNTRY_NAMES[x.country] || x.country)}</td><td>{bname(x.brokerId)}</td><td className="n">{czk(x.gross)}{x.est ? " *" : ""}</td><td className="n">{czk(x.tax)}</td></tr>
          ))}</tbody>
        </table>
      </>}

      {r.sales.length > 0 && <>
        <h2>{cz ? sk("Seznam prodejů") : "All sales"}</h2>
        <table className="tp-list">
          <thead><tr><th>{cz ? sk("Nákup") : "Bought"}</th><th>{cz ? sk("Prodej") : "Sold"}</th><th>{cz ? sk("Akcie") : "Stock"}</th><th>Broker</th><th className="n">{cz ? sk("Ks") : "Qty"}</th><th className="n">{cz ? sk("Příjem") : "Proceeds"}</th><th className="n">{cz ? sk("Výdaj") : "Cost"}</th><th className="n">{cz ? sk("Výsledek") : "Result"}</th><th>{cz ? sk("3 roky") : "3 yrs"}</th></tr></thead>
          <tbody>{r.sales.map((s, i) => (
            <tr key={i}><td>{d(s.open)}</td><td>{d(s.close)}</td><td><b>{s.ticker}</b></td><td>{bname(s.brokerId)}</td><td className="n">{fmtNum(s.qty, lang, 4)}</td><td className="n">{czk(s.proceeds)}</td><td className="n">{czk(s.cost)}</td><td className="n">{czk(s.result)}</td><td>{s.exempt ? (cz ? sk("ano") : "yes") : (cz ? sk("ne") : "no")}</td></tr>
          ))}</tbody>
        </table>
      </>}
      <p className="tp-note">{rateNote(r, cz)} {cz ? sk("Orientační podklad sestavený z nahraných výpisů brokerů – nejde o daňové poradenství. Údaje si ověřte s ročním daňovým výpisem od brokera, případně s daňovým poradcem.") : "Informational only, not tax advice."}</p>
    </div>
  );
}

// 🪙 Crypto sales: from 2025 their own 100 000 CZK limit and 3-year test, apart from shares.
function CryptoTax({ c, year, lang, czk, print = false }) {
  const cz = lang !== "en";
  if (!c?.sales?.length) return null;
  const taxable = c.sales.filter((s) => !s.exempt);
  const coins = [...new Set(c.sales.map((s) => s.ticker))].join(", ");
  const body = !c.rules ? (
    <p>ℹ️ {cz ? sk`Prodeje kryptoměn (${coins}): příjmy ${czk(c.proceedsAll)}, výsledek ${czk(c.resultAll)}. Pro roky před ${CRYPTO_RULES_FROM} neplatil u kryptoměn limit 100 000 Kč ani časový test – zdanění ověřte s daňovým poradcem.` : `Crypto sales (${coins}): income ${czk(c.proceedsAll)}, result ${czk(c.resultAll)}. Before ${CRYPTO_RULES_FROM} the 100,000 CZK limit and the 3-year test did not apply to crypto.`}</p>
  ) : !taxable.length ? (
    <p>✅ {cz ? sk("Všechny prodeje kryptoměn splnily časový test (držba přes 3 roky) – jsou osvobozené.") : "All crypto sales passed the 3-year test."}</p>
  ) : c.underLimit ? (
    <p>✅ {cz ? sk`Příjmy z prodeje kryptoměn (${coins}) jsou ${czk(c.proceedsTaxable)} – do limitu ${czk(YEAR_LIMIT_CZK)}, takže jsou osvobozené a do přiznání je neuvádíte. Kryptoměny mají vlastní limit, odděleně od akcií.` : `Crypto income ${czk(c.proceedsTaxable)} – within the ${czk(YEAR_LIMIT_CZK)} limit (separate from shares), exempt.`}</p>
  ) : (
    <>
      <p>📝 {cz ? sk`Příjmy z prodeje kryptoměn (${czk(c.proceedsTaxable)}) přesáhly limit ${czk(YEAR_LIMIT_CZK)} – uvedete je v příloze č. 2 (ostatní příjmy podle § 10):` : `Crypto income ${czk(c.proceedsTaxable)} is over the ${czk(YEAR_LIMIT_CZK)} limit – report it (§ 10):`}</p>
      <div className={print ? "" : "tr-boxes"}>
        <div><span>{cz ? sk("Příjmy") : "Income"}</span> <b>{czk(c.proceedsTaxable)}</b></div>
        <div><span>{cz ? sk("Výdaje") : "Expenses"}</span> <b>{czk(c.costTaxable)}</b></div>
        <div><span>{cz ? sk("Rozdíl") : "Difference"}</span> <b className={tone(c.resultTaxable)}>{fmtSignedMoney(c.resultTaxable, "CZK", lang, 0)}</b></div>
      </div>
      {!print && <TaxEstimate result={c.resultTaxable} cz={cz} />}
    </>
  );
  return (
    <div className={print ? "" : "tr-div tr-crypto"}>
      {!print && <b>🪙 {cz ? sk`Kryptoměny ${year}` : `Crypto ${year}`}</b>}
      {body}
      {!print && <p className="muted tiny">{cz ? sk("Nákupní ceny jsou spočítané z výpisu metodou FIFO, částky v eurech a dolarech převedené jednotným kurzem. Orientační údaj, nejde o daňové poradenství.") : "Purchase prices from the statement (FIFO), EUR/USD converted at the unified rate. Informational, not tax advice."}</p>}
    </div>
  );
}

// Dividends by country: what goes into the tax return and how much may be left to pay in CZ.
function DivCountries({ d, lang, czk, print = false }) {
  const cz = lang !== "en";
  const foreign = d.countries.filter((c) => !c.domestic), home = d.countries.find((c) => c.domestic);
  if (!d.countries.length) return d.listKnown ? null : <p className={print ? "tp-note" : "muted small tr-dnote"}>{cz ? sk("Rozpis po státech a výpočet daně uvidíte po novém nahrání výpisu (XTB, Trading 212, eToro, CSV z Revolutu).") : "Re-upload statements for a breakdown by country."}</p>;
  const name = (c) => sk(COUNTRY_NAMES[c] || c);
  const top = (c) => Object.entries(c.tickers).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 6).join(", ");
  return (
    <div className={print ? "" : "tr-dc"}>
      {!print && (
        <p className={`tr-dverdict ${d.toPay > 0.5 ? "todo" : "ok"}`}>
          {d.toPay > 0.5
            ? `📝 ${cz ? sk`Odhad daně k doplacení v ČR: ${czk(d.toPay)}` : `Czech tax to pay: ${czk(d.toPay)}`}`
            : `✅ ${cz ? sk("V zahraničí už vám srazili 15 % nebo víc – v ČR by se nemělo nic doplácet. Dividendy ale do přiznání uvést musíte.") : "Enough tax withheld abroad – nothing more to pay in CZ."}`}
        </p>
      )}
      {foreign.length > 0 && (
        <div className="table-wrap">
          <table className={print ? "tp-list" : "positions tr-table"}>
            <thead><tr>
              <th>{cz ? sk("Stát") : "Country"}</th><th className={print ? "n" : "num"}>{cz ? sk("Hrubě") : "Gross"}</th><th className={print ? "n" : "num"}>{cz ? sk("Sraženo") : "Withheld"}</th>
              <th className={print ? "n" : "num"}>{cz ? sk("Lze započíst") : "Credit"}</th><th className={print ? "n" : "num"}>{cz ? sk("Daň ČR 15 %") : "CZ tax 15 %"}</th><th className={print ? "n" : "num"}>{cz ? sk("Doplatit") : "To pay"}</th>
            </tr></thead>
            <tbody>{foreign.map((c) => (
              <tr key={c.country}>
                <td><b>{name(c.country)}</b>{c.est ? " *" : ""}<div className={print ? "" : "muted small"} style={print ? { fontSize: "7.5pt", color: "#666" } : undefined}>{top(c)}</div></td>
                <td className={print ? "n" : "num"}>{czk(c.gross)}</td>
                <td className={print ? "n" : "num"}>{czk(c.tax)}{c.overWithheld ? " ⚠️" : ""}</td>
                <td className={print ? "n" : "num"}>{czk(c.credit)}</td>
                <td className={print ? "n" : "num"}>{czk(c.czTax)}</td>
                <td className={print ? "n" : "num"}><b>{czk(c.toPay)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className={print ? "tp-note" : "muted small tr-dnote"}>
        {cz ? <>{sk("Zahraniční dividendy se uvádějí v ")}<b>{sk("hrubé výši")}</b>, <b>{sk("za každý stát zvlášť")}</b>{sk(", v příloze č. 4 (samostatný základ daně podle § 16a, sazba 15 %) – i když se nic nedoplácí. Zahraniční daň si lze započíst nejvýše do 15 % z hrubé dividendy (u USA platí 15 % při podepsaném formuláři W-8BEN).")}{foreign.some((c) => c.overWithheld) && <>{sk(" ⚠️ Někde vám srazili víc než 15 % (např. Německo, Švýcarsko, Irsko) – rozdíl se v ČR nezapočte, lze o něj případně požádat přímo v dané zemi.")}</>}
          {foreign.some((c) => c.est) && <>{sk(" * Revolut uvádí jen čistou částku – hrubá dividenda a daň jsou dopočtené (u USA 15 %).")}</>}
          {home && <>{sk(" České dividendy (")}{czk(home.gross)}{sk(") už jsou zdaněné srážkou v ČR a do přiznání se neuvádějí.")}</>}
          {" "}{sk("Některé smlouvy o zamezení dvojího zdanění dovolují započíst méně než 15 % – v případě pochybností se poraďte s daňovým poradcem.")}</> : "Informational only."}
      </p>
    </div>
  );
}

// "Daňový archiv": saved yearly reports – the numbers as they were when the tax return was filed.
function TaxArchive({ archive, lang, czk, onSave, onPdf, onDelete, canSave, year }) {
  const cz = lang !== "en";
  const list = [...archive].sort((a, b) => b.year - a.year || String(b.savedAt).localeCompare(String(a.savedAt)));
  const sum = (x) => {
    const r = x.r || {}, parts = [];
    if (r.sales?.length) parts.push(r.underLimit || !r.sales.some((s) => !s.exempt) ? (cz ? sk("prodeje osvobozené") : "sales exempt") : `${cz ? sk("prodeje: rozdíl") : "sales"} ${czk(r.resultTaxable)}`);
    if (r.dividends?.gross > 0) parts.push(`${cz ? sk("dividendy") : "dividends"} ${czk(r.dividends.gross)}${r.dividends.toPay > 0.5 ? ` · ${cz ? sk("doplatit") : "to pay"} ${czk(r.dividends.toPay)}` : ""}`);
    return parts.join(" · ") || (cz ? sk("bez prodejů a dividend") : "no sales or dividends");
  };
  return (
    <div className="tr-arch">
      <div className="tr-arch-head">
        <b>🗂️ {cz ? sk("Daňový archiv") : "Tax archive"}</b>
        {canSave && <button className="btn small secondary" onClick={onSave}>💾 {cz ? sk`Uložit rok ${year} do archivu` : `Save ${year}`}</button>}
      </div>
      {!list.length
        ? <p className="muted small" style={{ margin: "4px 0 0" }}>{cz ? sk("Zatím prázdný. Až budete podávat přiznání, uložte si podklady – zůstanou přesně tak, jak byly, i když později nahrajete nové výpisy. PDF si z nich vytvoříte kdykoli, i na jiném zařízení.") : "Empty so far."}</p>
        : <ul className="tr-arch-list">{list.map((x) => (
          <li key={x.id}>
            <div><b>{cz ? sk`Rok ${x.year}` : x.year}</b> <span className="muted small">· {cz ? sk("uloženo") : "saved"} {fmtDate(x.savedAt, lang)}</span><div className="muted small">{sum(x)}</div></div>
            <div className="tr-arch-btns">
              <button className="btn small" onClick={() => onPdf(x)}>📄 PDF</button>
              <button className="btn small secondary" onClick={() => onDelete(x)} aria-label={cz ? sk("Smazat") : "Delete"}>🗑️</button>
            </div>
          </li>
        ))}</ul>}
    </div>
  );
}
