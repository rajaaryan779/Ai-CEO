-- Sales pipeline (docs/departments/sales.md §11, phase 1): contacts, deals and
-- every stage move with its evidence. Exit criteria live in lib/sales/stages.ts;
-- the checks here are the floor the code can't get around.
create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email text not null check (email like '%_@_%'),
  name text not null,
  company text,
  role text,
  timezone text,
  consent_basis text not null
    check (consent_basis in ('opted_in', 'inbound', 'customer', 'published_work_email')),
  source_url text,
  fit_score smallint check (fit_score between 0 and 100),
  status text not null default 'new' check (status in ('new', 'accepted', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now(),
  -- A published work email is only usable with the page it was published on (§7).
  check (consent_basis <> 'published_work_email' or source_url is not null)
);
create unique index if not exists contacts_business_email_key on contacts (business_id, lower(email));

create table if not exists deals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  stage text not null default 'qualified'
    check (stage in ('qualified', 'contacted', 'conversation', 'discovery', 'proposal', 'closed_won', 'closed_lost')),
  value_usd numeric not null default 0 check (value_usd >= 0),
  mrr_usd numeric check (mrr_usd >= 0),
  discount_pct numeric check (discount_pct between 0 and 100),
  lost_reason text check (lost_reason in ('price', 'timing', 'competitor', 'no_decision', 'no_fit')),
  -- Evidence per stage reached, e.g. {"proposal": "Buyer agreed to review the annual quote"}.
  evidence jsonb not null default '{}'::jsonb,
  owner_member_id uuid references team_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stage <> 'closed_lost' or lost_reason is not null)
);
create index if not exists deals_business_idx on deals (business_id, stage);

create table if not exists deal_stage_changes (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references deals(id) on delete cascade,
  from_stage text,
  to_stage text not null,
  evidence text,
  by_agent text not null,
  at timestamptz not null default now()
);
create index if not exists deal_stage_changes_deal_idx on deal_stage_changes (deal_id, at desc);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'deals'
  ) then
    alter publication supabase_realtime add table deals;
  end if;
end $$;
