# Publisher bot, version 1: WordPress

**Status:** Approved by the founder on 2026-12-25 and built. Custom websites were added in [step 2](2026-12-25-custom-website-publishing-design.md), which also renamed `check_wordpress_posts` to `check_sent_articles`.
**Date:** 2026-12-25
**Bot:** Social & CMS Publisher (`publisher` in `lib/marketing/bots.ts`)

WordPress first was the founder's choice. Items marked **(proposal)** are the writer's choices, to approve or change.

## 1. What it is for

An article is written, you approve it, and the bot puts it on the WordPress site. It then tells you truthfully what happened: practice run, draft on the site, or live.

**It works when**

- One approval creates one post on the site, even if the step is run again.
- The app says "published" only when the article is live.
- A practice run leaves the article ready to send for real later.
- Connecting a real site needs settings only, no new code.

**It has failed if**

- Anything reaches the site without your approval.
- The same article appears twice.
- It changes or deletes a post it did not create.
- A password shows up in a message, log, event or the repository.

## 2. Scope

| In version 1 | Not in version 1 |
|---|---|
| Send an approved article to one WordPress site | LinkedIn and other social channels |
| Send again to update the same post | Deleting posts, or editing posts made by people |
| Check whether a sent draft is live yet | Automatic publishing by the clock |
| Practice run when no site is connected | Images, categories, tags and authors |
| Clear, plain error messages | Several sites, or client sites |

## 3. What exists today

- The bot can already create a WordPress post, and the home page already shows the full article for approval.
- A practice run marks the article "published", so it cannot be sent for real later.
- A post sent as a WordPress draft is also marked "published", although readers cannot see it.
- Nothing remembers which WordPress post belongs to which article, so a repeat could create a second copy.
- The bot reads the site login from server settings. It ignores a login saved on the Connections screen.
- That screen saves passwords in a table (`department_connections`) without row-level protection. Anyone holding the app's public browser key could read them.

## 4. Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Finish the existing WordPress tool** (chosen) | Small and has no new service. Other channels come later, one at a time |
| B. Connect Postiz | Covers many social channels, but adds a service to run or pay for. Its licence (AGPL) makes copying its code risky |

**Where the site login lives (proposal):** in server settings, the same choice as Meta Ads. Using the Connections screen needs that table locked first. That is a change to the shared database and to code other people use, so the team should agree to it as a separate job. Until then the bot tells you which settings are missing.

## 5. How it works

1. An article draft is saved by the SEO bot.
2. You ask for it to be published, or the scheduler queues it when its time comes.
3. The existing checks run, then it waits on the home page for your approval. The approval card gains one line **(proposal)**: "Goes to: example.com, as a draft", or "Practice run: no site connected".
4. After you approve, the bot sends it and reports the result.

| Result | Article status in the app | What you are told |
|---|---|---|
| Practice run | Approved | "Practice run: nothing was sent. Connect a site to publish it." |
| Sent as a WordPress draft | Approved, with the WordPress post remembered | "Saved as a draft in WordPress. Open it there to publish." |
| Live | Published, with its link | "Live at (link)" |
| Failed | Approved | What went wrong and what to do |

**WordPress draft first (proposal):** posts arrive as WordPress drafts, as today. A person presses Publish there. Setting `WORDPRESS_POST_STATUS=publish` makes your approval in the app publish directly.

**New tool, `check_wordpress_posts` (proposal):** looks at drafts the bot sent earlier. Any that are now live are marked published with their real link and date. It only reads from WordPress, and runs when asked.

## 6. Rules

- **No duplicates:** the bot remembers the WordPress post number. Sending again updates that post.
- **Two clicks, one post:** only the first answer to an approval counts, and an article can only be sent by one task at a time.
- **Lost replies:** if WordPress does not answer, the bot looks for its own post before sending again. If it cannot be sure, it stops and asks you to check the site.
- **Never touches other posts:** if another post already uses the same web address name, it stops and tells you.
- **Edits made in WordPress are kept (added after approval, to confirm):** if someone changed the title or text there, sending again stops and says so.
- **Live posts stay live:** updating a live post never turns it back into a draft.
- **Deleted posts:** if someone deleted the post in WordPress, the bot says so and does not recreate it silently.
- **Daily limit:** still 2 articles a day. It counts articles really sent. Practice runs and updates do not count.
- **Address:** only a public `https` site, and redirects to another site are refused, so the login cannot leak.
- **Errors:** wrong login, missing permission, site blocked and timeout each get a plain message with no password in it.

## 7. Working with the team's branches

- **Scheduler (`rivah-netlify`):** reused, not rebuilt. It queues any approved article whose time has passed, so a real send clears the planned time to stop it being queued again. A practice run keeps the time.
- **SEO bot (`feature`):** adds FAQ code to the article inside the same publishing function. This must be kept.
- **Order:** start code after the team agrees how `feature`, `rivah-netlify` and the Meta Ads pull request are merged. The Publisher then gets its own pull request.

## 8. Testing

- Automatic checks for every row in section 5 and every rule in section 6, against a fake WordPress server.
- A full run in the browser on a private copy of the app, never the shared database.
- A real throwaway WordPress on a private machine, if it can be installed. If not, the pull request says so.
- All existing checks, lint and build, before the pull request is opened.
- Until a real site is connected, it is described as "not tested on a live site".

## 9. Needed later, not now

A WordPress site address, a user with the Editor role and an application password, entered in server settings by the person who runs the app. Never in chat or the repository.

## 10. Left to the builder

- Where the WordPress post number is stored. An existing field is preferred, so no database change is needed.
- Exact wording of messages, and how the bot recognises its own post after a lost reply.
