begin;
\ir ../_helpers.psql
select plan(11);

select pg_temp.create_test_user('alice') as a \gset
select pg_temp.create_test_user('bob') as b \gset

select is((select kyc_status::text from public.profiles where id = :'a'), 'not_submitted', 'S1.1c trigger created profile');
select is((select full_name from public.profiles where id = :'a'), 'alice', 'S1.1c name copied');
select is((select count(*)::int from public.profiles where id in (:'a', :'b')), 2, 'one profile per user');

select pg_temp.act_as(:'b');
select is((select count(*)::int from public.profiles), 1, 'S1.3a B sees only own row');
select throws_ok('update public.profiles set kyc_status = ''verified''', '42501', null, 'S1.3c kyc_status not writable');
select lives_ok($$update public.profiles set full_name = 'bobby', ci_number = '123'$$, 'S1.3c own fields writable');
select is_empty($$update public.profiles set full_name = 'x' where id = '$$ || :'a' || $$' returning id$$, 'S1.3c other row untouched');
select throws_ok('insert into public.profiles (id) values (gen_random_uuid())', '42501', null, 'S1.3e authenticated insert denied');
select throws_ok('delete from public.profiles', '42501', null, 'S1.3e authenticated delete denied');
reset role;

select throws_ok($$update public.profiles set ci_number = '123' where id = '$$ || :'a' || $$'$$, '23505', null, 'S1.3d duplicate ci_number');

set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'S1.3e anon denied');

select * from finish();
rollback;
