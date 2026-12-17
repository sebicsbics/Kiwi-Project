begin;
\ir ../_helpers.psql
select plan(14);
delete from public.notifications; -- local data would skew the counts below; rolled back at the end

select pg_temp.create_test_user('seller') as s \gset
select pg_temp.create_test_user('buyer') as b \gset
select pg_temp.create_test_user('other') as o \gset
insert into public.contracts (id, seller_id, title, price_cents) values ('00000000-0000-0000-0000-0000000000aa', :'s', 'Notif', 5000);
update public.contracts set buyer_id = :'b', status = 'joined' where id = '00000000-0000-0000-0000-0000000000aa';
insert into public.contract_events (contract_id, actor_id, type, from_status, to_status)
values ('00000000-0000-0000-0000-0000000000aa', :'b', 'joined', 'published', 'joined');

select is((select array_agg(user_id) from public.notifications where type = 'joined'), array[:'s'::uuid], 'joined -> seller only');
set local role service_role;
select public.lock_funds('00000000-0000-0000-0000-0000000000aa', 'sim_n', 5000);
reset role;
select is((select count(*)::int from public.notifications where type = 'funded'), 2, 'funded -> both parties');
select pg_temp.act_as(:'s');
select public.confirm_shipment('00000000-0000-0000-0000-0000000000aa');
reset role;
select is((select array_agg(user_id) from public.notifications where type = 'shipped'), array[:'b'::uuid], 'shipped -> buyer');
select pg_temp.act_as(:'b');
select public.confirm_receipt('00000000-0000-0000-0000-0000000000aa');
reset role;
select is((select array_agg(user_id) from public.notifications where type = 'received'), array[:'s'::uuid], 'received -> seller');
select pg_temp.act_as(:'s');
select public.open_dispute('00000000-0000-0000-0000-0000000000aa', 'motivo de prueba largo');
reset role;
select is((select array_agg(user_id) from public.notifications where type = 'disputed'), array[:'b'::uuid], 'disputed -> other party');
set local role service_role;
select public.resolve_dispute('00000000-0000-0000-0000-0000000000aa', 'refund');
reset role;
select is((select count(*)::int from public.notifications where type = 'refunded'), 2, 'refunded -> both');
select is((select count(*)::int from public.notifications where user_id = :'o'), 0, 'third party gets nothing');
select ok((select bool_and(title <> '' and message <> '' and contract_id is not null) from public.notifications), 'copy and contract set');

insert into public.contract_events (contract_id, actor_id, type) values ('00000000-0000-0000-0000-0000000000aa', null, 'disputed');
select is((select count(*)::int from public.notifications where type = 'disputed'), 3, 'disputed with null actor notifies both parties');

-- read state
select pg_temp.act_as(:'b');
select lives_ok($$select public.mark_all_notifications_read()$$, 'mark_all_notifications_read');
select is((select count(*)::int from public.notifications where read_at is null), 0, 'own all read');
reset role;
select ok((select count(*) from public.notifications where user_id = :'s' and read_at is null) > 0, 'other user unread untouched');

-- append-only still holds
select throws_ok($$update public.contract_events set type = 'x'$$, 'P0001', null, 'events update blocked');
select throws_ok($$delete from public.contract_events$$, 'P0001', null, 'events delete blocked');

select * from finish();
rollback;
