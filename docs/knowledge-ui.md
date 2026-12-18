# Knowledge base UI

One client component, `components/knowledge/knowledge-base.tsx` (`<KnowledgeBase scope department? agentKey? title description? />`), is used at three scopes. Each instance uploads files (PDF, DOCX, HTML, Markdown, TXT, CSV, JSON, up to 20 MB each) or pasted text. The backend converts them to text, chunks them, embeds them locally and extracts a knowledge graph from them.

| Where | Scope written | `scope_key` |
| --- | --- | --- |
| Home page (`/`) > **Database** tab (after Task board, Live feed, Decisions, Documents, Media) | `scope=company` | `company` |
| `/knowledge` > **Company database** card | `scope=company` | `company` |
| `/departments/marketing` > **Database & RAG** tab, below the knowledge-scope switch | `scope=department, department=marketing` | `dept:marketing` |
| `/departments/marketing/agents/<bot>` > **Documents** tab, above the generated deliverables | `scope=agent, agent_key=marketing:<bot>` | `agent:marketing:<bot>` |
| `/agents/<id>` (every agent except `ceo`), above Documents & Media | `scope=agent, agent_key=<id>` | `agent:<id>` |

Each instance has:

- **Stats row**: documents, chunks/vectors, graph entities and relations.
- **Upload**: drag and drop or the file picker (multiple files), or **Paste text** (a title and a body). You can choose a *kind*: other, sop, playbook, faq, policy, pricing, brand or messaging.
- **Documents table**: type, size, chunks, entities, index status (pending, indexing, indexed or failed, with the error), updated date, and Reindex and Delete buttons (Delete asks for confirmation first). The table refreshes every 4 s while any document is still pending or indexing, because graph extraction runs after the upload.
- **Ask this database**: runs `GET /api/knowledge/search`, which is the same retrieval the agents use. It shows the top chunks (title, scope, snippet, score) and the graph entities and relations that matched.
- **Knowledge graph**: lists the top 40 entities by mention count, with their outgoing relations, from `GET /api/knowledge/graph?scope_key=…`.

On `/knowledge` the older written documents can still be edited (`?edit=<id>`) and deleted, and Lessons are unchanged. On the Marketing tab the switch between *Marketing DB Only*, *Global + Marketing DB* and *Global Company DB Only* still sets which databases the Marketing agents read (`PATCH /api/marketing/settings`).

## Verifying retrieval

1. Upload a document in the scope you want to test and wait for its status to show **indexed**. The entities count fills in after graph extraction finishes.
2. In **Ask this database**, ask a question whose answer appears only in that document. It should be the top chunk, and the related entities should appear under *Matched graph*.
3. On an agent page the search also covers the agent's department and the company. The scope badge on each result shows which database the chunk came from.

If the backend is missing or not migrated, the error text from the API is shown in place of results, for example "Knowledge API not available yet (HTTP 404)".
