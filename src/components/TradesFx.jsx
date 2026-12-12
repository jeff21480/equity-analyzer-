import { fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Vliv měny na výsledek", sub: "Kolik ze zisku udělal pohyb ceny akcií a kolik posílení nebo oslabení měny (např. dolaru vůči koruně).",
    gross: "Hrubý zisk", price: "Pohyb cen akcií", fx: "Vliv měny", fees: "Poplatky", net: "Čistý výsledek",
    rate: (c, a, o, b) => sk`${c}: průměrný kurz při nákupu ${o}, při prodeji ${b}`, stronger: (c, p) => sk`${c} během držení v průměru posílil o ${p} – to vám přidalo.`, weaker: (c, p) => sk`${c} během držení v průměru oslabil o ${p} – to vám ubralo.`,
    month: "Měsíc", year: "Rok", byMonth: "Vliv měny po měsících", byYear: "Vliv měny po letech", missing: "U některých obchodů výpis neobsahuje kurzy měn – nahrajte výpis znovu, ať je rozpad úplný.",
    same: "Obchody jsou ve stejné měně jako účet – kurz měny výsledek neovlivňuje.",
  },
  en: {
    title: "Currency effect on the result", sub: "How much of the profit came from the stock price move and how much from the currency getting stronger or weaker.",
    gross: "Gross profit", price: "Stock price move", fx: "Currency effect", fees: "Fees", net: "Net result",
    rate: (c, a, o, b) => `${c}: average rate at buy ${o}, at sell ${b}`, stronger: (c, p) => `${c} strengthened by ${p} on average while held – that added to your result.`, weaker: (c, p) => `${c} weakened by ${p} on average while held – that cut your result.`,
    month: "Month", year: "Year", byMonth: "Currency effect by month", byYear: "Currency effect by year", missing: "Some trades lack exchange rates in the statement – upload it again for a complete split.",
    same: "Trades are in the account currency – exchange rates do not affect the result.",
  },
};

export default function TradesFx({ trades, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const known = trades.filter((t) => Number.isFinite(t.priceEffect) && Number.isFinite(t.fxEffect));
  if (!known.length) return trades.some((t) => Number.isFinite(t.pl)) ? <div className="tfx"><h4 className="mini-title">{T.title}</h4><p className="muted small">{T.missing}</p></div> : null;
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const price = sum(known, (t) => t.priceEffect), fx = sum(known, (t) => t.fxEffect), fees = sum(known, (t) => t.fees);
  const gross = price + fx, net = gross - fees;
  const allSame = known.every((t) => !t.fxEffect);
  // average rates per currency (value weighted)
  const byCcy = {};
  for (const t of known) {
    if (!(t.fxOpen > 0) || !(t.fxClose > 0) || !t.currency) continue;
    const c = (byCcy[t.currency] ||= { o: 0, c: 0, w: 0 });
    const w = t.qty * (t.openPrice || 0);
    c.o += t.fxOpen * w; c.c += t.fxClose * w; c.w += w;
  }
  const rates = Object.entries(byCcy).filter(([, v]) => v.w > 0 && Math.abs(v.o / v.w - 1) > 0.01).map(([c, v]) => ({ c, o: v.o / v.w, cl: v.c / v.w }));
  const group = (keyFn) => {
    const m = new Map();
    for (const t of known) { const k = keyFn(new Date(t.closeTime)); const g = m.get(k) || { price: 0, fx: 0 }; g.price += t.priceEffect; g.fx += t.fxEffect; m.set(k, g); }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  };
  const months = group((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  const years = group((d) => String(d.getFullYear()));
  const mLabel = (k) => { const [y, m] = k.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"), { month: "long", year: "numeric" }); };
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);
  const total = Math.abs(price) + Math.abs(fx) || 1;
  const table = (rows, label, fmt) => (
    <table className="tbw-table">
      <thead><tr><th>{label}</th><th className="num">{T.price}</th><th className="num">{T.fx}</th><th className="num">{T.gross}</th></tr></thead>
      <tbody>{rows.map(([k, g]) => <tr key={k}><td>{fmt(k)}</td><td className={`num ${tone(g.price)}`}>{sm(g.price)}</td><td className={`num strong ${tone(g.fx)}`}>{sm(g.fx)}</td><td className={`num ${tone(g.price + g.fx)}`}>{sm(g.price + g.fx)}</td></tr>)}</tbody>
    </table>
  );

  return (
    <div className="tfx">
      <h4 className="mini-title" style={{ marginBottom: 2 }}>{T.title}</h4>
      <div className="muted small" style={{ marginBottom: 10 }}>{T.sub}</div>
      {allSame ? <p className="muted small">{T.same}</p> : (
        <>
          <div className="tfx-eq">
            <div className="tfx-box"><span>{T.price}</span><b className={tone(price)}>{sm(price)}</b></div>
            <span className="tfx-op">+</span>
            <div className="tfx-box fx"><span>💱 {T.fx}</span><b className={tone(fx)}>{sm(fx)}</b></div>
            <span className="tfx-op">−</span>
            <div className="tfx-box"><span>{T.fees}</span><b>{fmtNum(fees, lang, 0)} {ccy}</b></div>
            <span className="tfx-op">=</span>
            <div className="tfx-box res"><span>{T.net}</span><b className={tone(net)}>{sm(net)}</b></div>
          </div>
          <div className="tfx-split">
            <span className={price >= 0 ? "pos" : "neg"} style={{ width: `${(Math.abs(price) / total) * 100}%` }}>{T.price}</span>
            <span className={`fx ${fx >= 0 ? "pos" : "neg"}`} style={{ width: `${(Math.abs(fx) / total) * 100}%` }}>{Math.abs(fx) / total > 0.12 ? T.fx : ""}</span>
          </div>
          {rates.map((r) => {
            const ch = (r.cl / r.o - 1) * 100;
            return (
              <p key={r.c} className="small tfx-rate">
                {T.rate(`${r.c}/${ccy}`, ccy, fmtNum(r.o, lang, 3), fmtNum(r.cl, lang, 3))} · <b className={ch >= 0 ? "up" : "down"}>{ch >= 0 ? T.stronger(r.c, fmtPct(ch, lang, 2, false)) : T.weaker(r.c, fmtPct(-ch, lang, 2, false))}</b>
              </p>
            );
          })}
          <div className="tfx-tables">
            {years.length > 1 && <div className="panel"><div className="muted small" style={{ marginBottom: 6 }}>{T.byYear}</div>{table(years, T.year, (k) => k)}</div>}
            <div className="panel"><div className="muted small" style={{ marginBottom: 6 }}>{T.byMonth}</div>{table(months, T.month, mLabel)}</div>
          </div>
          {known.length < trades.filter((t) => Number.isFinite(t.pl)).length && <p className="muted tiny">{T.missing}</p>}
        </>
      )}
    </div>
  );
}
