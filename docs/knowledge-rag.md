# Knowledge backend: local vector RAG + knowledge graph + CAG

Agents read company knowledge in two ways:

- **CAG pack** (`lib/knowledge/cag.ts`): a short block of text that changes only when the documents change. It goes in the **static** part of the prompt, so the provider can cache it.
- **Per-query retrieval** (`lib/knowledge/retrieve.ts`): passages found for the current task or message. They go in the **dynamic** part of the prompt, tagged `[n]` so the model can cite them.

Everything runs locally. Embeddings use `Xenova/bge-small-en-v1.5` (q8 ONNX, 384 dimensions) through `@huggingface/transformers`. The only model calls are to the owning agent's LLM, and only to extract the graph.

## Pipeline

```
upload / agent tool / company doc
  -> extract.ts   (pdf: unpdf, docx: mammoth, html: readability+linkedom, md/txt/csv/json: utf8)
  -> ingest.ts    documents row (index_status: indexing)
  -> chunk.ts     paragraph/heading-aware chunks, about 1000 chars with 150 overlap (the only chunker in the app)
  -> embed.ts     384-d vectors, batches of 32  -> document_chunks.embedding
                  index_status: indexed | failed (+ index_error)
  -> graph.ts     (after the response, one document at a time per server process)
                  LLM entity/relation extraction over ~3.5k-char chunk groups
                  -> kg_entities (merged per business+scope, embedded "name: description")
                  -> kg_relations, kg_mentions (entity <-> chunk)
```

The design and prompt of the graph step are adapted from HKUDS/LightRAG (MIT). Entity types are organization, person, product, feature, market, location, concept, event and metric. Relations have a strength from 1 to 10. Names are normalized (lowercase, trimmed, spaces collapsed) into `name_norm`, so the same entity merges across documents within a scope.

The graph is built with the model of the agent that owns the scope:

| Scope | Model used |
|---|---|
| `agent:K` | agent K's model |
| `dept:X` | the head of department X |
| `company` | `ceo` |

All of these go through `resolveAgentModelConfig` and `generateJsonForAgent`. If the owner's model fails, the build switches once to another agent that has its own API key in the local key store (for example `intel`), and the `llm_call` event records the model owner it used.

- If one chunk group fails, only that part of the graph is lost. `index_error` then reads `knowledge graph partial: N section(s) ...`; reindex to retry.
- If every group fails, or no model is reachable, the graph is skipped and `index_error` reads `knowledge graph skipped: ...`.
- Either way the vectors still work, and an upload never fails because of the graph.
- If the document is reindexed while its graph is being built, the old build sees that its chunks were replaced. It writes nothing, and the new build (queued by the reindex) takes over.

Graph builds are queued one at a time per server process, so a bulk upload or reindex doesn't fire every model call at once and time them all out. A large document can take a few minutes.

### Retrieval (`retrieveKnowledge`)

1. Resolve the scopes the agent may read (see below).
2. Embed the query, using the bge query prefix.
3. Call the `search_knowledge_chunks` RPC. It fuses chunk full-text rank and cosine rank with Reciprocal Rank Fusion (k = 60), restricted to `scope_key = any(scopes)`.
4. Graph step:
   - Find seed entities: `match_kg_entities` (cosine ≥ 0.55) plus entities whose normalized name equals a 1-3 word n-gram of the query.
   - Expand one hop of relations (top 20 by weight).
   - Add up to 4 chunks that mention the seed entities, ranked by how many seeds they mention.
5. Fuse the hybrid and graph chunk lists with RRF and remove duplicates.
6. Build `contextText` (at most about 7000 chars). Each chunk is written as `[n] Title (scope)`, then the graph facts are added if room remains.

Results are cached in an in-memory LRU (200 entries, 10 min TTL). The cache key is business, scopes, limit, normalized query and corpus version.

### CAG pack (`knowledgePack`)

The pack is at most about 4000 chars. It contains:

- The `messaging`, `brand`, `policy` and `pricing` documents in scope, approved ones first. Each is trimmed to at most 900 chars, and all documents together to at most 2600.
- The top 25 graph entities by `mention_count`, each with a one-line description.

It is cached per scopes and corpus version (LRU of 100 entries, 1 h TTL).

**Corpus version** = number of documents in the scopes + latest `updated_at` + an in-process write counter. The counter is bumped on every ingest, reindex, delete and finished graph build. Any change therefore invalidates both caches.

## Scopes: who sees what

| Scope key | Created by | Read by |
|---|---|---|
| `company` | `/api/documents`, upload with `scope=company` | everyone, except departments set to `department_only` |
| `dept:X` | marketing DB tab (`scope=department`), Intelligence tools (`dept:marketing`), upload with `scope=department` | department X's head and its bots, unless X is set to `global_only`; the CEO |
| `agent:K` | upload with `scope=agent&agent_key=K` | agent K only |

- `scope_key` is a generated column: `agent_key` set → `agent:<agent_key>`, else `department` set → `dept:<department>`, else `company`.
- The marketing knowledge setting is `marketing_department_settings.knowledge_scope`. It is now enforced:
  - `department_only` reads only the department and agent scopes.
  - `global_only` reads only the company and agent scopes.
  - `global_and_department` (the default) reads all three.
  - Other departments have no setting row, so they use the default.
- The CEO (`agentKey "ceo"`) reads `company`, every `dept:*` that has documents, and `agent:ceo`.
- The department comes from the agent key prefix: `marketing:seo` → `marketing`.

Agent tasks that use this:

| Caller | Agent key | Department |
|---|---|---|
| `runDeptTask` | `marketing:<bot>` for bot tasks, otherwise the department key | the department |
| Chat | `resolved.agentKey` | `resolved.agent`; none for the CEO |
| CEO planning | `ceo` | none |

## Database (`supabase/migrations/20261214000000_knowledge_graph_rag.sql`)

- `documents`: new columns are `agent_key`, `source_type`, `file_name`, `mime_type`, `size_bytes`, `index_status` (pending|indexing|indexed|failed), `index_error`, `indexed_at`, and the generated `scope_key`.
- `document_chunks`: new columns are `agent_key` and the generated `scope_key`. `embedding` is now `vector(384)` with an HNSW cosine index. The old 1536 column was always null.
- `kg_entities`: unique on (business_id, scope_key, name_norm), with an HNSW index on `embedding`.
- `kg_relations`: unique on (business_id, scope_key, source, target, relation). It is deleted along with its `document_id`.
- `kg_mentions`: (entity_id, chunk_id). It is deleted along with the entity or the chunk.
- RPCs:
  - `search_knowledge_chunks(p_business_id, p_scopes text[], p_query, p_embedding vector(384), p_limit)`
  - `match_kg_entities(p_business_id, p_scopes, p_embedding, p_limit)`
  - `kg_refresh(p_business_id, p_scope_key)` recounts mentions and deletes orphaned entities.
  - `knowledge_doc_stats(p_business_id, p_scopes)` returns the per-document chunk and entity counts.
  - `search_documents_hybrid` is recreated for 384 dimensions.

Apply the migration by hand in the Supabase SQL editor. It is idempotent.

`20261214020000_knowledge_tables_access.sql` turns row-level security off on `kg_entities`, `kg_relations`, `kg_mentions` and `intel_snapshots`, and grants the anon and authenticated roles access to `intel_snapshots`. Hosted Supabase can switch RLS on automatically for new tables, and with no policies the app's anon key can't write them. This matches the rest of the MVP schema until Supabase Auth lands.

## API

All errors are returned as JSON `{error}`.

### Upload documents

`POST /api/knowledge/documents`

- Request:
  - Multipart: one or more `files`, plus `scope` (company|department|agent), `department?`, `agent_key?`, `kind?` (default `other`), and `title?` (used only for a single file).
  - Or JSON: `{title, body, scope, department?, agent_key?, kind?}`.
- Response: `{documents:[{id|null, title, index_status, chunks, error?}]}`. `id` is null when the file was rejected before it was saved.
- Graph extraction is scheduled with `after()`.

### List documents

`GET /api/knowledge/documents?scope=company|department|agent&department=&agent_key=`

Response:

```
{
  documents: [{id, title, kind, scope_key, source_type, file_name, size_bytes, index_status,
               index_error, chunk_count, entity_count, created_at, updated_at}],
  stats: {documents, chunks, entities, relations}
}
```

### Delete a document

`DELETE /api/knowledge/documents?id=` → `{removed, title}`

### Reindex

`POST /api/knowledge/reindex`

| Body | Response |
|---|---|
| `{id}` | runs now and returns `{documents:[...]}` |
| `{scope, department?, agent_key?}` | `{queued, ids}`; runs after the response, one document at a time |
| `{all:true}` | `{queued, ids}`; backfills every document whose `index_status` is not `indexed` |

### Search

`GET /api/knowledge/search?q=&agent_key=&department=&limit=`

Response:

```
{
  scopes,
  chunks: [{id, document_id, title, scope_key, content, score, via}],
  entities: [{id, name, entity_type, description, scope_key}],
  relations: [{source_entity_id, target_entity_id, source_name, target_name, relation, description, weight}],
  contextText,
  cached
}
```

### Graph

`GET /api/knowledge/graph?scope_key=` → `{entities (top 150 by mention_count), relations among them}`. Leave out `scope_key` to get all scopes.

### Older writers

These now go through `ingestDocument`:

- `POST /api/documents` and `PUT` (PUT re-chunks the document through `reindexDocument`).
- `POST /api/marketing/database`.
- Intelligence tool `saveDocument`.

## Files and caches

- Code: `lib/knowledge/`
  - `chunk.ts`, `extract.ts`, `embed.ts`, `graph.ts`, `ingest.ts`, `retrieve.ts`, `cag.ts`
  - `core.ts`: pure helpers
  - `knowledge.check.mjs`: tests
- Embedding model files: `.local-data/models/Xenova/bge-small-en-v1.5`. The model is loaded lazily once per server process and kept on `globalThis`, so hot reloads reuse it.
- `next.config.ts` keeps `@huggingface/transformers` and `onnxruntime-node` external.

## Backfill and reindex

After applying the migration:

```
curl -X POST localhost:3000/api/knowledge/reindex -H 'content-type: application/json' -d '{"all":true}'
```

Existing documents start as `pending`, so the call above embeds all of them and builds their graphs. Re-run it to retry documents that `failed`. To rebuild a whole scope, send `{"scope":"department","department":"marketing"}`.

## Limits

| Item | Limit |
|---|---|
| File size | 20 MB |
| Files per request | 20 |
| Extracted text | 1,000,000 chars (longer text is truncated) |
| JSON body | 1,000,000 chars |
| Context | about 7000 chars |
| Pack | about 4000 chars |
| Retrieval | up to 20 chunks (default 8) |
| Graph endpoint | 150 entities, up to 1000 relations |

## Troubleshooting

- **Log line `falling back to full-text search_documents`**: the migration is not applied. Retrieval uses the old whole-document full-text search, and uploads are saved without vectors (`index_status: pending`). Apply the migration, then backfill.
- **Document shows `index_status: failed`**: read `index_error`. Usually the chunk insert failed, for example because the embedding column is still 1536. Fix the cause, then reindex the document.
- **`index_error` starts with `knowledge graph skipped`**: no model was reachable for the owning agent or the fallback agent (no API key and no signed-in `claude` CLI), or its JSON was invalid. Vectors still work. Configure a model, then reindex.
- **`index_error` mentions `row-level security policy for table "kg_entities"`**: apply `20261214020000_knowledge_tables_access.sql`, then reindex.
- **`The operation was aborted due to timeout`**: a model call took longer than the agent's `timeout_sec` (120 s when the agent has no `marketing_bot_configs` row; a saved bot config defaults to 300). Builds are queued now, so this should be rare; reindex the document to retry.
- **Scanned PDFs**: these have no text layer and are rejected with "no text found". Run OCR on them first.
- **Slow first request**: the embedding model is loading. Later requests are fast.
- **Relation deleted with a document**: a relation stated by two documents is stored once and points to the most recent one. Deleting that document removes the relation until the other document is reindexed.
