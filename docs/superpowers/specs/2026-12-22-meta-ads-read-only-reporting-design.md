# Meta Ads bot, version 1: read-only reporting

**Status:** Approved by the founder on 2026-12-22 and built. Tested with sample data only, not with a live account.
**Date:** 2026-12-22
**Bot:** Meta Ads & Analytics Bot (`analytics` in `lib/marketing/bots.ts`)
**Related:** `docs/marketing-growth/05-paid-acquisition-meta-ads.md`, `docs/superpowers/plans/phase-5-meta-ads-and-capi.md`

Items marked **(proposal)** were the writer's choices, approved with the document.

## 1. What it is for

You ask how the ads are doing. The bot reads the results, works out what changed, explains it in plain words and suggests what to look at. It cannot change an ad or spend money.

There is no Meta account yet, so version 1 is built and tested on sample data. The live connection is built too, but it stays "not yet tested live" until a real account exists.

**It works when**

- Asking for a report returns correct numbers, a short explanation and suggestions.
- Every sample report is clearly labelled and never reaches the real company results.
- Connecting a real account later needs settings only, no new code.

**It has failed if**

- It shows a number that code did not calculate.
- It shows missing data as zero.
- Sample figures reach the CEO agent, the KPIs or other bots as if they were real.
- It can change anything in a Meta account.

## 2. Scope

| In version 1 | Not in version 1 |
|---|---|
| Report on the last 7 full days against the 7 days before | Other date ranges |
| Account, campaign and ad results | Creating, pausing or editing ads and budgets |
| Tired-ad ("fatigue") warnings | Sending conversions to Meta (CAPI) |
| Sample data and a live connection | Google Analytics, scheduled reports, charts |
| One ad account that the company owns | Client accounts or several accounts |

## 3. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Meta's reporting API, called by one tool of ours** | We write a small client. One tool can fetch, calculate and explain. Only this bot gets it. | **Chosen** |
| **B. Meta's official ads MCP server** | Less code to connect, but its tools can also create ads, every Marketing bot would get them, and a bot makes one tool call per task, so it would fetch data without analysing it. | Later, if the bot starts managing campaigns |
| **C. Copy code from an open-source Meta server** | The project named in the Phase 5 plan (`oliverames/meta-mcp-server`) is now archived, and it covers far more than one read-only report needs. | Not for this version |

## 4. What you see

You send "How did our ads do this week?" to the bot in **Delegate** mode. The CEO agent can also assign it, but only once a real account is connected. (Changed after review: without one, every such task would fail.) Plain chat cannot run tools; that is how every bot works today.

```
SAMPLE DATA: no Meta account connected

Meta Ads, last 7 days compared with the 7 days before (USD)

              This week   Last week   Change
Spend         420.00      400.00      +5%
Link clicks   310         392         -21%
Leads         14          18          -22%
Cost per lead 30.00       22.22       +35%

Campaigns: one row each, highest spend first
Needs attention: "Demo offer": shown too often, clicks falling, cost rising
Too new to judge: "New video": running for less than 72 hours

What this suggests
- Refresh the creative for "Demo offer".
```

In the saved file these figures appear as a list, because the app's file export does not draw tables.

The full report is saved as a downloadable file, the same way the Intelligence Bot saves its files. The task shows a short summary.

## 5. Rules

**Numbers**

1. Code calculates every figure. The model receives finished figures and writes only the explanation and suggestions.
2. Code checks the model's text. If it contains a figure that is not in the calculated results, that text is dropped, and the report says the explanation was unavailable. The same happens if the model fails. The tables are always shown.
3. Missing data appears as "not reported", never as zero. A change or ratio that needs a missing or zero value is also "not reported".
4. Reach and frequency come from Meta for the whole period. Adding daily reach counts the same people twice.
5. Leads use one Meta result type, `lead`. Adding the overlapping lead types counts the same lead twice. **(proposal)**
6. Results based on fewer than 10 leads in either week are marked "small numbers". **(proposal)**
7. Dates use the ad account's own time zone, and today is left out because it is incomplete. The report notes that recent leads can still arrive late.
8. Money uses the ad account's own currency, never an assumed dollar.

**Judging ads**

1. No verdict on an ad that is under 72 hours old or has under 1,000 impressions in the current week. It is listed as "too new to judge".
2. An active ad is "tired" only when all three are true against the week before: frequency above 2.5, link click rate down 25% or more, and cost per 1,000 views up 30% or more. The limits come from section 3.4 of the team's research document. That document compares against a peak and a baseline over 14 days; comparing two 7-day periods is a simplification. **(proposal)**
3. The 2.5 limit is for new audiences. Meta's report does not say which ads target returning visitors, where 7.0 applies, so the report says a flagged retargeting ad may be fine.
4. If any of the three values is missing, there is no verdict.

**Read-only**

1. The Meta client has one function, and it can only send GET requests to a fixed list of reporting addresses. It has no way to create, edit or delete.
2. The token should have only Meta's `ads_read` permission. The setup guide says so.
3. Suggestions are text. Nothing acts on them.

## 6. Data source: sample, live or not connected

| Server settings | What happens |
|---|---|
| Account ID and token both set | Live data |
| Only one of them set | The task fails and names the missing setting |
| Neither set, sample data turned on | Sample report with the label |
| Neither set, sample data off (default) | The task fails with "Meta Ads is not connected" |

- Settings: `META_AD_ACCOUNT_ID`, `META_ADS_ACCESS_TOKEN`, `META_ADS_SAMPLE_DATA=1`, `META_GRAPH_API_VERSION`.
- A live error never falls back to sample data.
- Sample data is off by default, so teammates' copies of the app do not produce sample reports. **(proposal)**
- The API version defaults to `v27.0`, which the team's research lists as the latest. Confirm this against Meta's documentation when the account is connected.

### Where the Meta token is kept

The token goes in the **server settings**, as LinkedIn and WordPress do now, and **not in the Connections form**. The form saves its values in `department_connections`, which has no row-level security, unlike the protected tables used for agent keys and sign-in tokens. Do not enter a real Meta token there until that is fixed. The fix changes the shared database, affects every connector and needs the team's agreement, so it is separate work.

## 7. Keeping sample data out of real results

After a task finishes, the app does three things that would cause trouble here:

| Today | For this bot |
|---|---|
| If the CEO agent predicted an effect, the app writes a **simulated KPI value** | Skipped for sample and live reports. Reading a report does not change a KPI. |
| The summary goes to the CEO agent and is used in its next plan | Skipped for sample reports. Live reports are sent as normal. |
| The result is handed to the next bot | Skipped for sample reports. Live reports are handed on as normal. |

Two findings from planning: the same three steps also run after a person approves a held task, so the skips apply there too. The CFO agent counts any result field named `amount_usd` as a discount, so the report never uses that name.

The sample report still appears on its own task and in the activity log, which are in the shared database. The label is in the summary text itself, so it shows wherever the summary does. Sample reports are not added to company knowledge.

## 8. How it fits the code

| Part | Change |
|---|---|
| `lib/meta-ads/` (new) | Separate files for the Meta client, sample data, calculations and report text. The calculations use no network or database, so they can be tested alone. |
| `lib/tools/meta-ads.ts` (new) | One tool, `report_meta_ads`, with no parameters. Not public: it publishes nothing. |
| `lib/agents/registry.ts` | Register the tool with a new `reportOnly` mark, used to skip the simulated KPI |
| `lib/marketing/bots.ts` | Give the tool to `analytics`, and correct its description, which now says it "manages" ads. The CEO agent is offered this bot only when a real account is connected. |
| `lib/agents/department.ts` | The skips in section 7. This is shared code, so the change stays small and other bots keep their behaviour. |
| `lib/marketing/skills/analytics.md` (new) | The bot's instructions |
| `docs/` | A short setup guide, and an updated status in the two related documents |

No database change is needed.

**Meta requests:** account name, currency and time zone; then results for the account, campaigns and ads for each of the two weeks; then each ad's status and creation time. The client follows every page of results. If a request fails or a page is missing, the whole report fails rather than showing partial totals. **(proposal)**

**Errors:** an expired token, a missing permission and a rate limit each get their own plain message. The token never appears in errors, logs or reports, and it is sent in a request header, not in the address.

**Untrusted text:** campaign and ad names are data. They are shortened, escaped in the report, and marked as data in the model's prompt.

**Reuse:** the comparison rules (missing stays missing, equal periods, small-number caution) are adapted from [langchain-ai/paid-media-agent](https://github.com/langchain-ai/paid-media-agent), Apache-2.0, credited in the skill file and the calculation code. That project is in Python, so the TypeScript is written fresh.

## 9. How it is tested

Without a Meta account:

- Calculations: normal week, missing values, zero values, no ads, small numbers, currency without decimals.
- Judgement: each tired-ad limit just above and just below, a new ad, a paused ad.
- Client: made-up Meta replies for several pages, an expired token and a rate limit. A test confirms that only GET is possible.
- Model text: an invented figure is rejected.
- Isolation: a sample report writes no KPI, no CEO report and no handoff. A test for another bot confirms its behaviour is unchanged.
- `npm run lint`, `npm run build` and the existing checks. Lint already has 6 errors in files outside this work, so the test is that no new ones appear.

Tests do not write to the shared database.

**When a real account exists:** compare one report with Ads Manager for the same dates. Only then is the bot called "tested live".

## 10. Risks and open items

| Item | Effect | Who |
|---|---|---|
| Phase 5 covers the same area | Possible duplicate work. Check whether anyone has started it. | Founder with Shreeram |
| Live connection is untested | Meta's real replies may differ from its documentation | Tested when the account exists |
| Account owner not decided | A client's account needs Meta's app review, which this version does not cover | Founder |
| Basic access has low request limits | Frequent reports may be refused for a while | Accepted for version 1 |
| Connections form storage | Keys saved there are not protected enough | Team decision, separate work |

## 11. Left to the builder

File names inside `lib/meta-ads/`, the exact sample figures, the wording of messages, and the layout of the report file.
