-- Equity Analyzer – shared store for "O firmě a výhled" write-ups.
-- One write-up per company and period is paid for once and then shown to every Premium member.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
create table if not exists public.ai_cache (
  key  text primary key check (char_length(key) <= 120),
  data jsonb not null,
  at   timestamptz not null default now()
);
alter table public.ai_cache enable row level security;
revoke all on public.ai_cache from anon, authenticated;   -- only the server reads and writes it
grant select, insert, update, delete on public.ai_cache to service_role;
