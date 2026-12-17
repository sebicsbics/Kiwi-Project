# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Known limitations

- `profiles.ci_number` is unique, so a failed update reveals that a given CI number is already registered (accepted for the demo).
- Foreign keys use NO ACTION on delete: a user with contracts cannot be deleted from `auth.users` (accepted; contracts are an audit trail).
- `join_attempts` grows unbounded; purge with pg_cron before production.
- A buyer can open a dispute from `received`, which blocks completion until an admin resolves it; no resolution SLA/timeout yet.
- After a buyer leaves, the next buyer can read the former one's user id (an opaque uuid, no profile data) in `contract_events` through the API; the app never reads that table.
