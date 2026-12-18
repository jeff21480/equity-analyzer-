-- Equity Analyzer – Komunita: reakce na zprávy (👍 ❤️ 😂 …).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
create table if not exists public.chat_reactions (
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  emoji      text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji),
  constraint emoji_len check (char_length(emoji) between 1 and 16)
);
alter table public.chat_reactions enable row level security;
drop policy if exists "react: read" on public.chat_reactions;
drop policy if exists "react: insert own" on public.chat_reactions;
drop policy if exists "react: delete own" on public.chat_reactions;
create policy "react: read" on public.chat_reactions for select to authenticated using (true);
create policy "react: insert own" on public.chat_reactions for insert to authenticated
  with check (auth.uid() = user_id and exists (select 1 from public.community_profiles p where p.user_id = auth.uid()));
create policy "react: delete own" on public.chat_reactions for delete to authenticated using (auth.uid() = user_id);
grant select, insert, delete on public.chat_reactions to authenticated;
revoke all on public.chat_reactions from anon;
-- anti-spam: max. 30 reactions per minute per person
create or replace function public.react_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.chat_reactions where user_id = new.user_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Moc reakcí najednou – chvilku počkejte.';
  end if;
  return new;
end $$;
drop trigger if exists react_rate_limit on public.chat_reactions;
create trigger react_rate_limit before insert on public.chat_reactions for each row execute function public.react_rate_limit();
-- live updates (others see reactions without refreshing)
alter table public.chat_reactions replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.chat_reactions;
exception when duplicate_object then null; end $$;
