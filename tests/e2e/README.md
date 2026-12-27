# End-to-end test

Needs Docker. Never point it at a hosted database: it creates test users and rows.

```bash
npx supabase start && npx supabase db reset
# build and start the app with the local URL and keys from `npx supabase status`, plus
# SESSION_SECRET (32+ characters) and ALLOWED_EMAILS=founder@rivah.test
npm run build && npm start -- -p 3100
APP_URL=http://127.0.0.1:3100 SB_URL=... SB_ANON=... SB_SERVICE=... node tests/e2e/run.mjs
```
