-- Guitar parts for single known songs. They are private: only accounts listed in part_readers can read them, and nobody can write through the app.
create table public.part_readers (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.part_readers enable row level security;
revoke all on public.part_readers from anon, authenticated;
grant select on public.part_readers to authenticated;
create policy "see own entry" on public.part_readers for select to authenticated using ((select auth.uid()) = user_id);

create table public.parts (
  id text primary key,
  artist text not null,
  title text not null,
  genre text not null,
  level smallint not null check (level between 1 and 3),
  bpm smallint not null,
  down smallint not null default 0, -- semitones the original guitar is tuned lower
  colour text not null,             -- how much of each of the 12 notes the song has, to compare its key with the recording
  riff text not null,               -- first and last step of the main riff
  cuts text not null,               -- where each stretch of 8 bars starts
  tab text not null                 -- '6:60,52 12:10': length in twelfths of a beat, then string and fret of each note
);
alter table public.parts enable row level security;
revoke all on public.parts from anon, authenticated;
grant select on public.parts to authenticated;
create policy "listed accounts read parts" on public.parts for select to authenticated using (exists (select 1 from public.part_readers r where r.user_id = (select auth.uid())));

-- The whole list in one answer, so searching is instant on the phone. Runs with the caller's own rights.
create function public.parts_index() returns json language sql stable security invoker set search_path = '' as
$$ select coalesce(json_agg(json_build_array(id, artist, title, genre, level) order by artist, title), '[]'::json) from public.parts $$;
revoke all on function public.parts_index() from public, anon;
grant execute on function public.parts_index() to authenticated;

-- The new level can be remembered like the others.
alter table public.progress drop constraint progress_level_check;
alter table public.progress add constraint progress_level_check check (level in ('riff', 'notes', 'chords', 'full'));
