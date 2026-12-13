-- Knowledge backend: scoped local-vector RAG (bge-small-en-v1.5, 384 dims),
-- a LightRAG-style knowledge graph (entities / relations / mentions), and the
-- RPCs agents use to search them. Idempotent and additive; works on fresh DBs.
-- Design reference for the graph: HKUDS/LightRAG (MIT).

create extension if not exists vector;

-- 1. Documents: who owns them, where they came from, and how far indexing got.
alter table documents add column if not exists agent_key text;
alter table documents add column if not exists source_type text
  check (source_type in ('pdf', 'docx', 'html', 'md', 'txt', 'csv', 'json', 'manual', 'agent'));
alter table documents add column if not exists file_name text;
alter table documents add column if not exists mime_type text;
alter table documents add column if not exists size_bytes int;
alter table documents add column if not exists index_status text not null default 'pending'
  check (index_status in ('pending', 'indexing', 'indexed', 'failed'));
alter table documents add column if not exists index_error text;
alter table documents add column if not exists indexed_at timestamptz;
alter table documents add column if not exists scope_key text generated always as (
  case
    when agent_key is not null then 'agent:' || agent_key
    when department is not null then 'dept:' || department
    else 'company'
  end
) stored;
create index if not exists documents_scope_idx on documents (business_id, scope_key, updated_at desc);

alter table document_chunks add column if not exists agent_key text;
alter table document_chunks add column if not exists scope_key text generated always as (
  case
    when agent_key is not null then 'agent:' || agent_key
    when department is not null then 'dept:' || department
    else 'company'
  end
) stored;
create index if not exists document_chunks_scope_idx on document_chunks (business_id, scope_key);

-- 2. Embeddings are local bge-small (384 dims). The 1536 column was never filled.
do $$
begin
  if (select atttypmod from pg_attribute
      where attrelid = 'public.document_chunks'::regclass and attname = 'embedding') is distinct from 384 then
    drop index if exists document_chunks_vec_idx;
    alter table document_chunks alter column embedding type vector(384) using null;
  end if;
end $$;
create index if not exists document_chunks_vec_idx on document_chunks using hnsw (embedding vector_cosine_ops);

-- Keep the older hybrid RPC callable with the new dimension.
create or replace function search_documents_hybrid(
  p_business_id uuid,
  p_query text,
  p_embedding vector(384) default null,
  p_limit int default 5
)
returns table (id uuid, document_id uuid, title text, kind text, content text, score real)
language sql stable as $$
  with q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as ts_q
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(p_query, '')))) as lexeme
  ),
  fts_ranked as (
    select c.id, row_number() over (order by ts_rank(c.fts, q.ts_q) desc) as r_fts
    from document_chunks c, q
    where c.business_id = p_business_id and q.ts_q is not null and c.fts @@ q.ts_q
    order by ts_rank(c.fts, q.ts_q) desc
    limit 30
  ),
  vec_ranked as (
    select c.id, row_number() over (order by c.embedding <=> p_embedding asc) as r_vec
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

-- 3. Knowledge graph (one graph per business + scope).
create table if not exists kg_entities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  scope_key text not null,
  name text not null,
  name_norm text not null,
  entity_type text not null default 'concept',
  description text not null default '',
  embedding vector(384),
  mention_count int not null default 0,
  updated_at timestamptz not null default now(),
  unique (business_id, scope_key, name_norm)
);
create index if not exists kg_entities_rank_idx on kg_entities (business_id, scope_key, mention_count desc);
create index if not exists kg_entities_vec_idx on kg_entities using hnsw (embedding vector_cosine_ops);

create table if not exists kg_relations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  scope_key text not null,
  source_entity_id uuid not null references kg_entities(id) on delete cascade,
  target_entity_id uuid not null references kg_entities(id) on delete cascade,
  relation text not null,
  description text not null default '',
  weight real not null default 5,
  document_id uuid references documents(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (business_id, scope_key, source_entity_id, target_entity_id, relation)
);
create index if not exists kg_relations_source_idx on kg_relations (source_entity_id);
create index if not exists kg_relations_target_idx on kg_relations (target_entity_id);
create index if not exists kg_relations_doc_idx on kg_relations (document_id);

create table if not exists kg_mentions (
  entity_id uuid not null references kg_entities(id) on delete cascade,
  chunk_id uuid not null references document_chunks(id) on delete cascade,
  primary key (entity_id, chunk_id)
);
create index if not exists kg_mentions_chunk_idx on kg_mentions (chunk_id);

grant select, insert, update, delete on kg_entities, kg_relations, kg_mentions to anon, authenticated;

-- 4. RPCs.
-- Hybrid chunk search: Reciprocal Rank Fusion (k = 60) of full-text and cosine
-- ranks, limited to the caller's scopes. FTS-only when p_embedding is null.
create or replace function search_knowledge_chunks(
  p_business_id uuid,
  p_scopes text[],
  p_query text,
  p_embedding vector(384) default null,
  p_limit int default 8
)
returns table (id uuid, document_id uuid, title text, scope_key text, content text, score real)
language sql stable as $$
  with q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as ts_q
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(p_query, '')))) as lexeme
  ),
  fts_ranked as (
    select c.id, row_number() over (order by ts_rank(c.fts, q.ts_q) desc) as r
    from document_chunks c, q
    where c.business_id = p_business_id and c.scope_key = any(p_scopes)
      and q.ts_q is not null and c.fts @@ q.ts_q
    order by ts_rank(c.fts, q.ts_q) desc
    limit 40
  ),
  vec_ranked as (
    select c.id, row_number() over (order by c.embedding <=> p_embedding) as r
    from document_chunks c
    where p_embedding is not null and c.business_id = p_business_id
      and c.scope_key = any(p_scopes) and c.embedding is not null
    order by c.embedding <=> p_embedding
    limit 40
  ),
  combined as (
    select coalesce(f.id, v.id) as id,
           (coalesce(1.0 / (60 + f.r), 0) + coalesce(1.0 / (60 + v.r), 0))::real as score
    from fts_ranked f
    full outer join vec_ranked v on f.id = v.id
  )
  select c.id, c.document_id, d.title, c.scope_key, c.content, cmb.score
  from combined cmb
  join document_chunks c on c.id = cmb.id
  join documents d on d.id = c.document_id
  order by cmb.score desc
  limit greatest(1, least(p_limit, 30));
$$;

create or replace function match_kg_entities(
  p_business_id uuid,
  p_scopes text[],
  p_embedding vector(384),
  p_limit int default 8
)
returns table (id uuid, name text, entity_type text, description text, scope_key text, mention_count int, similarity real)
language sql stable as $$
  select e.id, e.name, e.entity_type, e.description, e.scope_key, e.mention_count,
         (1 - (e.embedding <=> p_embedding))::real as similarity
  from kg_entities e
  where e.business_id = p_business_id and e.scope_key = any(p_scopes) and e.embedding is not null
  order by e.embedding <=> p_embedding
  limit greatest(1, least(p_limit, 50));
$$;

-- Recount mentions and drop entities no chunk mentions any more (after a
-- document is deleted or re-indexed).
create or replace function kg_refresh(p_business_id uuid, p_scope_key text)
returns void
language sql as $$
  update kg_entities e
     set mention_count = (select count(*) from kg_mentions m where m.entity_id = e.id)
   where e.business_id = p_business_id and e.scope_key = p_scope_key;
  delete from kg_entities e
   where e.business_id = p_business_id and e.scope_key = p_scope_key and e.mention_count = 0;
$$;

-- Per-document chunk and entity counts for the knowledge UI.
create or replace function knowledge_doc_stats(p_business_id uuid, p_scopes text[])
returns table (document_id uuid, chunk_count int, entity_count int)
language sql stable as $$
  select c.document_id,
         count(distinct c.id)::int as chunk_count,
         count(distinct m.entity_id)::int as entity_count
  from document_chunks c
  left join kg_mentions m on m.chunk_id = c.id
  where c.business_id = p_business_id and c.scope_key = any(p_scopes)
  group by c.document_id;
$$;

grant execute on function search_knowledge_chunks(uuid, text[], text, vector, int) to anon, authenticated;
grant execute on function match_kg_entities(uuid, text[], vector, int) to anon, authenticated;
grant execute on function kg_refresh(uuid, text) to anon, authenticated;
grant execute on function knowledge_doc_stats(uuid, text[]) to anon, authenticated;
grant execute on function search_documents_hybrid(uuid, text, vector, int) to anon, authenticated;

notify pgrst, 'reload schema';
