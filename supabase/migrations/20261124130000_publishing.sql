-- Publishing (docs/departments/marketing.md §7, §11, §12 row 4).
-- Newsletters go only to people with recorded consent, minus the suppression
-- list. Every send or post attempt is an events row (type publish_attempt) with
-- dry_run true/false, so no separate publish log table.

create table if not exists email_subscribers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  name text,
  consented_at timestamptz not null,
  source text,
  created_at timestamptz not null default now()
);
create unique index if not exists email_subscribers_business_email_idx
  on email_subscribers (business_id, lower(email));

-- Shared with Sales: nobody on this list gets marketing or outreach email.
create table if not exists email_suppressions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email text not null,
  reason text not null check (reason in ('unsubscribe', 'complaint', 'bounce', 'manual')),
  created_at timestamptz not null default now()
);
create unique index if not exists email_suppressions_business_email_idx
  on email_suppressions (business_id, lower(email));
