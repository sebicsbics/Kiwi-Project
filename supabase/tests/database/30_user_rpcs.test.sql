begin;
\ir ../_helpers.psql
select plan(51);

select pg_temp.create_test_user('seller') as s \gset
select pg_temp.create_test_user('buyer') as b \gset
select pg_temp.create_test_user('other') as o \gset
select pg_temp.create_test_user('brute') as x \gset
select pg_temp.create_test_user('capped') as cp \gset
update public.profiles set ci_number = '9876543', phone = '71234567' where id = :'s';

-- privileges
select ok(not has_function_privilege('anon', 'public.join_contract(text)', 'execute'), 'anon cannot join');
select ok(has_function_privilege('authenticated', 'public.join_contract(text)', 'execute'), 'authenticated can join');
select ok(not has_function_privilege('anon', 'public.publish_contract(text,text,bigint,public.item_condition,text[])', 'execute'), 'anon cannot publish');
select throws_ok($$select public.join_contract('AAAAAAAAAA')$$, '28000', null, 'unauthenticated join rejected');

-- publish
select pg_temp.act_as(:'s');
select throws_ok($$select public.publish_contract('ab', null, 100, 'new', '{}')$$, '23514', null, 'S2.4 short title rejected');
select throws_ok($$select public.publish_contract('Bici', null, 0, 'new', '{}')$$, '23514', null, 'S2.4 price must be > 0');
select lives_ok($$select public.publish_contract('Bici', 'desc', 10000, 'like_new', array[auth.uid()::text || '/1.jpg', auth.uid()::text || '/2.jpg'])$$, 'S2.4a publish ok');
select is((select count(*)::int from public.contracts where seller_id = auth.uid() and status = 'published'), 1, 'contract published for seller');
select is((select count(*)::int from public.contract_photos), 2, 'photos stored');
select is((select count(*)::int from public.contract_events where type = 'published' and actor_id = auth.uid()), 1, 'S2.4b published event');
reset role;
select access_code as code, id as cid from public.contracts where seller_id = :'s' \gset

-- join: failures
select pg_temp.act_as(:'s');
select is(public.join_contract(:'code')->>'error', 'invalid_code', 'S3.1 own code rejected');
reset role;
select pg_temp.act_as(:'b');
select is(public.join_contract('ZZZZZZZZZZ')->>'error', 'invalid_code', 'S3.1 unknown code');
-- success: normalizes case and whitespace
select is((public.join_contract(' ' || lower(:'code') || ' ')->>'contract_id')::uuid, :'cid'::uuid, 'S3.1 join ok (normalized)');
select throws_ok($$select * from public.join_attempts$$, '42501', null, 'join_attempts not readable');
reset role;
select is((select status::text from public.contracts where id = :'cid'), 'joined', 'status joined');
select is((select buyer_id from public.contracts where id = :'cid'), :'b'::uuid, 'buyer set');
select is((select count(*)::int from public.contract_events where contract_id = :'cid' and type = 'joined' and from_status = 'published' and to_status = 'joined'), 1, 'joined event');

-- already claimed: same error as unknown
select pg_temp.act_as(:'o');
select is(public.join_contract(:'code')->>'error', 'invalid_code', 'S3.2 claimed code looks like unknown');
reset role;

-- lockout
select pg_temp.act_as(:'x');
select public.join_contract('BADBADBAD' || g) from generate_series(2, 5) g;
select is(public.join_contract(:'code')->>'error', 'invalid_code', '5th failure still invalid_code');
select is(public.join_contract(:'code')->>'error', 'too_many_attempts', 'S3.2 locked after 5 failures');
reset role;
select is((select count(*)::int from public.join_attempts where user_id = :'x' and not success), 5, 'locked attempts are not logged');
update public.join_attempts set attempted_at = now() - interval '16 minutes' where user_id = :'x';
select pg_temp.act_as(:'x');
select is(public.join_contract(:'code')->>'error', 'invalid_code', 'S3.2 window expired');
reset role;

-- success does not count toward lockout
select pg_temp.act_as(:'s');
select public.publish_contract('Otra', null, 500, 'good', '{}');
reset role;
select access_code as code2 from public.contracts where title = 'Otra' \gset
insert into public.join_attempts (user_id, success) select :'o', false from generate_series(1, 3);
insert into public.join_attempts (user_id, success) select :'o', true from generate_series(1, 6);
select pg_temp.act_as(:'o');
select is((public.join_contract(:'code2')->>'contract_id') is not null, true, 'S3.2 successes do not count');
reset role;

-- get_contract
select pg_temp.act_as(:'b');
select is(public.get_contract(:'cid')->>'my_role', 'buyer', 'S2.5e buyer role');
select is(public.get_contract(:'cid')->>'seller_name', 'seller', 'seller full name only');
select is(public.get_contract(:'cid')->'photos'->>0, :'s' || '/1.jpg', 'photos in order');
select ok(not (public.get_contract(:'cid')::text ~* 'ci_number|phone|email|@test.local'), 'S1.3b no PII leaked');
reset role;
select pg_temp.act_as(:'s');
select is(public.get_contract(:'cid')->>'my_role', 'seller', 'seller role');
select is(public.get_contract(:'cid')->>'buyer_name', 'buyer', 'buyer full name');
reset role;
select pg_temp.act_as(:'x');
select throws_ok(format($$select public.get_contract('%s')$$, :'cid'), 'P0002', null, 'non-party gets not found');
reset role;

-- list_my_transactions
select pg_temp.act_as(:'s');
select is((select count(*)::int from public.list_my_transactions()), 2, 'seller lists own contracts');
select is((select other_party_name from public.list_my_transactions() where id = :'cid'), 'buyer', 'other party name');
select is((select main_photo_path from public.list_my_transactions() where id = :'cid'), :'s' || '/1.jpg', 'main photo');
reset role;
select pg_temp.act_as(:'x');
select is((select count(*)::int from public.list_my_transactions()), 0, 'stranger lists nothing');
reset role;

-- review fixes: input validation
select pg_temp.act_as(:'s');
select throws_ok(format($$select public.publish_contract('Bici', null, 100, 'new', array['%s/x.jpg'])$$, :'o'), '22023', null, 'foreign photo path rejected');
select throws_ok($$select public.publish_contract('Bici', null, 100, 'new', array['kyc/x.jpg'])$$, '22023', null, 'kyc path rejected');
select throws_ok($$select public.publish_contract('Bici', null, 100, 'new', array[auth.uid()::text || '/../x.jpg'])$$, '22023', null, 'traversal rejected');
select throws_ok($$select public.publish_contract('Bici', null, 100, 'new', array[auth.uid()::text || '/a\b.jpg'])$$, '22023', null, 'backslash rejected');
select throws_ok($$select public.publish_contract('Bici', null, 100, 'new', array[auth.uid()::text || '/' || repeat('a', 200)])$$, '22023', null, 'long path rejected');
select throws_ok($$select public.publish_contract('Bici', null, 100, 'new', (select array_agg(auth.uid()::text || '/' || g || '.jpg') from generate_series(1, 11) g))$$, '22023', null, '11 photos rejected');
select lives_ok($$select public.publish_contract('Bici', null, 100, 'new', (select array_agg(auth.uid()::text || '/' || g || '.jpg') from generate_series(1, 10) g))$$, '10 photos ok');
select throws_ok($$select public.publish_contract('Bici', repeat('x', 4001), 100, 'new', '{}')$$, '22023', null, 'long description rejected');
reset role;
select throws_ok($$insert into public.contracts (seller_id, title, price_cents, description) values ('$$ || :'s' || $$', 'Valid', 1, repeat('x', 4001))$$, '23514', null, 'description table check');

-- per-seller cap
insert into public.contracts (seller_id, title, price_cents) select :'cp', 'Cap ' || g, 1 from generate_series(1, 19) g;
select pg_temp.act_as(:'cp');
select lives_ok($$select public.publish_contract('Veinte', null, 100, 'new', '{}')$$, '20th active contract ok');
select throws_ok($$select public.publish_contract('Veintiuno', null, 100, 'new', '{}')$$, '53400', null, '21st active contract rejected');
reset role;
update public.contracts set status = 'completed' where seller_id = :'cp' and title = 'Cap 1';
select pg_temp.act_as(:'cp');
select lives_ok($$select public.publish_contract('Veintiuno', null, 100, 'new', '{}')$$, 'terminal contracts do not count');
reset role;

-- get_contract allowlist and PII
select pg_temp.act_as(:'b');
select ok(not (public.get_contract(:'cid') ? 'access_code'), 'buyer does not get access_code');
select ok(not (public.get_contract(:'cid')::text like '%9876543%' or public.get_contract(:'cid')::text like '%71234567%'), 'seller ci_number and phone absent for buyer');
select ok(not (public.get_contract(:'cid') ? 'source_url' or public.get_contract(:'cid') ? 'external_item_id'), 'buyer does not get source fields');
reset role;
select pg_temp.act_as(:'s');
select ok(public.get_contract(:'cid') ? 'access_code', 'seller gets access_code');
reset role;
set local role anon;
select throws_ok($$select public.join_contract('AAAAAAAAAA')$$, '42501', null, 'anon execute denied');
reset role;

select * from finish();
rollback;
