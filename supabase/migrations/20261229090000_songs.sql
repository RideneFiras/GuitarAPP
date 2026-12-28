-- Songs a person added themselves. Only the chord names are kept, never lyrics.
create table public.songs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  title text not null check (char_length(title) <= 300),
  artist text not null default '' check (char_length(artist) <= 300),
  cover text check (cover is null or cover like 'https://%'),
  url text check (url is null or url like 'https://open.spotify.com/%'),
  sheet jsonb not null default '[]' check (jsonb_typeof(sheet) = 'array' and pg_column_size(sheet) < 20000),
  removed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.songs enable row level security;

revoke all on public.songs from anon;
grant select, insert, update, delete on public.songs to authenticated;

create policy "read own songs" on public.songs for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own songs" on public.songs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own songs" on public.songs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "remove own songs" on public.songs for delete to authenticated using ((select auth.uid()) = user_id);
