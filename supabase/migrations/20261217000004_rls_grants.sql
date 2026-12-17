-- Deny by default: RLS everywhere, no anon access, explicit column-level grants.
-- Writes to contracts/events/payments/notifications happen only through security definer RPCs.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
-- The schema-scoped form cannot remove the global PUBLIC EXECUTE default; the role-wide form can.
alter default privileges for role postgres revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.contracts enable row level security;
alter table public.contract_photos enable row level security;
alter table public.contract_events enable row level security;
alter table public.payments enable row level security;
alter table public.notifications enable row level security;
alter table public.kyc_submissions enable row level security;
alter table public.join_attempts enable row level security; -- no policies, no grants

grant select on public.profiles, public.contracts, public.contract_photos, public.contract_events,
  public.payments, public.notifications, public.kyc_submissions to authenticated;
grant update (full_name, phone, ci_number) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (user_id, document_type, front_path, back_path, selfie_path, status) on public.kyc_submissions to authenticated;

create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy contracts_select_party on public.contracts for select to authenticated
  using ((select auth.uid()) in (seller_id, buyer_id));
create policy photos_select_party on public.contract_photos for select to authenticated
  using (exists (select 1 from public.contracts c where c.id = contract_id and (select auth.uid()) in (c.seller_id, c.buyer_id)));
create policy events_select_party on public.contract_events for select to authenticated
  using (exists (select 1 from public.contracts c where c.id = contract_id and (select auth.uid()) in (c.seller_id, c.buyer_id)));
create policy payments_select_party on public.payments for select to authenticated
  using (exists (select 1 from public.contracts c where c.id = contract_id and (select auth.uid()) in (c.seller_id, c.buyer_id)));

create policy notifications_select_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy kyc_select_own on public.kyc_submissions for select to authenticated using (user_id = (select auth.uid()));
create policy kyc_insert_own on public.kyc_submissions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

-- The event log is append-only even for service_role (triggers cover the owner).
revoke truncate, update, delete on public.contract_events from service_role;
