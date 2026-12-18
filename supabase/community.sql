-- Equity Analyzer – Komunita: společný chat + dobrovolně sdílená portfolia (jen akcie a podíl v %).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- 1) Public profile: nickname, icon, and – only when the user ticks "share" – the list of stocks with weights.
create table if not exists public.community_profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  nickname   text not null,
  avatar     text,                           -- JSON of the account icon (emoji / face / small photo)
  share      boolean not null default false, -- user agreed to show the portfolio
  holdings   jsonb,                          -- [{ "t": "NVDA", "n": "Nvidia", "w": 18.4 }] – weights in %, never amounts
  updated_at timestamptz not null default now(),
  constraint nickname_len check (char_length(nickname) between 2 and 24),
  constraint holdings_only_when_shared check (share or holdings is null),
  constraint avatar_small check (avatar is null or char_length(avatar) <= 30000)
);
-- performance in % only, THIS YEAR (since 1 January): portfolio and the S&P 500 with the same money on the same days
alter table public.community_profiles add column if not exists perf_pct numeric;
alter table public.community_profiles add column if not exists spx_pct numeric;
create unique index if not exists community_profiles_nick on public.community_profiles (lower(nickname));
alter table public.community_profiles enable row level security;
drop policy if exists "cp: read" on public.community_profiles;
drop policy if exists "cp: insert own" on public.community_profiles;
drop policy if exists "cp: update own" on public.community_profiles;
drop policy if exists "cp: delete own" on public.community_profiles;
create policy "cp: read" on public.community_profiles for select to authenticated using (true);
create policy "cp: insert own" on public.community_profiles for insert to authenticated with check (auth.uid() = user_id);
create policy "cp: update own" on public.community_profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "cp: delete own" on public.community_profiles for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.community_profiles to authenticated;
revoke all on public.community_profiles from anon;

-- admin check (same as in admin.sql – here too so this file works on its own)
create table if not exists public.app_admins (email text primary key);
alter table public.app_admins enable row level security;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2) Chat messages (one common room). Everyone logged in reads; you can delete your own, the admin any.
create table if not exists public.chat_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  body       text not null,
  created_at timestamptz not null default now(),
  constraint body_len check (char_length(btrim(body)) between 1 and 1000)
);
create index if not exists chat_messages_time on public.chat_messages (created_at desc);
alter table public.chat_messages enable row level security;
drop policy if exists "chat: read" on public.chat_messages;
drop policy if exists "chat: insert own" on public.chat_messages;
drop policy if exists "chat: delete own or admin" on public.chat_messages;
create policy "chat: read" on public.chat_messages for select to authenticated using (true);
create policy "chat: insert own" on public.chat_messages for insert to authenticated
  with check (auth.uid() = user_id and exists (select 1 from public.community_profiles p where p.user_id = auth.uid()));
create policy "chat: delete own or admin" on public.chat_messages for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());
grant select, insert, delete on public.chat_messages to authenticated;
grant usage on sequence public.chat_messages_id_seq to authenticated;
revoke all on public.chat_messages from anon;

-- anti-spam: max. 6 messages per 30 seconds per person
create or replace function public.chat_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.chat_messages where user_id = new.user_id and created_at > now() - interval '30 seconds') >= 6 then
    raise exception 'Moc zpráv najednou – chvilku počkejte.';
  end if;
  return new;
end $$;
drop trigger if exists chat_rate_limit on public.chat_messages;
create trigger chat_rate_limit before insert on public.chat_messages for each row execute function public.chat_rate_limit();

-- 3) Live updates (new messages appear without refreshing)
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; end $$;

-- 4) Reactions on messages → see chat-reactions.sql
