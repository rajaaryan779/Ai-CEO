-- Weekly Marketing review (docs/departments/marketing.md §9): Marketing writes reports too.
alter table reports drop constraint if exists reports_agent_check;
alter table reports add constraint reports_agent_check check (agent in ('cfo', 'coo', 'chief_of_staff', 'marketing'));
