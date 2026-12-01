// Vercel serverless function: POST /api/delete-account
// Deletes the signed-in user's account and data (GDPR "right to erasure").
// Needs Vercel env vars:
//   VITE_SUPABASE_URL           – project URL (same as the app uses)
//   SUPABASE_SERVICE_ROLE_KEY   – secret key, ONLY in Vercel, never in the app code
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) {
    res.status(501).json({ error: "not_configured" });
    return;
  }
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) {
    res.status(401).json({ error: "no_token" });
    return;
  }
  // 1) who is calling? (validates the user's own session token)
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, Authorization: `Bearer ${token}` } });
  if (!who.ok) {
    res.status(401).json({ error: "invalid_session" });
    return;
  }
  const user = await who.json();
  if (!user?.id) {
    res.status(401).json({ error: "invalid_session" });
    return;
  }
  // 2) delete the auth user – the user_data row is removed by ON DELETE CASCADE
  const del = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
    method: "DELETE",
    // new sb_secret_… keys go only in "apikey"; the legacy JWT service_role key also as Bearer
    headers: { apikey: service, ...(service.startsWith("eyJ") ? { Authorization: `Bearer ${service}` } : {}) },
  });
  if (!del.ok) {
    res.status(502).json({ error: "delete_failed" });
    return;
  }
  res.status(200).json({ ok: true });
}
