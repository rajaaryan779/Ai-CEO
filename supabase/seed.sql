-- Seed: Rivah (Rivah.ai), facts taken only from its public website
-- (https://medcopilot-portfolio.vercel.app/) and LinkedIn page (linkedin.com/company/rivahai),
-- read 6 Dec 2026. Everything below is stated there; nothing is invented.
-- Left out on purpose because neither source says: customers, results, certifications,
-- team, cash, burn, team size, stage. There is no sample KPI history and no sample leads:
-- add real numbers on the Data page and real leads on the Pipeline page.

do $$
declare
  biz_id uuid;
begin
  insert into businesses (name, type, goal, profile)
  values ('Rivah', 'Healthcare AI company (clinical document intelligence)',
          'Get hospitals, clinics and diagnostic centres to request a walkthrough of Rivah.ai',
          '{
            "mission": "Turn fragmented clinical records into grounded, evidence-backed intelligence that supports clinical review and never replaces it",
            "product": "Rivah.ai reads clinical documents (lab reports, discharge summaries, prescriptions, scanned PDFs, clinical notes, referral letters), connects them into one view and answers questions with citations back to the source document. Available today: clinical document Q&A with citations, laboratory extraction with abnormal and critical flags, clinical history summaries. In development, not yet available: chest X-ray (DICOM) observations, laboratory trend comparison, plain-language explanations, draft radiology report support, region-level imaging observations. It is decision support: interpretation, diagnosis and care decisions stay with clinicians.",
            "customers": "Hospitals and departments (physicians, ward teams, outpatient clinics) and diagnostic and imaging centres (laboratory teams, reporting staff). Radiology teams and patient communication are planned and still in development.",
            "value_proposition": "Every answer cites its source document, flags abnormal and critical lab values, and says plainly when evidence is insufficient",
            "pricing": "Indicative, shown on the website in INR: Free (up to 10 source documents a month, 1 clinician seat), Starter 1,699 rupees a month (up to 5 seats), Professional 4,999 rupees a month (up to 25 seats), Enterprise on request. The site says plan details are indicative and yearly billing saves 20 percent. No USD prices are published.",
            "brand_voice": "Calm, precise and clinical: evidence before fluency, state uncertainty plainly, never overclaim, plain language",
            "website": "https://medcopilot-portfolio.vercel.app/",
            "regulated": true,
            "red_lines": "Never claim the product diagnoses, treats or replaces a clinician: it supports clinical review\nNever describe an in-development feature as available\nNever claim a certification, compliance (HIPAA, GDPR, FDA, ISO, SOC 2) or clinical accuracy figure that the founder has not confirmed\nNever name a customer, quote a result or give usage numbers: none are published yet\nNever include or ask for patient information\nAnything that costs money needs founder approval\nNever email people who have not opted in or contacted us"
          }'::jsonb)
  returning id into biz_id;

  -- Rivah is in Mumbai, so the content calendar runs on Indian time.
  insert into marketing_department_settings (business_id, timezone) values (biz_id, 'Asia/Kolkata');

  insert into policies (business_id, rule, scope, action, limits) values
    (biz_id, 'any spend needs approval', 'tool:*', 'require_approval', '{"max_amount_usd": 0}'),
    (biz_id, 'no outbound email to more than 20 people per day', 'tool:email', 'require_approval', '{"max_recipients_per_day": 20}'),
    (biz_id, 'never delete data', 'tool:*.delete', 'deny', '{}'),
    (biz_id, 'public content needs approval', 'public', 'require_approval', '{}'),
    (biz_id, 'never say banned phrases', 'public', 'deny',
      '{"banned_phrases": ["guaranteed diagnosis", "replaces doctors", "replaces clinicians", "100% accurate", "risk-free", "FDA approved", "HIPAA certified", "HIPAA compliant", "GDPR compliant"]}');

  -- Placeholder supervisor; rename or add real people on the Team page.
  insert into team_members (business_id, name, title, owns) values
    (biz_id, 'Founder', 'Founder', array['marketing', 'sales']);

  insert into documents (business_id, title, kind, body) values
    (biz_id, 'About Rivah', 'other',
     'Sources: https://medcopilot-portfolio.vercel.app/ (branded Rivah.ai; home, platform, solutions, pricing, about and contact pages) and linkedin.com/company/rivahai, read 6 Dec 2026. '
     'Rivah.ai: "Healthcare Intelligence. Beyond Information." It turns fragmented clinical records and medical imaging into grounded, evidence-backed intelligence. Tagline: supports clinical review, never replaces it. '
     'Principles: evidence before fluency, clinician authority, explicit uncertainty, patient-clear language (in development). '
     'LinkedIn (not repeated on the website): privately held, founded 2023, Mumbai, 2 to 10 employees, and it mentions on-premise deployment so organizations keep control of patient data. Confirm that with the founder before using it in public content. '
     'Not published anywhere: customers, case studies, testimonials, usage or accuracy numbers, certifications, a team page, a privacy or security page, an email address. Do not invent any of them. '
     'The website says all its examples are illustrative and contain no patient data. The contact form is not accepting submissions yet.'),
    (biz_id, 'Product status: available vs in development', 'faq',
     'Source: medcopilot-portfolio.vercel.app /platform and /solutions, read 6 Dec 2026. '
     'Available today: clinical document question and answer with citations to the source document, page or line; laboratory extraction with abnormal and critical value flags; clinical history summaries. '
     'In development (never describe as available): chest X-ray (DICOM) observations, laboratory trend comparison, plain-language explanations, draft radiology report support, region-level imaging observations, multimodal imaging and radiology workflows. '
     'Rivah.ai supports clinical review and does not provide diagnoses. Interpretation, diagnosis and care decisions stay with clinicians. It says plainly when evidence is insufficient.'),
    (biz_id, 'Pricing sheet', 'pricing',
     'Source: medcopilot-portfolio.vercel.app/pricing, read 6 Dec 2026. The site calls plan details indicative. Prices are shown in rupees only. '
     'Free: 0 rupees a month, up to 10 source documents a month, 1 clinician seat. Starter: 1,699 rupees a month, up to 5 seats, email support. '
     'Professional: 4,999 rupees a month, up to 25 seats, guided onboarding (marked recommended). Enterprise: custom seats and volume, a dedicated success contact. Yearly billing saves 20 percent. '
     'Free plan: request access. Paid plans: request a walkthrough. Walkthrough requests are described as opening soon. '
     'Never quote a price in dollars, a discount or a custom price without founder approval.');

  insert into events (business_id, agent, type, payload) values
    (biz_id, 'system', 'business_seeded', jsonb_build_object('name', 'Rivah'));
end $$;
