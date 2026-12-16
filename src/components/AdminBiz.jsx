// 🛡️ Administrator: "👑 Premium a platby" – paying members, payments this month, members whose
// Premium ends soon, new registrations and activity. Numbers from the user list (no portfolios).
import { fmtDate } from "../lib/format.js";
import { sk } from "../lib/tr.js";

const pragueDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });
const addDays = (day, n) => new Date(new Date(day + "T12:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);

export function bizStats(users, today = pragueDay()) {
  const month = today.slice(0, 7);
  const pm = (() => { const [y, m] = month.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();
  const in7 = addDays(today, 7), ago7 = addDays(today, -7), ago30 = addDays(today, -30);
  const premium = users.filter((u) => u.premiumUntil && u.premiumUntil >= today);
  const ending = premium.filter((u) => u.premiumUntil <= in7).sort((a, b) => a.premiumUntil.localeCompare(b.premiumUntil));
  const pays = users.flatMap((u) => (u.payLog || []).map((p) => ({ ...p, email: u.email }))).filter((p) => p && p.d && Number(p.a) > 0)
    .sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const sumOf = (list) => list.reduce((s, p) => s + Number(p.a), 0);
  const thisM = pays.filter((p) => p.d.startsWith(month)), lastM = pays.filter((p) => p.d.startsWith(pm));
  const day = (iso) => (iso ? pragueDay(new Date(iso)) : "");
  const last = (u) => [u.lastSync, u.lastSignIn].filter(Boolean).sort().pop() || null;
  return {
    total: users.length,
    premium: premium.length,
    conv: users.length ? (premium.length / users.length) * 100 : 0,
    ending,
    month: { n: thisM.length, sum: sumOf(thisM), prem: sumOf(thisM.filter((p) => p.k === "premium")), deep: sumOf(thisM.filter((p) => p.k === "deep")) },
    lastMonth: { n: lastM.length, sum: sumOf(lastM) },
    recent: pays.slice(0, 8),
    newMonth: users.filter((u) => day(u.created).startsWith(month)).length,
    new7: users.filter((u) => day(u.created) > ago7).length,
    active7: users.filter((u) => last(u) && day(last(u)) > ago7).length,
    active30: users.filter((u) => last(u) && day(last(u)) > ago30).length,
    refMonths: users.reduce((n, u) => n + (Number(u.refPaid) || 0), 0),
  };
}

export default function AdminBiz({ users, lang, mail }) {
  const cz = lang !== "en";
  if (!Array.isArray(users)) return null;
  const s = bizStats(users);
  const kc = (v) => `${Math.round(v).toLocaleString("cs-CZ").replace(/ /g, " ")} Kč`;
  const left = (until) => { const n = Math.round((new Date(until + "T12:00:00Z") - new Date(pragueDay() + "T12:00:00Z")) / 864e5); return n <= 0 ? (cz ? sk("dnes") : "today") : n === 1 ? (cz ? sk("zítra") : "tomorrow") : cz ? (n <= 4 ? sk`za ${n} dny` : sk`za ${n} dní`) : `in ${n} days`; };
  return (
    <div className="admin-biz">
      <div className="section-head" style={{ marginTop: 6 }}>
        <h3 className="card-title" style={{ margin: 0 }}>👑 {cz ? sk("Premium a platby") : "Premium & payments"}</h3>
      </div>
      <div className="admin-tiles">
        <div className="admin-tile"><div className="muted tiny">{cz ? sk("Platí Premium") : "Premium members"}</div><div className="admin-num">{s.premium}</div><div className="muted tiny">{cz ? sk`${s.conv.toFixed(1).replace(".", ",")} % ze všech` : `${s.conv.toFixed(1)} % of all`}</div></div>
        <div className="admin-tile"><div className="muted tiny">{cz ? sk("Přijato tento měsíc") : "Received this month"}</div><div className="admin-num">{kc(s.month.sum)}</div><div className="muted tiny">{cz ? (s.month.n === 1 ? sk`1 platba · minulý měsíc ${kc(s.lastMonth.sum)}` : s.month.n >= 2 && s.month.n <= 4 ? sk`${s.month.n} platby · minulý měsíc ${kc(s.lastMonth.sum)}` : sk`${s.month.n} plateb · minulý měsíc ${kc(s.lastMonth.sum)}`) : `${s.month.n} payments · last month ${kc(s.lastMonth.sum)}`}</div></div>
        <div className="admin-tile"><div className="muted tiny">{cz ? sk("Z toho") : "Of which"}</div><div className="admin-num small">👑 {kc(s.month.prem)}</div><div className="muted tiny">📑 {cz ? sk("hloubkové") : "deep"} {kc(s.month.deep)}</div></div>
        <div className="admin-tile"><div className="muted tiny">{cz ? sk("Noví uživatelé") : "New users"}</div><div className="admin-num">{s.newMonth}</div><div className="muted tiny">{cz ? sk`tento měsíc · ${s.new7} za 7 dní` : `this month · ${s.new7} in 7 days`}</div></div>
        <div className="admin-tile"><div className="muted tiny">{cz ? sk("Aktivní za 30 dní") : "Active in 30 days"}</div><div className="admin-num">{s.active30}</div><div className="muted tiny">{cz ? sk`${s.active7} za 7 dní` : `${s.active7} in 7 days`}</div></div>
      </div>
      <div className="admin-biz-lists">
        <div>
          <div className="muted tiny">⏳ {cz ? sk("Premium končí do 7 dní") : "Premium ends within 7 days"}</div>
          {!s.ending.length ? <p className="muted small">{cz ? sk("Nikomu.") : "Nobody."}</p> : (
            <ul>{s.ending.map((u) => <li key={u.id || u.email}><b>{u.email}</b> <span className="muted tiny">· {fmtDate(u.premiumUntil, lang)} ({left(u.premiumUntil)})</span></li>)}</ul>
          )}
        </div>
        <div>
          <div className="muted tiny">💳 {cz ? sk("Poslední platby") : "Latest payments"}</div>
          {!s.recent.length ? <p className="muted small">{cz ? sk("Zatím žádné potvrzené platby.") : "No confirmed payments yet."}</p> : (
            <ul>{s.recent.map((p, i) => <li key={i}><b>{kc(Number(p.a))}</b> <span className="muted tiny">· {fmtDate(p.d, lang)} · {p.k === "deep" ? (cz ? sk("📑 hloubková") : "📑 deep") : (cz ? sk`👑 Premium ${p.n} měs.` : `👑 Premium ${p.n} mo.`)} · {p.email}</span></li>)}</ul>
          )}
        </div>
      </div>
      <p className="small">🎁 {cz ? sk`Odměny za pozvání: rozdáno ${s.refMonths} měs. Premium (pozvaný zaplatil → oba měsíc navíc).` : `Invitation rewards: ${s.refMonths} months of Premium given (invited person paid → both get a month).`}</p>
      {mail && <p className="small">✉️ {mail.key && mail.from ? (cz ? sk("Uvítací e-maily: zapnuté. Nový uživatel dostane uvítání a po týdnu jednu připomínku, pokud nenahrál výpis.") : "Welcome e-mails: on.") : (cz ? sk`Uvítací e-maily: vypnuté – ve Vercelu chybí ${[!mail.key && "RESEND_API_KEY", !mail.from && "RESEND_FROM"].filter(Boolean).join(" a ")}.` : `Welcome e-mails: off – missing ${[!mail.key && "RESEND_API_KEY", !mail.from && "RESEND_FROM"].filter(Boolean).join(" and ")} in Vercel.`)}</p>}
      <p className="muted tiny">{cz ? sk("Platby se zapisují od této verze, když je uživatel potvrdí tlačítkem „Mám zaplaceno“. Premium přidané ručně ve Správě se do plateb nepočítá.") : "Payments are recorded from this version on, when the user confirms them. Premium added manually is not counted."}</p>
    </div>
  );
}
