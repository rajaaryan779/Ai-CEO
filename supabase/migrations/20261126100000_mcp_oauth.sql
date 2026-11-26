-- OAuth sign-in for hosted MCP servers (Notion, HubSpot, Linear, ...): the founder
-- presses "Sign in", logs in on the provider's page, and the tokens land here.
alter table mcp_servers add column if not exists auth text not null default 'none'
  check (auth in ('none', 'oauth'));

-- Unlike everything else, this holds secrets (access and refresh tokens), and the
-- anon key is public in the browser. Row level security with no policies means
-- only the service role key, used on the server, can read or write it.
create table if not exists mcp_oauth (
  server_id uuid primary key references mcp_servers(id) on delete cascade,
  -- The callback the client was registered with; a new one means re-registering.
  redirect_uri text,
  -- Ties the provider's callback to this server while a sign-in is in progress.
  state text unique,
  code_verifier text,
  client_info jsonb,
  tokens jsonb,
  updated_at timestamptz not null default now()
);
alter table mcp_oauth enable row level security;
revoke all on mcp_oauth from anon, authenticated;
