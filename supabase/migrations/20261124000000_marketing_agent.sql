-- Fifth department agent: marketing (brand & communications).
alter table tasks drop constraint if exists tasks_agent_check;
alter table tasks add constraint tasks_agent_check
  check (agent in ('ceo', 'growth', 'support', 'engineering', 'sales', 'marketing', 'evaluator'));
