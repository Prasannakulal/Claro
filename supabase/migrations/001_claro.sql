begin;
create table if not exists public.claro_documents (
  name text primary key check (name in ('results','checks','research','campaign')),
  payload jsonb not null,
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now()
);
create table if not exists public.claro_events (
  id uuid primary key default gen_random_uuid(),
  recorded_at timestamptz not null default now(),
  payload jsonb not null
);
alter table public.claro_documents enable row level security;
alter table public.claro_events enable row level security;
revoke all on public.claro_documents,public.claro_events from public,anon,authenticated;
grant select,insert,update on public.claro_documents to service_role;
grant select,insert on public.claro_events to service_role;
commit;
