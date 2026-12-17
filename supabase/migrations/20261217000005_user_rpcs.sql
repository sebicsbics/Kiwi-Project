-- User-facing RPCs (security definer). Clients never write contracts directly.
create function public.publish_contract(
  p_title text, p_description text, p_price_cents bigint, p_condition public.item_condition, p_photo_paths text[]
) returns public.contracts language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.contracts;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  for i in 1..5 loop
    begin
      insert into public.contracts (seller_id, title, description, price_cents, condition)
      values (uid, p_title, p_description, p_price_cents, p_condition) returning * into c;
      exit;
    exception when unique_violation then
      if i = 5 then raise; end if; -- access_code collision: retry with a new code
    end;
  end loop;
  insert into public.contract_photos (contract_id, storage_path, position)
  select c.id, path, ord from unnest(coalesce(p_photo_paths, '{}')) with ordinality as t(path, ord);
  insert into public.contract_events (contract_id, actor_id, type, to_status)
  values (c.id, uid, 'published', 'published');
  return c;
end $$;

-- Failures are logged, so invalid codes RETURN an error instead of raising (a raise would roll the log back).
create function public.join_contract(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0)); -- serialize attempts per user
  if (select count(*) from public.join_attempts
      where user_id = uid and not success and attempted_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  -- Single atomic claim: unknown, own and already-claimed codes all match 0 rows.
  update public.contracts set buyer_id = uid, status = 'joined'
  where access_code = upper(btrim(p_code)) and status = 'published' and buyer_id is null and seller_id <> uid
  returning id into cid;
  insert into public.join_attempts (user_id, success) values (uid, cid is not null);
  if cid is null then return jsonb_build_object('error', 'invalid_code'); end if;
  insert into public.contract_events (contract_id, actor_id, type, from_status, to_status)
  values (cid, uid, 'joined', 'published', 'joined');
  return jsonb_build_object('contract_id', cid);
end $$;

create function public.get_contract(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r jsonb;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select to_jsonb(c) - 'seller_id' - 'buyer_id' - 'source_url' || jsonb_build_object(
    'my_role', case when c.seller_id = uid then 'seller' else 'buyer' end,
    'seller_name', sp.full_name, 'buyer_name', bp.full_name,
    'photos', coalesce((select jsonb_agg(storage_path order by position) from public.contract_photos where contract_id = c.id), '[]'))
  into r
  from public.contracts c
  join public.profiles sp on sp.id = c.seller_id
  left join public.profiles bp on bp.id = c.buyer_id
  where c.id = p_id and uid in (c.seller_id, c.buyer_id);
  if r is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- access_code is only for the seller who shares it
  if r->>'my_role' = 'buyer' then r := r - 'access_code'; end if;
  return r;
end $$;

create function public.list_my_transactions() returns table (
  id uuid, title text, price_cents bigint, status public.contract_status, role text,
  other_party_name text, main_photo_path text, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  return query
  select c.id, c.title, c.price_cents, c.status,
    case when c.seller_id = auth.uid() then 'seller' else 'buyer' end,
    p.full_name,
    (select ph.storage_path from public.contract_photos ph where ph.contract_id = c.id order by ph.position limit 1),
    c.created_at
  from public.contracts c
  left join public.profiles p on p.id = case when c.seller_id = auth.uid() then c.buyer_id else c.seller_id end
  where auth.uid() in (c.seller_id, c.buyer_id)
  order by c.created_at desc;
end $$;

revoke execute on function public.publish_contract(text, text, bigint, public.item_condition, text[]),
  public.join_contract(text), public.get_contract(uuid), public.list_my_transactions() from public, anon;
grant execute on function public.publish_contract(text, text, bigint, public.item_condition, text[]),
  public.join_contract(text), public.get_contract(uuid), public.list_my_transactions() to authenticated;
