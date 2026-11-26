-- Governance: daily model-spend budgets (agent '*' = all agents combined) and how long
-- an approval may wait before the held action is cancelled.
create table if not exists budgets (
  business_id uuid not null references businesses(id) on delete cascade,
  agent text not null,
  daily_usd numeric not null check (daily_usd >= 0),
  primary key (business_id, agent)
);

alter table businesses add column if not exists approval_ttl_hours numeric not null default 48;
alter table businesses drop constraint if exists businesses_approval_ttl_hours_check;
alter table businesses add constraint businesses_approval_ttl_hours_check check (approval_ttl_hours > 0);
