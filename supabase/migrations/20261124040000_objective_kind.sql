-- Objectives are either founder goals or the one standing bucket for tasks created from executive recommendations.
alter table objectives add column if not exists kind text not null default 'goal';
alter table objectives drop constraint if exists objectives_kind_check;
alter table objectives add constraint objectives_kind_check check (kind in ('goal', 'followups'));
create unique index if not exists objectives_one_followups_per_business on objectives (business_id) where kind = 'followups';
