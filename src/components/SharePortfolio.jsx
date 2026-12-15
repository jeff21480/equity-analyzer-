import { useEffect, useRef, useState } from "react";
import { sectorLabel } from "../lib/sectors.js";
import { fmtPct, cleanName } from "../lib/format.js";
import { sk } from "../lib/tr.js";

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

// one entry per company: the same stock held at several brokers is added up
export function mergeStocks(stocks) {
  const m = new Map();
  for (const x of stocks || []) {
    if (!(x.valueAcc > 0)) continue;
    const k = String(x.ticker || "").toUpperCase().replace(/\.[A-Z]{1,3}$/, "");
    const cur = m.get(k);
    if (cur) cur.value += x.valueAcc;
    else m.set(k, { label: k, name: cleanName(x.name, x.ticker), value: x.valueAcc });
  }
  return [...m.values()];
}

// a calm palette that stays readable on the dark background (neighbours differ clearly)
const PALETTE = ["#7c5cff", "#22c3e6", "#f5a524", "#2ecc71", "#ff6b8b", "#4f8cff", "#ffd23f", "#00b8a9", "#c86bfa", "#ff8a3d", "#8bd450"];
const MAX = 12;

function slicesOf(items, other) {
  const tot = items.reduce((s, x) => s + x.value, 0) || 1;
  let s = [...items].filter((x) => x.value > 0 && x.value / tot >= 0.0005).sort((a, b) => b.value - a.value).map((x) => ({ ...x, pct: (x.value / tot) * 100 }));
  // the 12 biggest by name, the rest as one "Other (n)" slice
  if (s.length > MAX + 1) { const rest = s.slice(MAX); s = s.slice(0, MAX); s.push({ label: `${other} (${rest.length})`, name: rest.slice(0, 4).map((x) => x.label).join(", ") + (rest.length > 4 ? "…" : ""), pct: rest.reduce((a, b) => a + b.pct, 0), other: true }); }
  let ci = 0;
  return s.map((x) => ({ ...x, color: x.other ? "#5d5a78" : x.cash ? "#a3b1c2" : PALETTE[ci++ % PALETTE.length] }));
}

function draw(canvas, slices, title, subtitle, footer, lang, center) {
  const rowH = 74, listTop = 1000;
  const W = 1080, H = listTop + slices.length * rowH + 130, ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  // background: deep gradient + soft glow behind the ring
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#1b1446"); g.addColorStop(1, "#08070f");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = 560, r1 = 300, r0 = 200;
  const glow = ctx.createRadialGradient(cx, cy, 50, cx, cy, 520); glow.addColorStop(0, "rgba(124,92,255,.28)"); glow.addColorStop(1, "rgba(124,92,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  // header
  ctx.fillStyle = "#7c5cff"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(80, 70, 64, 64, 16) : ctx.rect(80, 70, 64, 64); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = font(800, 40); ctx.textAlign = "center"; ctx.fillText("E", 112, 116); ctx.textAlign = "left";
  ctx.fillStyle = "#fff"; ctx.font = font(800, 58); ctx.fillText(title, 168, 120);
  ctx.fillStyle = "#a9a6c6"; ctx.font = font(600, 32); ctx.fillText(subtitle, 80, 196);
  // ring
  let a = -Math.PI / 2;
  for (const s of slices) {
    const a1 = a + (s.pct / 100) * Math.PI * 2;
    const gap = a1 - a > 0.04 ? 0.012 : 0;
    if (a1 - a > 0.0005) {
      ctx.beginPath(); ctx.arc(cx, cy, r1, a + gap, a1 - gap); ctx.arc(cx, cy, r0, a1 - gap, a + gap, true); ctx.closePath();
      ctx.fillStyle = s.color; ctx.fill();
    }
    if (s.pct >= 7) {
      const m = (a + a1) / 2, rm = (r0 + r1) / 2;
      ctx.fillStyle = "#fff"; ctx.font = font(800, 32); ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 6;
      ctx.fillText(`${Math.round(s.pct)} %`, cx + rm * Math.cos(m), cy + rm * Math.sin(m) + 11);
      ctx.shadowBlur = 0; ctx.textAlign = "left";
    }
    a = a1;
  }
  // centre
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff"; ctx.font = font(800, 76); ctx.fillText(center.big, cx, cy + 10);
  ctx.fillStyle = "#a9a6c6"; ctx.font = font(600, 30); ctx.fillText(center.small, cx, cy + 56);
  ctx.textAlign = "left";
  // list: colour dot, ticker + company, bar, percent
  const maxPct = Math.max(...slices.filter((s) => !s.other).map((s) => s.pct), 1);
  slices.forEach((s, i) => {
    const y = listTop + i * rowH;
    if (i % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,.035)"; ctx.fillRect(60, y - 44, W - 120, rowH); }
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(102, y - 8, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = font(800, 32);
    let label = s.label;
    const maxW = s.name ? 190 : 460;
    while (ctx.measureText(label).width > maxW && label.length > 3) label = label.slice(0, -2) + "…";
    ctx.fillText(label, 134, y + 3);
    if (s.name) {
      ctx.fillStyle = "#8f8cae"; ctx.font = font(500, 24);
      let nm = s.name;
      while (ctx.measureText(nm).width > 260 && nm.length > 3) nm = nm.slice(0, -2) + "…";
      ctx.fillText(nm, 340, y + 1);
    }
    const bx = 620, bw = 260;
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, y - 18, bw, 16, 8) : ctx.rect(bx, y - 18, bw, 16); ctx.fill();
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, y - 18, Math.max(8, Math.min(1, s.pct / maxPct) * bw), 16, 8) : ctx.rect(bx, y - 18, (s.pct / maxPct) * bw, 16); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = font(800, 32); ctx.textAlign = "right"; ctx.fillText(fmtPct(s.pct, lang, 1, false), W - 80, y + 3); ctx.textAlign = "left";
  });
  ctx.fillStyle = "#6f6c8e"; ctx.font = font(600, 26); ctx.textAlign = "center"; ctx.fillText(footer, cx, H - 50); ctx.textAlign = "left";
}

export default function SharePortfolio({ sectors, stocks, lang, toast, compact }) {
  const T = sk(L[lang] || L.cz);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("sectors");
  const cv = useRef(null);
  const items = mode === "sectors"
    ? sectors.map((s) => ({ label: sectorLabel(s.key, lang), value: s.value, cash: s.key === "cash" }))
    : [...mergeStocks(stocks), ...sectors.filter((s) => s.key === "cash").map((s) => ({ label: sectorLabel("cash", lang), value: s.value, cash: true }))];
  const slices = slicesOf(items, T.other);
  const date = new Date().toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"));
  const sub = `${mode === "sectors" ? T.headS : T.headA} · ${date}`;
  const text = `📊 ${T.head} – ${mode === "sectors" ? T.headS.toLowerCase() : T.headA.toLowerCase()}\n` + slices.map((s, i) => `${i + 1}. ${s.label} ${fmtPct(s.pct, lang, 1, false)}`).join("\n") + `\n\n(${T.footer})`;
  const nStocks = mergeStocks(stocks).length;
  const nSec = sectors.filter((x) => x.value > 0 && x.key !== "cash").length;
  const center = mode === "sectors"
    ? { big: String(nSec), small: lang === "en" ? "sectors" : nSec === 1 ? sk("sektor") : nSec < 5 ? sk("sektory") : sk("sektorů") }
    : { big: String(nStocks), small: lang === "en" ? "stocks" : nStocks === 1 ? sk("akcie") : nStocks < 5 ? sk("akcie") : sk("akcií") };
  useEffect(() => { if (open && cv.current) draw(cv.current, slices, T.head, sub, T.footer, lang, center); });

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
