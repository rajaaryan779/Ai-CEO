-- Generic snapshots for the Intelligence Bot's signal tools (lib/tools/intelligence-signals.ts):
-- kind = keywords | pricing | sitemap | content_gap | news | community | hiring,
-- subject = the domain or query the snapshot is about. Each run diffs against the
-- latest row for (business_id, kind, subject) and inserts only when content_hash changes.
create table if not exists intel_snapshots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  kind text not null,
  subject text not null,
  data jsonb not null default '{}'::jsonb,
  content_hash text not null,
  captured_at timestamptz not null default now()
);

create index if not exists intel_snapshots_lookup_idx
  on intel_snapshots (business_id, kind, subject, captured_at desc);

notify pgrst, 'reload schema';
