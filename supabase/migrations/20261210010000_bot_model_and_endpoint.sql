-- Add dynamic model_id, custom endpoint_url, and custom_headers for per-agent & custom endpoint model discovery

alter table public.marketing_bot_configs
  add column if not exists model_id text,
  add column if not exists endpoint_url text,
  add column if not exists custom_headers jsonb not null default '{}'::jsonb;

alter table public.bot_secrets
  add column if not exists endpoint_url text;
