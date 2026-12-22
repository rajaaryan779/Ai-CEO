-- Scope lessons to a business and, for marketing, to one bot, so the six marketing
-- bots (and other businesses) stop sharing one pool. Older rows keep null and
-- still count as department-wide lessons for every business.
alter table lessons add column if not exists business_id uuid references businesses(id) on delete cascade;
alter table lessons add column if not exists bot_id text;
create index if not exists lessons_business_agent_bot_idx on lessons (business_id, agent, bot_id);
