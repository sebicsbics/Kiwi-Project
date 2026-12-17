begin;
\ir ../_helpers.psql
select plan(48);

select pg_temp.create_test_user('seller') as s \gset
select pg_temp.create_test_user('buyer') as b \gset
select pg_temp.create_test_user('other') as o \gset

-- fixtures (as table owner, bypassing grants)
insert into public.contracts (id, seller_id, buyer_id, title, price_cents, status)
values ('11111111-1111-1111-1111-111111111111', :'s', :'b', 'Bicicleta', 10000, 'joined');
insert into public.contract_events (contract_id, actor_id, type, to_status)
values ('11111111-1111-1111-1111-111111111111', :'s', 'joined', 'joined');
insert into public.payments (contract_id, reference, status, provider_ref, amount_cents)
values ('11111111-1111-1111-1111-111111111111', 'r1', 'confirmed', 'p1', 1000);
insert into public.contract_photos (contract_id, storage_path, position)
values ('11111111-1111-1111-1111-111111111111', 'p/1.jpg', 1);
insert into public.notifications (user_id, contract_id, type, title, message)
values (:'s', '11111111-1111-1111-1111-111111111111', 'joined', 't', 'm');

-- S2.1 constraints
select throws_ok($$insert into public.contracts (seller_id, title, price_cents) values ('$$ || :'s' || $$', 'Valid', 0)$$, '23514', null, 'S2.1a price > 0');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents, currency) values ('$$ || :'s' || $$', 'Valid', 1, 'USD')$$, '23514', null, 'S2.1a BOB only');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents) values ('$$ || :'s' || $$', 'ab', 1)$$, '23514', null, 'S2.1a title too short');
select throws_ok($$insert into public.contracts (seller_id, buyer_id, title, price_cents) values ('$$ || :'s' || $$', '$$ || :'s' || $$', 'Valid', 1)$$, '23514', null, 'S2.1a buyer <> seller');
select lives_ok($$insert into public.contracts (seller_id, title, price_cents, source_platform, external_item_id) values ('$$ || :'s' || $$', 'Valid', 1, 'fb', 'x1')$$, 'stage2 item insert');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents, source_platform, external_item_id) values ('$$ || :'s' || $$', 'Valid', 1, 'fb', 'x1')$$, '23505', null, 'S2.1b duplicate external item');
select lives_ok($$insert into public.contracts (seller_id, title, price_cents) values ('$$ || :'s' || $$', 'Null ext', 1), ('$$ || :'s' || $$', 'Null ext', 1)$$, 'S2.1b null external ids coexist');
select matches((select access_code from public.contracts where id = '11111111-1111-1111-1111-111111111111'), '^[A-HJ-NP-Z2-9]{10}$', 'S2.1c access_code 10 chars, unambiguous alphabet');
select lives_ok($$insert into public.contracts (seller_id, title, price_cents, source_platform, external_item_id) values ('$$ || :'b' || $$', 'Valid', 1, 'fb', 'x1')$$, 'same external item allowed for another seller');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents, source_platform) values ('$$ || :'b' || $$', 'Valid', 1, 'fb')$$, '23514', null, 'source_platform and external_item_id go together');
select is((select count(distinct access_code)::int from public.contracts), (select count(*)::int from public.contracts), 'S2.1c access_codes unique');
select lives_ok($$update public.contracts set title = 'Bicicleta 2' where id = '11111111-1111-1111-1111-111111111111'$$, 'update ok');
select cmp_ok((select updated_at from public.contracts where id = '11111111-1111-1111-1111-111111111111'), '>', (select created_at from public.contracts where id = '11111111-1111-1111-1111-111111111111'), 'S2.1d updated_at bumped');
select lives_ok($$insert into public.contracts (seller_id, title, price_cents, condition) select '$$ || :'s' || $$', 'Cond ' || c, 1, c::public.item_condition from unnest(array['new','like_new','good','fair']) c$$, 'S2.1e all conditions accepted');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents, condition) values ('$$ || :'s' || $$', 'Bad cond', 1, 'poor')$$, '22P02', null, 'S2.1e poor rejected');

-- S2.7a append-only
select throws_ok($$update public.contract_events set type = 'x'$$, 'P0001', null, 'S2.7a no update');
select throws_ok($$delete from public.contract_events$$, 'P0001', null, 'S2.7a no delete');

select throws_ok('truncate public.contract_events', 'P0001', null, 'truncate blocked for owner');
set local role service_role;
select throws_ok('truncate public.contract_events', '42501', null, 'truncate denied for service_role');
reset role;

-- third user
select pg_temp.act_as(:'o');
select is((select count(*)::int from public.contracts), 0, 'S2.3a third user sees nothing');
select is((select count(*)::int from public.contract_events), 0, 'S2.7a third user sees no events');
select is((select count(*)::int from public.payments), 0, 'S5.1g third user sees no payments');
select throws_ok($$insert into public.contracts (seller_id, title, price_cents) values (auth.uid(), 'Valid', 1)$$, '42501', null, 'S2.2a insert denied');
select throws_ok($$update public.contracts set status = 'completed'$$, '42501', null, 'S2.2a update denied');
select throws_ok($$delete from public.contracts$$, '42501', null, 'S2.2a delete denied');
select throws_ok($$insert into public.contract_events (contract_id, type) values ('11111111-1111-1111-1111-111111111111', 'x')$$, '42501', null, 'S2.7a event insert denied');
select throws_ok($$insert into public.payments (contract_id, reference, provider_ref, amount_cents) values ('11111111-1111-1111-1111-111111111111', 'r', 'p2', 1000)$$, '42501', null, 'S5.1g payment insert denied');
select is((select count(*)::int from public.notifications), 0, 'third user sees no notifications');
select is((select count(*)::int from public.contract_photos), 0, 'third user sees no photos');
reset role;

-- buyer
select pg_temp.act_as(:'b');
select is((select count(*)::int from public.contracts where id = '11111111-1111-1111-1111-111111111111'), 1, 'S2.3b buyer sees contract');
select is((select count(*)::int from public.contract_events), 1, 'S2.7a buyer sees events');
select is((select count(*)::int from public.payments), 1, 'S5.1g buyer sees payment');
select is((select count(*)::int from public.profiles where id = :'s'), 0, 'buyer cannot read seller profile');
select throws_ok($$update public.contracts set status = 'completed'$$, '42501', null, 'buyer cannot update status');
select throws_ok($$update public.contracts set buyer_id = auth.uid()$$, '42501', null, 'buyer cannot update buyer_id');
select throws_ok($$update public.contracts set access_code = 'AAAAAAAAAA'$$, '42501', null, 'buyer cannot update access_code');
reset role;

-- seller
select pg_temp.act_as(:'s');
select is((select count(*)::int from public.contracts), 8, 'S2.3b seller sees own contracts');
select throws_ok($$update public.contracts set status = 'completed'$$, '42501', null, 'seller cannot update status');
select throws_ok($$update public.contracts set buyer_id = auth.uid()$$, '42501', null, 'seller cannot update buyer_id');
select throws_ok($$update public.contracts set access_code = 'AAAAAAAAAA'$$, '42501', null, 'seller cannot update access_code');
reset role;

select throws_ok($$insert into public.payments (contract_id, reference, status, provider_ref, amount_cents) values ('11111111-1111-1111-1111-111111111111', 'r', 'confirmed', 'p3', 1000)$$, '23505', null, 'S5.1g one confirmed payment per contract');
select throws_ok($$insert into public.payments (contract_id, reference, provider_ref, amount_cents) values ('11111111-1111-1111-1111-111111111111', 'r', 'p1', 1000)$$, '23505', null, 'S5.1g provider_ref unique');

-- S1.4a kyc
select pg_temp.act_as(:'s');
select lives_ok($$insert into public.kyc_submissions (user_id, document_type, front_path) values (auth.uid(), 'CI', 'f')$$, 'S1.4a own pending ok');
select throws_ok($$insert into public.kyc_submissions (user_id, document_type, front_path) values ('$$ || :'b' || $$', 'CI', 'f')$$, '42501', null, 'S1.4a other user denied');
select throws_ok($$insert into public.kyc_submissions (user_id, document_type, front_path, status) values (auth.uid(), 'CI', 'f', 'approved')$$, '42501', null, 'S1.4a approved denied');
select throws_ok($$update public.kyc_submissions set status = 'approved'$$, '42501', null, 'S1.4a no update');
reset role;
select pg_temp.act_as(:'b');
select is((select count(*)::int from public.kyc_submissions), 0, 'S1.4a other cannot read');
reset role;
set local role anon;
select throws_ok('select * from public.contracts', '42501', null, 'S2.3a anon denied');

select * from finish();
rollback;
