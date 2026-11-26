-- Departments now live in lib/agents/registry.ts, which validates every task's agent
-- (the plan schema and the department lookup both read it), so the database no longer
-- needs its own copy of the list. Adding a department is then a code-only change.
alter table tasks drop constraint if exists tasks_agent_check;
