-- Equity Analyzer – notifications to phones (Web Push).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- 1) Devices that turned notifications on
create table if not exists public.push_subs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  sub        jsonb not null,
  sent       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "push: own select" on public.push_subs;
drop policy if exists "push: own insert" on public.push_subs;
drop policy if exists "push: own update" on public.push_subs;
drop policy if exists "push: own delete" on public.push_subs;
create policy "push: own select" on public.push_subs for select to authenticated using (auth.uid() = user_id);
create policy "push: own insert" on public.push_subs for insert to authenticated with check (auth.uid() = user_id);
create policy "push: own update" on public.push_subs for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "push: own delete" on public.push_subs for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.push_subs to authenticated;
revoke all on public.push_subs from anon;
-- the server (notification sender) reads devices and users' watchlists with the service key
grant select, insert, update, delete on public.push_subs to service_role;
grant select on public.user_data to service_role;

-- 2) Run the check every 15 minutes (prices, buy levels, earnings, superinvestor buys)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('ea-push-check') where exists (select 1 from cron.job where jobname = 'ea-push-check');
select cron.schedule('ea-push-check', '*/15 * * * *', $$ select net.http_get('https://equity-analyzer-omega.vercel.app/api/push?action=check') $$);
