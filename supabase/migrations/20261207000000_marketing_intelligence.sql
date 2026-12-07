-- Phase 1: Product & Market Intelligence, Hybrid Search (RRF), Claims Library,
-- Competitor Snapshots, ODI Market Gaps, and North-Star KPI Trees.

create extension if not exists vector;

alter table documents add column if not exists version int not null default 1;
alter table documents add column if not exists approved_at timestamptz;

create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  chunk_index int not null default 0,
  content text not null,
  embedding vector(1536),
  fts tsvector generated always as (to_tsvector('english', coalesce(content, ''))) stored,
  created_at timestamptz not null default now()
);
create index if not exists document_chunks_fts_idx on document_chunks using gin (fts);
create index if not exists document_chunks_biz_idx on document_chunks (business_id, document_id, chunk_index);
create index if not exists document_chunks_vec_idx on document_chunks using hnsw (embedding vector_cosine_ops);

-- Hybrid Reciprocal Rank Fusion (k = 60) over pgvector + tsvector, with FTS-only fallback when p_embedding is null.
create or replace function search_documents_hybrid(
  p_business_id uuid,
  p_query text,
  p_embedding vector(1536) default null,
  p_limit int default 5
)
returns table (id uuid, document_id uuid, title text, kind text, content text, score real)
language sql stable as $$
  with q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as ts_q
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(p_query, '')))) as lexeme
  ),
  fts_ranked as (
    select c.id,
           row_number() over (order by ts_rank(c.fts, q.ts_q) desc) as r_fts
    from document_chunks c, q
    where c.business_id = p_business_id and q.ts_q is not null and c.fts @@ q.ts_q
    limit 30
  ),
  vec_ranked as (
    select c.id,
           row_number() over (order by c.embedding <=> p_embedding asc) as r_vec
    from document_chunks c
    where p_embedding is not null and c.business_id = p_business_id and c.embedding is not null
    order by c.embedding <=> p_embedding asc
    limit 30
  ),
  combined as (
    select coalesce(f.id, v.id) as id,
           (coalesce(1.0 / (60.0 + f.r_fts), 0.0) + coalesce(1.0 / (60.0 + v.r_vec), 0.0))::real as score
    from fts_ranked f
    full outer join vec_ranked v on f.id = v.id
  )
  select c.id, c.document_id, d.title, d.kind, c.content, cmb.score
  from combined cmb
  join document_chunks c on c.id = cmb.id
  join documents d on d.id = c.document_id
  order by cmb.score desc
  limit greatest(1, least(p_limit, 20));
$$;

create table if not exists claims_library (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  claim_text text not null,
  metric_value text,
  source_ref text not null,
  status text not null default 'active' check (status in ('active', 'retired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists claims_library_biz_idx on claims_library (business_id, status);

create table if not exists competitors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  domain text not null,
  notes text,
  created_at timestamptz not null default now(),
  unique (business_id, domain)
);

create table if not exists competitor_snapshots (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references competitors(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  url text not null,
  content_hash text not null,
  summary text,
  captured_at timestamptz not null default now()
);
create index if not exists competitor_snapshots_idx on competitor_snapshots (competitor_id, url, captured_at desc);

create table if not exists market_gaps (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  job_statement text not null,
  segment text not null,
  importance numeric not null check (importance >= 1 and importance <= 10),
  satisfaction numeric not null check (satisfaction >= 1 and satisfaction <= 10),
  opportunity_score numeric not null,
  search_keyword text,
  status text not null default 'open' check (status in ('open', 'targeted', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists market_gaps_biz_idx on market_gaps (business_id, opportunity_score desc);

create table if not exists kpi_tree_nodes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  parent_id uuid references kpi_tree_nodes(id) on delete cascade,
  name text not null,
  metric text not null,
  driver_type text not null check (driver_type in ('north_star', 'breadth', 'depth', 'frequency', 'quality')),
  target_value numeric,
  created_at timestamptz not null default now()
);
create index if not exists kpi_tree_nodes_biz_idx on kpi_tree_nodes (business_id);
