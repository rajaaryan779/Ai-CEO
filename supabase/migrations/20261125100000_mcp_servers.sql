-- MCP connections (Model Context Protocol): the founder connects any MCP server
-- (WordPress, HubSpot, Notion, ...) and its tools join the tool list of the
-- department agents it is assigned to, for each run. Every tool needs approval
-- until the founder marks it allowed.
-- Secrets never touch the database: token_env, header values and stdio env are
-- the NAMES of environment variables, read at connect time.

create table if not exists mcp_servers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  -- Department ids from lib/agents/registry.ts, or {"*"} for all departments.
  departments text[] not null default '{"*"}' check (cardinality(departments) > 0),
  -- No underscores, so mcp__<name>__<tool> always splits cleanly.
  name text not null check (name ~ '^[a-z][a-z0-9-]{0,31}$'),
  transport text not null check (transport in ('http', 'stdio')),
  url text,
  command text,
  args text[] not null default '{}',
  token_env text check (token_env ~ '^[A-Z][A-Z0-9_]*$'),
  -- Extra request headers for http: {"X-Api-Key": "MCP_HUBSPOT_KEY"}, header name to env var name.
  headers jsonb not null default '{}',
  -- Env var names passed through to a stdio server.
  env_vars text[] not null default '{}',
  -- The founder marked it "can publish": its tools go through the publish check.
  publishes boolean not null default false,
  status text not null default 'untested' check (status in ('untested', 'ok', 'error')),
  last_error text,
  tested_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, name),
  check ((transport = 'http' and url is not null) or (transport = 'stdio' and command is not null))
);

create table if not exists mcp_tools (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references mcp_servers(id) on delete cascade,
  name text not null,
  description text not null default '',
  input_schema jsonb not null default '{}',
  permission text not null default 'approval' check (permission in ('approval', 'allowed', 'blocked')),
  unique (server_id, name)
);
