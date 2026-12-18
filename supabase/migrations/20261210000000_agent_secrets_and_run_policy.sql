-- Per-agent secrets (server-only via service role), full Paperclip run policy fields
-- on marketing_bot_configs, and rich media columns on content_items.

alter table marketing_bot_configs
  add column if not exists title text,
  add column if not exists reports_to text not null default 'marketing',
  add column if not exists adapter_type text not null default 'claude_local',
  add column if not exists timeout_sec int not null default 300,
  add column if not exists grace_sec int not null default 15,
  add column if not exists wake_on_demand boolean not null default true,
  add column if not exists cooldown_sec int not null default 60,
  add column if not exists continue_after_max_turn boolean not null default false,
  add column if not exists continuation_attempts int not null default 2,
  add column if not exists continuation_delay_sec int not null default 10,
  add column if not exists env_vars jsonb not null default '{}'::jsonb;

-- Per-agent API keys: RLS enabled with no policies + revoked from anon/authenticated
-- so only the server-side service role key (getServiceSupabase) can read or write.
create table if not exists bot_secrets (
  business_id uuid not null references businesses(id) on delete cascade,
  bot_id text not null,
  provider text not null default 'anthropic',
  api_key_masked text not null,
  api_key_secret text not null,
  updated_at timestamptz not null default now(),
  primary key (business_id, bot_id)
);

alter table bot_secrets enable row level security;
revoke all on bot_secrets from anon, authenticated;

alter table content_items
  add column if not exists post_format text not null default 'text',
  add column if not exists media_urls text[] not null default '{}',
  add column if not exists video_url text;
