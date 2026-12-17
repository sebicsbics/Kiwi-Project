-- Escrow state machine RPCs + event -> notification fan-out.
create type public.dispute_outcome as enum ('release', 'refund');

-- Payments must record the locked amount (table is empty at this point; no backfill needed).
alter table public.payments add column amount_cents bigint not null check (amount_cents > 0);

-- Internal: lock, validate role+state, update, log event. Not callable by any API role.
-- p_role: 'seller' | 'buyer' | 'party' | 'service'. p_uid is null for service calls.
create function public._transition(
  p_id uuid, p_uid uuid, p_role text, p_from public.contract_status[], p_to public.contract_status,
  p_type text, p_payload jsonb default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
begin
  select * into c from public.contracts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_role <> 'service' and not (
    (p_role = 'seller' and c.seller_id = p_uid) or (p_role = 'buyer' and c.buyer_id = p_uid)
    or (p_role = 'party' and p_uid in (c.seller_id, c.buyer_id))
  ) then raise exception 'forbidden' using errcode = '42501'; end if;
  if c.status <> all (p_from) then raise exception 'illegal_transition'; end if;
  update public.contracts set status = p_to where id = p_id;
  insert into public.contract_events (contract_id, actor_id, type, from_status, to_status, payload)
  values (p_id, p_uid, p_type, c.status, p_to, p_payload);
end $$;

create function public.confirm_shipment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform public._transition(p_id, auth.uid(), 'seller', '{funded}', 'shipped', 'shipped');
end $$;

create function public.confirm_receipt(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform public._transition(p_id, auth.uid(), 'buyer', '{shipped}', 'received', 'received');
end $$;

create function public.open_dispute(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 10 or char_length(p_reason) > 1000 then
    raise exception 'reason must be 10-1000 chars' using errcode = '22023';
  end if;
  perform public._transition(p_id, auth.uid(), 'party', '{funded,shipped,received}', 'disputed', 'disputed',
    jsonb_build_object('reason', p_reason));
end $$;

create function public.mark_all_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
end $$;

-- Service-only (Edge Function with service_role).
create function public.lock_funds(p_id uuid, p_provider_ref text, p_amount_cents bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
  pay public.payments;
begin
  select * into c from public.contracts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into pay from public.payments where provider_ref = p_provider_ref;
  if found then
    -- idempotent replay for this contract; reuse on another contract is a conflict
    if pay.contract_id = p_id then return; end if;
    raise exception 'provider_ref_conflict' using errcode = '22023';
  end if;
  if p_amount_cents is distinct from c.price_cents then
    raise exception 'amount_mismatch' using errcode = '22023';
  end if;
  perform public._transition(p_id, null, 'service', '{joined}', 'funded', 'funded');
  insert into public.payments (contract_id, reference, status, provider_ref, amount_cents, confirmed_at)
  values (p_id, p_provider_ref, 'confirmed', p_provider_ref, p_amount_cents, now());
end $$;

create function public.complete_contract(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._transition(p_id, null, 'service', '{received}', 'completed', 'completed');
end $$;

create function public.resolve_dispute(p_id uuid, p_outcome public.dispute_outcome) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._transition(p_id, null, 'service', '{disputed}',
    case p_outcome when 'release' then 'completed'::public.contract_status else 'refunded'::public.contract_status end,
    case p_outcome when 'release' then 'completed' else 'refunded' end,
    jsonb_build_object('outcome', p_outcome));
end $$;

-- Recipient map: joined->seller; funded/completed/refunded->both; shipped->buyer; received->seller; disputed->other party.
create function public.notify_on_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
  v_title text;
  v_msg text;
  recipients uuid[];
begin
  select * into c from public.contracts where id = new.contract_id;
  select t.title, t.msg, t.r into v_title, v_msg, recipients from (values
    ('joined',    'Un comprador se unió',  'Un comprador se unió a "' || c.title || '".',             array[c.seller_id]),
    ('funded',    'Fondos asegurados',     'Los fondos de "' || c.title || '" están en custodia.',   array[c.seller_id, c.buyer_id]),
    ('shipped',   'Producto enviado',      'El vendedor marcó "' || c.title || '" como enviado.',     array[c.buyer_id]),
    ('received',  'Producto recibido',     'El comprador confirmó la recepción de "' || c.title || '".', array[c.seller_id]),
    ('completed', 'Contrato completado',   'El contrato "' || c.title || '" se completó.',            array[c.seller_id, c.buyer_id]),
    ('disputed',  'Disputa abierta',       'Se abrió una disputa en "' || c.title || '".',            case new.actor_id when c.seller_id then array[c.buyer_id] when c.buyer_id then array[c.seller_id] else array[c.seller_id, c.buyer_id] end),
    ('refunded',  'Reembolso realizado',   'El contrato "' || c.title || '" fue reembolsado.',        array[c.seller_id, c.buyer_id])
  ) as t(type, title, msg, r) where t.type = new.type;
  if recipients is null then return new; end if;
  insert into public.notifications (user_id, contract_id, type, title, message)
  select u, new.contract_id, new.type, v_title, v_msg from unnest(recipients) u where u is not null;
  return new;
end $$;

create trigger contract_events_notify after insert on public.contract_events
for each row execute function public.notify_on_event();

-- Grants: nothing by default.
revoke execute on function
  public._transition(uuid, uuid, text, public.contract_status[], public.contract_status, text, jsonb),
  public.confirm_shipment(uuid), public.confirm_receipt(uuid), public.open_dispute(uuid, text),
  public.mark_all_notifications_read(), public.lock_funds(uuid, text, bigint), public.complete_contract(uuid),
  public.resolve_dispute(uuid, public.dispute_outcome), public.notify_on_event()
from public, anon, authenticated, service_role;
grant execute on function public.confirm_shipment(uuid), public.confirm_receipt(uuid),
  public.open_dispute(uuid, text), public.mark_all_notifications_read() to authenticated;
grant execute on function public.lock_funds(uuid, text, bigint), public.complete_contract(uuid),
  public.resolve_dispute(uuid, public.dispute_outcome) to service_role;
