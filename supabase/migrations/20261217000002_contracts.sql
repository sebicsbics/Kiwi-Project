-- Contracts, photos and the append-only event log.
create function public.set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end $$;

-- 10 chars from a 32-symbol alphabet without 0/O/1/I (50 bits); 256 % 32 = 0 so no modulo bias.
create function public.gen_access_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '')
  from (select extensions.gen_random_bytes(10) as b) x, generate_series(0, 9) i
$$;

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id),
  buyer_id uuid references public.profiles (id),
  title text not null check (char_length(title) between 3 and 120),
  description text,
  price_cents bigint not null check (price_cents > 0),
  currency text not null default 'BOB' check (currency = 'BOB'),
  condition public.item_condition,
  access_code text not null unique default public.gen_access_code()
    check (access_code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  status public.contract_status not null default 'published',
  -- Stage 2 (marketplace import): nullable until scraping exists.
  source_platform text,
  source_url text,
  external_item_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id),
  check ((source_platform is null) = (external_item_id is null))
);
-- Scoped per seller so nobody can squat another seller's marketplace item id.
create unique index contracts_external_item_uidx on public.contracts (seller_id, source_platform, external_item_id)
  where external_item_id is not null;
create index contracts_seller_created_idx on public.contracts (seller_id, created_at desc);
create index contracts_buyer_created_idx on public.contracts (buyer_id, created_at desc);
create trigger contracts_updated_at before update on public.contracts
  for each row execute function public.set_updated_at();

create table public.contract_photos (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  storage_path text not null,
  position int not null,
  unique (contract_id, position)
);

create table public.contract_events (
  id bigserial primary key,
  contract_id uuid not null references public.contracts (id),
  actor_id uuid,
  type text not null,
  from_status public.contract_status,
  to_status public.contract_status,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index contract_events_contract_idx on public.contract_events (contract_id, id);

create function public.forbid_event_mutation() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'contract_events is append-only';
end $$;
create trigger contract_events_append_only before update or delete on public.contract_events
  for each row execute function public.forbid_event_mutation();
create trigger contract_events_no_truncate before truncate on public.contract_events
  for each statement execute function public.forbid_event_mutation();
