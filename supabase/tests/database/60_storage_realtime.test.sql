begin;
\ir ../_helpers.psql
select plan(15);

select pg_temp.create_test_user('a') as a \gset
select pg_temp.create_test_user('b') as b \gset

select is((select public from storage.buckets where id = 'listings'), true, 'listings public');
select is((select public from storage.buckets where id = 'kyc'), false, 'kyc private');
select is((select count(*)::int from storage.buckets where id in ('listings','kyc') and file_size_limit = 5242880
  and allowed_mime_types = array['image/jpeg','image/png','image/webp']), 2, '5MB and image mime only');
select ok((select relrowsecurity from pg_class where oid = 'storage.objects'::regclass), 'storage.objects RLS on');
select is((select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'
  and tablename in ('contracts','notifications')), 2, 'realtime: contracts + notifications');
select is((select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'), 2, 'realtime: nothing else');

-- no storage policy may reference user-writable tables
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and (coalesce(qual,'') || coalesce(with_check,'')) ilike '%contract_photos%'), 0, 'no policy derives from contract_photos');

select pg_temp.act_as(:'a');
select lives_ok(format($q$insert into storage.objects (bucket_id, name, owner) values ('listings', '%s/x.jpg', '%s')$q$, :'a', :'a'), 'A uploads own listings folder');
select throws_ok(format($q$insert into storage.objects (bucket_id, name, owner) values ('listings', '%s/x.jpg', '%s')$q$, :'b', :'a'), '42501', null, 'A cannot upload to B listings folder');
select lives_ok(format($q$insert into storage.objects (bucket_id, name, owner) values ('kyc', '%s/id.jpg', '%s')$q$, :'a', :'a'), 'A uploads own kyc');
select throws_ok(format($q$insert into storage.objects (bucket_id, name, owner) values ('kyc', '%s/id.jpg', '%s')$q$, :'b', :'a'), '42501', null, 'A cannot upload to B kyc');
select is((select count(*)::int from storage.objects where bucket_id = 'kyc'), 1, 'A reads only own kyc');
reset role;
insert into storage.objects (bucket_id, name) values ('kyc', :'b' || '/id.jpg');
select pg_temp.act_as(:'a');
select is((select count(*)::int from storage.objects where bucket_id = 'kyc' and name like :'b' || '/%'), 0, 'A cannot read B kyc');
reset role;
set local role anon;
select throws_ok($q$insert into storage.objects (bucket_id, name) values ('listings', 'x/y.jpg')$q$, '42501', null, 'anon cannot upload');
select is((select count(*)::int from storage.objects where bucket_id = 'kyc'), 0, 'anon reads no kyc');

select * from finish();
rollback;
