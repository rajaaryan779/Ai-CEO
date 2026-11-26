-- Decision log: why an agent chose what it did, what it rejected, and when to look back at it.
create table if not exists decisions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  objective_id uuid references objectives(id) on delete set null,
  agent text not null,
  decision text not null,
  rationale text not null,
  alternatives jsonb not null default '[]'::jsonb,
  review_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists decisions_business_created_idx on decisions (business_id, created_at desc);
