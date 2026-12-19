create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_allowlist (
  user_id uuid primary key,
  created_at timestamptz not null default now(),
  note text
);

alter table private.admin_allowlist enable row level security;
revoke all on table private.admin_allowlist from public, anon, authenticated;

comment on schema private is 'Non-exposed server-only application data.';
comment on table private.admin_allowlist is
  'Server-only allowlist of Supabase Auth user UUIDs permitted to administer Perepyk.';
