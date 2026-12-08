-- Equity Analyzer – anonymous usage statistics (which parts of the app people open) for the admin panel.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
create table if not exists public.app_usage (
  day  date not null,
  name text not null check (char_length(name) between 1 and 40),
  uid  text not null check (char_length(uid) between 1 and 60),
  primary key (day, name, uid)
);
alter table public.app_usage enable row level security;
drop policy if exists "usage: send" on public.app_usage;
drop policy if exists "usage: admin read" on public.app_usage;
drop policy if exists "usage: admin delete" on public.app_usage;
create policy "usage: send" on public.app_usage for insert to anon, authenticated
  with check (day between current_date - 1 and current_date + 1);
create policy "usage: admin read" on public.app_usage for select to authenticated using (public.is_admin());
create policy "usage: admin delete" on public.app_usage for delete to authenticated using (public.is_admin());
grant insert on public.app_usage to anon, authenticated;
grant select, delete on public.app_usage to authenticated;
