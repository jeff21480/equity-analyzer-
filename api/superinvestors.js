// GET /api/superinvestors?cik=0001067983
// Latest 13F-HR holdings of an investment manager + changes vs. the previous 13F.
// Data: SEC EDGAR (public). Needs env SEC_CONTACT_EMAIL. Written from SEC docs,
// untested until deployed – verify on first use.
import { archiveBase, blocks, recentFilings, secHeaders, secJson, secText, val } from "./_lib/sec.js";
import freshHandler from "./_lib/fresh.js";

async function holdings(cik, filing) {
  const base = archiveBase(cik, filing.accession);
  const idx = await secJson(`${base}/index.json`);
  const items = idx.directory?.item || [];
  // information table = the XML that is not the primary document
  const xmlItem = items.find((i) => /\.xml$/i.test(i.name) && !/primary_doc/i.test(i.name));
  if (!xmlItem) return [];
  const xml = await secText(`${base}/${xmlItem.name}`);
  const map = new Map();
  for (const row of blocks(xml, "infoTable")) {
    const cusip = val(row, "cusip");
    const putCall = val(row, "putCall");
    if (putCall) continue; // skip options
    const value = Number(val(row, "value")) || 0; // USD (filings from 2023 on)
    const shares = Number(val(row, "shrsOrPrnAmt/sshPrnamt")) || 0;
    const cur = map.get(cusip) || { cusip, name: val(row, "nameOfIssuer"), cls: val(row, "titleOfClass"), value: 0, shares: 0 };
    cur.value += value;
    cur.shares += shares;
    map.set(cusip, cur);
  }
  return [...map.values()].sort((a, b) => b.value - a.value);
}

// CUSIP → ticker via OpenFIGI (free, no key, max 10 per request). Best effort.
async function tickers(cusips) {
  const out = {};
  for (let i = 0; i < cusips.length; i += 10) {
    const chunk = cusips.slice(i, i + 10);
    try {
      const r = await fetch("https://api.openfigi.com/v3/mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chunk.map((c) => ({ idType: "ID_CUSIP", idValue: c, exchCode: "US" }))),
      });
      if (!r.ok) break;
      const d = await r.json();
      d.forEach((res, j) => {
        const t = res?.data?.[0]?.ticker;
        if (t) out[chunk[j]] = t;
      });
    } catch {
      break;
    }
  }
  return out;
}

export default async function handler(req, res) {
  // ?ciks=… → fast filings (13D/13G, Form 4) of several investors (one function to stay within the plan limit)
  if (req.query.ciks) return freshHandler(req, res);
  if (!secHeaders()) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const cik = String(req.query.cik || "").replace(/\D/g, "");
  if (!cik) {
    res.status(400).json({ error: "no_cik" });
    return;
  }
  try {
    const { name, filings } = await recentFilings(cik, "13F-HR", 2);
    if (!filings.length) {
      res.status(404).json({ error: "no_13f" });
      return;
    }
    const [cur, prev] = await Promise.all([holdings(cik, filings[0]), filings[1] ? holdings(cik, filings[1]) : []]);
    const prevMap = new Map(prev.map((h) => [h.cusip, h]));
    const curSet = new Set(cur.map((h) => h.cusip));
    const total = cur.reduce((s, h) => s + h.value, 0);
    const prevTotal = prev.reduce((s, h) => s + h.value, 0);
    const top = cur.slice(0, 40);
    const tk = await tickers(top.map((h) => h.cusip));
    const rows = cur.map((h) => {
      const p = prevMap.get(h.cusip);
      const change = !p ? "new" : h.shares > p.shares * 1.001 ? "add" : h.shares < p.shares * 0.999 ? "trim" : "same";
      return { ...h, ticker: tk[h.cusip] || null, weight: total ? (h.value / total) * 100 : 0, prevShares: p?.shares ?? 0, change };
    });
    const sold = prev.filter((h) => !curSet.has(h.cusip)).map((h) => ({ ...h, ticker: tk[h.cusip] || null, change: "sold" }));
    const act = (k) => rows.filter((r) => r.change === k);
    const flow = (list, f) => list.reduce((s, r) => s + f(r), 0);
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=172800");
    res.status(200).json({
      cik,
      name,
      period: filings[0].period,
      filed: filings[0].filed,
      prevPeriod: filings[1]?.period || null,
      total,
      prevTotal,
      positions: rows.length,
      top5: rows.slice(0, 5).reduce((s, r) => s + r.weight, 0),
      holdings: rows.slice(0, 60),
      sold: sold.slice(0, 30),
      activity: {
        new: act("new").length,
        add: act("add").length,
        trim: act("trim").length,
        sold: sold.length,
        // approximate flows: share change × current price per share (value / shares)
        bought: flow([...act("new"), ...act("add")], (r) => (r.shares - r.prevShares) * (r.value / (r.shares || 1))),
        soldValue: flow(act("trim"), (r) => (r.prevShares - r.shares) * (r.value / (r.shares || 1))) + flow(sold, (r) => r.value),
      },
    });
  } catch (e) {
    res.status(502).json({ error: "sec_failed", detail: String(e.message || e) });
  }
}
