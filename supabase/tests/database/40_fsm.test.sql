begin;
\ir ../_helpers.psql
select plan(71);

select pg_temp.create_test_user('seller') as s \gset
select pg_temp.create_test_user('buyer') as b \gset
select pg_temp.create_test_user('other') as o \gset

-- privileges
select ok(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'), f || ' authenticated only')
from unnest(array['public.confirm_shipment(uuid)', 'public.confirm_receipt(uuid)', 'public.open_dispute(uuid,text)', 'public.mark_all_notifications_read()']) f;
select ok(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')
  and not has_function_privilege('anon', f, 'execute'), f || ' service_role only')
from unnest(array['public.lock_funds(uuid,text)', 'public.complete_contract(uuid)', 'public.resolve_dispute(uuid,public.dispute_outcome)']) f;

-- one contract per status, inserted directly as superuser
create temp table c as
  select st::text as st, gen_random_uuid() as id from unnest(enum_range(null::public.contract_status)) st;
grant select on c to authenticated, service_role;
insert into public.contracts (id, seller_id, buyer_id, title, price_cents, status)
select id, :'s', :'b', 'Item ' || st, 1000, st::public.contract_status from c;

-- illegal transitions, every state x action (right role, wrong state)
reset role;
select pg_temp.act_as(:'s');
select throws_ok(format('select public.confirm_shipment(%L)', id), 'P0001', 'illegal_transition', 'confirm_shipment illegal from ' || st)
from c where st <> 'funded';
reset role;
select pg_temp.act_as(:'b');
select throws_ok(format('select public.confirm_receipt(%L)', id), 'P0001', 'illegal_transition', 'confirm_receipt illegal from ' || st)
from c where st <> 'shipped';
select throws_ok(format('select public.open_dispute(%L, ''x'')', id), 'P0001', 'illegal_transition', 'open_dispute illegal from ' || st)
from c where st not in ('funded', 'shipped', 'received');
reset role;
set local role service_role;
select throws_ok(format('select public.lock_funds(%L, ''p'')', id), 'P0001', 'illegal_transition', 'lock_funds illegal from ' || st)
from c where st <> 'joined';
select throws_ok(format('select public.complete_contract(%L)', id), 'P0001', 'illegal_transition', 'complete illegal from ' || st)
from c where st <> 'received';
select throws_ok(format('select public.resolve_dispute(%L, ''release'')', id), 'P0001', 'illegal_transition', 'resolve illegal from ' || st)
from c where st <> 'disputed';
reset role;

-- wrong roles / non parties / unknown
reset role;
select pg_temp.act_as(:'b');
select throws_ok(format('select public.confirm_shipment(%L)', id), '42501', 'forbidden', 'buyer cannot confirm_shipment') from c where st = 'funded';
reset role;
select pg_temp.act_as(:'s');
select throws_ok(format('select public.confirm_receipt(%L)', id), '42501', 'forbidden', 'seller cannot confirm_receipt') from c where st = 'shipped';
reset role;
select pg_temp.act_as(:'o');
select throws_ok(format('select public.open_dispute(%L, ''x'')', id), '42501', 'forbidden', 'non party cannot dispute') from c where st = 'funded';
select throws_ok(format('select public.confirm_shipment(%L)', id), '42501', 'forbidden', 'non party cannot confirm') from c where st = 'funded';
select throws_ok(format('select public.complete_contract(%L)', id), '42501', null, 'authenticated cannot call service rpc') from c where st = 'received';
select throws_ok($$select public.confirm_shipment(gen_random_uuid())$$, 'P0002', null, 'unknown contract');
reset role;
set local role anon;
select throws_ok($$select public.confirm_shipment(gen_random_uuid())$$, '42501', null, 'anon cannot call');
reset role;

-- happy path + idempotent lock_funds
insert into public.contracts (id, seller_id, buyer_id, title, price_cents, status)
values ('00000000-0000-0000-0000-0000000000aa', :'s', :'b', 'Happy', 5000, 'joined');
set local role service_role;
select lives_ok($$select public.lock_funds('00000000-0000-0000-0000-0000000000aa', 'sim_1')$$, 'lock_funds');
select lives_ok($$select public.lock_funds('00000000-0000-0000-0000-0000000000aa', 'sim_1')$$, 'lock_funds idempotent on same provider_ref');
select throws_ok($$select public.lock_funds('00000000-0000-0000-0000-0000000000aa', 'sim_2')$$, 'P0001', 'illegal_transition', 'different ref on funded contract illegal');
reset role;
select is((select count(*)::int from public.payments where contract_id = '00000000-0000-0000-0000-0000000000aa' and status = 'confirmed'), 1, 'one confirmed payment');
select is((select count(*)::int from public.contract_events where contract_id = '00000000-0000-0000-0000-0000000000aa' and type = 'funded'), 1, 'one funded event');
reset role;
select pg_temp.act_as(:'s');
select lives_ok($$select public.confirm_shipment('00000000-0000-0000-0000-0000000000aa')$$, 'confirm_shipment');
reset role;
select pg_temp.act_as(:'b');
select lives_ok($$select public.confirm_receipt('00000000-0000-0000-0000-0000000000aa')$$, 'confirm_receipt');
reset role;
set local role service_role;
select lives_ok($$select public.complete_contract('00000000-0000-0000-0000-0000000000aa')$$, 'complete_contract');
reset role;
select is((select status::text from public.contracts where id = '00000000-0000-0000-0000-0000000000aa'), 'completed', 'happy path ends completed');
select is((select string_agg(type, ',' order by id) from public.contract_events where contract_id = '00000000-0000-0000-0000-0000000000aa'), 'funded,shipped,received,completed', 'event trail');

-- dispute resolution outcomes
insert into public.contracts (id, seller_id, buyer_id, title, price_cents, status)
values ('00000000-0000-0000-0000-0000000000bb', :'s', :'b', 'Disp1', 5000, 'shipped'),
       ('00000000-0000-0000-0000-0000000000cc', :'s', :'b', 'Disp2', 5000, 'funded');
reset role;
select pg_temp.act_as(:'s');
select lives_ok($$select public.open_dispute('00000000-0000-0000-0000-0000000000bb', 'no llego')$$, 'seller opens dispute');
reset role;
select pg_temp.act_as(:'b');
select lives_ok($$select public.open_dispute('00000000-0000-0000-0000-0000000000cc', 'roto')$$, 'buyer opens dispute');
reset role;
set local role service_role;
select lives_ok($$select public.resolve_dispute('00000000-0000-0000-0000-0000000000bb', 'release')$$, 'resolve release');
select lives_ok($$select public.resolve_dispute('00000000-0000-0000-0000-0000000000cc', 'refund')$$, 'resolve refund');
reset role;
select is((select status::text from public.contracts where id = '00000000-0000-0000-0000-0000000000bb'), 'completed', 'release -> completed');
select is((select status::text from public.contracts where id = '00000000-0000-0000-0000-0000000000cc'), 'refunded', 'refund -> refunded');
select is((select payload->>'reason' from public.contract_events where contract_id = '00000000-0000-0000-0000-0000000000bb' and type = 'disputed'), 'no llego', 'dispute reason stored');

select * from finish();
rollback;
