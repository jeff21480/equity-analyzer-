// GET /api/push-key → { publicKey } for subscribing to notifications (501 when not configured)
import { vapidKeys } from "./_lib/push.js";

export default function handler(req, res) {
  const k = vapidKeys();
  if (!k) { res.status(501).json({ error: "not_configured" }); return; }
  res.setHeader("Cache-Control", "s-maxage=3600");
  res.status(200).json({ publicKey: k.publicKey });
}
