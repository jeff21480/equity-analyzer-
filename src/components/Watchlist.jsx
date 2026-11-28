import { useState } from "react";
import { fmtMoney, fmtPct, tone } from "../lib/format.js";

export default function Watchlist({ watchTickers, setWatchTickers, saved, setSaved, quotes, lang, t, onLoadSaved }) {
  const [input, setInput] = useState("");

  function add(e) {
    e.preventDefault();
    const tk = input.trim().toUpperCase();
    if (!tk) return;
    if (!watchTickers.includes(tk)) setWatchTickers([...watchTickers, tk]);
    setInput("");
  }

  // latest saved fair value per ticker
  const fair = {};
  for (const s of saved) {
    const k = (s.ticker || s.name || "").toUpperCase();
    if (k && !fair[k]) fair[k] = s;
  }

  function exportCsv() {
    const header = ["date", "ticker", "currency", "base", "bear", "bull", "price", "upside"];
    const rows = saved.map((it) => [it.date, it.ticker || it.name, it.currency, it.base, it.bear, it.bull, it.price ?? "", it.upside ?? ""]);
    const csv = [header, ...rows].map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "equity-analyzer-watchlist.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <section className="card">
        <div className="section-head">
          <h2>{t.watchlist}</h2>
        </div>
        <form className="form-row" onSubmit={add}>
          <label className="grow">{t.addTicker}<input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.tickerPh} /></label>
          <button className="btn" type="submit">{t.add}</button>
        </form>

        {!watchTickers.length ? (
          <p className="muted">{t.noWatch}</p>
        ) : (
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{t.ticker}</th>
                  <th className="num">{t.cols.price}</th>
                  <th className="num">{t.cols.day}</th>
                  <th className="num">{t.fairValue}</th>
                  <th className="num">{t.upside}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {watchTickers.map((tk) => {
                  const q = quotes[tk];
                  const f = fair[tk];
                  const price = q?.price;
                  const up = f && Number.isFinite(price) && price > 0 ? (f.base / price - 1) * 100 : NaN;
                  return (
                    <tr key={tk}>
                      <td className="tk">{tk}</td>
                      <td className="num">{fmtMoney(price, q?.currency || f?.currency || "", lang)}</td>
                      <td className={`num ${tone(q?.changePct)}`}>{fmtPct(q?.changePct, lang)}</td>
                      <td className="num">{f ? fmtMoney(f.base, f.currency, lang) : "—"}</td>
                      <td className={`num ${tone(up)}`}>{fmtPct(up, lang)}</td>
                      <td><button className="mini danger" onClick={() => setWatchTickers(watchTickers.filter((x) => x !== tk))}>{t.remove}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>{t.savedDcf}</h2>
          <div className="row-actions">
            <button className="btn secondary small" onClick={exportCsv} disabled={!saved.length}>{t.exportCsv}</button>
            <button className="btn secondary small danger" onClick={() => setSaved([])} disabled={!saved.length}>{t.clear}</button>
          </div>
        </div>
        {!saved.length ? (
          <p className="muted">{t.noSaved}</p>
        ) : (
          <div className="table-wrap">
            <table className="positions">
              <thead>
                <tr>
                  <th>{t.ticker}</th>
                  <th className="num">{t.fairValue}</th>
                  <th className="num">Bear → Bull</th>
                  <th className="num">{t.cols.price}</th>
                  <th className="num">{t.upside}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {saved.map((it, i) => (
                  <tr key={i}>
                    <td><div className="tk">{it.ticker || it.name}</div><div className="sub">{it.date}</div></td>
                    <td className="num strong">{fmtMoney(it.base, it.currency, lang)}</td>
                    <td className="num">{fmtMoney(it.bear, "", lang)} → {fmtMoney(it.bull, "", lang)}</td>
                    <td className="num">{it.price != null ? fmtMoney(it.price, it.currency, lang) : "—"}</td>
                    <td className={`num ${tone(it.upside)}`}>{it.upside != null ? fmtPct(it.upside, lang) : "—"}</td>
                    <td className="nowrap">
                      <button className="mini" onClick={() => onLoadSaved(it)}>{t.load}</button>
                      <button className="mini danger" onClick={() => setSaved(saved.filter((_, j) => j !== i))}>{t.remove}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
