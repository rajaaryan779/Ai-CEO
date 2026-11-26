-- Campaign flow (docs/departments/marketing.md §5): launch tier, the messaging
-- segment and pillar it serves, and the mid-point floor that triggers a pitch.
alter table campaigns add column if not exists tier smallint not null default 2 check (tier between 1 and 3);
alter table campaigns add column if not exists segment text;
alter table campaigns add column if not exists pillar text;
alter table campaigns add column if not exists no_result_value numeric;

-- A campaign ends at a moment, not just a day: the readout workflow sleeps until it.
alter table campaigns alter column end_date type timestamptz using (end_date + time '23:59:59');

-- Readout learnings are saved as lessons.
alter table lessons drop constraint if exists lessons_source_check;
alter table lessons add constraint lessons_source_check check (source in ('template', 'distilled', 'campaign'));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'campaigns'
  ) then
    alter publication supabase_realtime add table campaigns;
  end if;
end $$;
