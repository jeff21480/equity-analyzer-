// Czech "QR Platba" (SPAYD) for the paid deep analysis.
// account: IBAN ("CZ65 0800 0000 1920 0014 5399") or Czech format ("19-2000145399/0800")
export function toIban(account) {
  const a = String(account || "").replace(/\s+/g, "").toUpperCase();
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(a)) return a;
  const m = a.match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!m) return null;
  const bban = m[3] + (m[1] || "").padStart(6, "0") + m[2].padStart(10, "0");
  // ISO 13616 check digits: "CZ00" moved to the end, letters → numbers (C=12, Z=35), mod 97
  let rem = 0;
  for (const ch of bban + "123500") rem = (rem * 10 + Number(ch)) % 97;
  return `CZ${String(98 - rem).padStart(2, "0")}${bban}`;
}

export function spayd({ account, amount, message }) {
  const iban = toIban(account);
  if (!iban) return null;
  const msg = String(message || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[*]/g, "").slice(0, 60);
  return `SPD*1.0*ACC:${iban}*AM:${Number(amount).toFixed(2)}*CC:CZK*MSG:${msg}`;
}
