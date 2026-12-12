import { useEffect, useRef, useState } from "react";
import { sectorLabel } from "../lib/sectors.js";
import { fmtPct } from "../lib/format.js";
import { DONUT_COLORS } from "./Donut.jsx";
import { sk } from "../lib/tr.js";
const EXTRA = [...DONUT_COLORS, "#2ec4d6", "#c96bd8", "#8aa83a", "#d65a4a", "#4a7bd6"];

const L = {
  cz: {
    btn: "Sdílet složení", title: "Sdílet složení portfolia", sub: "Sdílí se jen procenta – žádné částky, počty kusů ani zisky.",
    bySector: "Podle sektorů", byStock: "Podle akcií", share: "Sdílet…", wa: "Poslat přes WhatsApp", copy: "Kopírovat text", dl: "Stáhnout obrázek", close: "Zavřít",
    copied: "Text zkopírován – vložte ho do zprávy.", head: "Moje portfolio", headS: "Složení podle sektorů", headA: "Složení podle akcií", other: "Ostatní",
    footer: "Equity Analyzer · bez finančních údajů", waNote: "WhatsApp pošle text. Obrázek pošlete tlačítkem „Sdílet…“ (na mobilu), nebo ho stáhněte a přiložte.",
  },
  en: {
    btn: "Share allocation", title: "Share portfolio allocation", sub: "Only percentages are shared – no amounts, share counts or profits.",
    bySector: "By sector", byStock: "By stock", share: "Share…", wa: "Send via WhatsApp", copy: "Copy text", dl: "Download image", close: "Close",
    copied: "Text copied – paste it into a message.", head: "My portfolio", headS: "Allocation by sector", headA: "Allocation by stock", other: "Other",
    footer: "Equity Analyzer · no financial details", waNote: "WhatsApp sends the text. Send the image with “Share…” (on a phone), or download and attach it.",
  },
};

function slicesOf(items, other) {
  const tot = items.reduce((s, x) => s + x.value, 0) || 1;
  let s = [...items].filter((x) => x.value > 0 && x.value / tot >= 0.0005).sort((a, b) => b.value - a.value).map((x) => ({ ...x, pct: (x.value / tot) * 100 }));
  // show up to 12 named slices; only beyond that the smallest ones are grouped (and named)
  if (s.length > 12) { const rest = s.slice(11); s = s.slice(0, 11); s.push({ label: `${other}: ${rest.map((x) => x.label).join(", ")}`, pct: rest.reduce((a, b) => a + b.pct, 0), other: true }); }
  let ci = 0;
  return s.map((x) => ({ ...x, color: x.other ? "#6b6880" : x.cash ? "#a3b1c2" : EXTRA[ci++ % EXTRA.length] }));
}

function draw(canvas, slices, title, subtitle, footer, lang) {
  const W = 1080, H = 1350 + Math.max(0, Math.ceil(slices.length / 2) - 4) * 84, ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1a1240"); g.addColorStop(1, "#0b0a18");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff"; ctx.font = "800 64px Inter, system-ui, sans-serif"; ctx.fillText(title, 80, 130);
  ctx.fillStyle = "#a9a6c6"; ctx.font = "600 36px Inter, system-ui, sans-serif"; ctx.fillText(subtitle, 80, 185);
  const cx = W / 2, cy = 520, r1 = 270, r0 = 170;
  let a = -Math.PI / 2;
  for (const s of slices) {
    const a1 = a + (s.pct / 100) * Math.PI * 2;
    // tiny slices: no gap (a reversed arc would paint the whole ring)
    const g = a1 - a > 0.03 ? 0.01 : 0;
    if (a1 - a > 0.0005) {
      ctx.beginPath(); ctx.arc(cx, cy, r1, a + g, a1 - g); ctx.arc(cx, cy, r0, a1 - g, a + g, true); ctx.closePath();
      ctx.fillStyle = s.color; ctx.fill();
    }
    if (s.pct >= 6) {
      const m = (a + a1) / 2, rm = (r0 + r1) / 2;
      ctx.fillStyle = "#fff"; ctx.font = "800 34px Inter, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${Math.round(s.pct)} %`, cx + rm * Math.cos(m), cy + rm * Math.sin(m) + 12); ctx.textAlign = "left";
    }
    a = a1;
  }
  ctx.fillStyle = "#fff"; ctx.font = "800 46px Inter, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("100 %", cx, cy + 16); ctx.textAlign = "left";
  let y = 880;
  slices.forEach((s, i) => {
    const col = i % 2, row = Math.floor(i / 2), x = 80 + col * 470, yy = y + row * 84;
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, yy - 32, 40, 40, 10) : ctx.rect(x, yy - 32, 40, 40); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "700 31px Inter, system-ui, sans-serif";
    let label = s.label;
    while (ctx.measureText(label).width > 250 && label.length > 3) label = label.slice(0, -2) + "…";
    ctx.fillText(label, x + 58, yy);
    ctx.fillStyle = "#cfcbea"; ctx.font = "800 34px Inter, system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillText(fmtPct(s.pct, lang, 1, false), x + 440, yy); ctx.textAlign = "left";
  });
  ctx.fillStyle = "#7d7a9c"; ctx.font = "600 28px Inter, system-ui, sans-serif"; ctx.fillText(footer, 80, H - 60);
}

export default function SharePortfolio({ sectors, stocks, lang, toast, compact }) {
  const T = sk(L[lang] || L.cz);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("sectors");
  const cv = useRef(null);
  const items = mode === "sectors"
    ? sectors.map((s) => ({ label: sectorLabel(s.key, lang), value: s.value, cash: s.key === "cash" }))
    : [...stocks.map((s) => ({ label: s.ticker, value: s.valueAcc })), ...sectors.filter((s) => s.key === "cash").map((s) => ({ label: sectorLabel("cash", lang), value: s.value, cash: true }))];
  const slices = slicesOf(items, T.other);
  const date = new Date().toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"));
  const sub = `${mode === "sectors" ? T.headS : T.headA} · ${date}`;
  const text = `📊 ${T.head} – ${mode === "sectors" ? T.headS.toLowerCase() : T.headA.toLowerCase()}\n` + slices.map((s, i) => `${i + 1}. ${s.label} ${fmtPct(s.pct, lang, 1, false)}`).join("\n") + `\n\n(${T.footer})`;
  useEffect(() => { if (open && cv.current) draw(cv.current, slices, T.head, sub, T.footer, lang); });

  const blob = () => new Promise((res) => cv.current.toBlob(res, "image/png"));
  const share = async () => {
    try {
      const b = await blob();
      const file = new File([b], "portfolio.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, title: T.head });
      else if (navigator.share) await navigator.share({ text, title: T.head });
      else { await navigator.clipboard?.writeText(text); toast?.(T.copied); }
    } catch { /* user cancelled */ }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast?.(T.copied); } catch { /* ignore */ } };
  const download = async () => { const b = await blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "portfolio.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

  return (
    <>
      <button className={compact ? "pfs-ico" : "btn secondary share-btn"} onClick={() => setOpen(true)} title={T.btn} aria-label={T.btn}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg>
        {!compact && T.btn}
      </button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="card share-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={T.title}>
            <div className="section-head"><div><h2>{T.title}</h2><div className="muted small">{T.sub}</div></div><button className="wl-x" onClick={() => setOpen(false)} aria-label={T.close}>×</button></div>
            <div className="seg" style={{ marginBottom: 10 }}>
              <button className={mode === "sectors" ? "active" : ""} onClick={() => setMode("sectors")}>{T.bySector}</button>
              <button className={mode === "stocks" ? "active" : ""} onClick={() => setMode("stocks")}>{T.byStock}</button>
            </div>
            <canvas ref={cv} className="share-canvas" />
            <div className="share-actions">
              <button className="btn" onClick={share}>{T.share}</button>
              <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{T.wa}</a>
              <button className="btn secondary" onClick={copy}>{T.copy}</button>
              <button className="btn secondary" onClick={download}>{T.dl}</button>
            </div>
            <p className="muted tiny">{T.waNote}</p>
          </div>
        </div>
      )}
    </>
  );
}
