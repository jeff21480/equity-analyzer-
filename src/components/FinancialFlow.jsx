import { useEffect, useState } from "react";
import { getFinancials } from "../data/provider.js";
import { fmtNum, fmtPct } from "../lib/format.js";
import Donut from "./Donut.jsx";
import { sk } from "../lib/tr.js";

const L = {
  cz: {
    title: "Kam tečou peníze z tržeb", years: "Roky", quarters: "Čtvrtletí",
    per100: (cur, p) => sk`Z každých 100 ${cur} tržeb zůstalo ${p} ${cur} čistého zisku.`,
    per100Loss: (cur, p) => sk`Z každých 100 ${cur} tržeb firma ${p} ${cur} prodělala.`,
    segments: "Odkud tržby přicházejí", history: "Tržby a čistý zisk v čase",
    revenue: "Tržby", cogs: "Náklady na tržby", gross: "Hrubý zisk", opex: "Provozní náklady", op: "Provozní zisk", opLoss: "Provozní ztráta",
    net: "Čistý zisk", netLoss: "Čistá ztráta", taxOther: "Daně a ostatní", rnd: "Výzkum a vývoj", sga: "Prodej a správa", otherOpex: "Ostatní provozní",
    margin: "marže", ttm: "Posl. 12 měsíců", ttmNote: "Posledních 12 měsíců – spočteno z tržeb, marží a čistého zisku firmy (stejná čísla jako v ukazatelích výše). Podrobný výkaz po letech se zobrazí po připojení datového poskytovatele.", demo: "UKÁZKOVÁ data (vymyšlená) – skutečné výkazy se zobrazí po připojení datového poskytovatele.",
    segDemo: "Rozdělení tržeb je ukázkové.", noSeg: "Rozdělení tržeb podle segmentů zatím není k dispozici.",
    bn: "mld.", mn: "mil.", fy: "Rok", q: "Q",
  },
  en: {
    title: "Where the revenue goes", years: "Years", quarters: "Quarters",
    per100: (cur, p) => `Of every 100 ${cur} of revenue, ${p} ${cur} was left as net profit.`,
    per100Loss: (cur, p) => `Of every 100 ${cur} of revenue, the company lost ${p} ${cur}.`,
    segments: "Where revenue comes from", history: "Revenue and net income over time",
    revenue: "Revenue", cogs: "Cost of revenue", gross: "Gross profit", opex: "Operating expenses", op: "Operating income", opLoss: "Operating loss",
    net: "Net income", netLoss: "Net loss", taxOther: "Taxes & other", rnd: "R&D", sga: "Sales & admin", otherOpex: "Other operating",
    margin: "margin", ttm: "Last 12 months", ttmNote: "Last 12 months – computed from the company's revenue, margins and net income (the same numbers as the ratios above). Year-by-year statements appear once a data provider is connected.", demo: "DEMO data (made up) – real statements appear once a data provider is connected.",
    segDemo: "Revenue split is demo data.", noSeg: "Revenue by segment is not available yet.",
    bn: "bn", mn: "m", fy: "FY", q: "Q",
  },
};
const SEG = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];
const C = { rev: "#338ced", profit: "#00a888", cost: "#e24d8b", loss: "#ff5c6c" };

function money(v, cur, lang, T) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e9) return `${s}${fmtNum(a / 1e9, lang, 1)} ${T.bn} ${cur}`;
  if (a >= 1e6) return `${s}${fmtNum(a / 1e6, lang, 0)} ${T.mn} ${cur}`;
  return `${s}${fmtNum(a, lang, 0)} ${cur}`;
}
function periodLabel(date, period, T) {
  if (date === "TTM") return T.ttm;
  const d = new Date(String(date) + "T00:00:00");
  if (period === "quarterly") return `${T.q}${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
  return String(d.getFullYear());
}

// Simple left→right flow diagram. nodes: {id, col, label, value, color}; links: {from, to, value, color}
function Flow({ nodes, links, cur, lang, T }) {
  const W = 960, H = 380, padY = 14, nodeW = 12, gap = 16;
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const colX = (c) => 10 + (c * (W - 230)) / Math.max(1, cols - 1);
  const maxCol = Math.max(...Array.from({ length: cols }, (_, c) => nodes.filter((n) => n.col === c).reduce((s, n) => s + n.value, 0)));
  const colCount = Math.max(...Array.from({ length: cols }, (_, c) => nodes.filter((n) => n.col === c).length));
  const k = (H - 2 * padY - (colCount - 1) * gap) / maxCol;
  const pos = {};
  let bottom = H;
  for (let c = 0; c < cols; c++) {
    let y = padY;
    for (const n of nodes.filter((x) => x.col === c)) {
      const h = Math.max(2, n.value * k);
      pos[n.id] = { x: colX(c), y, h, out: y, in: y };
      y += Math.max(h, 38) + gap; // keep room for the two-line label
    }
    bottom = Math.max(bottom, y - gap + padY);
  }
  const bands = links.filter((l) => l.value > 0).map((l, i) => {
    const s = pos[l.from], t = pos[l.to];
    const h = l.value * k;
    const sy = s.out, ty = t.in;
    s.out += h; t.in += h;
    const x0 = s.x + nodeW, x1 = t.x, mx = (x0 + x1) / 2;
    return <path key={i} d={`M${x0},${sy} C${mx},${sy} ${mx},${ty} ${x1},${ty} L${x1},${ty + h} C${mx},${ty + h} ${mx},${sy + h} ${x0},${sy + h} Z`} fill={l.color} className="ff-band" />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${bottom}`} className="ff-svg" role="img" aria-label={T.title}>
      {bands}
      {nodes.map((n) => {
        const p = pos[n.id];
        const lx = p.x + nodeW + 8;
        return (
          <g key={n.id}>
            <rect x={p.x} y={p.y} width={nodeW} height={p.h} rx="3" fill={n.color} />
            <text x={lx} y={p.y + (p.h < 38 ? 13 : Math.min(p.h / 2, 24) + 4)} className="ff-lbl" textAnchor="start">
              <tspan className="ff-name">{n.label}</tspan>
              <tspan x={lx} dy="16" className="ff-val">{money(n.value * (n.neg ? -1 : 1), cur, lang, T)}</tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function FinancialFlow({ symbol, price, currency, lang, name }) {
  const T = sk(L[lang] || L.cz);
  const [period, setPeriod] = useState("annual");
  const [data, setData] = useState(null);
  const [idx, setIdx] = useState(-1);
  useEffect(() => {
    let on = true;
    setData(null);
    getFinancials(symbol, price, period, name).then((d) => { if (on) { setData(d); setIdx((d?.periods?.length || 0) - 1); } });
    return () => { on = false; };
  }, [symbol, period]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = data?.currency || currency || "USD";
  const curSym = cur === "USD" ? "$" : cur === "EUR" ? "€" : cur;
  const p = data?.periods?.[idx];

  let flow = null;
  if (p && p.revenue > 0) {
    const nodes = [], links = [];
    const segs = (data.segments || []).filter((s) => s.value > 0).sort((a, b) => b.value - a.value); // same order/colours as the donut
    const segCol = segs.length && idx === data.periods.length - 1 ? 1 : 0;
    if (segCol) segs.forEach((s, i) => { nodes.push({ id: "s" + i, col: 0, label: s.name, value: s.value * (p.revenue / segs.reduce((a, b) => a + b.value, 0)), color: SEG[i % SEG.length] }); links.push({ from: "s" + i, to: "rev", value: nodes[nodes.length - 1].value, color: SEG[i % SEG.length] + "55" }); });
    const gross = Math.max(0, p.grossProfit ?? p.revenue - (p.costOfRevenue || 0));
    const cogs = Math.max(0, p.revenue - gross);
    const opInc = p.operatingIncome ?? 0;
    const opex = Math.max(0, gross - opInc);
    const net = p.netIncome ?? 0;
    nodes.push({ id: "rev", col: segCol, label: T.revenue, value: p.revenue, color: C.rev });
    nodes.push({ id: "gross", col: segCol + 1, label: T.gross, value: gross, color: C.profit });
    nodes.push({ id: "cogs", col: segCol + 1, label: T.cogs, value: cogs, color: C.cost });
    links.push({ from: "rev", to: "gross", value: gross, color: C.profit + "55" }, { from: "rev", to: "cogs", value: cogs, color: C.cost + "40" });
    if (opInc > 0) {
      nodes.push({ id: "op", col: segCol + 2, label: T.op, value: Math.min(opInc, gross), color: C.profit });
      links.push({ from: "gross", to: "op", value: Math.min(opInc, gross), color: C.profit + "55" });
    }
    nodes.push({ id: "opex", col: segCol + 2, label: T.opex, value: Math.min(opex, gross), color: C.cost });
    links.push({ from: "gross", to: "opex", value: Math.min(opex, gross), color: C.cost + "40" });
    if (opInc > 0) {
      const netPos = Math.max(0, Math.min(net, opInc));
      if (netPos > 0) { nodes.push({ id: "net", col: segCol + 3, label: T.net, value: netPos, color: C.profit }); links.push({ from: "op", to: "net", value: netPos, color: C.profit + "66" }); }
      const rest = opInc - netPos;
      if (rest > 0) { nodes.push({ id: "tax", col: segCol + 3, label: T.taxOther, value: rest, color: C.cost }); links.push({ from: "op", to: "tax", value: rest, color: C.cost + "40" }); }
    }
    const scale = opex > 0 ? Math.min(opex, gross) / ((p.rnd || 0) + (p.sga || 0) + (p.otherOpex || 0) || opex) : 0;
    [["rnd", T.rnd, p.rnd], ["sga", T.sga, p.sga], ["oth", T.otherOpex, p.otherOpex]].forEach(([id, label, v]) => {
      const val = (v || 0) * scale;
      if (val > 0.004 * p.revenue) { nodes.push({ id, col: segCol + 3, label, value: val, color: "#b0477a" }); links.push({ from: "opex", to: id, value: val, color: C.cost + "30" }); }
    });
    flow = { nodes, links };
  }

  const per100 = p && p.revenue ? (p.netIncome / p.revenue) * 100 : NaN;
  const hist = data?.periods || [];
  const maxRev = Math.max(1, ...hist.map((x) => x.revenue || 0));

  return (
    <div className="panel ff">
      <div className="ff-head">
        <div>
          <h3 className="card-title" style={{ margin: 0 }}>{T.title}</h3>
          {Number.isFinite(per100) && (
            <div className={`ff-sum ${per100 >= 0 ? "" : "neg"}`}>
              {per100 >= 0 ? T.per100(curSym, fmtNum(per100, lang, 0)) : T.per100Loss(curSym, fmtNum(-per100, lang, 0))}
            </div>
          )}
        </div>
        <div className="ff-ctrl">
          {!data?.ttm && <div className="seg small">
            <button className={period === "annual" ? "active" : ""} onClick={() => setPeriod("annual")}>{T.years}</button>
            <button className={period === "quarterly" ? "active" : ""} onClick={() => setPeriod("quarterly")}>{T.quarters}</button>
          </div>}
          {hist.length > 1 && (
            <select className="ff-sel" value={idx} onChange={(e) => setIdx(Number(e.target.value))}>
              {hist.map((x, i) => <option key={i} value={i}>{periodLabel(x.date, period, T)}</option>)}
            </select>
          )}
        </div>
      </div>

      {!data ? <div className="muted small">…</div> : !flow ? <div className="muted small">—</div> : (
        <div className="ff-scroll"><Flow nodes={flow.nodes} links={flow.links} cur={curSym} lang={lang} T={T} /></div>
      )}

      {data && (
        <div className="ff-bottom">
          <div>
            <h4 className="mini-title">{T.history}</h4>
            <div className="ff-hist">
              {hist.map((x, i) => {
                const m = x.revenue ? (x.netIncome / x.revenue) * 100 : NaN;
                return (
                  <button key={i} className={`ff-hcol ${i === idx ? "active" : ""}`} onClick={() => setIdx(i)} title={`${T.revenue}: ${money(x.revenue, curSym, lang, T)} · ${T.net}: ${money(x.netIncome, curSym, lang, T)}`}>
                    <span className="ff-bars">
                      <span className="ff-b rev" style={{ height: `${(x.revenue / maxRev) * 100}%` }} />
                      <span className={`ff-b net ${x.netIncome < 0 ? "neg" : ""}`} style={{ height: `${(Math.abs(x.netIncome) / maxRev) * 100}%` }} />
                    </span>
                    <span className="ff-hl">{periodLabel(x.date, period, T)}</span>
                    <span className={`ff-hm ${m >= 0 ? "up" : "down"}`}>{fmtPct(m, lang, 0, false)}</span>
                  </button>
                );
              })}
            </div>
            <div className="ff-legend"><span><i style={{ background: C.rev }} />{T.revenue}</span><span><i style={{ background: C.profit }} />{T.net}</span><span className="muted">% = {T.net.toLowerCase()} / {T.revenue.toLowerCase()}</span></div>
          </div>
          <div>
            <h4 className="mini-title">{T.segments}</h4>
            {data.segments?.length ? (
              <>
                <Donut items={data.segments.map((s, i) => ({ key: "s" + i, label: s.name, value: s.value / 1e9 }))} currency={`${T.bn} ${curSym}`} lang={lang} valueDigits={1} totalLabel={T.revenue} otherLabel="…" />
                {data.demo && <p className="muted tiny">{T.segDemo}</p>}
              </>
            ) : <p className="muted small">{T.noSeg}</p>}
          </div>
        </div>
      )}
      {data?.demo && <p className="demo-inline">{T.demo}</p>}
      {data?.ttm && <p className="muted tiny">{T.ttmNote}</p>}
    </div>
  );
}
