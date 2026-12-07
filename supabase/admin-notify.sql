-- Equity Analyzer – notify the administrator about new users and support messages.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- the server (notification sender) may read who the administrator is and the support messages
grant select on public.app_admins to service_role;
grant select on public.support_messages to service_role;

-- what was already e-mailed (so every user / message is announced only once); server only
create table if not exists public.admin_notified (
  key text primary key,
  at  timestamptz not null default now()
);
alter table public.admin_notified enable row level security;
revoke all on public.admin_notified from anon, authenticated;
grant select, insert, delete on public.admin_notified to service_role;
