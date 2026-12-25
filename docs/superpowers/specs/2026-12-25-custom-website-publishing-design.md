# Publisher bot, step 2: custom websites and copy-ready articles

**Status:** Approved by the founder on 2026-12-25 and built.
**Builds on:** [`2026-12-25-wordpress-publisher-design.md`](2026-12-25-wordpress-publisher-design.md). Its safety rules apply here too. This replaces its limit of WordPress only.

## Why

Not every business has a WordPress website, and an article may also belong on sites we can't connect to.

## What was decided

- **One main website per article:** WordPress or a custom site. If both are set up, nothing is sent and the message says so.
- **Custom sites** run a small receiver ([`docs/custom-website`](../../custom-website/README.md)). Messages are signed with a shared secret. The article's own id is its id on the site, so it can't arrive twice.
- **Same rules for both:** approval first, no duplicates, a person's edits are never overwritten, "published" only when live, 2 new articles a day.
- **Everywhere else:** approved articles can be copied or downloaded from the Campaigns page. If the article is already live, the page says that a full copy elsewhere can compete with it in Google.

## Ready code for site owners

Next.js, Node.js, PHP, Laravel, Django and Flask. `lib/connectors/receivers.check.mjs` sends articles to the plain PHP and Python receivers with the app's own code. Run it with an address, secret and database file to check a Laravel, Django or Flask site the same way.

Shopify, Webflow, Ghost and DEV come later.

## Approaches considered

| Approach | Why not |
|---|---|
| Use OpenPub, Pipepost or Postiz | No approval step or protection of people's edits found in the first two; Postiz is a separate app under the AGPL licence |
| Connect every platform now (Ghost, Webflow, Shopify, DEV) | No client needs them yet. Each can be added later as one more connector in `lib/connectors/article-site.ts` |
| Send to a custom site without asking what it has | Couldn't notice edits, deletions or lost replies |

## Not included

Several websites at once, posting to Medium by software (Medium accepts no new integrations), turning articles into newsletters, images, and reading the settings from the Connections screen.
