-- Some databases already had a `competitors` table (with `website`) before
-- 20261207000000_marketing_intelligence.sql, whose `create table if not exists`
-- then skipped it. Bring that older table up to the shape the Intelligence Bot
-- uses: a `domain` key, unique per business, for upserts and snapshot diffs.
alter table competitors add column if not exists domain text;
alter table competitors add column if not exists notes text;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'competitors' and column_name = 'website'
  ) then
    alter table competitors alter column website drop not null;
    update competitors
    set domain = lower(regexp_replace(regexp_replace(website, '^https?://(www\.)?', ''), '/.*$', ''))
    where domain is null and website is not null and website <> '';
  end if;
end $$;

create unique index if not exists competitors_business_id_domain_key on competitors (business_id, domain);

notify pgrst, 'reload schema';
