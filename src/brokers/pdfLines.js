// Groups pdf.js text items into visual lines (arrays of cell strings, left→right).
// Works with any pdf.js `getDocument` implementation passed in (browser or node).

export async function pdfToLines(pdfjs, data) {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      const s = (it.str || "").trim();
      if (!s) continue;
      const y = Math.round(it.transform[5]);
      // merge items whose baseline is within 2pt
      let key = [...rows.keys()].find((k) => Math.abs(k - y) <= 2);
      if (key === undefined) { key = y; rows.set(key, []); }
      rows.get(key).push({ x: it.transform[4], s });
    }
    [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, cells]) => lines.push(cells.sort((a, b) => a.x - b.x).map((c) => c.s)));
  }
  return lines;
}
