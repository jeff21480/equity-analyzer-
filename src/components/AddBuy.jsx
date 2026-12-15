// "➕ Přidat nákup" / "➖ Přidat prodej": add a purchase or a sale by hand to one of the brokers (or to "Ručně"), without uploading a statement.
// An existing position gets the shares added and a new average price; otherwise a new position is created.
// The next statement from that broker replaces the hand-made entry (it already contains the purchase).
import { useMemo, useState } from "react";
import { parseNum } from "../lib/format.js";
import { fxRate } from "../data/provider.js";
import { brokerById } from "../brokers/index.js";
import { brokerOrder } from "../lib/brokerUi.js";
import { mergeTrades } from "../lib/trades.js";
import { fmtMoney, fmtSignedMoney } from "../lib/format.js";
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

// sale typed in by hand: fewer shares (oldest purchases first), the result goes to closed trades (and taxes)
export function sellFrom(p, brokerId, key, { qty, price, date }) {
  const acc = p.brokers?.[brokerId];
  const i = (acc?.positions || []).findIndex((x) => (x.brokerSymbol || x.ticker) === key);
  if (i < 0) return { p, trade: null };
  const x = acc.positions[i];
  const q = Math.min(qty, x.qty);
  const k = fxRate(x.currency || acc.accountCurrency, acc.accountCurrency || "CZK");
  const cost = Number.isFinite(x.investedAcc) && x.qty > 0 ? x.investedAcc * (q / x.qty) : Number.isFinite(x.avgPrice) ? x.avgPrice * q * k : NaN;
  const proceeds = price * q * k;
  const pl = Number.isFinite(cost) && Number.isFinite(proceeds) ? proceeds - cost : NaN;
  // oldest purchases are sold first (FIFO) – their date is the purchase date for the 3-year tax test
  const lots = [...(x.lots || [])].filter((l) => String(l.side || "BUY").toUpperCase() !== "SELL").sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  let left = q, openTime = null;
  const rest = [];
  for (const l of lots) {
    if (left > 1e-9 && l.qty > 0) { const take = Math.min(l.qty, left); left -= take; if (!openTime && l.date) openTime = l.date; if (l.qty - take > 1e-9) rest.push({ ...l, qty: l.qty - take }); }
    else rest.push(l);
  }
  const trade = {
    ticker: x.ticker, brokerSymbol: x.brokerSymbol || x.ticker, name: x.name, category: x.category, side: "BUY", dir: "long",
    openTime, closeTime: `${date}T15:00:00.000Z`, qty: q, openPrice: x.avgPrice, closePrice: price, currency: x.currency,
    pl, gross: pl, fees: 0, costAcc: cost, priceEffect: pl, fxEffect: 0, hand: true,
  };
  const nq = x.qty - q;
  const positions = nq <= 1e-9 ? acc.positions.filter((_, j) => j !== i)
    : acc.positions.map((y, j) => (j === i ? { ...y, qty: nq, investedAcc: Number.isFinite(y.investedAcc) ? y.investedAcc * (nq / y.qty) : y.investedAcc, lots: rest, handAdded: true } : y));
  return { p: { ...p, brokers: { ...p.brokers, [brokerId]: { ...acc, positions, trades: mergeTrades(acc.trades || [], [trade]) } } }, trade };
}

export default function AddBuy({ portfolio, setPortfolio, lang, t, toast, onClose, broker, mode: mode0 = "buy", baseCcy = "CZK" }) {
  const [mode, setMode] = useState(mode0);
  const cz = lang !== "en";
  const ids = useMemo(() => brokerOrder(portfolio.brokers), [portfolio.brokers]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
  const [f, setF] = useState({ broker: broker && (portfolio.brokers?.[broker] || broker === "manual") ? broker : ids.filter((id) => id !== "manual")[0] || "manual", ticker: "", qty: "", price: "", currency: "USD", date: today, ccyTouched: false });
  const [err, setErr] = useState("");
  const [sellKey, setSellKey] = useState("");
  const accSel = portfolio.brokers?.[f.broker];
  const sellable = (accSel?.positions || []).filter((x) => x.qty > 0);
  const sx = sellable.find((x) => (x.brokerSymbol || x.ticker) === sellKey) || null;
  const sellIds = ids.filter((id) => (portfolio.brokers[id]?.positions || []).some((x) => x.qty > 0));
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
    if (mode === "sell") {
      const qty = parseNum(f.qty), price = parseNum(f.price);
      if (!sx) return setErr(cz ? sk("Vyberte akcii, kterou jste prodali") : "Pick the stock you sold");
      if (!(qty > 0)) return setErr(cz ? sk("Zadejte počet prodaných kusů") : "Enter the number of shares sold");
      if (qty > sx.qty + 1e-9) return setErr(cz ? sk`Máte jen ${sx.qty.toLocaleString("cs-CZ")} ks` : `You hold only ${sx.qty}`);
      if (!(price > 0)) return setErr(cz ? sk("Zadejte prodejní cenu za 1 kus") : "Enter the sale price per share");
      setPortfolio((p) => sellFrom(p, f.broker, sellKey, { qty, price, date: f.date || today }).p);
      toast?.(cz ? sk`${sx.ticker}: prodej zapsán do uzavřených obchodů` : `${sx.ticker}: sale added to closed trades`);
      onClose();
      return;
    }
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
          <h2 style={{ fontSize: 18 }}>{mode === "sell" ? `➖ ${cz ? sk("Přidat prodej") : "Add a sale"}` : `➕ ${cz ? sk("Přidat nákup") : "Add a purchase"}`}</h2>
          <button type="button" className="wl-x" onClick={onClose} aria-label={cz ? sk("Zavřít") : "Close"}>×</button>
        </div>
        <div className="seg add-buy-mode" role="group">
          <button type="button" className={mode === "buy" ? "active" : ""} onClick={() => { setMode("buy"); setErr(""); }}>➕ {cz ? sk("Nákup") : "Buy"}</button>
          <button type="button" className={mode === "sell" ? "active sell" : ""} onClick={() => { setMode("sell"); setErr(""); if (!portfolio.brokers?.[f.broker]?.positions?.length && sellIds[0]) setF((s) => ({ ...s, broker: sellIds[0] })); }}>➖ {cz ? sk("Prodej") : "Sell"}</button>
        </div>
        <p className="small muted">{mode === "sell"
          ? (cz ? sk("Prodali jste akcie? Zapište to sem – kusy se odečtou a zisk nebo ztráta se přičte k uzavřeným obchodům a do daní.") : "Sold shares? Add it here – shares are removed and the result goes to closed trades and taxes.")
          : (cz ? sk("Přikoupili jste akcie? Zapište je sem – nemusíte kvůli tomu stahovat a nahrávat výpis.") : "Bought more shares? Add them here – no statement needed.")}</p>
        <label>{cz ? sk("Broker") : "Broker"}
          <select value={f.broker} onChange={(e) => { setF({ ...f, broker: e.target.value }); setSellKey(""); }}>
            {(mode === "sell" ? sellIds : opts).map((id) => <option key={id} value={id}>{name(id)}</option>)}
          </select>
        </label>
        {mode === "sell" ? (<>
          <label>{cz ? sk("Prodaná akcie") : "Stock sold"}
            <select value={sellKey} onChange={(e) => { const k2 = e.target.value; setSellKey(k2); const x = sellable.find((y) => (y.brokerSymbol || y.ticker) === k2); setF((s) => ({ ...s, currency: x?.currency || s.currency })); }} autoFocus>
              <option value="">{cz ? sk("– vyberte –") : "– pick –"}</option>
              {sellable.map((x) => <option key={x.brokerSymbol || x.ticker} value={x.brokerSymbol || x.ticker}>{x.ticker} · {x.name && x.name !== x.ticker ? `${String(x.name).slice(0, 28)} · ` : ""}{x.qty.toLocaleString("cs-CZ", { maximumFractionDigits: 4 })} {cz ? sk("ks") : "sh."}</option>)}
            </select>
          </label>
          {sx && <div className="add-buy-held">{cz ? sk`Máte ${sx.qty.toLocaleString("cs-CZ", { maximumFractionDigits: 4 })} ks` : `You hold ${sx.qty}`}{Number.isFinite(sx.avgPrice) ? ` · ${cz ? sk("nákupní cena") : "bought at"} ${fmtMoney(sx.avgPrice, sx.currency, lang)}` : ` · ${cz ? sk("nákupní cena neznámá – zisk se nespočítá") : "purchase price unknown – no profit computed"}`}
            {" "}<button type="button" className="link-btn" onClick={() => setF((s) => ({ ...s, qty: String(sx.qty).replace(".", ",") }))}>{cz ? sk("prodat vše") : "sell all"}</button></div>}
          <div className="add-buy-row">
            <label>{cz ? sk("Počet kusů") : "Shares"}<input value={f.qty} inputMode="decimal" onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="10" /></label>
            <label>{cz ? sk("Prodejní cena za 1 kus") : "Sale price per share"}<input value={f.price} inputMode="decimal" onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="150,25" /></label>
            <label>{cz ? sk("Měna") : "Currency"}<input value={sx?.currency || f.currency} readOnly /></label>
          </div>
          {(() => { const q = parseNum(f.qty), pr = parseNum(f.price); if (!sx || !(q > 0) || !(pr > 0) || q > sx.qty + 1e-9) return null;
            const r = sellFrom({ brokers: { [f.broker]: accSel } }, f.broker, sellKey, { qty: q, price: pr, date: f.date || today }).trade;
            if (!r || !Number.isFinite(r.pl)) return null;
            const kk = fxRate(accSel.accountCurrency || "CZK", baseCcy);
            return <div className={`add-buy-pl ${r.pl >= 0 ? "up" : "down"}`}>{cz ? sk("Výsledek prodeje:") : "Result:"} <b>{fmtSignedMoney(r.pl * kk, baseCcy, lang, 0)}</b></div>; })()}
          <label>{cz ? sk("Datum prodeje") : "Sale date"}<input type="date" value={f.date} max={today} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        </>) : (<>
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
        </>)}
        {err && <div className="add-buy-err">{err}</div>}
        <p className="tiny muted">{mode === "sell"
          ? (cz ? sk("Až od brokera nahrajete výpis, který už prodej obsahuje, ruční zápis se nahradí – nic se nezdvojí.") : "A later statement that contains the sale replaces this entry – nothing is doubled.")
          : (cz ? sk("Až od brokera nahrajete nový výpis, nahradí tento ruční zápis (nákup už v něm bude).") : "The next statement from the broker replaces this entry (it will contain the purchase).")}</p>
        <div className="add-buy-btns">
          <button type="button" className="btn secondary" onClick={onClose}>{cz ? sk("Zrušit") : "Cancel"}</button>
          <button type="submit" className={`btn${mode === "sell" ? " btn-sell" : ""}`}>{mode === "sell" ? (cz ? sk("Zapsat prodej") : "Add sale") : (cz ? sk("Přidat") : "Add")}</button>
        </div>
      </form>
    </div>
  );
}
