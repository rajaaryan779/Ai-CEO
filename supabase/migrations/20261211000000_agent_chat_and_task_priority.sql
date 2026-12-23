-- Per-agent chat messages + Paperclip-style priority-wise task delegation

alter table public.tasks
  add column if not exists priority text not null default 'medium'
    check (priority in ('critical', 'high', 'medium', 'low')),
  add column if not exists bot_id text,
  add column if not exists delegated_by text;

create index if not exists tasks_status_priority_created_idx
  on public.tasks (status, priority, created_at);

create table if not exists public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  agent_key text not null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  task_id uuid references public.tasks(id) on delete set null,
  priority text check (priority in ('critical', 'high', 'medium', 'low')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists agent_messages_lookup_idx
  on public.agent_messages (business_id, agent_key, created_at);

alter publication supabase_realtime add table public.agent_messages;
