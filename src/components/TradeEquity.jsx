import { useState } from "react";
import { fmtMoney, fmtNum, fmtSignedMoney } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const L = {
  cz: { title: "Kumulativní zisk", all: "Vše", mtd: "Měsíc", qtd: "Čtvrtletí", ytd: "Rok", wins: "Zisky", losses: "Ztráty", none: "V tomto období žádné uzavřené obchody.", months: ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"], tip: "Součet zisků a ztrát uzavřených obchodů v čase (bez obchodů s neznámou nákupní cenou)." },
  en: { title: "Cumulative profit", all: "All", mtd: "MTD", qtd: "QTD", ytd: "YTD", wins: "Wins", losses: "Losses", none: "No closed trades in this period.", months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], tip: "Running total of closed-trade profits and losses (trades without a known buy price are left out)." },
};

export default function TradeEquity({ trades, ccy, lang }) {
  const T = sk(L[lang] || L.cz);
  const [per, setPer] = useState("all");
  const [hover, setHover] = useState(null);
  const now = new Date();
  const from = per === "mtd" ? new Date(now.getFullYear(), now.getMonth(), 1)
    : per === "qtd" ? new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
    : per === "ytd" ? new Date(now.getFullYear(), 0, 1) : null;
  const list = trades.filter((t) => t.closeTime && Number.isFinite(t.pl) && (!from || new Date(t.closeTime) >= from))
    .sort((a, b) => String(a.closeTime).localeCompare(String(b.closeTime)));
  let run = 0;
  const pts = list.map((t) => ({ d: new Date(t.closeTime), v: (run += t.pl), t }));
  const wins = list.filter((t) => t.pl > 0).length, losses = list.filter((t) => t.pl < 0).length;
  // monthly sums
  const mm = new Map();
  for (const t of list) { const d = new Date(t.closeTime); const k = `${d.getFullYear()}-${d.getMonth()}`; mm.set(k, (mm.get(k) || 0) + t.pl); }
  const months = [...mm.entries()].slice(-12).map(([k, v]) => { const [y, m] = k.split("-").map(Number); return { y, m, v }; });

  const W = 900, H = 260, pl = 70, pr = 20, pt = 16, pb = 22;
  const vals = [0, ...pts.map((p) => p.v)];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
  const t0 = pts.length ? +pts[0].d : 0, t1 = pts.length ? +pts[pts.length - 1].d : 1;
  const x = (d) => pl + (t1 > t0 ? ((+d - t0) / (t1 - t0)) : 0.5) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let path = pts.length ? `M${pl},${y(0)}` : "";
  for (const p of pts) path += ` H${x(p.d)} V${y(p.v)}`;
  const last = pts[pts.length - 1];
  const total = last ? last.v : 0;
  const up = total >= 0;
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const fd = (d) => d.toLocaleDateString(lang === "en" ? "en-GB" : sk("cs-CZ"));
  const maxM = Math.max(1, ...months.map((m) => Math.abs(m.v)));
  const area = pts.length ? `${path} H${x(last.d)} V${y(0)} H${pl} Z` : "";

  return (
    <div className="teq">
      <div className="teq-head">
        <div>
          <div className="teq-kicker">{T.title}</div>
          <div className={`teq-total ${up ? "up" : "down"}`}>{fmtSignedMoney(total, ccy, lang, 0)}</div>
          <div className="muted small">{T.wins} <b className="up">{wins}</b> · {T.losses} <b className="down">{losses}</b>{pts.length ? ` · ${fd(pts[0].d)} – ${fd(last.d)}` : ""}</div>
        </div>
        <div className="seg small">
          {["mtd", "qtd", "ytd", "all"].map((k) => <button key={k} className={per === k ? "active" : ""} onClick={() => setPer(k)}>{T[k]}</button>)}
        </div>
      </div>
      {!pts.length ? <p className="muted small">{T.none}</p> : (
        <>
          <div className="teq-chart" onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${W} ${H}`} className="teq-svg"
              onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const mx = ((e.clientX - r.left) / r.width) * W; let best = 0; pts.forEach((p, i) => { if (Math.abs(x(p.d) - mx) < Math.abs(x(pts[best].d) - mx)) best = i; }); setHover(best); }}>
              <defs>
                <linearGradient id="teq-g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={up ? "#1fc95f" : "#ff5c6c"} stopOpacity=".28" />
                  <stop offset="1" stopColor={up ? "#1fc95f" : "#ff5c6c"} stopOpacity="0" />
                </linearGradient>
              </defs>
              {ticks.map((v, i) => <g key={i}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="teq-grid" /><text x={pl - 8} y={y(v) + 4} textAnchor="end" className="teq-ax">{fmtMoney(v, "", lang, 0)}</text></g>)}
              <line x1={pl} x2={W - pr} y1={y(0)} y2={y(0)} className="teq-zero" />
              <path d={area} fill="url(#teq-g)" />
              <path d={path} fill="none" stroke={up ? "#1fc95f" : "#ff5c6c"} strokeWidth="2.2" strokeLinejoin="round" className="teq-line" />
              <circle cx={x(last.d)} cy={y(last.v)} r="5" fill={up ? "#1fc95f" : "#ff5c6c"} className="teq-dot" />
              {hover != null && <><line x1={x(pts[hover].d)} x2={x(pts[hover].d)} y1={pt} y2={H - pb} className="teq-cross" /><circle cx={x(pts[hover].d)} cy={y(pts[hover].v)} r="4" fill="#fff" /></>}
            </svg>
            {hover != null && (
              <div className="teq-tip" style={{ left: `${Math.min(80, Math.max(10, (x(pts[hover].d) / W) * 100))}%` }}>
                <b>{pts[hover].t.ticker}</b> {fmtSignedMoney(pts[hover].t.pl, ccy, lang, 0)}
                <div className="muted">{fd(pts[hover].d)} · Σ {fmtMoney(pts[hover].v, ccy, lang, 0)}</div>
              </div>
            )}
          </div>
          {months.length > 1 && (
            <div className="teq-months">
              {months.map((m) => (
                <div key={`${m.y}-${m.m}`} className="teq-m" title={`${T.months[m.m]} ${m.y}: ${fmtSignedMoney(m.v, ccy, lang, 0)}`}>
                  <span className="teq-mbar"><span className={m.v >= 0 ? "pos" : "neg"} style={{ height: `${(Math.abs(m.v) / maxM) * 100}%` }} /></span>
                  <span className="teq-ml">{T.months[m.m]}{m.m === 0 || months.length < 3 ? ` ${String(m.y).slice(2)}` : ""}</span>
                  <span className={`teq-mv ${m.v >= 0 ? "up" : "down"}`}>{fmtSignedMoney(m.v, "", lang, 0)}</span>
                </div>
              ))}
            </div>
          )}
          <p className="muted tiny">{T.tip}</p>
        </>
      )}
    </div>
  );
}
