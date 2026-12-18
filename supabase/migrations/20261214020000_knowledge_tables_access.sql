-- Hosted Supabase projects can switch on row-level security automatically for
-- new tables. With RLS on and no policies, the app (anon key, no auth yet; see
-- lib/supabase/server.ts) can't write the knowledge graph or signal snapshots.
-- Match the rest of the MVP schema until Supabase Auth + RLS lands for all tables.
alter table if exists kg_entities disable row level security;
alter table if exists kg_relations disable row level security;
alter table if exists kg_mentions disable row level security;
alter table if exists intel_snapshots disable row level security;

grant select, insert, update, delete on intel_snapshots to anon, authenticated;

notify pgrst, 'reload schema';
