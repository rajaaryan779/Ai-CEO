# Department Spec: Sales (v0.1)

**Status:** Spec; phase 1 built (see "What is built today" below). **Owner (human):** Customer Lead (Team page; supervises `sales`) **Last updated:** 11 Dec 2026
**One-line purpose:** Take a qualified lead to a closed deal: respond fast, run 1:1 outreach inside strict email rules, move deals on evidence, and hand people the calls, demos and signatures.

---

## What is built today (11 Dec 2026)

The sections below are the spec. This is what the code does now; anything not listed here is still planned.

- **Agent.** One registry entry, `REGISTRY.sales` (`lib/agents/registry.ts`), with five tools: `score_lead`, `add_contact`, `update_deal_stage` (real, on the pipeline tables) and `draft_outreach`, `offer_discount` (still mocks that only return a summary). No Sales tool is `public`, and no tool sends email. The CEO plans Sales tasks; `runDeptTask` (`lib/agents/department.ts`) runs them through the policy check like any department. Every finished or failed Sales task is reported to the CEO (`department_report_to_ceo`), which reviews the goal once all its tasks have ended.
- **Rules in code (`lib/sales/`).** `score.ts`: fit + intent score 0-100 with reasons (product type vs OyeLabs ready-made solutions, budget vs the $950 entry price, decision role, intent `discovery_call` / `quote_request` / `demo_view`, launch within 90 days) and the consent rule (`consentRefusal`). The rule is a constant, not yet read from the playbook. `stages.ts`: the seven stages, evidence needed per stage, one stage forward at a time, closed lost from any open stage with a lost reason, only a person can record Discovery, Closed won needs order/payment evidence (keyword check), closed deals never move. `pipeline.ts`: the shared writes (`addContact`, `moveDeal`, `findContact`). Tested by `lib/sales/stages.check.mjs`.
- **Tables** (`supabase/migrations/20261124160000_sales_pipeline.sql`): `contacts`, `deals`, `deal_stage_changes`, with database checks on consent basis, stages and lost reasons.
- **Pipeline page.** `/pipeline` (nav "Pipeline"): board of open stages, won/lost list, add-contact form (opens a deal in Qualified) and move-deal form. Routes: `POST /api/sales/contacts` and `POST /api/sales/deals/[id]` (person moves are recorded as `by_agent = 'human'`).
- **Agent page.** `/agents/sales` has the shared chat panel (**Chat** cannot run tools; **Delegate Task** creates a prioritized Sales task), per-agent model/API key, its own knowledge base (agent scope) and Documents & Media. Sales retrieval reads the company database, the `sales` department scope and its agent scope ([`docs/knowledge-rag.md`](../knowledge-rag.md)); there is no Sales department database tab yet, and the `knowledge_scope` switch applies only to Marketing.
- **Not built:** email guard, templates, `email_sends`, sending, booking links, `hand_to_human`, proposals, discount ladder, lead/email webhooks, Sales weekly review (`reports.agent` does not allow `sales`), CRM sync. The seeded rule "no outbound email to more than 20 people per day" (scope `tool:email`) still matches no tool.

---

## 1. Purpose and definition of success

Sales owns the pipeline **from qualified lead to closed deal** for the sales-assisted part of the business (e.g. larger teams, "talk to sales" requests). Pure self-serve signups stay with Growth and Product. Sales is the **only** department that sends 1:1 email to prospects.

**North-star outcome:** **new revenue closed-won per month from sales-assisted deals** (new MRR, or contract value for non-subscription businesses), with win rate as the quality check.

**"No result" threshold (triggers a pitch, §7):**
- No closed-won deal for 2 months while at least 10 qualified leads were accepted, or
- Pipeline value under 3× the monthly revenue target (coverage, judgement) for 2 weeks in a row, or
- Sending auto-paused twice in 30 days.

## 2. Benchmark: how strong companies run this

| Company/practice | What they do (with source) | What we adopt |
|---|---|---|
| Pipeline design (Close) | 5-7 stages for B2B; each stage has an observable exit criterion ("decision-maker confirmed budget of $X", not "seems excited"); timing is a filter, not a stage; a required lost reason. [Close] | Six stages with exit criteria checked in code; lost reason required; no time-based stages. |
| Lead response speed (HBR study) | The authors found most companies do not respond to online leads nearly fast enough. [HBR/BYU] | Speed-to-lead is an input metric with an SLA; inbound leads jump the queue. |
| Gmail sender rules | All senders: SPF or DKIM, TLS, spam rate under 0.3% (aim under 0.1%). Bulk: DMARC, one-click unsubscribe, honour within 48 hours. [Gmail 81126, 14229414] | We meet the bulk rules even at low volume; pause before thresholds are near. |
| CAN-SPAM (FTC) | Applies to B2B too: honest headers and subject, a postal address, a clear opt-out honoured within 10 business days, penalties per email. [FTC CAN-SPAM] | Footer with postal address and opt-out on every email; opt-outs honoured instantly in code. |
| Advertising claims (FTC) | Proof before claims; endorsements must reflect typical results. [FTC ads] | Sales emails use only claims from the messaging house claims library. |

## 3. Roles: agents and humans

| Role | Agent or human | Owns | Owner metric (outcome) | Must never do |
|---|---|---|---|---|
| Sales lead | `sales` agent (strong model) | Lead acceptance, sequences, pipeline review, weekly review, pitches | New revenue closed-won | Change caps, templates or prices without approval |
| Qualifier | Sub-role (code + model) | Fit score from the ICP rule; accept/reject with reason | Accepted-lead-to-meeting rate | Accept a lead without a consent basis |
| Outreach (SDR) | Sub-role | Personalises approved templates; follow-ups; reply sorting | Positive reply rate | Send outside templates, caps, hours; email opted-out or bounced people |
| Deal desk | Sub-role | Proposals, discounts within the ladder | Win rate; average discount | Offer above the discount limit; quote custom prices |
| Account executive | **Human** | Calls, demos, negotiation | Win rate | - |
| Signer | **Human** (founder) | Contracts, final price | - | - |

Researching contacts from public sources is allowed only with a recorded source URL; no bought lists. Records of every touch live in Supabase (§11).

**Build order:** pipeline tables and stage rules, then reply handling and human handoff, then real email sending with guardrails, then booking links, then discounts and proposals, then CRM sync.

## 4. Strategy layer (what is decided before execution)

Kept in a `playbook` document ("Sales playbook") plus profile fields, approved by the founder:

1. **Motion:** `sales_motion` = `self_serve`, `sales_assisted` or `hybrid`, and the line between them (e.g. teams of 50+ seats).
2. **Qualification rule:** from the messaging house ICP: fit (size, role, industry) and intent (demo request, pricing-page form, team trial). Encoded as a small JSON rule in the playbook so code can score it.
3. **Stages and exit criteria** (default):

| Stage | Exit criterion (buyer action, observable) |
|---|---|
| Qualified | Meets fit rule and has a consent basis; Sales accepted it |
| Contacted | First 1:1 email sent or call logged |
| Conversation | Buyer replied positively or booked a meeting |
| Discovery held | Need, decision-maker and timing recorded by a human after the call |
| Proposal | Buyer agreed to review a proposal with a price |
| Closed won / lost | Won: signed order or paid subscription id. Lost: reason (price, timing, competitor, no decision, no fit) |

4. **Templates and sequences:** founder-approved email templates with marked personalisation fields; sequences of at most 1 first email + 3 follow-ups, spaced at least 3 business days apart.
5. **Discount ladder:** maximum percent by plan and term (e.g. the demo business: up to 10% for annual, 20% for 20+ seats, never on monthly).

## 5. Operating loop and cadence

```
Lead arrives (Growth handoff / inbound form / webhook)
  -> qualify in code -> accept or reject (reason back to Growth)
  -> sequence: personalised template -> email guard (code) -> send
  -> reply webhook -> sort reply -> positive/unclear: stop sequence + human task (call/demo)
                                 -> unsubscribe/complaint: suppress now
  -> human logs discovery -> proposal (discount within ladder) -> close (evidence) -> handoff to Support/Finance
  -> weekly review; lost reasons to Marketing; pitch if off track
```

| Cadence | What happens |
|---|---|
| Continuous | Reply and bounce/complaint webhooks processed; suppression and auto-pause in code |
| Daily | Send window per recipient time zone; follow-ups due; human tasks overdue; sender health check |
| Weekly | Pipeline review: stale deals (no stage change in 14 days) get a next step or are closed lost; Sales weekly review report |
| Monthly | Win/loss analysis; objections and lost reasons to Marketing; template performance |
| Quarterly | Qualification rule and discount ladder review with the founder |

The CEO plans Sales tasks from goals and campaigns as today; follow-ups and SLAs run as durable workflows (`sleep` until the next send window or deadline), not as CEO tasks.

## 6. Tools

| Tool | What it does | Params | Today | Real integration target | Public? | Default rule |
|---|---|---|---|---|---|---|
| `score_lead` | Scores fit + intent in code (`lib/sales/score.ts`) and saves `contacts.fit_score` with the reasons | `{contact, product_type?, budget_usd?, launch_within_days?, intent?}` | built (rule is a constant, not yet read from the playbook; no model reasoning) | Code over `contacts` | No | allow |
| `draft_outreach` | Fills an approved template for one contact and step | `{lead_name, channel}` → `{contact_id, template_id, step}` | mock (returns a summary, saves nothing) | Model + `content_items` (kind `email`) | No (draft) | allow |
| `offer_discount` | Proposes a discount on a deal | `{lead_name, amount_usd}` → `{deal_id, percent, term, amount_usd}` | mock (returns a summary, saves nothing; not marked public in the registry) | `deals` table; percent checked against the ladder | Yes (goes to buyer) | allow within `max_discount_pct`; above → needs approval |
| `add_contact` | Adds a contact with consent basis and source | `{email, name, company?, role?, consent_basis, source_url?}` | built (`addContact`; denied in code without a valid consent basis) | Supabase `contacts` | No | allow; denied without consent basis (code) |
| `send_outreach_email` | Sends a drafted 1:1 email after the email guard | `{content_id}` | missing | Gmail API `users.messages.send` from a human's Workspace mailbox, or Microsoft Graph `sendMail` (`lib/connectors/mailbox.ts`) | **Yes** | allow only for founder-approved templates within caps; otherwise needs approval |
| `update_deal_stage` | Moves a deal with evidence (`deal_id` may be the deal id or the buyer's email/company) | `{deal_id, stage, evidence, lost_reason?}` | built (`moveDeal` + `checkMove`) | `deals` (later HubSpot/Pipedrive deals API sync) | No | allow; code checks exit criterion |
| `share_booking_link` | Puts a real-availability link in a reply | `{contact_id}` | missing | Cal.com API or Google Calendar `freeBusy` | Yes (via the send path) | allow |
| `hand_to_human` | Creates a human task (call, demo, contract) with a deadline | `{deal_id, action, due_hours}` | missing | Existing human tasks (`agent = 'human'`) + `notify` | No | allow |
| `draft_proposal` | Proposal from pricing document and deal notes | `{deal_id}` | missing | Model + `content_items` | No (draft) | allow; sending it goes through approval |

`send_outreach_email` is to be the only email-sending tool for prospects in the whole registry (today there is none).

## 7. Hard limits and governance (enforced in code)

**Email guard** (planned, `lib/email/guard.ts`; not built), run inside `send_outreach_email` before the provider call. Any failed check denies the send and logs an `events` row (`email_guard`).

| Check | Rule |
|---|---|
| Consent basis | `contacts.consent_basis` in (`opted_in`, `inbound`, `customer`, `published_work_email` with `source_url`). Never bought or scraped personal lists. |
| Suppression | Address not in `email_suppressions` (shared with Marketing). Unsubscribe link, "stop" replies, complaints and hard bounces add rows **immediately**. |
| Template | Template status `approved` by the founder; only marked fields changed; claims from the claims library; banned phrases (publish gate) pass. |
| Footer | Sender's real name and company, postal address, visible unsubscribe link; `List-Unsubscribe` and `List-Unsubscribe-Post` headers. |
| Daily cap | New contacts per day per mailbox: start at 20 (matches the seeded rule's intent), +10 per clean week, max set by founder. Counted from `email_sends`, not per call. |
| Follow-ups | Max 3 per contact per sequence; at least 3 business days apart; stop on any reply. |
| Sending hours | 09:00-17:00 Mon-Fri in the recipient's time zone (`contacts.timezone`; company time zone if unknown). |
| Auto-pause | Pause all sends for the business if: any spam complaint while weekly volume is under 1,000 (rate is meaningless at low volume); complaint rate ≥ 0.1% over 7 days; hard bounces ≥ 3% of the last 100 sends or ≥ 5 in a day. Resume needs founder approval. |
| Domain | Sends only from the business domain with SPF, DKIM and DMARC verified (checked on connect and weekly). |

**Other limits:**
- Discounts: rule limit `max_discount_pct` (new limit type beside `max_amount_usd`); amount computed from the pricing document. Custom prices are always a human task.
- Closed won needs evidence (signed order or payment/subscription id from Finance's connector). Closed lost needs a reason. **Built:** `checkMove` in `lib/sales/stages.ts` enforces both (closed won by a keyword check until a Finance connector exists), and the `deals` table refuses closed lost without `lost_reason`.
- Agents never call, never message on WhatsApp or LinkedIn DMs, never sign, never take payment.
- Every positive or unclear reply stops the sequence and creates a human task with a deadline (default 4 business hours).

**Escalation pitch** (a `reports` row with `agent = 'sales'`, plus `notify`): situation; data with sources and dates; diagnosis; at least two options with expected impact, cost and risk; recommendation; decision needed by when.

## 8. Metrics

```
Output: new revenue closed-won / month; win rate
 ├─ Pipeline: qualified leads accepted -> conversations -> discovery -> proposals   <- inputs: speed-to-lead; sends per day; follow-ups done
 ├─ Conversion: stage-to-stage rates; sales cycle days                              <- inputs: template quality; human SLA met
 ├─ Deal quality: average discount; lost reasons mix                                <- inputs: ladder use; enablement assets used
 └─ Sender health: complaint, bounce, unsubscribe rates                             <- inputs: list quality (consent basis mix); caps
```

| Metric (KPI name) | Definition | Source |
|---|---|---|
| `new_mrr_closed_usd` | Sum of new MRR on deals closed won in the month | Computed from `deals` |
| `win_rate` | Won ÷ (won + lost), deals closed in 90 days | Computed from `deals` |
| `pipeline_value_usd` | Open deal value weighted by stage | Computed from `deals` |
| `speed_to_lead_minutes` | Median minutes from lead accepted to first touch (business hours) | Computed from `events` |
| `positive_reply_rate` | Positive replies ÷ first emails, per template and segment | Computed from `email_sends` |
| `human_sla_met` | Human tasks from replies done before deadline ÷ all | Computed from `tasks` |
| `spam_complaint_rate`, `bounce_rate` | Per 7 days | Email provider webhooks |
| `sales_cycle_days` | Median days qualified → closed won | Computed from `deal_stage_changes` |

## 9. Visibility: what the founder sees

| When | What | Where |
|---|---|---|
| Daily | Warm replies waiting for a human (and how long); sends today vs cap; sender health; any auto-pause | Overview; Chief of Staff daily brief gets these facts |
| Weekly | Sales weekly review: pipeline by stage, movements, stale deals, metric tree, recommendations | `reports` (`agent = 'sales'`) |
| Always | Pipeline board and each deal's history (stage changes with evidence, emails, tasks) | **Pipeline** page (`/pipeline`, built: board, won/lost, add contact, move deal; emails and tasks per deal not yet) |
| On approval | Template drafts, over-limit discounts, resume after auto-pause | Overview approvals |
| Monthly | Win/loss and lost reasons | Weekly review (month-end section) |

## 10. Handoffs with other departments

| From → To | What | Trigger |
|---|---|---|
| Growth → Sales | Qualified lead with source, fit score, consent basis | Lead meets fit rule or requests a demo |
| Sales → Growth | Accepted/rejected with reason | Within 1 business day of handoff |
| Marketing → Sales | Templates' message blocks, battlecards, one-pagers | Launch or messaging update |
| Sales → Marketing | Objections and lost reasons | Monthly; 3+ same reason |
| Sales → human (AE) | Call/demo task with context | Positive or unclear reply |
| Sales → Legal | Non-standard contract terms | Buyer asks for changes |
| Sales → Finance | Closed-won deal for invoicing | Stage = closed won |
| Sales → Support | New customer onboarding notes | Stage = closed won |

## 11. Inputs and data model

**Reads:** profile `product`, `customers`, `pricing`, `value_proposition`, `competitors`, `red_lines`; documents `messaging` (ICP, claims), `playbook` (sales playbook, rule JSON), `pricing`, `brand`; lessons.

**Built (Supabase, `20261124160000_sales_pipeline.sql`):**
- `contacts`: `id, business_id, email, name, company, role, timezone, consent_basis (opted_in|inbound|customer|published_work_email), source_url, fit_score, status (new|accepted|rejected), reject_reason, created_at`; unique (business_id, lower(email)).
- `deals`: `id, business_id, contact_id, campaign_id, stage, value_usd, mrr_usd, discount_pct, lost_reason, evidence jsonb, owner_member_id, created_at, updated_at`.
- `deal_stage_changes`: `deal_id, from_stage, to_stage, evidence, by_agent, at`.
- Shared and built by Marketing: `email_suppressions`, `content_items`.

**Still proposed:**
- `email_templates`: `id, business_id, name, body, fields text[], status (draft|approved|retired), approved_at`.
- `email_sends`: `id, business_id, contact_id, template_id, step, provider_message_id, status (sent|bounced|complained|replied|unsubscribed), reply_class, sent_at`.
- `businesses.sending_paused_at timestamptz`.
- Profile: `sales_motion`, `sender_domain`, `timezone` (`postal_address` already exists).
- Signed webhook routes: `/api/ingest/leads` (forms) and `/api/ingest/email-events` (provider bounces, complaints, replies), same signing as `/api/ingest/kpis` (only `/api/ingest/kpis` exists today).
- `reports.agent` check: allow `sales`.

## 12. Build plan

| Phase | What ships | Depends on | How we test it | Status (11 Dec 2026) |
|---|---|---|---|---|
| 0 | Three mock tools; sales playbook seeded; rule "no outbound email to more than 20 people per day" (scope `tool:email`, matches no tool today) | - | - | Done |
| 1 | `contacts`, `deals`, stages with exit criteria; `score_lead` in code; `add_contact`, `update_deal_stage`; Pipeline page | - | `lib/sales/stages.check.mjs`: moving to Proposal without evidence is refused | Done |
| 2 | Lead webhook; accept/reject; `hand_to_human`; speed-to-lead metric | Phase 1 | Post a signed lead; human task created with deadline | Planned |
| 3 | Templates + approval; `email_sends`; email guard; `send_outreach_email` via Gmail API; provider webhooks; auto-pause | Marketing phase 3 (gate, suppressions; done) | `guard.check.mjs`: suppressed, out-of-hours, over-cap, unapproved template, 4th follow-up all denied | Planned |
| 4 | Booking links; proposal drafts; `offer_discount` with `max_discount_pct` | Phase 3 | Discount over ladder held for approval | Planned |
| 5 | Weekly review report; win/loss to Marketing | Phases 1-4 | Report numbers equal SQL | Planned |
| 6 | Optional CRM sync (HubSpot or Pipedrive) | Founder choice | Round-trip one deal in a sandbox | Planned |

## 13. Decisions and open questions

**Decided in this draft:**
- Sales starts at a qualified lead and ends at closed won/lost; self-serve stays with Growth/Product.
- All prospect 1:1 email is in Sales and goes through one guarded send path.
- 1:1 email is sent from a human's real mailbox (Gmail/Graph API), not a bulk email service, so replies thread normally.
- Supabase tables are the pipeline source of truth; a CRM is an optional sync.
- Auto-pause on the first complaint at low volume.

**Open:**
1. Whose mailbox sends, and Google Workspace or Microsoft 365?
2. Booking tool: Cal.com or Google Calendar only?
3. Default daily cap and ramp (start 20/day?)
4. Should the seeded `tool:email` rule be replaced by the email guard's cap (it currently matches no tool)?
5. Which country rules apply beyond CAN-SPAM (e.g. GDPR/PECR, India DPDP)? Needs a lawyer before scaling; this is not legal advice.

## 14. Sources

- [Close] Designing your sales pipeline: https://help.close.com/best-practices/build-a-sales-process/designing-your-sales-pipeline (5-7 stages, observable exit criteria, lost reasons)
- [HBR/BYU] "The Short Life of Online Sales Leads" (Oldroyd, McElheran, Elkington, HBR 2011), abstract: https://scholarsarchive.byu.edu/facpub/9711 (most companies respond too slowly)
- [Gmail 81126] Email sender guidelines: https://support.google.com/a/answer/81126
- [Gmail 14229414] Sender guidelines FAQ: https://support.google.com/a/answer/14229414 (0.1% / 0.3%; 48-hour unsubscribe; bulk = ~5,000/day)
- [FTC CAN-SPAM] Compliance guide: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business (B2B included; postal address; 10 business days)
- [FTC ads] Advertising FAQs: https://www.ftc.gov/business-guidance/resources/advertising-faqs-guide-small-business
- Judgement: 3× coverage, caps and ramp, bounce thresholds, 4-hour human SLA, 14-day stale rule.
