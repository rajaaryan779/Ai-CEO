import { marketingTools } from "@/lib/tools/marketing";
import { creativeTools } from "@/lib/tools/creative";
import { schedulerTools } from "@/lib/tools/scheduler";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { intelligenceSignalTools } from "@/lib/tools/intelligence-signals";
import { seoTools } from "@/lib/tools/seo";
import { salesTools } from "@/lib/tools/sales";
import { report_meta_ads } from "@/lib/tools/meta-ads";

type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };
// Which business and task a tool runs for, so it can save what it makes.
export type ToolCtx = { businessId: string; taskId: string };
export type ToolFn = (params: Record<string, unknown>, ctx?: ToolCtx) => Promise<ToolResult>;

export type DepartmentDef = {
  name: string;
  // What the CEO reads when deciding who gets a task.
  summary: string;
  // How the department agent introduces itself in its own prompt.
  role: string;
  // public: puts words in front of people outside the company, so the "public"
  // rule scope and the publish gate apply (docs/departments/marketing.md §7).
  // reportOnly: reads and reports, changes nothing, so no KPI effect is simulated for it.
  tools: Record<string, { params: string; run: ToolFn; public?: true; reportOnly?: true }>;
  // Writes things customers read, so it always gets the brand guide, not just search matches.
  customerFacing?: boolean;
};

// The one place a department is defined. The CEO's planning prompt, the plan
// schema, each agent's allowed tools, recommendation routing and the Agents
// page all read from here, so adding a department is one entry.
// Nothing here signs, hires, fires or pays: those stay with humans.
export const REGISTRY = {
  marketing: {
    name: "Marketing",
    summary:
      "lead generation and brand: SEO articles and page refreshes (search is the main lead source), social posts, newsletters, press releases, community replies",
    role:
      "You are the Marketing agent, responsible for bringing in leads and for the brand. Search brings most leads, so favour SEO work that targets buying searches and sends readers to a product page or the contact page.",
    customerFacing: true,
    tools: {
      draft_social_post: {
        params: "{platform, topic, angle?, link?} where platform is linkedin, x, instagram or facebook, angle is the one point to make, and link is a page on the company website",
        run: creativeTools.draft_social_post,
      },
      draft_carousel: {
        params: "{platform?, topic, angle?, slides?} for a swipeable post of 4 to 10 slides with branded slide images; platform is linkedin or instagram, slides is how many",
        run: creativeTools.draft_carousel,
      },
      repurpose_content: {
        params: "{content_id?, platforms?: string[]} to turn one saved article or newsletter into one post per platform (default linkedin and x); leave content_id out to use the newest article, never guess an id",
        run: creativeTools.repurpose_content,
      },
      draft_newsletter: { params: "{topic, audience}", run: creativeTools.draft_newsletter },
      draft_press_release: { params: "{headline, details?} where details are the facts the task gives", run: creativeTools.draft_press_release },
      draft_community_reply: {
        params: "{thread, question}, where thread is the community channel or thread and question is what was asked",
        run: creativeTools.draft_community_reply,
      },
      plan_content_calendar: {
        params: "{theme?, days? (7-30, default 14), channels?: string[], posts_per_week? (1-10, default 3)} to plan topics and queue one writing task per piece for the founder to run",
        run: schedulerTools.plan_content_calendar,
      },
      schedule_content: {
        params: "{content_ids?: string[], start_date? (YYYY-MM-DD), campaign?, max? (1-25)} to give saved drafts the next free slots within each channel's daily cap, with tracking links; when the task names drafts, give exactly those ids; leave content_ids out only to book every unscheduled draft, never guess an id",
        run: schedulerTools.schedule_content,
      },
      review_calendar: {
        params: "{days? (7-60, default 14)} to report what is booked, overdue, over the daily cap or missing on each channel",
        run: schedulerTools.review_calendar,
      },
      publish_social_post: {
        params: "{content_id}, the id of an approved draft saved by draft_social_post",
        run: marketingTools.publish_social_post,
        public: true,
      },
      send_newsletter: {
        params: "{content_id}, the id of an approved draft saved by draft_newsletter",
        run: marketingTools.send_newsletter,
        public: true,
      },
      reply_in_community: {
        params: "{content_id}, the id of an approved draft saved by draft_community_reply",
        run: marketingTools.reply_in_community,
        public: true,
      },
      draft_seo_article: {
        params:
          "{keyword, product_url?, product_name?, angle?} where keyword is the search phrase to rank for (prefer buying searches, where the reader is choosing a vendor), product_url is the company page readers should go to, and angle is an optional slant",
        run: marketingTools.draft_seo_article,
      },
      plan_seo_refresh: {
        params: "{url, keyword?} where url is an existing page on the company website to improve and keyword is the search it should rank for",
        run: marketingTools.plan_seo_refresh,
      },
      audit_technical_seo: {
        params: "{domain?, max_pages? (3-40)} to audit the company site (default) or any domain: titles, descriptions, headings, indexing, canonicals, structured data, thin and duplicate pages, broken links, AI crawler access; returns a 0-100 score and fixes in order",
        run: seoTools.audit_technical_seo,
      },
      check_page_speed: {
        params: "{url?} for Core Web Vitals of a page (default: the home page) from Google PageSpeed Insights: real-visitor LCP, INP, CLS and the biggest savings",
        run: seoTools.check_page_speed,
      },
      score_ai_readiness: {
        params: "{url?, urls?: string[], keyword?} to score how ready pages are to be cited (GEO) and quoted (AEO) by AI answers, with what to improve; default: the main pages of the company site",
        run: seoTools.score_ai_readiness,
      },
      search_console_report: {
        params: "{days? (7-90)} for real Google clicks: pages losing traffic, searches within reach, low click-through and own pages competing. Needs Search Console connected",
        run: seoTools.search_console_report,
      },
      map_keywords: {
        params: "{keywords?: string[], seed?, max? (2-20)} to check live results for each search and decide per keyword: write a new page, improve, merge or defend. Give keywords, or a seed phrase to expand",
        run: seoTools.map_keywords,
      },
      check_rankings: {
        params: "{keywords?: string[]} to record the company's position for each search and compare with the last check; without keywords it re-checks the saved list",
        run: seoTools.check_rankings,
      },
      probe_ai_citations: {
        params: "{queries: string[] (1-5 questions a buyer would ask), ask_claude?: boolean} to test whether AI search would use the company as a source: our own answer engine (no key needed) searches, reads and picks passages, and says per question why we were or were not picked. Also asks Perplexity when its key is set",
        run: seoTools.probe_ai_citations,
      },
      scan_brand_mentions: {
        params: "{brand?} to check where the company is talked about outside its site (YouTube, Reddit, LinkedIn, Quora, review sites, Wikipedia, Wikidata) and what is missing",
        run: seoTools.scan_brand_mentions,
      },
      check_content_quality: {
        params: "{url} or {content_id} to find claims without a source, stock phrases, over-long sentences and repeated paragraphs in a page or a saved draft",
        run: seoTools.check_content_quality,
      },
      create_content_brief: {
        params: "{keyword} to read the top-ranking pages and build a brief: target length, shared topics, questions to answer, internal links. Only for a task that asks for a brief: it does not write the article. If the task asks for an article, use draft_seo_article",
        run: seoTools.create_content_brief,
      },
      suggest_internal_links: {
        params: "{url, keyword?} to find our pages that mention the page's topic but do not link to it, with the exact text to link",
        run: seoTools.suggest_internal_links,
      },
      generate_schema: {
        params: "{url, type?: article|service|page, org_name?} to build JSON-LD for a page from facts on that page only",
        run: seoTools.generate_schema,
      },
      generate_llms_txt: {
        params: "{domain?} to build an llms.txt from the site's own pages",
        run: seoTools.generate_llms_txt,
      },
      monitor_seo_changes: {
        params: "{urls?: string[]} to compare key pages with the last check and report lost titles, noindex, canonicals, schema and errors",
        run: seoTools.monitor_seo_changes,
      },
      publish_article: {
        params: "{content_id}, the id of an approved draft saved by draft_seo_article",
        run: marketingTools.publish_article,
        public: true,
      },
      check_sent_articles: {
        params: "{} to check whether articles already sent to the website as drafts are live yet. It sends and changes nothing on the website",
        run: marketingTools.check_sent_articles,
        reportOnly: true,
      },
      ingest_product_surface: {
        params: "{url?, summary, title?} to index product facts into hybrid knowledge chunks",
        run: intelligenceTools.ingest_product_surface,
      },
      analyze_competitors: {
        params:
          "{keyword?, competitors?: [{name?, url}], own_url?, max_competitors? (1-5), max_pages_per_site? (1-8), format?: word|html|json} for a full competitor analysis (saved as Markdown; give format only when the task names another one): discovers direct competitors for the keyword from live search (skipping directories, marketplaces and media), crawls each site and the company's own site, and reports a feature matrix, gaps, SERP page-type consensus, on-page SEO and content quality, saved as a document and downloadable report. Give a buying keyword (e.g. 'uber clone app development') and/or known competitor URLs",
        run: intelligenceTools.analyze_competitors,
      },
      monitor_competitors: {
        params: "{} to re-check every tracked competitor, or {name, domain, url?, summary?} for one; reports what changed (headings added/removed) since the last snapshot",
        run: intelligenceTools.monitor_competitors,
      },
      mine_market_reviews: {
        params: "{competitor_name, themes?: string[]} to collect public review evidence (G2, Capterra, Trustpilot, Clutch) for a competitor and log buyer switch-signal themes",
        run: intelligenceTools.mine_market_reviews,
      },
      synthesize_market_gaps: {
        params: "{} to draft gaps from the saved research, or {gaps: [{job_statement, segment, importance (1-10), satisfaction (1-10), search_keyword?}]}; ranked by ODI score",
        run: intelligenceTools.synthesize_market_gaps,
      },
      propose_messaging_house: {
        params: "{} to draft it from the top market gaps and saved research, or {title, body, claims?: [{claim_text, metric_value?, source_ref}]}",
        run: intelligenceTools.propose_messaging_house,
      },
      define_kpi_tree: {
        params: "{nodes: [{name, metric, driver_type, target_value?}]} where driver_type is north_star, breadth, depth, frequency or quality",
        run: intelligenceTools.define_kpi_tree,
      },
      web_search: {
        params: "{query, max_results?} for live multi-engine web search (returns titles, URLs and snippets)",
        run: intelligenceTools.web_search,
      },
      crawl_website: {
        params: "{url, max_pages? (1-25), max_depth? (0-3)} to crawl a public site (robots.txt and sitemap aware) and save page titles, headings, main content, CTAs, page types and tech stack",
        run: intelligenceTools.crawl_website,
      },
      deep_research: {
        params: "{topic, competitor_urls?: string[], format?: word|html|json} for multi-query search + crawl synthesis. The report is saved as Markdown; give format only when the task names another one",
        run: intelligenceTools.deep_research,
      },
      expand_keywords: {
        params:
          "{seed, max? (20-500)} to build a keyword universe from a seed phrase (e.g. 'lab report analysis software'): free autocomplete (seed, question/comparison/price modifiers, seed + a..z) plus search suggestions, deduped, each tagged question, comparison, commercial, informational or local and clustered by head term. No search volumes",
        run: intelligenceSignalTools.expand_keywords,
      },
      track_competitor_pricing: {
        params:
          "{url or domain, name?, history?: true} to find a competitor's pricing page and extract plan prices (JSON-LD, microdata, or visible text), diffed against the last check (new/removed plans, % price changes); history: true also reads up to 6 Wayback Machine captures. Says so when prices are rendered by JavaScript",
        run: intelligenceSignalTools.track_competitor_pricing,
      },
      detect_site_changes: {
        params:
          "{domain?} or {domains?: string[]}, default every tracked competitor, to diff each site's XML sitemap since the last check: new, removed and updated (lastmod) URLs grouped by section (/blog, /pricing, ...)",
        run: intelligenceSignalTools.detect_site_changes,
      },
      content_gap_analysis: {
        params:
          "{our_domain, competitor_domains?: string[], min_competitors? (default 2)} to list topics (words/phrases from URL slugs) that at least 2 competitor sitemaps cover and the company's sitemap does not; competitors default to the tracked ones",
        run: intelligenceSignalTools.content_gap_analysis,
      },
      monitor_news_and_mentions: {
        params:
          "{query, days? (1-90, default 30)} where query is a brand or competitor name, to collect news mentions from Google News RSS and GDELT, dedupe them, and report daily volume, spike days (z-score vs trailing 7-day mean), top sources and articles new since the last check",
        run: intelligenceSignalTools.monitor_news_and_mentions,
      },
      listen_community: {
        params:
          "{query, days? (1-365, default 30)} to find Hacker News stories and comments (and Reddit posts when REDDIT_CLIENT_ID/SECRET are set) mentioning the query, with weekly volume and the top threads by points + comments",
        run: intelligenceSignalTools.listen_community,
      },
      hiring_signals: {
        params:
          "{url or domain, name?} or {ats: greenhouse|lever|ashby, token} to read a company's open roles from its public job board: counts by department and location, remote share, AI/sales/enterprise keyword hits, and roles opened/closed since the last check. Says so when no public board is found",
        run: intelligenceSignalTools.hiring_signals,
      },
      report_meta_ads: {
        params:
          "{} to report the last 7 full days of Meta (Facebook and Instagram) ad results against the 7 days before. Read-only: it cannot change ads",
        run: report_meta_ads,
        reportOnly: true,
      },
    },
  },
  sales: {
    name: "Sales",
    summary: "pipeline: contacts, lead scoring, deal stages on evidence, outreach, discount offers",
    role:
      "You are the Sales agent. You move deals only on evidence of what the buyer did, and only add contacts with a consent basis.",
    customerFacing: true,
    tools: {
      score_lead: {
        params:
          "{contact, product_type?, budget_usd?, launch_within_days?, intent?} where contact is the email, name or company, product_type is what they need, in their words, and intent is discovery_call, quote_request or demo_view",
        run: salesTools.score_lead,
      },
      add_contact: {
        params:
          "{email, name, company?, role?, consent_basis, source_url?} where consent_basis is opted_in, inbound, customer or published_work_email (that one needs source_url)",
        run: salesTools.add_contact,
      },
      update_deal_stage: {
        params:
          "{deal_id, stage, evidence, lost_reason?} where deal_id is the deal id or the buyer's email or company, stage is contacted, conversation, discovery, proposal, closed_won or closed_lost, evidence says what the buyer did, and lost_reason is price, timing, competitor, no_decision or no_fit",
        run: salesTools.update_deal_stage,
      },
      draft_outreach: { params: "{lead_name, channel}", run: salesTools.draft_outreach },
      offer_discount: {
        params: "{lead_name, amount_usd}, where amount_usd is the exact discount in US dollars mentioned in the task",
        run: salesTools.offer_discount,
      },
    },
  },
} satisfies Record<string, DepartmentDef>;

export type DepartmentId = keyof typeof REGISTRY;
export const DEPARTMENT_IDS = Object.keys(REGISTRY) as [DepartmentId, ...DepartmentId[]];
export const departmentDef = (id: DepartmentId): DepartmentDef => REGISTRY[id];

// Executives write owners freely ("support", "Support team", "Legal & Compliance");
// match on the id or the first word of the department's name.
export function departmentFor(owner: string): DepartmentId | null {
  const o = ` ${owner.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return (
    DEPARTMENT_IDS.find(
      (id) =>
        o.includes(` ${id.replace(/_/g, " ")} `) ||
        o.includes(` ${REGISTRY[id].name.toLowerCase().split(/[^a-z0-9]+/)[0]} `),
    ) ?? null
  );
}
