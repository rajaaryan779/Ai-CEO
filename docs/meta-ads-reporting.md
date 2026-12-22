# Meta Ads report

The Meta Ads & Analytics Bot (`analytics`) compares the last 7 full days of Facebook and Instagram ad results with the 7 days before, explains what changed and suggests what to look at. It is read-only: it cannot create, pause or change ads, and it cannot spend money.

**Status:** built and tested with sample data. **The live connection has not been tested with a real Meta account yet.**

## Ask for a report

Open the bot, choose **Delegate**, and ask "How did our ads do this week?". Plain chat cannot run tools. Once a real account is connected, the CEO agent can also assign the report as a task.

The task shows a short summary. The full report is in the task result and in the bot's files.

## Try it with sample data

Add this to the server settings (`.env.local` on your own machine) and restart the app:

```
META_ADS_SAMPLE_DATA=1
```

Every sample report starts with "SAMPLE DATA: no Meta account connected". Sample results are not sent to the CEO agent, KPIs or other bots, and are not added to company knowledge. The labelled task and its activity entries are still saved in the database the app is connected to.

Without this setting and without an account, the task fails with "Meta Ads is not connected".

## Connect a real account

1. Create an app at [developers.facebook.com](https://developers.facebook.com) and add the Marketing API.
2. Create an access token with only the `ads_read` permission, for an ad account your company owns. A client's account needs Meta's app review first.
3. Copy the ad account number from Ads Manager.
4. Add both to the server settings and restart the app:

```
META_AD_ACCOUNT_ID=act_1234567890
META_ADS_ACCESS_TOKEN=...
```

5. Remove `META_ADS_SAMPLE_DATA`. A real account is always used first, and an error never falls back to sample data.
6. **Check it:** run a report and compare spend, link clicks and leads with Ads Manager for the same dates. Until they match, don't rely on the report.

**Do not put a real token in the Connections form yet.** The form saves it in `department_connections`, which has no row-level security. This bot does not read that form.

`META_GRAPH_API_VERSION` is optional and defaults to `v27.0`. Meta retires versions, so it needs raising from time to time.

## How to read it

| Term | Meaning |
|---|---|
| Not reported | Meta sent no value. It does not mean zero. |
| Small numbers | Fewer than 10 leads in one of the weeks. A few leads either way changes the percentage a lot. |
| Needs attention | All three: shown more than 2.5 times per person, link click rate down 25% or more, cost per 1,000 views up 30% or more |
| Too new to judge | Running for under 72 hours, or under 1,000 views this week |
| Not enough data to judge | Meta left out a value the check needs |

Paused ads are counted in the totals but not judged. Ads for returning visitors are normally shown more often, so a flagged ad of that kind may be fine.

## Messages

| Message | What to do |
|---|---|
| Meta Ads is not connected | Set both settings, or turn on sample data |
| Meta Ads is only half set up | Add the setting it names |
| Access token is expired or invalid | Create a new token |
| Does not have permission | Give the token `ads_read` and access to the ad account |
| Request limit was reached | Try later. Meta's basic access tier has low limits. |
| Did not accept the request | Check the account number, and that the token has access to that account |
| No longer supports this API version | Raise `META_GRAPH_API_VERSION` |
| Too many results | The account has more than 10,000 rows in one list. This version does not support that. |
| Explanation unavailable | The AI did not reply, or used a figure that is not in the results. The figures are still correct. |

## For developers

- `lib/meta-ads/metrics.ts`: calculations and verdicts. `client.ts`: the GET-only Meta client. `sample.ts`: sample data. `source.ts`: settings. `report.ts`: the report and the check on the model's text.
- `lib/tools/meta-ads.ts`: the tool. `lib/marketing/skills/analytics.md`: the bot's instructions.
- `reportOnly` in `lib/agents/registry.ts` and `lib/agents/after-run.ts`: what is skipped after the report runs.
- Checks: `node lib/meta-ads/metrics.check.mjs`, `client.check.mjs`, `report.check.mjs`, and `node lib/agents/after-run.check.mjs`.

**To confirm with a live account:** that Meta's `lead` result matches the "Leads" column in Ads Manager, how Meta reports a week with no leads, and the exact error codes for rate limits. These come from documentation and general knowledge of the API, not from a real reply.
