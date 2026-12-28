-- Private storage for test mode: recordings and logs a person chose to send. Each person can only reach their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tests', 'tests', false, 20971520, array['audio/mp4', 'audio/webm', 'audio/ogg', 'application/json']);

create policy "add own tests" on storage.objects for insert to authenticated with check (bucket_id = 'tests' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "read own tests" on storage.objects for select to authenticated using (bucket_id = 'tests' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "remove own tests" on storage.objects for delete to authenticated using (bucket_id = 'tests' and (storage.foldername(name))[1] = (select auth.uid())::text);
