// "⚖️ Rozložení portfolia" on Home: appears only when too much money sits in one stock or one sector.
// Closing it (×) hides it until the situation changes (another stock / sector, or a warning gets stronger).
import { useMemo, useState } from "react";
import { buildOverview } from "../lib/portfolio.js";
import { concentration } from "../lib/concentration.js";
import { sectorLabel } from "../lib/sectors.js";
import { fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const CLOSED = "ea_risk_closed_v1";
const COLORS = ["#7c5cff", "#22c3e6", "#f5a524", "#2ecc71", "#ff6b8b"];

export default function RiskSpread({ portfolio, quotes, baseCcy, sectorOverrides, lang, onDetails }) {
  const en = lang === "en";
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(CLOSED); } catch { return null; } });
  const c = useMemo(() => concentration(buildOverview(portfolio, quotes, baseCcy, sectorOverrides || {}).rows), [portfolio, quotes, baseCcy, sectorOverrides]);
  if (!c || c.level === "ok" || closed === c.key) return null;
  const p = (v) => fmtPct(v, lang, 0, false);
  const close = () => { try { localStorage.setItem(CLOSED, c.key); } catch { /* private mode */ } setClosed(c.key); };
  const top = c.stocks.slice(0, 5);
  const rest = Math.max(0, 100 - top.reduce((s, x) => s + x.pct, 0));
  return (
    <section className={`card risk-spread ${c.level}`}>
      <div className="ms-head">
        <h3>⚖️ {en ? "Portfolio spread" : sk("Rozložení portfolia")} · <span className={`rs-level ${c.level}`}>{c.level === "high" ? (en ? "high concentration" : sk("velké soustředění")) : (en ? "worth a look" : sk("stojí za pozornost"))}</span></h3>
        <button className="wl-x" onClick={close} aria-label={en ? "Close" : sk("Zavřít")} title={en ? "Hide until it changes" : sk("Skrýt, dokud se to nezmění")}>×</button>
      </div>
      <ul className="rs-issues">
        {c.issues.map((i) => (
          <li key={i.kind + i.id} className={i.high ? "high" : ""}>
            {i.kind === "stock"
              ? (en ? <><b>{i.id}</b> makes up <b>{p(i.pct)}</b> of your portfolio.</> : <><b>{i.id}</b> {sk("tvoří")} <b>{p(i.pct)}</b> {sk("vašeho portfolia.")}</>)
              : (en ? <>Sector <b>{sectorLabel(i.id, lang)}</b> makes up <b>{p(i.pct)}</b>.</> : <>{sk("Sektor")} <b>{sectorLabel(i.id, lang)}</b> {sk("tvoří")} <b>{p(i.pct)}</b> {sk("portfolia.")}</>)}
          </li>
        ))}
      </ul>
      <div className="rs-bar" aria-hidden="true">
        {top.map((x, i) => <span key={x.ticker} style={{ width: `${x.pct}%`, background: COLORS[i] }} title={`${x.ticker} ${p(x.pct)}`} />)}
        {rest > 0.5 && <span style={{ width: `${rest}%`, background: "rgba(127,127,127,.3)" }} />}
      </div>
      <div className="rs-legend">
        {top.map((x, i) => <span key={x.ticker}><i style={{ background: COLORS[i] }} />{x.ticker} {p(x.pct)}</span>)}
        {rest > 0.5 && <span><i style={{ background: "rgba(127,127,127,.45)" }} />{en ? "others" : sk("ostatní")} {p(rest)}</span>}
      </div>
      <p className="muted small">{en
        ? "When one company or one sector has a large share, one bad piece of news can hurt the whole portfolio. Many investors keep a single stock under about 20–25 %."
        : sk("Když má jedna firma nebo jeden sektor velký podíl, jedna špatná zpráva může citelně zasáhnout celé portfolio. Řada investorů drží jednu akcii zhruba pod 20–25 %.")}</p>
      <div className="rs-foot">
        {onDetails && <button className="btn small secondary" onClick={onDetails}>{en ? "Portfolio health in detail →" : sk("Zdraví portfolia podrobně →")}</button>}
        <span className="muted tiny">{en ? "Information only, not investment advice." : sk("Jen pro informaci, nejde o investiční doporučení.")}</span>
      </div>
    </section>
  );
}
