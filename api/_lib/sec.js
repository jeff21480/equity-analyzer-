// Helpers for SEC EDGAR (public, free). SEC requires a descriptive User-Agent with
// a contact e-mail: set Vercel env var SEC_CONTACT_EMAIL. Max ~10 requests/second.
// Docs: https://www.sec.gov/search-filings/edgar-application-programming-interfaces

export function secHeaders() {
  const email = process.env.SEC_CONTACT_EMAIL;
  if (!email) return null;
  return { "User-Agent": `EquityAnalyzer ${email}`, "Accept-Encoding": "gzip, deflate" };
}

export const pad10 = (cik) => String(cik).replace(/\D/g, "").padStart(10, "0");

export async function secJson(url) {
  const h = secHeaders();
  const r = await fetch(url, { headers: h });
  if (!r.ok) throw new Error(`SEC ${r.status} ${url}`);
  return r.json();
}

export async function secText(url) {
  const h = secHeaders();
  const r = await fetch(url, { headers: h });
  if (!r.ok) throw new Error(`SEC ${r.status} ${url}`);
  return r.text();
}

// Minimal XML helpers (EDGAR XML is simple and regular).
const strip = (s) => s.replace(/^[^:>]+:/, ""); // drop namespace prefix
export function blocks(xml, tag) {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}[\\s>][\\s\\S]*?</(?:[\\w-]+:)?${tag}>`, "gi");
  return xml.match(re) || [];
}
export function val(xml, path) {
  // path like "shrsOrPrnAmt/sshPrnamt" – takes the first match of the last tag inside the previous
  let cur = xml;
  for (const tag of path.split("/")) {
    const b = blocks(cur, tag)[0];
    if (!b) return "";
    cur = b;
  }
  const inner = cur.replace(/^<[^>]+>/, "").replace(/<\/[^>]+>$/, "");
  const v = inner.match(/<(?:[\w-]+:)?value>([\s\S]*?)<\/(?:[\w-]+:)?value>/i);
  return (v ? v[1] : inner).replace(/<[^>]+>/g, "").trim();
}
export { strip };

// Recent filings of one form type from the submissions endpoint.
export async function recentFilings(cik, form, limit = 2) {
  const sub = await secJson(`https://data.sec.gov/submissions/CIK${pad10(cik)}.json`);
  const r = sub.filings?.recent || {};
  const out = [];
  for (let i = 0; i < (r.form || []).length && out.length < limit; i++) {
    if (r.form[i] === form) {
      out.push({
        accession: r.accessionNumber[i],
        filed: r.filingDate[i],
        period: r.reportDate[i],
        primary: r.primaryDocument[i],
      });
    }
  }
  return { name: sub.name, filings: out };
}

export const archiveBase = (cik, accession) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(pad10(cik))}/${accession.replace(/-/g, "")}`;
