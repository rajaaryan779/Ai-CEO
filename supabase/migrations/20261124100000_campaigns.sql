-- Campaigns: a brief (goal, audience, one message, channels, budget, target), approved
-- by the founder, run as a goal the CEO plans, and closed with a readout.
create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  goal text not null,
  audience text not null,
  message text not null,
  channels text[] not null default '{}',
  offer text,
  budget_usd numeric not null default 0 check (budget_usd >= 0),
  target_metric text not null,
  target_value numeric not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'completed', 'cancelled')),
  baseline_value numeric,
  readout jsonb,
  created_by text not null default 'founder',
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists campaigns_business_idx on campaigns (business_id, created_at desc);

alter table objectives add column if not exists campaign_id uuid references campaigns(id) on delete set null;

-- Knowledge base: a "messaging house" (core message, pillars, proof points) document type.
alter table documents drop constraint if exists documents_kind_check;
alter table documents add constraint documents_kind_check
  check (kind in ('sop', 'playbook', 'faq', 'policy', 'pricing', 'brand', 'messaging', 'other'));
