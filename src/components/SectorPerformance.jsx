import { useState } from "react";
import { SECTOR_ETFS, THEME_ETFS } from "../data/baskets.js";
import { fmtPct } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: { title: "Jak se dnes daří sektorům", sectors: "Sektory", themes: "Témata", best: "Nejlépe", worst: "Nejhůř", note: "Měřeno denní změnou sektorových a tematických ETF fondů (USA).", demo: "Zatím ukázková data." },
  en: { title: "How sectors are doing today", sectors: "Sectors", themes: "Themes", best: "Best", worst: "Worst", note: "Measured by the daily change of US sector and theme ETFs.", demo: "Demo data for now." },
};

export default function SectorPerformance({ quotes, lang, onOpen }) {
  const T = sk(L[lang] || L.cz);
  const [tab, setTab] = useState("sectors");
  const list = (tab === "sectors" ? SECTOR_ETFS : THEME_ETFS)
    .map((x) => ({ ...x, q: quotes[x.symbol], chg: quotes[x.symbol]?.changePct }))
    .filter((x) => Number.isFinite(x.chg))
    .sort((a, b) => b.chg - a.chg);
  if (!list.length) return null;
  const max = Math.max(0.5, ...list.map((x) => Math.abs(x.chg)));
  const best = list[0], worst = list[list.length - 1];
  const demo = list.some((x) => x.q?.demo);
  const name = (x) => sk(x[lang] || x.cz);

  return (
    <section className="card secperf">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>{T.title}</h2>
          <div className="sp-hl">
            <span className="sp-pill up">▲ {T.best}: <b>{name(best)}</b> {fmtPct(best.chg, lang, 2)}</span>
            <span className="sp-pill down">▼ {T.worst}: <b>{name(worst)}</b> {fmtPct(worst.chg, lang, 2)}</span>
          </div>
        </div>
        <div className="seg small">
          <button className={tab === "sectors" ? "active" : ""} onClick={() => setTab("sectors")}>{T.sectors}</button>
          <button className={tab === "themes" ? "active" : ""} onClick={() => setTab("themes")}>{T.themes}</button>
        </div>
      </div>
      <ul className="sp-list" style={{ "--rows": Math.ceil(list.length / 2) }}>
        {list.map((x, i) => {
          const w = (Math.abs(x.chg) / max) * 50;
          return (
            <li key={x.symbol} className={i === 0 ? "top" : i === list.length - 1 ? "bottom" : ""} role="button" tabIndex={0}
              onClick={() => onOpen?.({ ticker: x.symbol, symbol: x.symbol, name: `${name(x)} (${x.symbol})` }, x.q)}
              onKeyDown={(e) => e.key === "Enter" && onOpen?.({ ticker: x.symbol, symbol: x.symbol, name: `${name(x)} (${x.symbol})` }, x.q)}>
              <span className="sp-name">{name(x)} <span className="muted tiny">{x.symbol}</span></span>
              <span className="sp-track">
                <span className="sp-axis" />
                <span className={`sp-bar ${x.chg >= 0 ? "pos" : "neg"}`} style={x.chg >= 0 ? { left: "50%", width: `${w}%`, opacity: 0.45 + 0.55 * (Math.abs(x.chg) / max) } : { right: "50%", width: `${w}%`, opacity: 0.45 + 0.55 * (Math.abs(x.chg) / max) }} />
              </span>
              <span className={`sp-v ${x.chg >= 0 ? "up" : "down"}`}>{fmtPct(x.chg, lang, 2)}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted tiny" style={{ marginBottom: 0 }}>{T.note}{demo ? " " + T.demo : ""}</p>
    </section>
  );
}
