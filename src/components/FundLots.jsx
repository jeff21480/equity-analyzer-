// Detail of a fund / bond without a market price (Erste Premier…): value from the statement,
// purchases typed in by hand (date, units, amount paid, entry fee), the 3-year tax test of each
// purchase, and the costs (entry fees, the fund's yearly fee TER, account fees from the statements).
// The bank's "Přehled portfolia" has no purchase dates, so they are filled in here and kept
// when a newer statement is uploaded.
import { useState } from "react";
import { fmtDate, fmtMoney, fmtNum, fmtPct, fmtQty, parseNum, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const DAY = 86400000;
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
// end of the 3-year test: the same day 3 years later (Czech rule: held MORE than 3 years → the next day is free)
export function timeTestEnd(dateIso) {
  const d = String(dateIso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const [y, m, dd] = d.split("-").map(Number);
  const end = new Date(Date.UTC(y + 3, m - 1, dd));
  if (end.getUTCMonth() !== m - 1) end.setUTCDate(0); // 29 Feb → 28 Feb
  end.setUTCDate(end.getUTCDate() + 1);
  return end.toISOString().slice(0, 10);
}
export function TimeTest({ date, lang }) {
  const end = timeTestEnd(date);
  if (!end) return <span className="muted">—</span>;
  const days = Math.ceil((new Date(end + "T00:00:00Z") - new Date(todayIso() + "T00:00:00Z")) / DAY);
  if (days <= 0) return <span className="up tt-ok">✓ {lang === "en" ? "passed" : sk("splněn")}</span>;
  return <span className="tt-wait">{lang === "en" ? "from" : sk("od")} {fmtDate(end, lang)}<small className="muted"> · {lang === "en" ? `in ${days} d` : sk`za ${days} dní`}</small></span>;
}

export default function FundLots({ holding, price, lang, onEdit }) {
  const cz = lang !== "en";
  const ccy = holding.currency;
  const [form, setForm] = useState(null);
  const [err, setErr] = useState("");
  const [terIn, setTerIn] = useState(Number.isFinite(holding.ter) ? String(holding.ter).replace(".", cz ? "," : ".") : "");
  const value = holding.qty * price, cost = holding.qty * holding.avgPrice, pl = value - cost;
  const lots = [...(holding.lots || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const lotQty = lots.reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const fees = lots.reduce((s, l) => s + (Number(l.fee) || 0), 0);
  const ter = holding.ter;
  const terYear = Number.isFinite(ter) ? (value * ter) / 100 : NaN;
  const acctFees = (holding.accountFees || []).filter((f) => f.date >= new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10));
  const acctYear = acctFees.reduce((s, f) => s + f.amount, 0);
  const isBond = holding.category === "BOND";
  const unit = isBond ? (cz ? sk("ks") : "pcs") : cz ? sk("podílů") : "units";

  const save = () => {
    const qty = parseNum(form.qty), amount = parseNum(form.amount), fee = form.fee.trim() ? parseNum(form.fee) : 0;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || form.date > todayIso()) return setErr(cz ? sk("Zadejte datum nákupu.") : "Enter the purchase date.");
    if (!(qty > 0)) return setErr(cz ? sk("Zadejte počet kusů / podílů.") : "Enter the number of units.");
    if (!(amount > 0)) return setErr(cz ? sk("Zadejte, kolik jste za nákup zaplatili (bez poplatku).") : "Enter the amount paid (without the fee).");
    if (!(fee >= 0)) return setErr(cz ? sk("Poplatek musí být číslo.") : "The fee must be a number.");
    const lot = { date: `${form.date}T12:00:00.000Z`, qty, price: amount / qty, fee: fee || 0, side: "BUY", hand: true, fill: true, id: Date.now().toString(36) };
    onEdit((p) => ({ ...p, lots: [...(p.lots || []), lot] }));
    setForm(null); setErr("");
  };
  const remove = (l) => onEdit((p) => ({ ...p, lots: (p.lots || []).filter((x) => !(x.fill && (x.id ? x.id === l.id : x.date === l.date && x.qty === l.qty))) }));
  const saveTer = () => {
    const v = terIn.trim() ? parseNum(terIn) : NaN;
    onEdit((p) => ({ ...p, ter: Number.isFinite(v) && v >= 0 && v < 10 ? v : undefined }));
  };

  return (
    <div className="panel mybuys fundlots" style={{ marginTop: 14 }}>
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h3 className="card-title" style={{ margin: 0 }}>{cz ? sk("Moje pozice") : "My position"}</h3>
        <div className="mb-brokers">{holding.brokers.map((b) => <span key={b} className="broker-chip">{b}</span>)}</div>
      </div>
      <div className="mybuys-stats">
        <div><span>{isBond ? (cz ? sk("Kusů") : "Pieces") : cz ? sk("Podílů") : "Units"}</span><b>{fmtQty(holding.qty, lang, 4)}</b></div>
        <div><span>{cz ? sk("Průměrná nákupní cena") : "Average buy price"}</span><b>{fmtMoney(holding.avgPrice, ccy, lang, holding.avgPrice < 10 ? 4 : 2)}</b></div>
        <div><span>{cz ? sk("Investováno") : "Invested"}</span><b>{fmtMoney(cost, ccy, lang, 0)}</b></div>
        <div><span>{cz ? sk("Hodnota dle výpisu") : "Value (statement)"}</span><b>{fmtMoney(value, ccy, lang, 0)}</b></div>
        <div><span>{cz ? sk("Výsledek") : "Result"}</span><b className={tone(pl)}>{Number.isFinite(pl) ? `${pl >= 0 ? "+" : "−"}${fmtMoney(Math.abs(pl), ccy, lang, 0)}` : "—"} <small>{fmtPct((pl / cost) * 100, lang, 1)}</small></b></div>
        {holding.maturity && <div><span>{cz ? sk("Splatnost") : "Maturity"}</span><b>{fmtDate(holding.maturity, lang)}</b></div>}
        {holding.paidIncome > 0 && <div><span>{isBond ? (cz ? sk("Vyplacené kupony (12 m.)") : "Coupons paid (12 m)") : cz ? sk("Vyplacené dividendy (12 m.)") : "Dividends paid (12 m)"}</span><b className="up">{fmtMoney(holding.paidIncome, ccy, lang, 0)}</b></div>}
      </div>
      <p className="muted tiny" style={{ margin: "8px 0 0" }}>
        {holding.isin && <>ISIN {holding.isin} · </>}
        {cz ? sk("Cena se neobchoduje na burze – hodnota je z výpisu banky") : "Not traded on an exchange – value from the bank statement"}{holding.reportDate ? ` ${cz ? sk("ke dni") : "as of"} ${fmtDate(holding.reportDate, lang)}` : ""}.
      </p>

      <h4 className="fl-h">{cz ? sk("Nákupy a časový test") : "Purchases and the 3-year test"}</h4>
      {lots.length > 0 ? (
        <ul className="fl-lots">
          {lots.map((l, i) => {
            const lc = l.qty * l.price, lv = l.qty * price;
            return (
              <li key={l.id || i}>
                <div className="fl-l1">
                  <b>{fmtDate(String(l.date).slice(0, 10), lang)}</b>
                  <TimeTest date={l.date} lang={lang} />
                  {l.fill && <button className="wl-x fl-del" title={cz ? sk("Smazat nákup") : "Delete"} onClick={() => remove(l)}>×</button>}
                </div>
                <div className="fl-l2 muted small">
                  {fmtQty(l.qty, lang, 3)} {unit} × {fmtMoney(l.price, ccy, lang, l.price < 10 ? 4 : 2)} = {fmtMoney(lc, ccy, lang, 0)}{l.fee ? ` · ${cz ? sk("poplatek") : "fee"} ${fmtMoney(l.fee, ccy, lang, 0)}` : ""}
                </div>
                <div className="fl-l2 small">{cz ? sk("Teď") : "Now"} <b className={tone(lv - lc)}>{fmtMoney(lv, ccy, lang, 0)} ({fmtPct(((lv - lc) / lc) * 100, lang, 1)})</b></div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted small">{cz ? sk("Výpis „Přehled portfolia“ neobsahuje data nákupů. Doplňte je – najdete je v Georgi v historii pokynů / obchodů, nebo na potvrzeních o nákupu. Pak aplikace ukáže, kdy u každého nákupu skončí časový test.") : "The statement has no purchase dates. Add them – George shows them in the order history or on the purchase confirmations. Then each purchase shows when its 3-year test ends."}</p>
      )}
      {lots.length > 0 && Math.abs(lotQty - holding.qty) > Math.max(1e-6, holding.qty * 1e-6) && (
        <p className="hint-box">{lotQty < holding.qty
          ? (cz ? sk`Doplněno ${fmtQty(lotQty, lang, 3)} z ${fmtQty(holding.qty, lang, 3)} ${unit} – u zbytku ještě chybí datum nákupu.` : `${fmtQty(lotQty, lang, 3)} of ${fmtQty(holding.qty, lang, 3)} ${unit} filled in – the rest still has no purchase date.`)
          : (cz ? sk`Zadané nákupy (${fmtQty(lotQty, lang, 3)}) jsou víc, než kolik je teď na výpisu (${fmtQty(holding.qty, lang, 3)}) – část už byla prodaná, nebo je nákup zadaný dvakrát.` : `The purchases (${fmtQty(lotQty, lang, 3)}) are more than the statement holds (${fmtQty(holding.qty, lang, 3)}) – some were sold, or a purchase is entered twice.`)}</p>
      )}
      {form ? (
        <div className="fl-form">
          <label>{cz ? sk("Datum nákupu") : "Date"}<input type="date" value={form.date} max={todayIso()} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <label>{isBond ? (cz ? sk("Počet kusů") : "Pieces") : cz ? sk("Počet podílů") : "Units"}<input inputMode="decimal" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} placeholder={isBond ? "1" : "41 000"} /></label>
          <label>{cz ? sk(`Zaplaceno (${ccy}, bez poplatku)`) : `Amount paid (${ccy}, w/o fee)`}<input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="50 000" /></label>
          <label>{cz ? sk(`Vstupní poplatek (${ccy})`) : `Entry fee (${ccy})`}<input inputMode="decimal" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} placeholder="0" /></label>
          {err && <div className="down small">{err}</div>}
          <div className="fl-btns">
            <button className="btn small" onClick={save}>{cz ? sk("Uložit nákup") : "Save"}</button>
            <button className="btn secondary small" onClick={() => { setForm(null); setErr(""); }}>{cz ? sk("Zrušit") : "Cancel"}</button>
          </div>
        </div>
      ) : (
        <button className="pf-addbuy-btn fl-add" onClick={() => setForm({ date: "", qty: "", amount: "", fee: "" })}>➕ {cz ? sk("Doplnit nákup (datum, počet, cena, poplatek)") : "Add a purchase (date, units, price, fee)"}</button>
      )}

      <h4 className="fl-h">{cz ? sk("Náklady") : "Costs"}</h4>
      <div className="fl-costs">
        <div className="pfs-line"><span>{cz ? sk("Vstupní poplatky (ze zadaných nákupů)") : "Entry fees (from the purchases)"}</span><b>{fees ? fmtMoney(fees, ccy, lang, 0) : "—"}</b></div>
        {!isBond && (
          <div className="pfs-line fl-ter">
            <span>{cz ? sk("Roční poplatek fondu (TER / průběžné náklady)") : "Fund's yearly fee (TER / ongoing charges)"}
              <small className="muted"> · {cz ? sk("najdete v dokumentu „Sdělení klíčových informací“ (KID) fondu") : "see the fund's Key Information Document (KID)"}</small></span>
            <span className="fl-ter-in"><input inputMode="decimal" value={terIn} onChange={(e) => setTerIn(e.target.value)} onBlur={saveTer} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder="1,5" /> % {Number.isFinite(terYear) && <b>≈ {fmtMoney(terYear, ccy, lang, 0)} {cz ? sk("ročně") : "/ year"}</b>}</span>
          </div>
        )}
        {holding.accountFees?.length > 0 && (
          <div className="pfs-line"><span>{cz ? sk("Vedení účtu za 12 měsíců (celý účet, z výpisů)") : "Account fees, last 12 months (whole account)"}<small className="muted"> · {acctFees.map((f) => `${fmtDate(f.date, lang)} ${fmtNum(f.amount, lang, 2)}`).join(", ")}</small></span><b>{fmtMoney(acctYear, "CZK", lang, 2)}</b></div>
        )}
        {Number.isFinite(terYear) && <p className="muted tiny">{cz ? sk("Roční poplatek fondu se neplatí zvlášť – fond si ho strhává průběžně z majetku, takže už je započtený v ceně podílu (a tedy i ve výsledku výše).") : "The fund's yearly fee is not paid separately – it is taken from the fund's assets, so it is already in the unit price (and in the result above)."}</p>}
      </div>
    </div>
  );
}
