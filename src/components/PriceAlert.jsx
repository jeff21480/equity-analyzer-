// "🔔 Hlídat cenu" in the stock detail: alert when the price rises above / falls below a level.
// The same alerts as the watchlist row menu – checked by the server every ~15 minutes and sent to the
// phone (push), and shown in the app while it is open.
import { useState } from "react";
import { fmtMoney, fmtNum } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "🔔 Hlídat cenu", now: "Teď", above: "Upozornit, když stoupne nad", below: "Upozornit, když klesne pod",
    save: "Uložit", remove: "Zrušit hlídání", saved: "Hlídám", none: "Zatím nehlídáte. Zadejte cenu nebo klepněte na rychlou volbu.",
    note: "Upozornění přijde do telefonu (zapněte si „Upozornění do telefonu“ v profilu) a zobrazí se i v aplikaci. Cena se kontroluje zhruba každých 15 minut.",
    rises: (v) => sk`nad ${v}`, falls: (v) => sk`pod ${v}`,
  },
  en: {
    title: "🔔 Price alert", now: "Now", above: "Alert when it rises above", below: "Alert when it falls below",
    save: "Save", remove: "Stop watching", saved: "Watching", none: "Not watching yet. Enter a price or tap a quick choice.",
    note: "The alert comes to your phone (turn on phone notifications in your profile) and shows in the app. The price is checked about every 15 minutes.",
    rises: (v) => `above ${v}`, falls: (v) => `below ${v}`,
  },
};
const parse = (s) => { const v = Number(String(s).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : null; };
const round = (v) => (v >= 100 ? Math.round(v) : v >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000);

export default function PriceAlert({ price, ccy, alert, onSave, lang }) {
  const T = sk(L[lang] || L.cz);
  const [above, setAbove] = useState(alert?.above != null ? String(alert.above).replace(".", lang === "en" ? "." : ",") : "");
  const [below, setBelow] = useState(alert?.below != null ? String(alert.below).replace(".", lang === "en" ? "." : ",") : "");
  const fmtIn = (v) => (lang === "en" ? String(v) : String(v).replace(".", ","));
  const has = alert && (Number.isFinite(alert.above) || Number.isFinite(alert.below));
  const save = () => { const a = parse(above), b = parse(below); onSave(a || b ? { above: a, below: b } : null); };
  const quick = (pct) => { if (!Number.isFinite(price)) return; const v = fmtIn(round(price * (1 + pct / 100))); if (pct > 0) setAbove(v); else setBelow(v); };
  return (
    <div className="panel palert">
      <div className="palert-h">
        <h3 className="card-title" style={{ margin: 0 }}>{T.title}</h3>
        {Number.isFinite(price) && <span className="muted">{T.now}: <b>{fmtMoney(price, ccy, lang, 2)}</b></span>}
      </div>
      {has ? (
        <div className="palert-on">✅ {T.saved}: {[Number.isFinite(alert.above) && T.rises(fmtMoney(alert.above, ccy, lang, 2)), Number.isFinite(alert.below) && T.falls(fmtMoney(alert.below, ccy, lang, 2))].filter(Boolean).join(" · ")}</div>
      ) : <div className="muted small">{T.none}</div>}
      <div className="palert-grid">
        <label>{T.below}
          <span className="palert-in"><input inputMode="decimal" value={below} onChange={(e) => setBelow(e.target.value)} placeholder={Number.isFinite(price) ? fmtIn(round(price * 0.9)) : ""} /><em>{ccy}</em></span>
          <span className="palert-q">{[-5, -10, -20].map((p) => <button key={p} type="button" onClick={() => quick(p)}>{fmtNum(p, lang, 0)} %</button>)}</span>
        </label>
        <label>{T.above}
          <span className="palert-in"><input inputMode="decimal" value={above} onChange={(e) => setAbove(e.target.value)} placeholder={Number.isFinite(price) ? fmtIn(round(price * 1.1)) : ""} /><em>{ccy}</em></span>
          <span className="palert-q">{[5, 10, 20].map((p) => <button key={p} type="button" onClick={() => quick(p)}>+{fmtNum(p, lang, 0)} %</button>)}</span>
        </label>
      </div>
      <div className="palert-act">
        <button className="btn small" onClick={save}>{T.save}</button>
        {has && <button className="btn secondary small" onClick={() => { setAbove(""); setBelow(""); onSave(null); }}>{T.remove}</button>}
      </div>
      <p className="muted tiny" style={{ margin: "8px 0 0" }}>{T.note}</p>
    </div>
  );
}
