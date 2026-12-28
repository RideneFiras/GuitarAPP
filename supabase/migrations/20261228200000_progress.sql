-- One row per person, song and level: how far they are and how often they finished it.
create table public.progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song text not null check (char_length(song) between 1 and 80),
  level text not null check (level in ('notes', 'chords', 'full')),
  at integer not null default 0 check (at between 0 and 100000),
  finished integer not null default 0 check (finished between 0 and 1000000),
  played_at timestamptz not null default now(),
  primary key (user_id, song, level)
);

alter table public.progress enable row level security;

revoke all on public.progress from anon;
grant select, insert, update, delete on public.progress to authenticated;

create policy "read own progress" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own progress" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own progress" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "remove own progress" on public.progress for delete to authenticated using ((select auth.uid()) = user_id);
