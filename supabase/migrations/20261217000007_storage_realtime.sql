-- Storage: listings public (URL read needs no policy), kyc private. Access only by uid folder.
-- Read access is NEVER derived from contract_photos (user-writable). Listings: insert only
-- (no update/delete policy => photos immutable once uploaded; minimal safe option).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('listings', 'listings', true,  5242880, array['image/jpeg','image/png','image/webp']),
  ('kyc',      'kyc',      false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy listings_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy kyc_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy kyc_select_own on storage.objects for select to authenticated
  using (bucket_id = 'kyc' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: RLS still filters what each subscriber receives.
alter publication supabase_realtime add table public.contracts, public.notifications;
