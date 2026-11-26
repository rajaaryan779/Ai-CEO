-- Seed data for the one simulated business the MVP demo runs against.
-- ponytail: hand-picked numbers + random jitter, not a real simulator. Swap in
-- lib/world/simulator.ts's tick function once that exists (see STEVE_PLAN.md 2.7).

do $$
declare
  biz_id uuid;
  obj_id uuid;
  d int;
begin
  insert into businesses (name, type, goal, profile)
  values ('Loopline', 'SaaS (project management for small teams)',
          'Grow MRR sustainably while keeping churn and support backlog low',
          '{
            "mission": "Help small teams plan and ship work without heavyweight tools",
            "product": "Lightweight project boards, task tracking and weekly planning for teams of 3 to 30",
            "customers": "Small agencies, startups and product teams of 3 to 30 people who have outgrown spreadsheets",
            "value_proposition": "Set up in 5 minutes; simpler than Jira, cheaper than Asana",
            "pricing": "Free up to 3 users; Team plan $8 per user per month; annual plans get 2 months free",
            "stage": "seed",
            "team_size": 6,
            "cash_usd": 420000,
            "monthly_burn_usd": 35000,
            "north_star_metric": "mrr",
            "brand_voice": "Friendly, plain and practical; no hype, no jargon",
            "competitors": "Trello, Asana, Linear, Notion",
            "red_lines": "Never offer more than 20% off\nNever email people who have not opted in\nNever promise features that are not on the roadmap"
          }'::jsonb)
  returning id into biz_id;

  insert into objectives (business_id, text, target_metric, target_value, deadline)
  values (biz_id, 'Grow MRR 20% in 30 days', 'mrr', 12000, now() + interval '30 days')
  returning id into obj_id;

  -- 14 days of history for each KPI, ending at roughly today's seed values.
  for d in reverse 13..0 loop
    insert into kpi_snapshots (business_id, metric, value, ts) values
      (biz_id, 'mrr', round((10000 - d * 70 + (random() * 200 - 100))::numeric, 2), now() - (d || ' days')::interval),
      (biz_id, 'signups_per_day', round((8 + d * 0.1 + (random() * 4 - 2))::numeric, 1), now() - (d || ' days')::interval),
      (biz_id, 'churn_rate', round((4.5 - d * 0.02 + (random() * 0.6 - 0.3))::numeric, 2), now() - (d || ' days')::interval),
      (biz_id, 'open_support_tickets', round((30 - d * 0.5 + (random() * 6 - 3))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'nps', round((32 + d * 0.3 + (random() * 4 - 2))::numeric, 0), now() - (d || ' days')::interval);
  end loop;

  insert into policies (business_id, rule, scope, action, limits) values
    (biz_id, 'spend over $50 needs approval', 'tool:*', 'require_approval', '{"max_amount_usd": 50}'),
    (biz_id, 'no outbound email to more than 20 people per day', 'tool:email', 'require_approval', '{"max_recipients_per_day": 20}'),
    (biz_id, 'never delete data', 'tool:*.delete', 'deny', '{}'),
    -- Publish gate (docs/departments/marketing.md §7): anything public waits for
    -- a human, and a draft with a banned phrase never reaches them.
    (biz_id, 'public content needs approval', 'public', 'require_approval', '{}'),
    (biz_id, 'never say banned phrases', 'public', 'deny',
      '{"banned_phrases": ["revolutionary", "best in class", "guaranteed"]}');

  -- The human team (fictional demo people): who supervises which departments.
  insert into team_members (business_id, name, title, owns) values
    (biz_id, 'Maya Iyer', 'Founder & CEO', array['marketing', 'sales']),
    (biz_id, 'Dev Kapoor', 'Head of Product & Growth', array['marketing']),
    (biz_id, 'Sara Lin', 'Customer Lead', array['sales', 'support']);

  -- Knowledge base: documents every agent searches before acting.
  insert into documents (business_id, title, kind, body) values
    (biz_id, 'Refund policy', 'policy',
     'Annual Team plans: full refund within 14 days of purchase, prorated refund for unused months within 30 days. '
     'Monthly plans: no refunds, but customers can cancel anytime and keep access until the end of the paid month. '
     'Discounts and credits never exceed 20 percent of the invoice. Any refund over 500 US dollars needs founder approval. '
     'Always confirm the refund amount and date in writing, in a friendly and plain tone.'),
    (biz_id, 'Pricing sheet', 'pricing',
     'Free plan: up to 3 users, unlimited boards. Team plan: 8 US dollars per user per month. '
     'Annual Team plan: 80 US dollars per user per year (2 months free). Teams of 50 or more users: talk to sales. '
     'Trials last 14 days with all Team features. Never quote custom prices without founder approval.'),
    (biz_id, 'Support how-to: answering tickets', 'sop',
     'Reply to every ticket within 4 business hours. Start by restating the problem in one sentence, then give the fix as numbered steps. '
     'Billing sync errors: check the integration status page first; if the sync failed, escalate to engineering with the ticket id and workspace id. '
     'Never promise features that are not on the public roadmap. Close tickets only after the customer confirms the fix or after 3 days without a reply.'),
    (biz_id, 'Sales playbook: converting trial teams', 'playbook',
     'Prioritise trial teams with 5 or more active users in their first week. Lead with the annual plan (2 months free) before any discount. '
     'Discount ladder: 10 percent for annual commitment, up to 20 percent only for teams of 20 or more seats; never discount monthly plans. '
     'Follow up on day 3, day 10 and day 13 of the trial. Email only people who opted in.'),
    (biz_id, 'Brand voice guide', 'brand',
     'Loopline sounds friendly, plain and practical. Short sentences, everyday words, no hype and no jargon. '
     'Talk about what the customer gets done, not about features. Use "you" and "we". No exclamation marks in support replies.'),
    (biz_id, 'Messaging house', 'messaging',
     'Core message: Loopline helps small teams ship projects on time without status meetings. '
     'Who it is for: teams of 5 to 50 at agencies and software companies. '
     'Pillar 1, everyone sees the same plan: one board per project, updated as work moves. '
     'Pillar 2, fewer meetings: async check-ins replace the daily status call. '
     'Pillar 3, set up in an afternoon: templates for common project types. '
     'Never say: "revolutionary", "best in class", "guaranteed", or any number without a source and a date.');

  -- Sales pipeline (docs/departments/sales.md §11): fictional demo buyers, each
  -- with a consent basis and a fit score from lib/sales/score.ts, one deal per
  -- open stage. Values are seats x $80 per user per year (annual Team plan).
  insert into contacts (business_id, email, name, company, role, timezone, consent_basis, source_url, fit_score, status) values
    (biz_id, 'priya.shah@northwindcreative.example', 'Priya Shah', 'Northwind Creative', 'Head of Delivery', 'Europe/London', 'inbound', null, 85, 'accepted'),
    (biz_id, 'tom@fieldnotelabs.example', 'Tom Becker', 'Fieldnote Labs', 'CTO', 'Europe/Berlin', 'opted_in', null, 85, 'accepted'),
    (biz_id, 'ana.ruiz@harborpine.example', 'Ana Ruiz', 'Harbor & Pine Studio', 'Operations Manager', 'America/New_York', 'inbound', null, 80, 'accepted'),
    (biz_id, 'james.okafor@brightloop.example', 'James Okafor', 'Brightloop', 'Product Lead', 'America/Chicago', 'published_work_email', 'https://brightloop.example/about/team', 80, 'accepted'),
    (biz_id, 'mei@copperleafevents.example', 'Mei Tanaka', 'Copperleaf Events', 'Project Coordinator', 'Asia/Singapore', 'opted_in', null, 55, 'accepted');

  insert into deals (business_id, contact_id, stage, value_usd, mrr_usd, evidence, created_at, updated_at)
  select biz_id, c.id, v.stage, v.value_usd, round(v.value_usd / 12.0, 2), v.evidence::jsonb, now() - v.age, now() - v.in_stage
  from (values
    ('priya.shah@northwindcreative.example', 'proposal', 1920, interval '24 days', interval '2 days',
     '{"qualified": "Demo request from a 24-person design agency", "contacted": "First 1:1 email sent with the annual plan overview", "conversation": "Priya replied and booked a 30 minute demo", "discovery": "Need: one board per client project. Decision-maker: Priya with the MD. Timing: before the January kickoff", "proposal": "Priya agreed to review an annual quote for 24 seats"}'),
    ('tom@fieldnotelabs.example', 'discovery', 960, interval '15 days', interval '4 days',
     '{"qualified": "Trial team with 7 active users in the first week", "contacted": "Day 3 trial check-in email sent", "conversation": "Tom replied asking about the Linear import and booked a call", "discovery": "Need: replace the weekly status meeting. Decision-maker: Tom. Timing: this quarter"}'),
    ('ana.ruiz@harborpine.example', 'conversation', 640, interval '9 days', interval '3 days',
     '{"qualified": "Pricing page form from an 8-person creative agency", "contacted": "First 1:1 email sent answering the pricing question", "conversation": "Ana replied that the team wants to try client-facing boards"}'),
    ('james.okafor@brightloop.example', 'contacted', 4800, interval '6 days', interval '5 days',
     '{"qualified": "Demo request from a 60-person SaaS product team (talk-to-sales tier)", "contacted": "First 1:1 email sent with two demo times"}'),
    ('mei@copperleafevents.example', 'qualified', 480, interval '2 days', interval '2 days',
     '{"qualified": "Trial team with 5 active users in the first week"}')
  ) as v(email, stage, value_usd, age, in_stage, evidence)
  join contacts c on c.business_id = biz_id and c.email = v.email;

  -- Each deal's history: one move per stage reached, spread from its start to today's stage.
  insert into deal_stage_changes (deal_id, from_stage, to_stage, evidence, by_agent, at)
  select d.id,
         lag(s.stage) over (partition by d.id order by s.ord),
         s.stage,
         d.evidence ->> s.stage,
         case when s.stage = 'discovery' then 'human' else 'sales' end,
         d.created_at + (d.updated_at - d.created_at) * (s.ord - 1)
           / greatest(1, array_position(array['qualified', 'contacted', 'conversation', 'discovery', 'proposal'], d.stage) - 1)
  from deals d
  cross join lateral unnest(array['qualified', 'contacted', 'conversation', 'discovery', 'proposal']) with ordinality as s(stage, ord)
  where d.business_id = biz_id
    and s.ord <= array_position(array['qualified', 'contacted', 'conversation', 'discovery', 'proposal'], d.stage);

  insert into events (business_id, agent, type, payload) values
    (biz_id, 'system', 'business_seeded', jsonb_build_object('name', 'Loopline'));
end $$;
