-- Model-drafted claims wait as 'proposed' until the founder approves the
-- Messaging House they came from; only 'active' claims substantiate copy at
-- the publish gate. document_id links a drafted claim to that Messaging House.
alter table claims_library drop constraint if exists claims_library_status_check;
alter table claims_library add constraint claims_library_status_check
  check (status in ('proposed', 'active', 'retired'));
alter table claims_library add column if not exists document_id uuid references documents(id) on delete set null;
create index if not exists claims_library_document_idx on claims_library (document_id);
