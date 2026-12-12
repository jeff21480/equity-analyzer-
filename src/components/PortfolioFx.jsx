import { fxPrevRate, fxRate } from "../data/provider.js";
import { fmtNum, fmtPct, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Vliv měny na portfolio", sub: "Jak kurzy měn (dolar, euro…) mění hodnotu vašich akcií v korunách.",
    today: "Dnes", todayFx: "z toho vliv měny", todayStock: "z toho pohyb akcií", since: "Od nákupu", sinceFx: "vliv měny", sinceStock: "pohyb cen akcií",
    exposure: "V jakých měnách máte peníze", rate: "Kurz dnes", change: "Změna dnes", effect: "Vliv dnes", share: "Podíl",
    up: (c) => sk`${c} dnes posiluje – vašemu portfoliu v korunách to přidává.`, down: (c) => sk`${c} dnes oslabuje – vašemu portfoliu v korunách to ubírá.`,
    note: "Vliv od nákupu se počítá z kurzu při nákupu, který vychází z výpisu. U akcií ve stejné měně jako účet ho výpis neuvádí.", demo: "Kurzy jsou zatím ukázkové.",
  },
  en: {
    title: "Currency effect on the portfolio", sub: "How exchange rates (dollar, euro…) change the value of your stocks in your display currency.",
    today: "Today", todayFx: "of which currency", todayStock: "of which stock moves", since: "Since purchase", sinceFx: "currency effect", sinceStock: "stock price move",
    exposure: "Currencies you hold", rate: "Rate today", change: "Change today", effect: "Effect today", share: "Share",
    up: (c) => `${c} is strengthening today – that adds to your portfolio value.`, down: (c) => `${c} is weakening today – that cuts your portfolio value.`,
    note: "The effect since purchase uses the purchase rate implied by the statement. It is not available for stocks in the account currency.", demo: "Exchange rates are demo values for now.",
  },
};

// rows: positions converted to `ccy` (valueAcc, investedAcc, plAcc, dayChangeAcc, qty, price, avgPrice, currency)
export default function PortfolioFx({ rows, total, ccy, lang, demo }) {
  const T = sk(L[lang] || L.cz);
  const by = {};
  let dayFx = 0, sinceFx = 0, sincePrice = 0, sinceKnown = false;
  for (const r of rows) {
    if (!Number.isFinite(r.valueAcc)) continue;
    const c = r.currency || ccy;
    const g = (by[c] ||= { value: 0, fx: 0 });
    g.value += r.valueAcc;
    if (c !== ccy) {
      const now = fxRate(c, ccy), prev = fxPrevRate(c, ccy);
      if (now > 0 && prev > 0) { const e = r.valueAcc * (1 - prev / now); g.fx += e; dayFx += e; }
    }
    // since purchase: purchase rate implied by invested value (instrument → display currency)
    if (Number.isFinite(r.investedAcc) && r.avgPrice > 0 && r.qty > 0 && c !== ccy) {
      const fxBuy = r.investedAcc / (r.qty * r.avgPrice);
      const pe = r.qty * (r.price - r.avgPrice) * fxBuy;
      if (Number.isFinite(pe)) { sincePrice += pe; sinceFx += r.plAcc - pe; sinceKnown = true; }
    }
  }
  const sum = Object.values(by).reduce((s, g) => s + g.value, 0) || 1;
  const list = Object.entries(by).sort((a, b) => b[1].value - a[1].value);
  const day = Number.isFinite(total.day) ? total.day : 0;
  const sm = (v) => fmtSignedMoney(v, ccy, lang, 0);
  const biggest = list.find(([c]) => c !== ccy);

  return (
    <div className="pfx">
      <h3 className="card-title" style={{ marginBottom: 2 }}>💱 {T.title}</h3>
      <div className="muted small" style={{ marginBottom: 12 }}>{T.sub}</div>
      <div className="pfx-kpis">
        <div className="pfx-k">
          <span>{T.today}</span><b className={tone(day)}>{sm(day)}</b>
          <div className="pfx-sub"><span>{T.todayStock}</span><b className={tone(day - dayFx)}>{sm(day - dayFx)}</b></div>
          <div className="pfx-sub fx"><span>{T.todayFx}</span><b className={tone(dayFx)}>{sm(dayFx)}</b></div>
        </div>
        {sinceKnown && (
          <div className="pfx-k">
            <span>{T.since}</span><b className={tone(sincePrice + sinceFx)}>{sm(sincePrice + sinceFx)}</b>
            <div className="pfx-sub"><span>{T.sinceStock}</span><b className={tone(sincePrice)}>{sm(sincePrice)}</b></div>
            <div className="pfx-sub fx"><span>{T.sinceFx}</span><b className={tone(sinceFx)}>{sm(sinceFx)}</b></div>
          </div>
        )}
      </div>
      <h4 className="mini-title">{T.exposure}</h4>
      <table className="tbw-table">
        <thead><tr><th>{lang === "en" ? "Currency" : sk("Měna")}</th><th className="num">{T.share}</th><th className="num">{T.rate}</th><th className="num">{T.change}</th><th className="num">{T.effect}</th></tr></thead>
        <tbody>
          {list.map(([c, g]) => {
            const now = fxRate(c, ccy), prev = fxPrevRate(c, ccy), ch = c === ccy ? 0 : (now / prev - 1) * 100;
            return (
              <tr key={c}>
                <td><b>{c}</b></td>
                <td className="num">{fmtPct((g.value / sum) * 100, lang, 1, false)}</td>
                <td className="num muted">{c === ccy ? "—" : `${fmtNum(now, lang, 3)} ${ccy}`}</td>
                <td className={`num ${tone(ch)}`}>{c === ccy ? "—" : fmtPct(ch, lang, 2)}</td>
                <td className={`num strong ${tone(g.fx)}`}>{c === ccy ? "—" : sm(g.fx)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {biggest && Math.abs(biggest[1].fx) > 0 && <p className={`small ${biggest[1].fx >= 0 ? "up" : "down"}`} style={{ margin: "8px 0 0" }}>{biggest[1].fx >= 0 ? T.up(biggest[0]) : T.down(biggest[0])}</p>}
      <p className="muted tiny">{T.note}{demo ? " " + T.demo : ""}</p>
    </div>
  );
}
