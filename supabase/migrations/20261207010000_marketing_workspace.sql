-- Marketing Department Workspace: department settings, per-bot configs,
-- inter-bot handoff trace, and content_items scheduling metadata.

create table if not exists marketing_department_settings (
  business_id uuid primary key references businesses(id) on delete cascade,
  timezone text not null default 'UTC',
  daily_spend_cap_usd numeric not null default 5,
  ad_daily_cap_usd numeric not null default 0,
  auto_route boolean not null default true,
  auto_handoff boolean not null default true,
  feedback_loop_enabled boolean not null default true,
  channel_caps jsonb not null default '{"linkedin":2,"x":2,"instagram":2,"blog":1,"newsletter":1}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists marketing_bot_configs (
  business_id uuid not null references businesses(id) on delete cascade,
  bot_id text not null,
  display_name text not null,
  role_summary text not null,
  model_tier text not null default 'sonnet' check (model_tier in ('haiku', 'sonnet', 'opus')),
  enabled boolean not null default true,
  daily_budget_usd numeric not null default 1.5,
  heartbeat_enabled boolean not null default false,
  heartbeat_interval_sec int not null default 3600,
  max_concurrent_runs int not null default 2,
  system_prompt_override text,
  allowed_tools text[] not null default '{}',
  approval_tools text[] not null default '{}',
  blocked_tools text[] not null default '{}',
  handoff_targets text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (business_id, bot_id)
);

create table if not exists marketing_handoffs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  from_bot text not null,
  to_bot text not null,
  summary text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'completed' check (status in ('queued', 'completed', 'blocked')),
  created_at timestamptz not null default now()
);
create index if not exists marketing_handoffs_biz_idx on marketing_handoffs (business_id, created_at desc);

alter table content_items add column if not exists scheduled_for timestamptz;
alter table content_items add column if not exists utm_params jsonb;
alter table content_items add column if not exists idempotency_key text;
create index if not exists content_items_sched_idx on content_items (business_id, scheduled_for);
