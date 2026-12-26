import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { newsLinks } from "../data/provider.js";
import { parseNum, daysUntil } from "../lib/format.js";
import { sk } from "../lib/tr.js";

// Web addresses of brokers' platforms (opened in a new tab).
const BROKER_URLS = {
  xtb: "https://xstation5.xtb.com/",
  revolut: "https://app.revolut.com/",
  trading212: "https://app.trading212.com/",
  ibkr: "https://www.interactivebrokers.com/portal/",
  degiro: "https://trader.degiro.nl/",
  etoro: "https://www.etoro.com/portfolio",
  tastytrade: "https://my.tastytrade.com/",
  fio: "https://ebroker.fio.cz/",
  erste: "https://george.csas.cz/",
};

/**
 * "⋯" menu for one stock row.
 * it: { ticker, symbol, name, held, mag7, brokers: [id] }
 */
export default function RowMenu({ it, note, alert, onSaveNote, onSaveAlert, onBuyLevel, onTarget, onRemove, onValuate, brokerName, t, earnings, lang }) {
  const M = t.rowMenu;
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(null); // "note" | "alert"
  const ref = useRef(null);
  const popRef = useRef(null);
  const [pos, setPos] = useState(null); // the menu is drawn on top of the whole page (body), never see-through

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && !(popRef.current && popRef.current.contains(e.target)) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  useEffect(() => {
    if (!open) return;
    const off = () => setOpen(false);
    window.addEventListener("resize", off);
    window.addEventListener("scroll", off, true);
    return () => { window.removeEventListener("resize", off); window.removeEventListener("scroll", off, true); };
  }, [open]);
  useLayoutEffect(() => {
    if (!open || !ref.current) { setPos(null); return; }
    const b = ref.current.getBoundingClientRect();
    const h = popRef.current ? popRef.current.offsetHeight : 340;
    const below = b.bottom + 6 + h <= window.innerHeight - 8;
    setPos({ top: below ? b.bottom + 6 : Math.max(8, b.top - 6 - h), right: Math.max(8, window.innerWidth - b.right) });
  }, [open]);

  const links = newsLinks(it.symbol);
  const pick = (fn) => () => { setOpen(false); fn(); };

  return (
    <div className="row-menu" ref={ref}>
      <button className="rm-dots" aria-label={M.more} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>⋯</button>
      {open && createPortal(
        <div className="rm-pop rm-pop-fixed card" role="menu" ref={popRef} onClick={(e) => e.stopPropagation()} style={pos ? { top: pos.top, right: pos.right } : { visibility: "hidden", top: 0, right: 8 }}>
          {earnings !== undefined && (() => {
            const en = lang === "en";
            if (!earnings) return <div className="rm-earn muted">📅 {en ? "Next earnings: date not known yet" : sk("Výsledky (earnings): termín zatím není známý")}</div>;
            const d = daysUntil(earnings);
            const [y, m, dd] = String(earnings).slice(0, 10).split("-");
            const when = d === 0 ? (en ? "today" : sk("dnes")) : d === 1 ? (en ? "tomorrow" : sk("zítra")) : d > 1 ? (en ? `in ${d} days` : d <= 4 ? sk`za ${d} dny` : sk`za ${d} dní`) : "";
            return <div className={`rm-earn${d >= 0 && d <= 7 ? " soon" : ""}`}>📅 {en ? "Earnings:" : sk("Výsledky (earnings):")} <b>{`${+dd}. ${+m}. ${y}`}</b>{when && <span> · {when}</span>}</div>;
          })()}
          <button role="menuitem" onClick={pick(() => setDialog("note"))}>📖 {M.thesis}</button>
          <button role="menuitem" onClick={pick(onBuyLevel)}>🎯 {M.buyLevel}</button>
          {onTarget && <button role="menuitem" onClick={pick(onTarget)}>🏁 {lang === "en" ? "Target (sell) price" : sk("Cílová cena (prodej)")}</button>}
          <button role="menuitem" onClick={pick(() => setDialog("alert"))}>🔔 {M.alert}</button>
          <button role="menuitem" onClick={pick(onValuate)}>🧮 {M.valuate}</button>
          <a role="menuitem" href={links.yahoo} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>📰 {M.news}</a>
          {(it.brokers || []).filter((b) => BROKER_URLS[b]).map((b) => (
            <a key={b} role="menuitem" href={BROKER_URLS[b]} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>↗ {M.openIn(brokerName(b))}</a>
          ))}
          {onRemove && <><hr /><button role="menuitem" className="danger" onClick={pick(onRemove)}>🗑 {M.remove}</button></>}
        </div>,
        document.body,
      )}

      {dialog === "note" && (
        <Dialog title={`${M.thesis} – ${it.ticker}`} onClose={() => setDialog(null)}>
          <form className="auth-form" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements; onSaveNote({ thesis: f.thesis.value.trim(), note: f.note.value.trim(), updated: new Date().toISOString().slice(0, 10) }); setDialog(null); }}>
            <label>{M.thesisLabel}<textarea name="thesis" rows={4} defaultValue={note?.thesis || ""} placeholder={M.thesisPh} /></label>
            <label>{M.noteLabel}<textarea name="note" rows={3} defaultValue={note?.note || ""} placeholder={M.notePh} /></label>
            {note?.updated && <div className="muted tiny">{M.updated}: {note.updated}</div>}
            <button className="btn" type="submit">{M.save}</button>
          </form>
        </Dialog>
      )}

      {dialog === "alert" && (
        <Dialog title={`${M.alert} – ${it.ticker}`} onClose={() => setDialog(null)}>
          <form className="auth-form" onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget.elements;
            const above = parseNum(f.above.value), below = parseNum(f.below.value);
            onSaveAlert(Number.isFinite(above) || Number.isFinite(below) ? { above: Number.isFinite(above) ? above : null, below: Number.isFinite(below) ? below : null } : null);
            setDialog(null);
          }}>
            <label>{M.above}<input name="above" inputMode="decimal" defaultValue={alert?.above ?? ""} /></label>
            <label>{M.below}<input name="below" inputMode="decimal" defaultValue={alert?.below ?? ""} /></label>
            <div className="muted tiny">{M.alertNote}</div>
            <button className="btn" type="submit">{M.save}</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function Dialog({ title, onClose, children }) {
  // drawn on the page itself (body): the row's dimmed actions must not make it see-through
  return createPortal(
    <div className="modal-backdrop" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="section-head">
          <h2 style={{ fontSize: 17 }}>{title}</h2>
          <button className="wl-x" onClick={onClose} aria-label="×">×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
