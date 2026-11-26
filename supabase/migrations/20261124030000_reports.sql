-- Executive reviews (CFO, COO, Chief of Staff): findings and recommendations, plus the facts they were based on.
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  agent text not null check (agent in ('cfo', 'coo', 'chief_of_staff')),
  headline text not null,
  summary text not null,
  body jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists reports_business_agent_created_idx on reports (business_id, agent, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'reports'
  ) then
    alter publication supabase_realtime add table reports;
  end if;
end $$;
