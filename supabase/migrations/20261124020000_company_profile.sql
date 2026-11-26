-- The company's core facts (mission, product, customers, money, brand, red lines) that every agent reads.
-- ponytail: one JSONB blob validated by lib/company/profile.ts; promote a field to a real column once we query on it.
alter table businesses add column if not exists profile jsonb not null default '{}'::jsonb;
