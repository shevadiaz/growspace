create table if not exists public.plans (
  id text primary key,
  name text not null check (char_length(name) between 1 and 80),
  inputs jsonb not null,
  beds jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;

-- The Node API uses the Supabase service-role key and enforces admin authentication.
-- Never expose the service-role key in the Vite client or a public environment variable.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.plans to service_role;
