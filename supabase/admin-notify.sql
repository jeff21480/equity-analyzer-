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

-- errors that happened in users' browsers (only the error text, place, page and browser; no statement data)
create table if not exists public.app_errors (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete set null,
  kind       text not null check (char_length(kind) <= 20),
  message    text not null check (char_length(message) between 1 and 1000),
  place      text check (place is null or char_length(place) <= 300),
  url        text check (url is null or char_length(url) <= 200),
  ua         text check (ua is null or char_length(ua) <= 200)
);
alter table public.app_errors enable row level security;
drop policy if exists "errors: send" on public.app_errors;
drop policy if exists "errors: admin read" on public.app_errors;
drop policy if exists "errors: admin delete" on public.app_errors;
create policy "errors: send" on public.app_errors for insert to anon, authenticated with check (user_id is null or user_id = auth.uid());
create policy "errors: admin read" on public.app_errors for select to authenticated using (public.is_admin());
create policy "errors: admin delete" on public.app_errors for delete to authenticated using (public.is_admin());
grant insert on public.app_errors to anon, authenticated;
grant select, delete on public.app_errors to authenticated;
grant select on public.app_errors to service_role;
