-- Department-isolated Database & RAG + Multi-Platform Department Connectors

alter table marketing_department_settings
  add column if not exists knowledge_scope text not null default 'global_and_department'
  check (knowledge_scope in ('department_only', 'global_and_department', 'global_only'));

alter table documents add column if not exists department text;
alter table document_chunks add column if not exists department text;
create index if not exists documents_dept_idx on documents (business_id, department, updated_at desc);
create index if not exists document_chunks_dept_idx on document_chunks (business_id, department);

-- Scoped RAG search: respects department_only vs global_and_department vs global_only.
create or replace function search_department_documents(
  p_business_id uuid,
  p_department text,
  p_scope text,
  p_query text,
  p_limit int default 5
)
returns table (id uuid, document_id uuid, title text, kind text, department text, content text, score real)
language sql stable as $$
  with q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as ts_q
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(p_query, '')))) as lexeme
  )
  select c.id,
         c.document_id,
         d.title,
         d.kind,
         d.department,
         c.content,
         ts_rank(c.fts, q.ts_q)::real as score
  from document_chunks c
  join documents d on d.id = c.document_id
  cross join q
  where c.business_id = p_business_id
    and q.ts_q is not null
    and c.fts @@ q.ts_q
    and (
      (p_scope = 'department_only' and d.department = p_department)
      or (p_scope = 'global_only' and d.department is null)
      or (p_scope = 'global_and_department' and (d.department is null or d.department = p_department))
    )
  order by score desc
  limit greatest(1, least(p_limit, 20));
$$;

create table if not exists department_connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  department text not null,
  platform text not null,
  category text not null check (category in ('social', 'cms', 'paid_ads', 'analytics', 'email', 'rag_mcp')),
  account_label text,
  status text not null default 'disconnected' check (status in ('connected', 'dry_run', 'disconnected')),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, department, platform)
);
create index if not exists department_connections_biz_idx on department_connections (business_id, department);
