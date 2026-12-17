begin;
select plan(18);

select is((select count(*)::int from pg_tables where schemaname = 'public'), 8, 'public has the 8 expected tables');
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'RLS enabled on every public table');
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'PUBLIC')), 0, 'anon/PUBLIC have no table grants');

select is(enum_range(null::public.item_condition)::text[], array['new','like_new','good','fair'], 'item_condition has 4 values');
select is(enum_range(null::public.contract_status)::text[],
  array['published','joined','funded','shipped','received','completed','disputed','refunded'], 'contract_status has no cancelled');

select col_is_null('public', 'contracts', 'source_platform', 'stage2 source_platform nullable');
select col_is_null('public', 'contracts', 'source_url', 'stage2 source_url nullable');
select col_is_null('public', 'contracts', 'external_item_id', 'stage2 external_item_id nullable');
select ok(exists (select 1 from pg_indexes where tablename = 'contracts' and indexdef ilike '%unique%(seller_id, source_platform, external_item_id)%where%'), 'partial unique index on external item');

select ok(exists (select 1 from pg_indexes where indexname = 'contracts_seller_created_idx'), 'index contracts_seller_created_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'contracts_buyer_created_idx'), 'index contracts_buyer_created_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'contract_events_contract_idx'), 'index contract_events_contract_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'notifications_unread_idx'), 'index notifications_unread_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'payments_contract_idx'), 'index payments_contract_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'kyc_submissions_user_idx'), 'index kyc_submissions_user_idx');
select ok(exists (select 1 from pg_indexes where indexname = 'notifications_contract_idx'), 'index notifications_contract_idx');
-- Guard for every slice: no public function may be executable by anon (default PUBLIC execute must stay revoked).
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon has no EXECUTE on any public function');
create function public.zz_guard() returns int language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.zz_guard()', 'execute'), 'new functions are not executable by anon by default');

select * from finish();
rollback;
