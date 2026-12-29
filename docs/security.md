# Security audit, 27 December 2026

## Fixed
| Severity | Problem | Fix |
|---|---|---|
| Critical | No sign-in on any page or API route | `proxy.ts`, plus a check on every route and page; invited emails only |
| Critical | 40 of 42 tables readable and writable with the public key | row level security everywhere, public grants revoked, server uses the service key |
| Critical | A saved MCP server could name any server secret and send it to any address | only `MCP_` variables can be read |
| High | Model endpoints, MCP servers, webhook and SEO fetches could reach private addresses | public https only when hosted, redirects refused or re-checked |
| High | `::ffff:7f00:1`-style addresses passed the private-address check | `net.BlockList` |
| High | A saved connector password could be sent to a changed address | must be typed again |
| High | Calls made with an API key were recorded as free, so the daily spend cap never stopped them | cost is estimated from tokens |
| Medium | Two clicks could run or publish the same task twice | the task is claimed atomically |
| Medium | No security headers; other sites could post to the API | CSP, HSTS, frame and origin checks |
| Medium | 29 vulnerable packages | 3 left, see below |

## Still open
- `npm run dev` with no sign-in settings has no sign-in. It listens on this computer only, answers
  only requests addressed to `localhost`, and refuses writes sent by other websites' pages.
- `linkedom` (3 advisories): very deeply nested web pages can slow or crash text extraction. No fixed release.
- The login limiter is per server instance; Supabase Auth's own limits are the real backstop.
- Everyone who can sign in has full rights; there are no roles.
- API keys saved on agents are stored in the database as plain text (service role only).
- The repository is public, so the code and Rivah's seed facts are visible to anyone.

## Tests
`npm test`: access tests for every route and page, unit tests for the fixes, and the older check scripts.
`tests/db/lockdown.sh` checks the database rules on a throwaway Postgres with pgvector.
`tests/e2e/` signs in to a production build on a local Supabase and attacks it.

Not covered: a click-through in a real browser, live model calls, vector search (the model
download was blocked where this was run) and a real Netlify deploy.
