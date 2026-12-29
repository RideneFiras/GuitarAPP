-- Chord charts from Chordonomicon (CC BY-NC 4.0), packed: one row holds the charts of a few hundred songs, see src/shelf.js and scripts/charts.mjs.
-- Private like the guitar parts: only accounts in part_readers can read, and nobody can write through the app.
create table public.charts (shelf smallint primary key check (shelf between 0 and 4095), data text not null);
alter table public.charts enable row level security;
revoke all on public.charts from anon, authenticated;
grant select on public.charts to authenticated;
create policy "listed accounts read charts" on public.charts for select to authenticated using (exists (select 1 from public.part_readers r where r.user_id = (select auth.uid())));
