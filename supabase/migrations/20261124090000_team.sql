-- The human team: people who supervise departments and take tasks agents can't do
-- (signing, paying, hiring decisions, calls). A person's task has agent 'human'.
create table if not exists team_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  title text,
  email text,
  owns text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists team_members_business_idx on team_members (business_id);

alter table tasks add column if not exists assignee_id uuid references team_members(id) on delete set null;
