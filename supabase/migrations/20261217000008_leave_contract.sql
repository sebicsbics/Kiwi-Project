-- A buyer can undo the join before paying: the contract is published again under a new access code.
-- shortcut: the payment simulator checks the buyer before lock_funds, so a payment in flight could land on the next
-- buyer's contract if they join within milliseconds; pass the buyer id to lock_funds before real money moves.
-- Role check fails closed: with buyer_id null, `not (null)` used to skip 'forbidden' and only the status check stopped a stranger.
create or replace function public._transition(
  p_id uuid, p_uid uuid, p_role text, p_from public.contract_status[], p_to public.contract_status,
  p_type text, p_payload jsonb default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
begin
  select * into c from public.contracts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_role <> 'service' and (
    (p_role = 'seller' and c.seller_id = p_uid) or (p_role = 'buyer' and c.buyer_id = p_uid)
    or (p_role = 'party' and p_uid in (c.seller_id, c.buyer_id))
  ) is not true then raise exception 'forbidden' using errcode = '42501'; end if;
  if c.status <> all (p_from) then raise exception 'illegal_transition'; end if;
  update public.contracts set status = p_to where id = p_id;
  insert into public.contract_events (contract_id, actor_id, type, from_status, to_status, payload)
  values (p_id, p_uid, p_type, c.status, p_to, p_payload);
end $$;

create function public.leave_contract(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform public._transition(p_id, auth.uid(), 'buyer', '{joined}', 'published', 'left');
  update public.contracts set buyer_id = null, access_code = public.gen_access_code() where id = p_id;
end $$;

revoke execute on function public.leave_contract(uuid) from public, anon, authenticated, service_role;
grant execute on function public.leave_contract(uuid) to authenticated;

-- Same function as migration 06 plus the 'left' row (grants are kept by create or replace).
create or replace function public.notify_on_event() returns trigger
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
    ('left',      'El comprador salió',   'El comprador salió de "' || c.title || '". El producto volvió a publicarse con un código nuevo.', array[c.seller_id]),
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
