-- Core schema for the Steve MVP: one simulated business, agents, policy engine, event log.
-- ponytail: no RLS/auth yet (single demo user) -- add Supabase Auth + RLS before multi-tenant use.

create extension if not exists pgcrypto;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  goal text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  created_at timestamptz not null default now()
);

create table objectives (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  text text not null,
  target_metric text not null,
  target_value numeric not null,
  deadline timestamptz,
  status text not null default 'active' check (status in ('active', 'met', 'missed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table kpi_snapshots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  metric text not null,
  value numeric not null,
  ts timestamptz not null default now()
);
create index kpi_snapshots_business_metric_ts_idx on kpi_snapshots (business_id, metric, ts desc);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  objective_id uuid not null references objectives(id) on delete cascade,
  agent text not null check (agent in ('ceo', 'growth', 'support', 'engineering', 'sales', 'evaluator')),
  description text not null,
  status text not null default 'queued' check (status in ('queued', 'running', 'needs_approval', 'done', 'failed')),
  predicted_effect jsonb,
  result jsonb,
  parent_task_id uuid references tasks(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_objective_id_idx on tasks (objective_id);
create index tasks_status_idx on tasks (status);

create table events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  agent text,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index events_business_id_created_at_idx on events (business_id, created_at desc);

create table policies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  rule text not null,
  scope text not null,
  action text not null check (action in ('allow', 'deny', 'require_approval')),
  limits jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table outcomes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  expected_effect jsonb not null,
  actual_effect jsonb not null,
  score numeric not null,
  created_at timestamptz not null default now()
);

create table lessons (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  text text not null,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  source_outcome_id uuid references outcomes(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Realtime stream for the dashboard's live feed and task board.
alter publication supabase_realtime add table events;
alter publication supabase_realtime add table tasks;
alter publication supabase_realtime add table kpi_snapshots;
