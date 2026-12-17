-- Payments, notifications, KYC and join throttling.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id),
  reference text not null,
  status public.payment_status not null default 'pending',
  provider_ref text not null unique,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create unique index payments_one_confirmed_uidx on public.payments (contract_id) where status = 'confirmed';

create index payments_contract_idx on public.payments (contract_id);

create table public.notifications (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  contract_id uuid references public.contracts (id),
  type text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

create index notifications_contract_idx on public.notifications (contract_id);

create table public.kyc_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_type text not null check (document_type in ('CI', 'Passport', 'License')),
  front_path text not null,
  back_path text,
  selfie_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  created_at timestamptz not null default now()
);

create index kyc_submissions_user_idx on public.kyc_submissions (user_id);

create table public.join_attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  success boolean not null
);
create index join_attempts_user_idx on public.join_attempts (user_id, attempted_at desc);
