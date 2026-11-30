-- Equity Analyzer – support messages + admin statistics.
-- Run once in Supabase → SQL Editor → New query → paste → replace the e-mail below → Run.
-- Safe to run again (it only adds what is missing).

-- 1) Who is the administrator (only this e-mail sees the 🛡️ admin panel).
create table if not exists public.app_admins (email text primary key);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

insert into public.app_admins (email) values ('SEM_NAPISTE_SVUJ_EMAIL')
on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2) Messages to support: anyone can send, only the administrator can read them.
create table if not exists public.support_messages (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete set null,
  reply_to   text check (reply_to is null or char_length(reply_to) <= 200),
  message    text not null check (char_length(message) between 1 and 4000),
  done       boolean not null default false
);
alter table public.support_messages enable row level security;

drop policy if exists "support: send" on public.support_messages;
drop policy if exists "support: admin read" on public.support_messages;
drop policy if exists "support: admin update" on public.support_messages;
drop policy if exists "support: admin delete" on public.support_messages;

create policy "support: send" on public.support_messages for insert to anon, authenticated
  with check (done = false and (user_id is null or user_id = auth.uid()));
create policy "support: admin read" on public.support_messages for select to authenticated using (public.is_admin());
create policy "support: admin update" on public.support_messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "support: admin delete" on public.support_messages for delete to authenticated using (public.is_admin());

grant insert on public.support_messages to anon, authenticated;
grant select, update, delete on public.support_messages to authenticated;

-- 3) Numbers for the admin panel (refuses everyone except the administrator).
create or replace function public.admin_stats() returns json
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  return json_build_object(
    'users',      (select count(*) from auth.users),
    'new7',       (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active1',    (select count(distinct u.id) from auth.users u left join public.user_data d on d.user_id = u.id
                   where u.last_sign_in_at > now() - interval '1 day' or d.updated_at > now() - interval '1 day'),
    'active7',    (select count(distinct u.id) from auth.users u left join public.user_data d on d.user_id = u.id
                   where u.last_sign_in_at > now() - interval '7 days' or d.updated_at > now() - interval '7 days'),
    'now',        (select count(*) from public.user_data where updated_at > now() - interval '15 minutes'),
    'openMsgs',   (select count(*) from public.support_messages where not done)
  );
end;
$$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- 4) Sender's icon on support messages (emoji or a small photo), shown in the admin panel.
alter table public.support_messages add column if not exists avatar text check (avatar is null or char_length(avatar) <= 30000);
