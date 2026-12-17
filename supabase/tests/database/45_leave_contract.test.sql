begin;
\ir ../_helpers.psql
select plan(23);

select pg_temp.create_test_user('seller') as s \gset
select pg_temp.create_test_user('buyer') as b \gset
select pg_temp.create_test_user('other') as o \gset

select ok(has_function_privilege('authenticated', 'public.leave_contract(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.leave_contract(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.leave_contract(uuid)', 'execute'), 'authenticated only');

create temp table c as
  select st::text as st, gen_random_uuid() as id from unnest(enum_range(null::public.contract_status)) st;
grant select on c to authenticated, service_role;
insert into public.contracts (id, seller_id, buyer_id, title, price_cents, status)
select id, :'s', :'b', 'Item ' || st, 1000, st::public.contract_status from c;
select access_code as old_code, id as cid from public.contracts where id = (select id from c where st = 'joined') \gset

-- who and when
select pg_temp.act_as(:'b');
select throws_ok(format('select public.leave_contract(%L)', id), 'P0001', 'illegal_transition', 'cannot leave from ' || st)
from c where st <> 'joined';
select throws_ok($$select public.leave_contract(gen_random_uuid())$$, 'P0002', null, 'unknown contract');
reset role;
select pg_temp.act_as(:'s');
select throws_ok(format('select public.leave_contract(%L)', :'cid'), '42501', 'forbidden', 'seller cannot leave for the buyer');
reset role;
select pg_temp.act_as(:'o');
select throws_ok(format('select public.leave_contract(%L)', :'cid'), '42501', 'forbidden', 'third party cannot leave');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok(format('select public.leave_contract(%L)', :'cid'), '28000', 'not_authenticated', 'needs a user');

-- leaving reopens the contract
select pg_temp.act_as(:'b');
select lives_ok(format('select public.leave_contract(%L)', :'cid'), 'buyer leaves');
select throws_ok(format('select public.get_contract(%L)', :'cid'), 'P0002', null, 'former buyer loses access');
select throws_ok(format('select public.leave_contract(%L)', :'cid'), '42501', 'forbidden', 'cannot leave twice');
select is((select public.join_contract(:'old_code') ->> 'error'), 'invalid_code', 'the old code no longer works');
reset role;
select is((select status::text from public.contracts where id = :'cid'), 'published', 'published again');
select is((select buyer_id from public.contracts where id = :'cid'), null, 'no buyer');
select isnt((select access_code from public.contracts where id = :'cid'), :'old_code', 'new access code');
select is((select actor_id || ':' || from_status || '>' || to_status from public.contract_events where contract_id = :'cid' and type = 'left'),
  :'b' || ':joined>published', 'event recorded');
select is((select array_agg(user_id) from public.notifications where contract_id = :'cid' and type = 'left'), array[:'s'::uuid], 'seller is notified');

-- a payment that arrives late cannot lock funds, and another buyer can join
set local role service_role;
select throws_ok(format('select public.lock_funds(%L, ''late'', 1000)', :'cid'), 'P0001', 'illegal_transition', 'late payment rejected');
reset role;
select access_code as new_code from public.contracts where id = :'cid' \gset
select pg_temp.act_as(:'o');
select is((select public.join_contract(:'new_code') ->> 'contract_id'), :'cid', 'another buyer joins with the new code');
reset role;

select * from finish();
rollback;
