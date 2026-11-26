-- Content queue (docs/departments/marketing.md §11): every draft that could be
-- published outside the company, shared with Growth, Sales and Support. The
-- publish gate (lib/policy/check.ts) reads the text from here.
create table if not exists content_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  department text not null,
  kind text not null check (kind in ('social', 'newsletter', 'article', 'landing_page', 'email', 'press', 'community_reply')),
  channel text,
  title text not null,
  body text not null,
  status text not null default 'draft'
    check (status in ('draft', 'blocked', 'in_review', 'approved', 'published', 'rejected')),
  gate jsonb,
  reviewed_by uuid references team_members(id) on delete set null,
  published_url text,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists content_items_business_idx on content_items (business_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'content_items'
  ) then
    alter publication supabase_realtime add table content_items;
  end if;
end $$;
