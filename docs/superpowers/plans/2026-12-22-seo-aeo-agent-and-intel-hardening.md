# Working brief: production-ready Intelligence and SEO / GEO / AEO agents

Date: 2026-12-22. Scope: Marketing department, bots `intel` and `seo`.

## What the audit found

| # | Finding | Effect |
|---|---|---|
| 1 | `claude -p` login is expired; only `intel` has its own API key | CEO planning and every other bot fail on every task. The SEO bot has never finished one |
| 2 | The company profile is empty (no `website`) | Both SEO tools refuse to run |
| 3 | The SEO bot has two tools (`draft_seo_article`, `plan_seo_refresh`), both writers | It cannot audit, research, measure or monitor anything |
| 4 | SEO tools call the local CLI directly and log cost without a `bot_id` | The bot's own model/key is ignored and its budget is not charged |
| 5 | No skill file for `seo` (`intel` has one) | It picks tools with no procedure or quality rules |
| 6 | No way to run one tool from the UI | Every run needs a model just to pick the tool |
| 7 | Agent page opens on settings; results only show as raw JSON events | The founder cannot see what the agent produced |

## The prompt

> Make the Intelligence and SEO agents ready for daily use on a real website.
>
> 1. **Prove, don't assume.** Run every Intelligence tool against live sources. Record pass/fail, fix the cause of each failure, and keep a repeatable script.
> 2. **Give the SEO agent a full loop**: measure -> research -> plan -> write -> check -> monitor.
> 3. **Numbers come from code.** Models only write prose. A tool that measures must work with no model and no paid key.
> 4. **Be honest about limits.** Say what was not checked and why. Never present a metasearch position as a Google rank, or a keyword as having a volume.
> 5. **Nothing is published** without draft -> gate -> founder approval.
> 6. **No new migrations** where an existing table fits (`intel_snapshots`, `content_items.seo`).
> 7. **UI**: open on work, not settings. Run any tool with a form, read the result as a report.
> 8. **Verify** with unit checks, live runs, and the app in the browser.

## SEO toolset

| Stage | Tool | Needs a model | Optional key |
|---|---|---|---|
| Measure | `audit_technical_seo` | no | - |
| Measure | `check_page_speed` | no | `GOOGLE_API_KEY` |
| Measure | `score_ai_readiness` (GEO + AEO score of a page or draft) | no | - |
| Measure | `search_console_report` | no | Google service account |
| Research | `map_keywords` (SERP-overlap clusters, mapped to our pages) | no | - |
| Research | `check_rankings` | no | `SERPER_API_KEY` for Google positions |
| Research | `probe_ai_citations` | uses an AI search engine | Claude login or `PERPLEXITY_API_KEY` |
| Plan | `create_content_brief` | no | - |
| Plan | `suggest_internal_links` | no | - |
| Plan | `plan_seo_refresh` | yes | - |
| Write | `draft_seo_article` | yes | - |
| Write | `generate_schema` | no | - |
| Write | `generate_llms_txt` | no | - |
| Monitor | `monitor_seo_changes` | no | - |

## Done means

- Each Intelligence tool has a live result on record.
- Each SEO tool has pure logic covered by a `*.check.mjs`, and a live run or a stated reason it could not be run.
- Lint, types, checks and production build pass.
- Docs updated (`docs/seo-bot.md`, `AGENTS.md`).
