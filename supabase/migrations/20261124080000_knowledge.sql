-- Company knowledge base: documents agents search before acting (Postgres full-text
-- search, titles weighted above bodies), and where each lesson came from.
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  title text not null,
  kind text not null default 'other' check (kind in ('sop', 'playbook', 'faq', 'policy', 'pricing', 'brand', 'other')),
  body text not null,
  fts tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') || setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_fts_idx on documents using gin (fts);
create index if not exists documents_business_idx on documents (business_id, updated_at desc);

-- Any-word match (not all-words), ranked, with a short highlighted snippet.
-- The query text is turned into stemmed lexemes OR-ed together, so a long task
-- description still finds documents that share its key words.
create or replace function search_documents(p_business_id uuid, p_query text, p_limit int default 3)
returns table (id uuid, title text, kind text, snippet text, rank real)
language sql stable as $$
  with q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as query
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(p_query, '')))) as lexeme
  )
  select d.id, d.title, d.kind,
         ts_headline('english', d.body, q.query,
                     'StartSel=«, StopSel=», MaxWords=45, MinWords=15, MaxFragments=2, FragmentDelimiter=" … "') as snippet,
         ts_rank(d.fts, q.query) as rank
  from documents d, q
  where d.business_id = p_business_id and q.query is not null and d.fts @@ q.query
  order by rank desc
  limit greatest(1, least(p_limit, 10))
$$;

alter table lessons add column if not exists source text not null default 'template';
alter table lessons drop constraint if exists lessons_source_check;
alter table lessons add constraint lessons_source_check check (source in ('template', 'distilled'));
