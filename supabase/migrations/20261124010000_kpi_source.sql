-- Where each KPI data point came from, so real numbers can be told apart from the simulator's.
alter table kpi_snapshots add column if not exists source text not null default 'simulated';
alter table kpi_snapshots drop constraint if exists kpi_snapshots_source_check;
alter table kpi_snapshots add constraint kpi_snapshots_source_check
  check (source in ('simulated', 'manual', 'csv', 'webhook'));
