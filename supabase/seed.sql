-- Seed: OyeLabs (https://oyelabs.com), facts taken from its public site on 26 Nov 2026.
-- Company facts and knowledge documents are real; the KPI history (source "simulated")
-- and the five pipeline contacts (".example" emails, "(sample)" companies) are SAMPLE
-- data so the agents have something to plan against. Replace them with real numbers
-- on the Data page and real leads on the Pipeline page.
-- Left out on purpose because the site doesn't say: cash, monthly burn, staff names.
-- From the founder (26 Nov 2026): grow leads 20% every week; $50 marketing budget to start.

do $$
declare
  biz_id uuid;
  d int;
begin
  insert into businesses (name, type, goal, profile)
  values ('OyeLabs', 'App development company (clone apps, white-label platforms, custom builds)',
          'Grow leads 20% every week, mostly from search, and turn them into booked revenue',
          '{
            "mission": "Help founders launch revenue-ready apps fast and grow them for the long term",
            "product": "Ready-made clone app scripts and white-label platforms (taxi and ride-hailing, food delivery, rental booking, e-commerce marketplaces, creator and short-video, freelance, real estate, service marketplaces, e-learning and more), plus custom mobile, web and AI app development, with branding, launch marketing and the OyeCare support plan",
            "customers": "Founders, entrepreneurs and product leaders at startups, mid-sized businesses and enterprises worldwide (clients in the US, UK, Canada, Mexico, the Philippines and Lebanon) who want to launch an app fast",
            "value_proposition": "A revenue-ready app in 60 days or less (90 for larger builds) or we keep working for free; ready-made scripts can go live within a week; you own 100% of the source code",
            "pricing": "Ready-made clone scripts from $950 (Uber clone listed at $950, down from $5,999). Custom builds are quoted after a free 30-minute discovery call: fixed price, time and material, or a dedicated team, paid in milestones. Free launch support, then the optional OyeCare annual plan",
            "stage": "growth",
            "team_size": 94,
            "north_star_metric": "revenue_booked_usd",
            "brand_voice": "Confident, direct, founder to founder: name the cost of waiting, back every claim with a proof point, plain English, no jargon",
            "competitors": "Other clone-script and white-label app vendors, freelance developers, and custom app agencies with 6 to 12 month timelines",
            "red_lines": "Never promise a launch date or price that is not in a signed proposal\nAlways say the 60/90-day guarantee and the live-in-a-week offer have terms and conditions\nNever imply OyeLabs is affiliated with Uber, Airbnb or any brand its clone apps are inspired by\nNever quote a custom price without founder approval\nNever email people who have not opted in or contacted us\nKeep total marketing spend within the $50 starting budget; anything that costs money needs founder approval",
            "postal_address": "Oyelabs, SCF 10-11, Sector 4, Mansa Devi Complex, Panchkula, Haryana 134109, India",
            "website": "https://oyelabs.com",
            "marketing_budget_usd": 50,
            "regulated": false
          }'::jsonb)
  returning id into biz_id;

  -- The founder's target is 20% more leads every week; each goal covers one week
  -- (this week: 42 -> 50 leads, 28 -> 34 from search). Set next week's on the Overview.
  insert into objectives (business_id, text, target_metric, target_value, deadline) values
    (biz_id, 'Grow leads 20% this week: from 42 to 50 per week', 'leads_per_week', 50, now() + interval '7 days'),
    (biz_id, 'Grow leads from search 20% this week: from 28 to 34 per week', 'organic_leads_per_week', 34, now() + interval '7 days');

  -- SAMPLE: 14 days of history per funnel metric, ending near plausible values.
  for d in reverse 13..0 loop
    insert into kpi_snapshots (business_id, metric, value, ts) values
      (biz_id, 'revenue_booked_usd', round((18500 - d * 230 + (random() * 1600 - 800))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'organic_clicks_per_week', round((3600 - d * 25 + (random() * 300 - 150))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'organic_leads_per_week', round((28 - d * 0.3 + (random() * 4 - 2))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'leads_per_week', round((42 - d * 0.4 + (random() * 6 - 3))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'qualified_leads_per_week', round((12 - d * 0.1 + (random() * 3 - 1.5))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'discovery_calls_per_week', round((7 - d * 0.05 + (random() * 2 - 1))::numeric, 0), now() - (d || ' days')::interval),
      (biz_id, 'win_rate', round((22 + d * 0.1 + (random() * 3 - 1.5))::numeric, 1), now() - (d || ' days')::interval);
  end loop;

  insert into policies (business_id, rule, scope, action, limits) values
    -- $50 is the whole starting budget, so every paid action waits for the founder.
    (biz_id, 'any spend needs approval (budget: $50 to start)', 'tool:*', 'require_approval', '{"max_amount_usd": 0}'),
    (biz_id, 'no outbound email to more than 20 people per day', 'tool:email', 'require_approval', '{"max_recipients_per_day": 20}'),
    (biz_id, 'never delete data', 'tool:*.delete', 'deny', '{}'),
    -- Publish gate (docs/departments/marketing.md §7): anything public waits for
    -- a human, and a draft with a banned phrase never reaches them. "Guaranteed"
    -- is allowed here because OyeLabs' guarantee is real (with terms); unqualified
    -- absolutes and implied brand affiliation are not.
    (biz_id, 'public content needs approval', 'public', 'require_approval', '{}'),
    (biz_id, 'never say banned phrases', 'public', 'deny',
      '{"banned_phrases": ["revolutionary", "best in class", "100% guaranteed", "risk-free", "official Uber", "affiliated with Uber", "affiliated with Airbnb"]}');

  -- Placeholder supervisor; rename or add real people on the Team page.
  insert into team_members (business_id, name, title, owns) values
    (biz_id, 'Founder', 'Founder & CEO', array['marketing', 'sales']);

  -- Knowledge base: documents every agent searches before acting. Source: oyelabs.com, read 26 Nov 2026.
  insert into documents (business_id, title, kind, body) values
    (biz_id, 'Refund policy', 'policy',
     'Source: oyelabs.com/refund-policy, read 26 Nov 2026. '
     'Solutions are delivered as source code, dispatched once payment is received. Once OyeLabs has taken on the purchase, no refunds are issued. '
     'Free with every solution: rebranding, deployment on the customer''s server, and compiling and publishing to the app stores where applicable. '
     'Non-returnable: the solution code, add-ons bought with it, hosting services, and SEO services once started. '
     'A refund is started only if OyeLabs fails to deliver the agreed solution. Requests beyond the original proposal or invoice, or a customer not meeting the proposal terms, can affect eligibility. '
     'Agents never promise or discuss a refund amount: send refund questions to the founder and to consult@oyelabs.com.'),
    (biz_id, 'Pricing sheet', 'pricing',
     'Source: oyelabs.com, read 26 Nov 2026. '
     'Ready-made clone scripts start at 950 US dollars (Uber clone: 950 US dollars, listed down from 5,999), with native iOS and Android apps, an admin panel and full source code; "live within 1 week" applies, terms and conditions apply. '
     'Custom mobile, web and AI apps: quoted after a free 30-minute discovery call. Engagement models: fixed price (clear scope, milestone payments), time and material (evolving scope, paid by hours), or a dedicated team (long-term projects). '
     'After launch: free technical support (deployment, bug fixes, payment gateway and admin setup, training), then the optional OyeCare annual support and maintenance plan. '
     'Never quote a custom price, a discount, or an OyeCare price without founder approval.'),
    (biz_id, 'Launch guarantee and support terms', 'faq',
     'Source: oyelabs.com FAQ, read 26 Nov 2026. '
     '60/90 days means a complete, working product with all agreed features, the admin panel, integrations and scalable architecture, tested and deployed: not just an MVP. '
     'It is possible because OyeLabs starts from tested, production-ready modules and customises them. '
     'If OyeLabs misses the agreed launch date, it completes the remaining work at no extra cost until the app is live. 97 percent of projects were delivered on time or early over the past 3 years. '
     'Free support covers deployment, bug fixes, payment gateway and admin configuration, and training. It does not cover new features beyond the agreed scope, redesigns, or changes to core business logic after delivery: those are a separate engagement. '
     'After free support, OyeCare adds updates, enhancements and priority technical help. Always mention that the guarantee has terms and conditions.'),
    (biz_id, 'Sales playbook: from enquiry to signed proposal', 'playbook',
     'Ideal buyer: a founder, co-founder or product leader who wants a marketplace, on-demand or consumer app that matches a ready-made OyeLabs solution, has at least the 950 US dollar entry budget, and wants to launch within 90 days. '
     'Strong intent: asked for the free 30-minute discovery call (best), asked for a quote, or watched a product demo. '
     'Reply to every enquiry within 24 hours (the site promises contact within 24 to 48 hours). '
     'Route early: if the idea matches a ready-made solution, lead with the script, the demo video and the live-in-a-week offer; if not, book a discovery call for a custom quote. '
     'Discovery call: understand the vision and users, recommend ready-made or custom, map next steps, no obligation. Then a transparent proposal with scope, timeline and milestones. '
     'Follow up on day 2, day 7 and day 14 after a quote. No discounts beyond the listed price without founder approval. Email only people who opted in or contacted us.'),
    (biz_id, 'Brand voice guide', 'brand',
     'OyeLabs sounds confident, direct and founder to founder. Lead with the cost of waiting (lost customers, burned cash, competitors launching first), then the way out. '
     'Back every claim with a proof point and say where it comes from. Short sentences, plain English, no jargon. '
     'Say "clone app inspired by Uber", never anything that suggests a partnership with that brand. Always add "T&C apply" next to the guarantee.'),
    (biz_id, 'Messaging house', 'messaging',
     'Core message (one sentence): OyeLabs gets founders to a revenue-ready app in 60 days or less, or keeps working for free. '
     'Who it is for (segments): '
     '- Founders launching a marketplace or on-demand business who want a proven model fast (ready-made scripts) '
     '- Product leaders at mid-sized companies and enterprises who need a custom app on a fixed timeline '
     '- Entrepreneurs bringing a proven app model to their local market '
     'Pillars: '
     '1. Speed with a guarantee. Proof: launch in 60/90 days or free extended work (T&C apply); ready-made scripts live within a week; 0 missed launches recorded in the past 36 months (oyelabs.com, 26 Nov 2026). '
     '2. You own it. Proof: 100% source code ownership, no lock-in, lifetime documentation and a clean handoff. '
     '3. Proven at scale. Proof: 390+ products delivered across 12+ industries; 97% of projects on or before the deadline over the past 3 years; products handling 100,000+ concurrent users; ISO 27001 security practices (oyelabs.com, 26 Nov 2026). '
     '4. A partner after launch. Proof: brand, launch marketing and growth support; free post-launch support; the OyeCare plan. '
     'Words we use: revenue-ready, launch, own, founder, ready-made, white-label. '
     'Never say: "revolutionary", "best in class", "100% guaranteed", "risk-free", or anything implying a partnership with the brands our clones are inspired by.'),
    (biz_id, 'Case studies and proof points', 'other',
     'Source: oyelabs.com/case-studies, read 26 Nov 2026. '
     'YesBoss: a Fiverr-style freelance marketplace. The Excursionist: concierge travel mobile and web apps (US). POPTUP: UK event and commercial space booking platform. '
     'Philregis: a legal learning platform in the Philippines delivered in 2 weeks on the Udemy-style e-learning solution, with Xendit payments. Kwiki: multi-app food delivery (Mexico). '
     'My Trolly: revamp of a fast grocery app in Lebanon. Kitchener-Waterloo Oktoberfest: the official festival website (featured on CBC and Global News). Green Cricket Lifestyle: sustainable products site with subscriptions. '
     'Testimonial: PopTup rated OyeLabs "a solid ten out of ten". Use a client name in public content only if it appears on oyelabs.com.'),
    (biz_id, 'SEO playbook: turning search into leads', 'playbook',
     'Search is where most OyeLabs leads come from. Goal: 20 percent more leads every week. Budget: 50 US dollars to start, so no paid ads; grow organically and ask the founder before spending anything. '
     'What to write: buying searches first, where the reader is choosing a vendor: "[app] clone script", "white label [category] app", "cost to build an app like [app]", "[app] clone app development". Explainers like "business model of [app]" only when they link to the matching clone page. '
     'Product pages to send readers to (only these, they exist): '
     'https://oyelabs.com/uber-clone/ (taxi), https://oyelabs.com/indriver-clone/ (taxi, bid your fare), https://oyelabs.com/ola-clone/, https://oyelabs.com/gojek-clone/ (super app), '
     'https://oyelabs.com/ubereats-clone-app/ and https://oyelabs.com/doordash-clone/ (food delivery), https://oyelabs.com/airbnb-clone/ and https://oyelabs.com/turo-clone/ (rental booking), '
     'https://oyelabs.com/amazon-clone/ and https://oyelabs.com/alibaba-clone-script/ (e-commerce marketplace), https://oyelabs.com/whatnot-clone/ (live shopping), '
     'https://oyelabs.com/onlyfans-clone/ and https://oyelabs.com/tiktok-clone/ (creators, short video), https://oyelabs.com/fiverr-clone/ and https://oyelabs.com/upwork-clone/ (freelance), '
     'https://oyelabs.com/zillow-clone-script/ and https://oyelabs.com/bayut-clone/ (real estate), https://oyelabs.com/taskrabbit-clone/ and https://oyelabs.com/urbanclap-clone/ (home services), '
     'https://oyelabs.com/udemy-clone/, https://oyelabs.com/duolingo-clone/ and https://oyelabs.com/lms-clone/ (e-learning), https://oyelabs.com/tinder-clone/ (dating), '
     'https://oyelabs.com/facebook-clone/ and https://oyelabs.com/twitter-clone/ (social). Contact and discovery call: https://oyelabs.com/contact/ . '
     'Every article: the keyword in the title, first paragraph and one H2; a short FAQ; 2 to 4 links to the pages above; ends with a call to action to the product page and a free 30-minute discovery call. '
     'Refresh before writing new: the site has about 850 posts, so each week refresh pages already close to page one (new title and meta description, missing sections, internal links, a call to action) and write at most 2 new articles. '
     'Known site issues (Rank Math, 26 Nov 2026): Google Search Console is not connected; 257 broken links and 193 redirects; 164 posts with no internal links; old fr, pt and de URLs and deleted posts return 404 and need redirects. '
     'Measure weekly: organic clicks and organic leads (Data page), and which articles brought enquiries.');

  -- SAMPLE pipeline (docs/departments/sales.md §11): fictional buyers, clearly marked,
  -- one deal per open stage. Values reflect OyeLabs pricing: scripts from $950, custom builds higher.
  insert into contacts (business_id, email, name, company, role, timezone, consent_basis, source_url, fit_score, status) values
    (biz_id, 'aisha@swiftride.example', 'Aisha Bello', 'Swiftride (sample)', 'Founder', 'Africa/Lagos', 'inbound', null, 100, 'accepted'),
    (biz_id, 'marco@casalocale.example', 'Marco Rossi', 'CasaLocale (sample)', 'Co-founder', 'Europe/Rome', 'inbound', null, 95, 'accepted'),
    (biz_id, 'dana@learnloop.example', 'Dana Cohen', 'LearnLoop (sample)', 'Head of Product', 'America/New_York', 'opted_in', null, 70, 'accepted'),
    (biz_id, 'raj@tiffinbox.example', 'Raj Malhotra', 'TiffinBox (sample)', 'Founder', 'Asia/Kolkata', 'inbound', null, 75, 'accepted'),
    (biz_id, 'lena@fixitnow.example', 'Lena Vogel', 'FixItNow (sample)', 'Operations Manager', 'Europe/Berlin', 'opted_in', null, 50, 'accepted');

  insert into deals (business_id, contact_id, stage, value_usd, mrr_usd, evidence, created_at, updated_at)
  select biz_id, c.id, v.stage, v.value_usd, null, v.evidence::jsonb, now() - v.age, now() - v.in_stage
  from (values
    ('aisha@swiftride.example', 'proposal', 5999, interval '18 days', interval '2 days',
     '{"qualified": "Booked a discovery call about an InDriver-style ride app for Lagos, budget 8,000 US dollars, launch in 60 days", "contacted": "Confirmation email with the call time and the InDriver clone demo video", "conversation": "Aisha replied with her driver onboarding questions", "discovery": "Need: ride app with cash and card payments. Decision-maker: Aisha. Timing: launch before February", "proposal": "Aisha agreed to review a fixed-price proposal with milestones"}'),
    ('marco@casalocale.example', 'discovery', 24000, interval '14 days', interval '4 days',
     '{"qualified": "Quote request for an Airbnb-style rental app with custom host verification", "contacted": "First 1:1 email with the rental booking demo and two call times", "conversation": "Marco booked the discovery call", "discovery": "Need: rental marketplace plus custom verification. Decision-makers: Marco and his co-founder. Timing: this quarter"}'),
    ('dana@learnloop.example', 'conversation', 15000, interval '9 days', interval '3 days',
     '{"qualified": "Watched the Udemy clone demo and asked about white-labelling for corporate training", "contacted": "First 1:1 email with the Philregis case study", "conversation": "Dana replied that the team wants SSO and course analytics"}'),
    ('raj@tiffinbox.example', 'contacted', 2500, interval '5 days', interval '4 days',
     '{"qualified": "Enquiry form: food delivery app for home kitchens, budget 2,500 US dollars", "contacted": "First 1:1 email with the UberEats clone demo and pricing"}'),
    ('lena@fixitnow.example', 'qualified', 950, interval '2 days', interval '2 days',
     '{"qualified": "Watched the TaskRabbit clone demo and signed up for the newsletter"}')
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
    (biz_id, 'system', 'business_seeded', jsonb_build_object('name', 'OyeLabs'));
end $$;
