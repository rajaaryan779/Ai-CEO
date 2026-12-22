# SEO / GEO / AEO Bot

Tools: `lib/tools/seo.ts` (measuring and planning) and `lib/tools/marketing.ts` (`draft_seo_article`, `plan_seo_refresh`, `publish_article`). Rules: `lib/seo/*`, pure and checked by `node lib/seo/seo.check.mjs`. Procedures the bot follows: `lib/marketing/skills/seo.md`.

| File | What it does |
|---|---|
| `page.ts` | HTML to facts about a page (menus, footers and cookie banners removed) |
| `audit.ts` | Page and site rules, score, AI crawler access, llms.txt check, change detection |
| `readiness.ts` | GEO and AEO scores, keyword density, article publish gate |
| `research.ts` | Keyword clusters, keyword-to-page plan, briefs, internal links, page sampling |
| `schema.ts` | JSON-LD from page facts only |
| `google.ts` | PageSpeed Insights and Search Console |
| `answers.ts` | Our own answer engine: passages, ranking, and why we were or were not a source |
| `citations.ts` | Reads who an answer names and links; asks real assistants (Perplexity, Claude) when set up |
| `mentions.ts` | Brand presence on YouTube, Reddit, LinkedIn, review sites, Wikipedia, Wikidata, Common Crawl |
| `quality.ts` | Claims without a source, stock phrases, long sentences, repeated paragraphs |
| `fetch.ts` | Polite reading: https, public hosts, robots.txt, about one request a second |

**Site used:** the `domain`/`url` in the call, else `profile.website`. Writing tools need `profile.website`.

**Storage:** `intel_snapshots`, kinds `seo_audit`, `seo_readiness`, `seo_rankings`, `seo_citations`, `seo_mentions`, `seo_pages`, `seo_brief`. No migration. Reports are saved as marketing documents.

**Optional keys** (`.env.local`)
- `GOOGLE_API_KEY`: PageSpeed Insights. Without it Google usually refuses.
- `GSC_SERVICE_ACCOUNT_JSON` (the JSON or a path to it) and `GSC_SITE_URL` (default `sc-domain:<host>`): Search Console. Add the service account's email as a user of the property.
- `PERPLEXITY_API_KEY`: also ask Perplexity in `probe_ai_citations`.

**AI citations without a key** (`probe_ai_citations`)
1. Search the live web for the buyer question (SearXNG first, no model).
2. Read up to 8 of the top pages. Sites that need a login or JavaScript are skipped.
3. Split them into passages and rank them against the question (BM25). Take the best six, two per site at most.
4. If the bot has its own API key, its model writes a short answer from those passages and only the sources it cites count. Without a key, the best passages count.
5. When we are not a source, run the same contest with our closest page added. That tells "nobody finds the page" apart from "the page answers badly".

It is a prediction. ChatGPT, Gemini and Google rank sources in their own way. `picked_pct` (our engine) and `cited_pct` (real assistants) are stored apart and never mixed.

**Where the ideas come from**
| Project | Licence | Used for |
|---|---|---|
| [ItzCrazyKns/Vane](https://github.com/ItzCrazyKns/Vane) (was Perplexica) | MIT | The search, read, cite steps of the answer engine |
| [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo) | MIT | Stock phrase and claim rules, places to check for mentions |
| [zubair-trabzada/geo-seo-claude](https://github.com/zubair-trabzada/geo-seo-claude) | MIT | List of places to check for mentions |

The code is our own TypeScript; no package was added. Trackers that open ChatGPT or Google in a disguised browser were left out: they break those sites' terms and stop working often.

**Running a tool by hand:** the Work tab on `/departments/marketing/agents/<bot>` posts to `/api/marketing/bots/<bot>/run`. No model chooses the action, but policy, approval, budget, events and reports are the same as for a planned task. Forms are in `lib/marketing/tool-forms.ts`; every tool of the intel and seo bots must have one (`bots.check.mjs`). From a terminal: `node scripts/run-tool.mjs <tool> '<json>'`.

**Handoffs:** measuring tools return `handoff: false`, so they do not queue work for the next bot.

**Publish safety:** a public tool with no matching rule needs approval (`lib/policy/rules.ts`). Articles also pass `articleGateProblems` in `lib/policy/check.ts`.

**Daily monitoring:** when the company website is set, the Intelligence Bot's daily run also calls `monitor_seo_changes`.
