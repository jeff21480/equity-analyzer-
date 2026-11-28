-- Equity Analyzer – database setup for Supabase.
-- Run once in Supabase → SQL Editor → New query → paste → Run.

-- One row per user with all app data (portfolio, trades, watchlist, settings).
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security: every user can see and change ONLY their own row.
alter table public.user_data enable row level security;

drop policy if exists "own data: select" on public.user_data;
drop policy if exists "own data: insert" on public.user_data;
drop policy if exists "own data: update" on public.user_data;
drop policy if exists "own data: delete" on public.user_data;

create policy "own data: select" on public.user_data for select using (auth.uid() = user_id);
create policy "own data: insert" on public.user_data for insert with check (auth.uid() = user_id);
create policy "own data: update" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own data: delete" on public.user_data for delete using (auth.uid() = user_id);

-- Allow signed-in users to use the table through the API (RLS above still
-- limits each user to their own row). Anonymous visitors get no access.
grant select, insert, update, delete on public.user_data to authenticated;
revoke all on public.user_data from anon;
