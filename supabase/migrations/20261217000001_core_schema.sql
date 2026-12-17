-- Core types and profiles.
create type public.contract_status as enum
  ('published', 'joined', 'funded', 'shipped', 'received', 'completed', 'disputed', 'refunded');
create type public.item_condition as enum ('new', 'like_new', 'good', 'fair');
create type public.kyc_status as enum ('not_submitted', 'pending', 'verified', 'rejected');
create type public.payment_status as enum ('pending', 'confirmed', 'failed');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  ci_number text unique,
  kyc_status public.kyc_status not null default 'not_submitted',
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
