// Supabase project (login + cloud sync).
// The URL and the public "anon"/"publishable" key are meant to be public – data is
// protected by Row Level Security in the database (see supabase/schema.sql).
// NEVER put the service_role / secret key here.
// Values can also come from Vercel env vars VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
export const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || "https://pzodqiwslqkjpduhaplx.supabase.co";
export const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || "sb_publishable_DJZqCIvSu4NDFhzbGoAGOw_PrhcSaPK";
