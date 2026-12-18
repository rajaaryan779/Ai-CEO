-- Paperclip-inspired hierarchical credit & spend-cap policies
-- across company (*), department (marketing/sales), and individual agents/bots (ceo, cfo, marketing:seo, etc.).

create table if not exists budget_policies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  scope_type text not null check (scope_type in ('company', 'department', 'agent')),
  scope_id text not null,
  metric text not null default 'billed_cents',
  window_kind text not null default 'lifetime' check (window_kind in ('daily', 'calendar_month_utc', 'lifetime')),
  amount_cents int not null default 0 check (amount_cents >= 0),
  warn_percent int not null default 80 check (warn_percent >= 1 and warn_percent <= 100),
  hard_stop_enabled boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, scope_type, scope_id, metric, window_kind)
);
create index if not exists budget_policies_biz_idx on budget_policies (business_id, is_active, scope_type, scope_id);

create table if not exists budget_incidents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  policy_id uuid not null references budget_policies(id) on delete cascade,
  scope_type text not null,
  scope_id text not null,
  window_kind text not null,
  window_start timestamptz not null,
  threshold_type text not null check (threshold_type in ('warning', 'hard_stop')),
  amount_limit_cents int not null,
  amount_observed_cents int not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (policy_id, window_start, threshold_type)
);
create index if not exists budget_incidents_biz_idx on budget_incidents (business_id, status, created_at desc);
