// POST /api/push-test (Authorization: Bearer <user session>) → sends a test notification to the user's devices
import { vapidKeys, sb, sendPush, userFromToken } from "./_lib/push.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "method_not_allowed" }); return; }
  if (!vapidKeys()) { res.status(501).json({ error: "not_configured" }); return; }
  const user = await userFromToken(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!user) { res.status(401).json({ error: "invalid_session" }); return; }
  try {
    const subs = await sb(`push_subs?user_id=eq.${encodeURIComponent(user.id)}&select=id,sub`);
    let ok = 0;
    for (const s of subs || []) {
      try {
        await sendPush(s.sub, { title: "Equity Analyzer 🔔", body: "Upozornění fungují! Takhle vám dáme vědět o cenách, výsledcích a nákupech.", url: "/" });
        ok++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await sb(`push_subs?id=eq.${s.id}`, { method: "DELETE" }).catch(() => {});
      }
    }
    res.status(200).json({ sent: ok });
  } catch (e) {
    res.status(502).json({ error: "failed", detail: String(e.message || e).slice(0, 200) });
  }
}
