-- Automatic session rotation with compacted memory handoff + prompt caching support

create table if not exists public.agent_chat_sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  agent_key text not null,
  session_number int not null default 1,
  parent_session_id uuid references public.agent_chat_sessions(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'compacting', 'compacted')),
  turn_count int not null default 0,
  estimated_tokens int not null default 0,
  compacted_summary jsonb,
  compacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists agent_chat_sessions_one_active_idx
  on public.agent_chat_sessions (business_id, agent_key)
  where status in ('active', 'compacting');

create index if not exists agent_chat_sessions_lookup_idx
  on public.agent_chat_sessions (business_id, agent_key, created_at desc);

alter table public.agent_messages
  add column if not exists session_id uuid references public.agent_chat_sessions(id) on delete set null;

create index if not exists agent_messages_session_idx
  on public.agent_messages (session_id, created_at);
