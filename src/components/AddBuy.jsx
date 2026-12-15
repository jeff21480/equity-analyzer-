// "➕ Přidat nákup": add a purchase by hand to one of the brokers (or to "Ručně"), without uploading a statement.
// An existing position gets the shares added and a new average price; otherwise a new position is created.
// The next statement from that broker replaces the hand-made entry (it already contains the purchase).
import { useMemo, useState } from "react";
import { parseNum } from "../lib/format.js";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { brokerOrder } from "../lib/brokerUi.js";
import { sk } from "../lib/tr.js";

const CCYS = ["USD", "EUR", "CZK", "GBP"];
const norm = (s) => String(s || "").toUpperCase().replace(/\s/g, "");
const bare = (s) => norm(s).replace(/\.(US|DE|NL|FR|UK|L|PR|CZ|IT|ES)$/, "");
const guessCcy = (tk) => (/\.(DE|NL|FR|IT|ES|PA|AS|MI|MC)$/.test(tk) ? "EUR" : /\.(L|UK)$/.test(tk) ? "GBP" : /\.(PR|CZ)$/.test(tk) ? "CZK" : "USD");
const sameTicker = (x, tk) => norm(x.ticker) === tk || norm(x.brokerSymbol) === tk || bare(x.ticker) === bare(tk) || bare(x.brokerSymbol) === bare(tk);

export function addBuyTo(p, brokerId, { ticker, qty, price, currency, date }) {
  const tk = norm(ticker);
  const acc = p.brokers?.[brokerId] || { accountCurrency: "CZK", positions: [], importedAt: new Date().toISOString() };
  const lot = { date: `${date}T12:00:00.000Z`, qty, price, side: "BUY", hand: true };
  const i = (acc.positions || []).findIndex((x) => sameTicker(x, tk));
  let positions;
  if (i >= 0) {
    const x = acc.positions[i];
    const nq = x.qty + qty;
    const avg = Number.isFinite(x.avgPrice) ? (x.avgPrice * x.qty + price * qty) / nq : NaN; // unknown old price → still unknown
    const k = fxRate(x.currency || currency, acc.accountCurrency || "CZK");
    const inv = Number.isFinite(x.investedAcc) && Number.isFinite(k) ? x.investedAcc + price * qty * k : undefined;
    positions = acc.positions.map((y, j) => (j === i ? { ...y, qty: nq, avgPrice: avg, investedAcc: inv, lots: [...(y.lots || []), lot], handAdded: true } : y));
  } else {
    positions = [...(acc.positions || []), { ticker: tk, brokerSymbol: tk, name: tk, qty, avgPrice: price, currency, statementPrice: price, lots: [lot], handAdded: true }];
  }
  return { ...p, brokers: { ...p.brokers, [brokerId]: { ...acc, positions } } };
}

export default function AddBuy({ portfolio, setPortfolio, lang, t, toast, onClose, broker }) {
  const cz = lang !== "en";
  const ids = useMemo(() => brokerOrder(portfolio.brokers), [portfolio.brokers]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
  const [f, setF] = useState({ broker: broker && (portfolio.brokers?.[broker] || broker === "manual") ? broker : ids.filter((id) => id !== "manual")[0] || "manual", ticker: "", qty: "", price: "", currency: "USD", date: today, ccyTouched: false });
  const [err, setErr] = useState("");
  const name = (id) => (id === "manual" ? t?.manualTitle || (cz ? sk("Ruční zadání") : "Manual") : brokerById(id)?.name || id);
  const tk = norm(f.ticker);
  const held = tk ? (portfolio.brokers?.[f.broker]?.positions || []).find((x) => sameTicker(x, tk)) : null;
  const setTicker = (v) => {
    const T = norm(v);
    const any = T && Object.values(portfolio.brokers || {}).flatMap((a) => a.positions || []).find((x) => sameTicker(x, T));
    setF((s) => ({ ...s, ticker: v, currency: s.ccyTouched ? s.currency : any?.currency || guessCcy(T) }));
  };
  function save(e) {
    e.preventDefault();
    const qty = parseNum(f.qty), price = parseNum(f.price);
    if (!/^[A-Z0-9.\-]{1,15}$/.test(tk)) return setErr(cz ? sk("Zadejte ticker, např. AAPL nebo MSFT") : "Enter a ticker, e.g. AAPL");
    if (!(qty > 0)) return setErr(cz ? sk("Zadejte počet kusů") : "Enter the number of shares");
    if (!(price > 0)) return setErr(cz ? sk("Zadejte nákupní cenu za 1 kus") : "Enter the price per share");
    setPortfolio((p) => addBuyTo(p, f.broker, { ticker: tk, qty, price, currency: f.currency, date: f.date || today }));
    toast?.(cz ? sk`${tk}: nákup přidán k ${name(f.broker)}` : `${tk}: purchase added to ${name(f.broker)}`);
    onClose();
  }
  const opts = [...ids.filter((id) => id !== "manual"), "manual"];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal card add-buy" onClick={(e) => e.stopPropagation()} onSubmit={save} role="dialog" aria-modal="true">
        <div className="section-head">
          <h2 style={{ fontSize: 18 }}>➕ {cz ? sk("Přidat nákup") : "Add a purchase"}</h2>
          <button type="button" className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <p className="small muted">{cz ? sk("Přikoupili jste akcie? Zapište je sem – nemusíte kvůli tomu stahovat a nahrávat výpis.") : "Bought more shares? Add them here – no statement needed."}</p>
        <label>{cz ? sk("Broker") : "Broker"}
          <select value={f.broker} onChange={(e) => setF({ ...f, broker: e.target.value })}>
            {opts.map((id) => <option key={id} value={id}>{name(id)}</option>)}
          </select>
        </label>
        <label>{cz ? sk("Ticker firmy") : "Ticker"}
          <input value={f.ticker} onChange={(e) => setTicker(e.target.value)} placeholder="AAPL, MSFT, NVDA…" autoCapitalize="characters" autoFocus />
        </label>
        {held && <div className="add-buy-held">✔ {cz ? sk`Už máte ${held.qty.toLocaleString("cs-CZ")} ks – nákup se přičte a nákupní cena se zprůměruje.` : `You hold ${held.qty} – the purchase is added and the average price recalculated.`}</div>}
        <div className="add-buy-row">
          <label>{cz ? sk("Počet kusů") : "Shares"}<input value={f.qty} inputMode="decimal" onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="10" /></label>
          <label>{cz ? sk("Cena za 1 kus") : "Price per share"}<input value={f.price} inputMode="decimal" onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="150,25" /></label>
          <label>{cz ? sk("Měna") : "Currency"}
            <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value, ccyTouched: true })}>{CCYS.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
        <label>{cz ? sk("Datum nákupu") : "Purchase date"}<input type="date" value={f.date} max={today} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        {err && <div className="add-buy-err">{err}</div>}
        <p className="tiny muted">{cz ? sk("Až od brokera nahrajete nový výpis, nahradí tento ruční zápis (nákup už v něm bude).") : "The next statement from the broker replaces this entry (it will contain the purchase)."}</p>
        <div className="add-buy-btns">
          <button type="button" className="btn secondary" onClick={onClose}>{cz ? sk("Zrušit") : "Cancel"}</button>
          <button type="submit" className="btn">{cz ? sk("Přidat") : "Add"}</button>
        </div>
      </form>
    </div>
  );
}
