// Details under the portfolio summary tiles: "Uzavřené obchody" (closed trades by stock, each trade on tap)
// and "Celkový výsledek" (how the overall result adds up: winners vs losers, open vs closed).
import { useMemo } from "react";
import { fxRate } from "../data/provider.js";
import { fmtMoney, fmtSignedMoney, tone } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const base = (t) => String(t || "?").replace(/\.(US)$/i, "");

export default function PfsBreakdown({ mode, rows = [], accs = [], baseCcy, lang, onClose }) {
  const cz = lang !== "en";
  const trades = useMemo(() => accs.flatMap(([, acc]) => {
    const k = fxRate(acc.accountCurrency, baseCcy);
    return (acc.trades || []).filter((x) => Number.isFinite(x.pl)).map((x) => ({ ...x, plB: x.pl * k }));
  }), [accs, baseCcy]);
  const m = (v) => fmtMoney(v, baseCcy, lang, 0), sm = (v) => fmtSignedMoney(v, baseCcy, lang, 0);
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(cz ? sk("cs-CZ") : "en-GB", { day: "numeric", month: "numeric", year: "2-digit" }) : "—");
  const sum = (a) => a.reduce((t, x) => t + x, 0);

  if (mode === "closed") {
    const by = new Map();
    for (const x of trades) { const t = base(x.ticker); const g = by.get(t) || { t, name: x.name || t, list: [] }; g.list.push(x); by.set(t, g); }
    const groups = [...by.values()].map((g) => ({ ...g, pl: sum(g.list.map((x) => x.plB)), win: g.list.filter((x) => x.plB > 0).length }))
      .sort((a, b) => b.pl - a.pl);
    return (
      <div className="pfs-detail">
        <div className="pfs-dhead"><b>{cz ? sk("Uzavřené obchody podle akcií") : "Closed trades by stock"}</b><button className="wl-x" onClick={onClose} aria-label="×">×</button></div>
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

  // overall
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
      <div className="pfs-dhead"><b>{cz ? sk("Jak se skládá celkový výsledek") : "How the overall result adds up"}</b><button className="wl-x" onClick={onClose} aria-label="×">×</button></div>
      <div className="pfs-cols">
        <div className="pfs-box">
          <div className="pfs-ttl">📂 {cz ? sk("Otevřené pozice (zatím na papíře)") : "Open positions (on paper)"}</div>
          {row(cz ? sk("V plusu") : "In profit", oUp.length, o.up)}
          {row(cz ? sk("V mínusu") : "In loss", oDn.length, o.dn)}
          <div className="pfs-sum">{row(cz ? sk("Celkem otevřené") : "Open total", null, oTot)}</div>
        </div>
        {trades.length > 0 && <div className="pfs-box">
          <div className="pfs-ttl">✅ {cz ? sk("Uzavřené obchody (skutečně vydělané)") : "Closed trades (realised)"}</div>
          {row(cz ? sk("Ziskové obchody") : "Winning trades", cUp.length, c.up)}
          {row(cz ? sk("Ztrátové obchody") : "Losing trades", cDn.length, c.dn)}
          <div className="pfs-sum">{row(cz ? sk("Celkem uzavřené") : "Closed total", null, cTot)}</div>
          {winRate != null && <div className="muted small">{cz ? sk`Úspěšnost: ${winRate} % obchodů v plusu` : `Win rate: ${winRate} %`}</div>}
        </div>}
      </div>
      <div className="pfs-total">
        <span>{cz ? sk("Celkový výsledek") : "Overall result"} = {sm(oTot)} {cz ? sk("(otevřené)") : "(open)"}{trades.length ? ` ${cTot < 0 ? "−" : "+"} ${m(Math.abs(cTot))} ${cz ? sk("(uzavřené)") : "(closed)"}` : ""}</span>
        <b className={tone(oTot + cTot)}>{sm(oTot + cTot)}</b>
      </div>
      <p className="muted tiny">{cz ? sk("Otevřené pozice se mění s cenou – zisk nebo ztráta je skutečná až po prodeji. Uzavřené obchody jsou po poplatcích.") : "Open positions change with the price; closed trades are after fees."}</p>
    </div>
  );
}
