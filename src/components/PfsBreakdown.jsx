// Details under the portfolio summary tiles: "Uzavřené obchody" (closed trades by stock, each trade on tap)
// and "Celkový výsledek" (how the overall result adds up: winners vs losers, open vs closed).
import { useMemo, useState } from "react";
import { taxReport, taxYears, YEAR_LIMIT_CZK } from "../lib/tax.js";
import { fxRate } from "../data/provider.js";
import { fmtMoney, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const base = (t) => String(t || "?").replace(/\.(US)$/i, "");

export default function PfsBreakdown({ mode, rows = [], accs = [], baseCcy, lang, onClose, portfolio, taxLocked = false, year, realisedAll }) {
  const cz = lang !== "en";
  const [allYears, setAllYears] = useState(false); // closed-trades list: this year (default) or all years
  const tradesAll = useMemo(() => accs.flatMap(([, acc]) => {
    const k = fxRate(acc.accountCurrency, baseCcy);
    return (acc.trades || []).filter((x) => Number.isFinite(x.pl)).map((x) => ({ ...x, plB: x.pl * k }));
  }), [accs, baseCcy]);
  const yearTrades = useMemo(() => (year ? tradesAll.filter((x) => String(x.closeTime || "").slice(0, 4) === String(year)) : tradesAll), [tradesAll, year]);
  const m = (v) => fmtMoney(v, baseCcy, lang, 0), sm = (v) => fmtSignedMoney(v, baseCcy, lang, 0);
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { day: "numeric", month: "numeric", year: "2-digit" }) : "—");
  const sum = (a) => a.reduce((t, x) => t + x, 0);

  if (mode === "closed") {
    const trades = allYears ? tradesAll : yearTrades;
    const by = new Map();
    for (const x of trades) { const t = base(x.ticker); const g = by.get(t) || { t, name: x.name || t, list: [] }; g.list.push(x); by.set(t, g); }
    const groups = [...by.values()].map((g) => ({ ...g, pl: sum(g.list.map((x) => x.plB)), win: g.list.filter((x) => x.plB > 0).length }))
      .sort((a, b) => b.pl - a.pl);
    return (
      <div className="pfs-detail">
        <div className="pfs-dhead"><b>{cz ? sk("Uzavřené obchody podle akcií") : "Closed trades by stock"}</b>
          {year && <div className="seg pfs-yr"><button className={!allYears ? "active" : ""} onClick={() => setAllYears(false)}>{year}</button><button className={allYears ? "active" : ""} onClick={() => setAllYears(true)}>{cz ? sk("Všechny roky") : "All years"}</button></div>}
          <button className="wl-x" onClick={onClose} aria-label="×">×</button></div>
        {groups.length > 0 && (() => { const up = trades.filter((x) => x.plB > 0), dn = trades.filter((x) => x.plB < 0); return (
          <div className="small pfs-csum">{cz ? sk`${trades.length} obchodů` : `${trades.length} trades`} · <span className="up">{cz ? sk`${up.length} ziskových` : `${up.length} won`} {sm(sum(up.map((x) => x.plB)))}</span> · <span className="down">{cz ? sk`${dn.length} ztrátových` : `${dn.length} lost`} {sm(sum(dn.map((x) => x.plB)))}</span> · <b className={tone(sum(trades.map((x) => x.plB)))}>{cz ? sk("rozdíl") : "net"} {sm(sum(trades.map((x) => x.plB)))}</b></div>); })()}
        {!groups.length ? <p className="muted small">{cz ? sk("Zatím žádné uzavřené obchody.") : "No closed trades yet."}</p> : (
          <div className="pfs-dlist">
            {groups.map((g) => (
              <details key={g.t} className="pfs-group">
                <summary>
                  <span className="pfs-tk"><b>{g.t}</b><small className="muted">{g.name !== g.t ? g.name : ""}</small></span>
                  <span className="muted small">{cz ? sk`${g.list.length}× · ${g.win} v plusu` : `${g.list.length}× · ${g.win} won`}</span>
                  <b className={tone(g.pl)}>{sm(g.pl)}</b>
                </summary>
                <ul>{[...g.list].sort((a, b) => String(b.closeTime).localeCompare(String(a.closeTime))).map((x, i) => (
                  <li key={i}>
                    <span className="muted">{day(x.openTime)} → {day(x.closeTime)}</span>
                    <span>{Number.isFinite(x.qty) ? `${+x.qty.toFixed(4)} ${cz ? sk("ks") : "sh"}` : ""}{Number.isFinite(x.openPrice) && Number.isFinite(x.closePrice) ? ` · ${+x.openPrice.toFixed(2)} → ${+x.closePrice.toFixed(2)} ${x.currency || ""}` : ""}{x.dir === "short" ? " · short" : ""}</span>
                    <b className={tone(x.plB)}>{sm(x.plB)}</b>
                  </li>
                ))}</ul>
              </details>
            ))}
          </div>
        )}
        <p className="muted tiny">{cz ? sk("Výsledky jsou po poplatcích a přepočtené kurzem na zobrazenou měnu. Klepnutím na akcii uvidíte jednotlivé obchody.") : "After fees, converted to the display currency. Tap a stock to see each trade."}</p>
      </div>
    );
  }

  // overall (this year's closed trades + open positions now); all years in the box at the bottom
  const trades = yearTrades;
  const open = rows.filter((r) => Number.isFinite(r.plAcc));
  const oUp = open.filter((r) => r.plAcc > 0), oDn = open.filter((r) => r.plAcc < 0);
  const cUp = trades.filter((x) => x.plB > 0), cDn = trades.filter((x) => x.plB < 0);
  const o = { up: sum(oUp.map((r) => r.plAcc)), dn: sum(oDn.map((r) => r.plAcc)) };
  const c = { up: sum(cUp.map((x) => x.plB)), dn: sum(cDn.map((x) => x.plB)) };
  const oTot = o.up + o.dn, cTot = c.up + c.dn;
  const winRate = trades.length ? Math.round((cUp.length / trades.length) * 100) : null;
  const row = (label, n, v, cls) => <div className="pfs-line"><span>{label}{n != null && <small className="muted"> · {n}×</small>}</span><b className={cls ?? tone(v)}>{sm(v)}</b></div>;
  return (
    <div className="pfs-detail">
      <div className="pfs-dhead"><b>{cz ? sk("Jak se skládá celkový výsledek") : "How the overall result adds up"}{year && tradesAll.length ? ` ${year}` : ""}</b><button className="wl-x" onClick={onClose} aria-label="×">×</button></div>
      <div className="pfs-cols">
        <div className="pfs-box">
          <div className="pfs-ttl">📂 {cz ? sk("Otevřené pozice (zatím na papíře)") : "Open positions (on paper)"}</div>
          {row(cz ? sk("V plusu") : "In profit", oUp.length, o.up)}
          {row(cz ? sk("V mínusu") : "In loss", oDn.length, o.dn)}
          <div className="pfs-sum">{row(cz ? sk("Celkem otevřené") : "Open total", null, oTot)}</div>
        </div>
        {tradesAll.length > 0 && <div className="pfs-box">
          <div className="pfs-ttl">✅ {cz ? sk("Uzavřené obchody (skutečně vydělané)") : "Closed trades (realised)"}{year ? ` ${year}` : ""}</div>
          {row(cz ? sk("Ziskové obchody") : "Winning trades", cUp.length, c.up)}
          {row(cz ? sk("Ztrátové obchody") : "Losing trades", cDn.length, c.dn)}
          <div className="pfs-sum">{row(cz ? sk("Celkem uzavřené") : "Closed total", null, cTot)}</div>
          {winRate != null && <div className="muted small">{cz ? sk`Úspěšnost: ${winRate} % obchodů v plusu` : `Win rate: ${winRate} %`}</div>}
        </div>}
      </div>
      <div className="pfs-total">
        <span>{cz ? sk("Celkový výsledek") : "Overall result"} = {sm(oTot)} {cz ? sk("(otevřené)") : "(open)"}{tradesAll.length ? ` ${cTot < 0 ? "−" : "+"} ${m(Math.abs(cTot))} ${cz ? sk("(uzavřené)") : "(closed)"}${year ? ` ${year}` : ""}` : ""}</span>
        <b className={tone(oTot + cTot)}>{sm(oTot + cTot)}</b>
      </div>
      {year && tradesAll.length > 0 && (() => {
        const all = Number.isFinite(realisedAll) ? realisedAll : sum(tradesAll.map((x) => x.plB));
        const ys = [...new Set(tradesAll.map((x) => String(x.closeTime || "").slice(0, 4)).filter(Boolean))].sort();
        return (
          <div className="pfs-box pfs-all">
            <div className="pfs-ttl">📚 {cz ? sk("Za všechny roky") : "All years"} <small className="muted">({ys.length > 1 ? `${ys[0]}–${ys[ys.length - 1]}` : ys[0]})</small></div>
            {row(cz ? sk("Uzavřené obchody celkem") : "Closed trades total", tradesAll.length, all)}
            {row(cz ? sk("Otevřené pozice teď") : "Open positions now", null, oTot)}
            <div className="pfs-sum">{row(cz ? sk("Celkový výsledek za všechny roky") : "Overall, all years", null, all + oTot)}</div>
          </div>
        );
      })()}
      {portfolio && <TaxPart portfolio={portfolio} lang={lang} locked={taxLocked} />}
      <p className="muted tiny">{cz ? sk("Otevřené pozice se mění s cenou – zisk nebo ztráta je skutečná až po prodeji. Uzavřené obchody jsou po poplatcích.") : "Open positions change with the price; closed trades are after fees."}</p>
    </div>
  );
}

// tax on this year's sales (CZ rules: 3-year time test, 100 000 Kč yearly limit) + the PDF for the tax return
function TaxPart({ portfolio, lang, locked }) {
  const cz = lang !== "en";
  const years = useMemo(() => {
    const ys = taxYears(portfolio), now = new Date().getFullYear();
    return [...new Set([now, ...ys])].sort((a, b) => b - a).slice(0, 6);
  }, [portfolio]);
  const [year, setYear] = useState(() => (taxReport(portfolio, years[0]).sales.length ? years[0] : years[1] ?? years[0]));
  const [msg, setMsg] = useState("");
  const r = useMemo(() => taxReport(portfolio, year), [portfolio, year]);
  const czk = (v) => fmtMoney(v, "CZK", lang, 0), sczk = (v) => fmtSignedMoney(v, "CZK", lang, 0);
  const exempt = r.sales.filter((x) => x.exempt), taxable = r.sales.filter((x) => !x.exempt);
  const tax = !r.underLimit && r.resultTaxable > 0 ? r.resultTaxable * 0.15 : 0;
  const pdf = () => {
    const detail = { year, handled: false };
    window.dispatchEvent(new CustomEvent("ea-tax-pdf", { detail }));
    if (!detail.handled) setMsg(cz ? sk("PDF stáhnete v části „Podklady k daňovému přiznání“ níže na stránce (v přehledu Moje akcie).") : "Download the PDF in the tax section below.");
  };
  return (
    <div className="pfs-box pfs-tax">
      <div className="pfs-ttl pfs-taxhead">🧾 {cz ? sk("Daň z prodejů za rok") : "Tax on sales in"}
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label={cz ? sk("Rok") : "Year"}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
      </div>
      {!r.sales.length ? <p className="muted small" style={{ margin: 0 }}>{cz ? sk("V tomto roce žádné prodeje.") : "No sales this year."}</p> : (<>
        <div className="pfs-line"><span>{cz ? sk("Osvobozeno časovým testem (drženo 3+ roky)") : "Exempt – held 3+ years"}<small className="muted"> · {exempt.length}×</small></span><b className="muted">{czk(r.proceedsExempt)}</b></div>
        <div className="pfs-line"><span>{cz ? sk("Prodeje mimo časový test – příjem") : "Other sales – proceeds"}<small className="muted"> · {taxable.length}×</small></span><b>{czk(r.proceedsTaxable)}</b></div>
        <div className="pfs-line"><span>{cz ? sk("Zisk / ztráta z těchto prodejů") : "Result of these sales"}</span><b className={tone(r.resultTaxable)}>{sczk(r.resultTaxable)}</b></div>
        <div className={`pfs-taxres ${r.underLimit ? "ok" : tax > 0 ? "pay" : "ok"}`}>
          {r.underLimit
            ? (cz ? sk`✅ Příjem z prodejů je pod limitem ${czk(YEAR_LIMIT_CZK)} – nic nedaníte a do přiznání to neuvádíte.` : `✅ Under the ${czk(YEAR_LIMIT_CZK)} limit – nothing to tax.`)
            : tax > 0
              ? <>{cz ? sk("⚠️ Limit 100 000 Kč je překročen – zisk se daní. Odhad daně 15 %:") : "⚠️ Over the limit – estimated 15 % tax:"} <b>≈ {czk(tax)}</b></>
              : (cz ? sk("ℹ️ Limit je překročen, ale prodeje skončily ve ztrátě – daň vychází 0 Kč. Prodeje se uvádějí v příloze č. 2.") : "ℹ️ Over the limit but at a loss – no tax.")}
        </div>
      </>)}
      {r.dividends.known && r.dividends.gross > 0 && <div className="pfs-line"><span>{cz ? sk("Zahraniční dividendy hrubě · daň k doplacení") : "Foreign dividends · tax to pay"}</span><b>{czk(r.dividends.gross)} · {czk(r.dividends.toPay)}</b></div>}
      <div className="pfs-taxbtn">
        <button className="btn small" onClick={pdf}>{locked ? "🔒" : "📄"} {cz ? sk`Stáhnout podklady k dani ${year} (PDF)` : `Download tax summary ${year} (PDF)`}</button>
      </div>
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
      <p className="muted tiny" style={{ margin: 0 }}>{cz ? sk("Orientační výpočet podle výpisů od brokerů (daň 15 %, u velmi vysokých příjmů 23 %). Není to daňové poradenství – před podáním si čísla ověřte.") : "Indicative only, not tax advice."}</p>
    </div>
  );
}
