import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js";

let clientPromise = null;

export const authConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Loaded on demand so the app stays small when login is not configured.
export function getSupabase() {
  if (!authConfigured()) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    );
  }
  return clientPromise;
}
