-- outcomes columns the live database already has but no earlier migration created.
-- lib/agents/evaluator.ts writes business_id and basis; it falls back to inserting
-- without them until this is applied. Safe to re-run.

alter table outcomes add column if not exists business_id uuid references businesses(id);

-- 'measured': scored on something that really happened (an ingested KPI change or the
-- tool's own result); 'simulated': scored against lib/world/simulate.ts.
alter table outcomes add column if not exists basis text not null default 'simulated'
  check (basis in ('simulated', 'measured'));

alter table outcomes add column if not exists status text not null default 'scored'
  check (status in ('scored', 'pending'));

-- In the live database this points at a `measurements` table that no repo migration
-- creates, so it is a plain uuid here.
alter table outcomes add column if not exists measurement_id uuid;

create index if not exists outcomes_business_id_idx on outcomes (business_id);
