# Hosting on Netlify

Do these in order. The app refuses everyone until sign-in is configured.

## 1. A database of its own
1. Create a Supabase project (region `ap-south-1`, Mumbai, is closest).
2. In the SQL editor run every file in `supabase/migrations/` in name order, then `supabase/seed.sql`.
   `20261227000000_lock_down.sql` must run last: it closes the database to the public key.
   Run it again after any later migration that adds tables.

Never point this app at a database another app shares.

## 2. Accounts
In Supabase -> Authentication:
- turn **Allow new users to sign up** off;
- **Add user** for each person, with "Auto Confirm User" ticked. Each person picks their own password.

## 3. Netlify environment variables
See `.env.example`. Required: the three Supabase values, `SESSION_SECRET`, `ALLOWED_EMAILS`, `JOBS_SECRET`.
Live AI needs `ANTHROPIC_API_KEY` (paid). `claude -p`, used locally, does not exist on Netlify.

## 4. Deploy
Connect the repository; `netlify.toml` has the build settings. Then, signed out, check that `/` goes to
`/login` and `/api/company` answers 401.

## What differs from running it locally
| Area | Local | Netlify |
|---|---|---|
| Background work | runs after the response | background function, up to 15 minutes |
| Unanswered approvals, campaign checkpoints, daily monitoring | the running server, every 15 minutes | scheduled function every 15 minutes |
| Knowledge search | vector + full text | full text only |
| Research report files | kept in `.local-data/` | temporary |
| MCP servers over `stdio` | allowed in development | refused |

A normal request is stopped after 60 seconds, so a very slow model can time out planning or chat.

`npm run dev` needs none of this: with neither `SESSION_SECRET` nor `ALLOWED_EMAILS` set it has no
sign-in, listens on this computer only, and may use the public key on a database that is not locked
yet. Setting the two turns sign-in on. `npm start` (a production build) always needs them, and
`SUPABASE_SERVICE_ROLE_KEY`.

## Alternatives
- **Vercel**: runs long requests more easily; its free plan is for non-commercial use only.
- **An always-on server** (Render, Railway, a VPS): keeps `claude -p`, vector search and files,
  but costs money if it must never sleep.
