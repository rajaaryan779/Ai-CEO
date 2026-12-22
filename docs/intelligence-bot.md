# Intelligence Bot

The Intelligence Bot (`intel`, "Market & Product Analyst") is the Marketing department's research bot. It finds out what is true about the market, competitors and buyers, saves the evidence, and hands usable facts to the SEO bot and the Content & Creative bot. It never publishes anything and never contacts anyone.

- Definition: `lib/marketing/bots.ts` (default tools, handoff targets `seo` → `creative`)
- Skill / operating instructions: `lib/marketing/skills/intel.md`
- Tool registry: `lib/agents/registry.ts` (marketing department)
- Tool code: `lib/tools/intelligence.ts` (the original 10 tools), `lib/tools/intelligence-signals.ts` (the 7 signal tools)
- Pure parsers and scorers: `lib/intelligence/*.ts`; tests: `node lib/intelligence/*.check.mjs`

## End-to-end flow

1. **Delegate.** The CEO plans an objective and creates a marketing task (`lib/agents/ceo.ts`). The task may name a bot; otherwise the bot is inferred from the tool that gets chosen.
2. **Choose a tool.** `runDeptTask` (`lib/agents/department.ts`) checks the kill switch and budget, scopes the marketing department to the tools this bot may use (`botScopeFor` → saved `marketing_bot_configs.allowed_tools`, or the bot's `defaultTools` when none are saved, minus `blocked_tools`), and asks the bot's model to pick one tool plus params, using each tool's `params` help string from the registry, the company profile, lessons and knowledge-search matches.
3. **Policy.** The choice is logged as an event, then checked against the rules (`lib/policy/check.ts`). A tool listed in the bot's `approval_tools` is held as `needs_approval` for a person to approve on the Overview page; a denied tool fails the task with the reason.
4. **Run.** The tool runs with `{ businessId, taskId }`. Every number in its summary is computed by code; the model only writes prose where a tool asks for it (deep_research, synthesis tools).
5. **Report.** The result summary and data are stored as a `department_report_to_ceo` event, the bot "reports to Marketing Head" (`marketing_handoffs`), and most tools save a Markdown document to the Marketing knowledge base through `ingestDocument`, which chunks it, embeds it and queues its knowledge graph (see `docs/knowledge-rag.md`). `analyze_competitors` and `deep_research` also save one downloadable file under `.local-data/deliverables/`: Markdown, unless the task names a `format` (`word`, `html` or `json`). Any stored document can be downloaded in another format without saving a copy: `/api/marketing/deliverables?document=<id>&as=word` (or `&as=html`). Rules in `lib/intelligence/doc-format.ts`.
6. **Handoff.** With auto-handoff on (default), the bot hands off to its first handoff target (default `seo`), which picks up the findings from knowledge search.

## Tools

### Original tools (`lib/tools/intelligence.ts`)

| Tool | Params | What it does | Sources | Stores |
|---|---|---|---|---|
| `analyze_competitors` | `{keyword?, competitors?: [{name?, url}], own_url?, max_competitors? (1-5), max_pages_per_site? (1-8), format?}` | Discovers direct competitors for a buying keyword from live search (skips directories, marketplaces, media, gov/edu), crawls each site and ours, classifies SERP page types and consensus, scores on-page SEO and content quality, builds a feature matrix, gaps and advantages | web search chain, crawler | `competitors`, `competitor_snapshots` (baseline), `documents` (playbook), one deliverable file |
| `monitor_competitors` | `{}` for all tracked, or `{name, domain, url?, summary?}` | Re-reads a competitor homepage (or given URL) and reports headings added/removed since the last snapshot | crawler | `competitors`, `competitor_snapshots` |
| `mine_market_reviews` | `{competitor_name, themes?}` | Collects public review evidence via search and logs buyer switch-signal themes. Only review-platform hits (G2, Capterra, Trustpilot, Clutch, GoodFirms, GetApp, Software Advice, TrustRadius, Sitejabber, Gartner) count as review sources; other hits are "other mentions". Limitations are listed when no review platform was found or no themes were given | web search | `events` (`market_reviews_mined`) |
| `synthesize_market_gaps` | `{}` or `{gaps: [{job_statement, segment, importance, satisfaction, search_keyword?}]}` | Ranks unmet jobs by ODI score `importance + max(importance − satisfaction, 0)`; with no input the model drafts gaps from saved research | saved research, model | `market_gaps` |
| `propose_messaging_house` | `{}` or `{title, body, claims?}` | Positioning document plus sourced claims; drafts from top gaps when empty. Claims must cite a URL from the evidence or a saved document title, and are saved as `proposed`: the Messaging House reaches agents' prompts and its claims count at the publish gate only after the founder approves it (Marketing → Settings → Claims Library, `POST /api/marketing/messaging/approve`; needs migration `20261219020000_claims_proposed.sql`) | saved research, model | `documents` (messaging, versioned), `claims_library` (proposed) |
| `define_kpi_tree` | `{nodes: [{name, metric, driver_type, target_value?}]}` | Saves a marketing KPI tree (north_star, breadth, depth, frequency, quality) | input | `kpi_tree_nodes` |
| `web_search` | `{query, max_results?}` | Live multi-engine search: titles, URLs, snippets | first provider with results: OpenSERP → SearXNG → Serper → Brave API → Tavily → keyless HTML (DuckDuckGo HTML, Mojeek, Brave) → Claude CLI WebSearch (paid model call) → DuckDuckGo Instant Answer + Wikipedia (`lib/intelligence/web-search.ts`) | nothing (result only) |
| `crawl_website` | `{url, max_pages? (1-25), max_depth? (0-3)}` | Robots- and sitemap-aware crawl: titles, headings, main text, CTAs, page types, tech stack | crawler | `documents` (sop) |
| `deep_research` | `{topic, competitor_urls?, format?}` | Three searches + up to 5 crawls, then a cited Markdown report from the model (raw evidence only if no model) | search, crawler, model | `documents` (playbook), deliverables |
| `ingest_product_surface` | `{url?, summary, title?}` | Indexes the company's own product facts into knowledge | crawler (optional) | `documents` (sop) + chunks |

### Signal tools (`lib/tools/intelligence-signals.ts`)

All seven are keyless by default, store a snapshot in `intel_snapshots` (kind + subject; inserted only when the content hash changes, except `content_gap`, which is saved every run), diff against the previous snapshot where that makes sense, and save a Markdown report to `documents` (department `marketing`). A failed document save is returned as `document_error` rather than failing the tool.

`monitor_competitors`, `track_competitor_pricing`, `detect_site_changes` and `monitor_news_and_mentions` return a top-level `changed` flag (true for a first baseline or when something differs from the last run). The bot hands off to SEO/Creative only when it is not `false` (`worthHandingOff` in `lib/agents/handoff.ts`).

| Tool | Params | Output | Snapshot kind / subject |
|---|---|---|---|
| `expand_keywords` | `{seed, max? (20-500, default 300)}` | Deduped keyword list, each with intent (question, comparison, commercial, informational, local) and sources; clusters by head term; intent counts; keywords new since the last run | `keywords` / seed |
| `track_competitor_pricing` | `{url or domain, name?, history?: true}` | Pricing page URL, plans `{name, price, currency, period, source}`, extraction method, diff vs last run (new/removed plans, price changes with %), optional Wayback history and changes between captures | `pricing` / domain (only when prices were found) |
| `detect_site_changes` | `{domain?}` or `{domains?: []}`; default all tracked competitors (max 10) | Per site: URL count, top sections, and since the last run new / removed / updated (lastmod) URLs grouped by first path segment. When a sitemap file fails or the URL cap is hit, removals are not reported, the previous URLs are carried into the new snapshot, and the failures are listed under Limitations | `sitemap` / domain |
| `content_gap_analysis` | `{our_domain, competitor_domains?, min_competitors? (default 2)}`; competitors default to tracked ones (max 8) | Topics (slug and sitemap-title words and two-word phrases) used by ≥ N competitor sitemaps and by none of our URLs, with competitor list, mention count and an example URL. Single words shorter than 4 letters, or only part of a listed two-word topic, are dropped. Partly read sitemaps are listed under Limitations | `content_gap` / our domain |
| `monitor_news_and_mentions` | `{query, days? (1-90, default 30)}` | Deduped articles, daily counts, spike days (z ≥ 2 vs trailing 7-day mean, std floor 1, at least 3 articles), GDELT daily volume and its spikes, top sources, articles new since the last run | `news` / query |
| `listen_community` | `{query, days? (1-365, default 30)}` | HN stories and comments (Reddit posts when configured), weekly volume, top 10 by engagement (points + comments), counts by platform, posts new since last run | `community` / query |
| `hiring_signals` | `{url or domain, name?}` or `{ats: greenhouse\|lever\|ashby, token}` | Boards found, open roles `{title, department, location, remote, posted_at, url}`, counts by department and location, remote count, keyword hits (ai, enterprise, sales, partnerships, product_engineering, marketing), roles opened/closed and new locations since last run | `hiring` / domain |

#### Data sources and how each tool uses them

- **expand_keywords**: autocomplete for the seed, 5 prefix modifiers (how, what, why, best, top), 6 suffix modifiers (vs, alternative, cost, price, for, near me) and seed + a..z (38 queries). Autocomplete comes from the local SearXNG `/autocompleter` (`SEARXNG_URL`, default `http://127.0.0.1:8888`; needs `search.autocomplete: "duckduckgo"` in `E:\ClaudeWork\projects\searxng-local\settings.yml`). If that is empty or down, it falls back to DuckDuckGo `https://duckduckgo.com/ac/?type=list`. It also adds SearXNG search `suggestions[]` and, when `SERPER_API_KEY` is set, Google People Also Ask and related searches via Serper. The tool makes at most 60 requests, about one per second per host. Intent rules: local > comparison > commercial > question > informational. **There are no search volumes.**
- **track_competitor_pricing**: finds the pricing page from a given pricing URL, homepage links whose text says pricing/plans or whose path has a `pricing`, `plans`, `prices` or `plans-and-pricing` segment (not `/pricing-intelligence`), then `/pricing` and `/plans`. robots.txt is respected. Extraction order: JSON-LD `Offer`/`AggregateOffer` (price, lowPrice, highPrice, priceCurrency), then microdata `itemprop=price`, then a text scan for currency symbol or ISO code + amount + optional `/mo`, `/year`, `per user`. The plan name is the nearest preceding h2/h3/h4, or the heading itself when it carries the price. Lines over 50 characters are treated as prose and skipped. Decimal formats are normalized (`1.299,00` → 1299). History uses the Wayback CDX API (newest 40 unique captures, up to 6 read, 5 s apart). The approach follows changedetection.io's price extractor (Apache-2.0); the code is a reimplementation.
- **detect_site_changes / content_gap_analysis**: sitemaps come from robots.txt `Sitemap:` lines, or else `/sitemap.xml`, `/sitemap_index.xml`, `/wp-sitemap.xml`, `/sitemap-index.xml` and `/sitemap.xml.gz`. Sitemap indexes are followed, and gzipped sitemaps are inflated (up to 100 MB each; larger ones are skipped and reported). Limits: 50,000 URLs and 25 files per site (20,000 URLs per site for gap analysis). Term counting follows advertools' word-frequency idea (absolute frequency of unigrams and bigrams) and skips stopwords and /tag, /author and /category URLs.
- **monitor_news_and_mentions**: Google News RSS `news.google.com/rss/search?q={q}+when:{days}d`, plus GDELT DOC 2.0 `mode=artlist` (100 records) and `mode=timelinevol`, with at least 5 s between GDELT calls. Articles are deduped by URL, then by title.
- **listen_community**: Hacker News Algolia `search_by_date`, stories and comments, up to 2 pages of 100. Multi-word queries are searched as an exact phrase. Reddit is used only when `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` are set: the tool gets an app-only OAuth token, then calls `oauth.reddit.com/search`. Reddit is never scraped anonymously. Comment HTML is stripped.
- **hiring_signals**: looks for Greenhouse (`boards.greenhouse.io`, `job-boards.greenhouse.io`, embed `?for=`), Lever (`jobs.lever.co`) and Ashby (`jobs.ashbyhq.com`) links on the homepage, then on careers/jobs links, `/careers` and `/jobs` (up to 4 pages). It then reads the public APIs: Greenhouse `boards-api.greenhouse.io/v1/boards/{t}/jobs?content=true`, Lever `api.lever.co/v0/postings/{c}?mode=json` and Ashby `api.ashbyhq.com/posting-api/job-board/{o}`. The tool does not guess board tokens. If the site links none, it says so, and the caller can pass `{ats, token}`.

#### Keys

| Key | Used by | Effect |
|---|---|---|
| none | all seven | everything works keyless |
| `SEARXNG_URL` | expand_keywords | local SearXNG autocomplete + suggestions (falls back to DuckDuckGo) |
| `SERPER_API_KEY` | expand_keywords (and web_search) | adds People Also Ask / related searches |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | listen_community | adds Reddit via the official API |

#### Storage

`supabase/migrations/20261214010000_intel_signals.sql` creates `intel_snapshots (id, business_id, kind, subject, data jsonb, content_hash, captured_at)` with an index on `(business_id, kind, subject, captured_at desc)`. Apply it by hand. Until it is applied, the signal tools fail with a message that names the migration.

## Chat mode research

Chat cannot run tools, but before the model answers an Intelligence Bot chat message the route runs a bounded research step (`lib/intelligence/chat-research.ts`, about 14 s budget):

- `web_search` for the question (skipped only for small talk). Results keep the engine's published date when it gives one and are flagged when they come from login-walled sites (X, LinkedIn, Instagram, Facebook, TikTok, Threads), whose snippets are cached copies.
- For questions about something current (`wantsRecency` in `lib/intelligence/research-text.ts`), Google News RSS for the last 7 days, newest first.
- Search, then read: the top 2 non-login-walled result pages are fetched with `fetchReadablePage` (robots.txt respected, `safeFetch`, challenge and "fake success" pages reported as not read) and cut to about 2,500 characters, keeping the head and tail.
- `[TODAY]` goes into the per-message context so recency is judged against the real date.

The chat prompt (`lib/agents/chat.ts`) tells the model to lead with the closest match, quote and cite it, say how sure it is, and rank sources: page read just now, then dated news, then dated snippets, then undated snippets. Canned "can't run tools from chat" replies are dropped from the history sent to the model.

`webSearch` caches successful results for 20 minutes per normalised query and shares in-flight identical searches. The design follows Hermes' web tools (search then extract, head and tail truncation, block-page detection, result cache).

## Limits, terms of use and honesty rules

- **Safety:** every fetch of an arbitrary site goes through `safeFetch`/`safeFetchBytes` (`lib/intelligence/url-safety.ts`). That means https only, public DNS only, and every redirect re-checked. Fixed public APIs (DuckDuckGo autocomplete, Google News, GDELT, HN Algolia, Reddit OAuth, ATS APIs, Wayback) use plain fetch with a timeout and the bot's User-Agent (`AiCEO-IntelligenceBot/1.1`, the crawler's `USER_AGENT`). The one exception is the keyless HTML search fallback in `web_search` (DuckDuckGo HTML, Mojeek, Brave), which sends a browser User-Agent; set `DISABLE_KEYLESS_SEARCH=1` to turn it off. The bot never works around blocks, CAPTCHAs or rate limits: a search engine that answers with a challenge or non-200 is put on a 15-minute cooldown, and a 429 or an unreachable API is reported under Limitations.
- **Politeness:** about 1 request per second per host, 5 s between GDELT calls and between Wayback snapshot reads, and the crawler and pricing reads obey robots.txt.
- **Terms of use:** DuckDuckGo autocomplete and Google News RSS are unofficial public endpoints: use them at low volume for research only. GDELT and HN Algolia are open APIs. Reddit requires its API terms and an app registration. ATS job-board APIs are public by design. Wayback content stays under its owners' copyright: quote prices, not pages.
- **Honest coverage:**
  - Prices rendered by JavaScript produce "no prices found in HTML".
  - A missing ATS board produces "no public job board found".
  - Keyword output has no volumes.
  - A content gap means no URL slug of ours uses the phrase. The topic may still be covered under another name.
  - The first run of every diffing tool only captures a baseline.

## Verifying

```
node lib/intelligence/signals.check.mjs     # parsers and scorers for the signal tools
node lib/intelligence/research.check.mjs    # crawler, robots, extraction, search parsers
node lib/intelligence/competitor.check.mjs  # competitor analysis scoring
node lib/intelligence/research-text.check.mjs  # chat research helpers (recency, truncation, block pages)
npx tsc --noEmit && npm run lint
```

## Running it by hand, and daily monitoring

- The Work tab on `/departments/marketing/agents/intel` runs any tool from a form, with the same policy, budget and reports as a planned task (see [`seo-bot.md`](seo-bot.md)). From a terminal: `node scripts/run-tool.mjs <tool> '<json>'`.
- When the company website is set, the daily monitoring run also calls the SEO bot's `monitor_seo_changes`.
- `detect_site_changes` stores whether a sitemap was read completely. After an incomplete read, only pages the site dates after that read count as new.
