// The form a founder fills in to run one tool by hand on a bot's page. No server
// imports: the page and the API both read it (checked by bots.check.mjs).

export type ToolField = {
  name: string;
  label: string;
  // draft: pick one of the saved drafts in `drafts`. list: one per line; sites: one URL per line, sent as [{url}]; kpis: "name | metric | type | target" per line.
  type: "text" | "url" | "number" | "list" | "sites" | "kpis" | "select" | "checkbox" | "draft";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  options?: Array<{ value: string; label: string }>;
  drafts?: { kinds: string[]; statuses: string[]; unscheduled?: true };
};
export type ToolForm = {
  label: string;
  what: string;
  group: string;
  fields: ToolField[];
  // What must be set up first, shown before the founder runs it.
  needs?: "model" | "search_console" | "google_key" | "article_site" | "linkedin" | "email" | "community" | "meta_ads";
  minutes?: string;
};

const url = (label: string, extra: Partial<ToolField> = {}): ToolField => ({ name: "url", label, type: "url", placeholder: "https://…", ...extra });
const domain = (label = "Website", hint = "Leave empty for the company website"): ToolField => ({ name: "domain", label, type: "text", placeholder: "example.com", hint });
const fileFormat: ToolField = { name: "format", label: "Save as", type: "select", options: [{ value: "", label: "Markdown" }, { value: "word", label: "Word" }, { value: "html", label: "HTML" }, { value: "json", label: "JSON data" }] };
const platform = (values: string[]): ToolField => ({ name: "platform", label: "Channel", type: "select", options: values.map((v) => ({ value: v.toLowerCase(), label: v })) });
const topic: ToolField = { name: "topic", label: "Topic", type: "text", required: true };
const angle: ToolField = { name: "angle", label: "The one point to make", type: "text" };
// "approved" is here because a practice run leaves a draft approved, to send again once connected.
const toPublish = (kind: string, label: string): ToolField => ({ name: "content_id", label, type: "draft", required: true, drafts: { kinds: [kind], statuses: ["draft", "approved"] }, hint: "It waits for your approval on the Overview page before anything goes out" });
const days = (d: number): ToolField => ({ name: "days", label: "Days back", type: "number", placeholder: String(d) });

export const TOOL_FORMS: Record<string, ToolForm> = {
  // ---------- SEO / GEO / AEO Bot ----------
  audit_technical_seo: { label: "Audit the website", what: "Scores the site out of 100 and lists what to fix first.", group: "Site health", minutes: "1 to 2 min", fields: [domain(), { name: "max_pages", label: "Pages to read", type: "number", placeholder: "15" }] },
  check_page_speed: { label: "Check page speed", what: "Google's Core Web Vitals for one page, with the biggest savings.", group: "Site health", needs: "google_key", minutes: "about 1 min", fields: [url("Page", { hint: "Leave empty for the home page" })] },
  monitor_seo_changes: { label: "Check for SEO changes", what: "Compares key pages with last time: lost titles, noindex, errors, schema.", group: "Site health", minutes: "about 1 min", fields: [domain(), { name: "urls", label: "Pages to watch", type: "list", hint: "One per line. Leave empty to watch the main pages" }] },
  score_ai_readiness: { label: "Score AI readiness", what: "How ready pages are to be cited (GEO) and quoted (AEO) by AI answers.", group: "AI answers", minutes: "about 1 min", fields: [url("Page", { hint: "Leave empty for the main pages" }), { name: "keyword", label: "Search it targets", type: "text" }] },
  probe_ai_citations: { label: "Test AI citations", what: "Our own AI search engine answers buyer questions and shows which sites it cites, and why not yours. No key needed.", group: "AI answers", minutes: "1 to 3 min", fields: [{ name: "queries", label: "Buyer questions", type: "list", required: true, placeholder: "Which companies build taxi apps?", hint: "One per line, up to 5" }, domain(), { name: "ask_claude", label: "Also ask Claude (needs a working login)", type: "checkbox" }] },
  scan_brand_mentions: { label: "Find brand mentions", what: "Where the company is talked about outside its site, and where it is missing.", group: "AI answers", minutes: "1 to 2 min", fields: [{ name: "brand", label: "Brand name", type: "text", hint: "Leave empty for the company name" }, domain()] },
  generate_llms_txt: { label: "Build llms.txt", what: "A ready file that lists the main pages for AI tools.", group: "AI answers", minutes: "about 1 min", fields: [domain()] },
  map_keywords: { label: "Map keywords to pages", what: "Decides for each search: write, improve, merge or leave alone.", group: "Keywords", minutes: "1 to 2 min", fields: [{ name: "seed", label: "Topic", type: "text", placeholder: "taxi app development", hint: "Finds related searches by itself" }, { name: "keywords", label: "Or your own searches", type: "list", hint: "One per line" }, domain()] },
  check_rankings: { label: "Check rankings", what: "Our position for each search, compared with last time.", group: "Keywords", minutes: "under 1 min", fields: [{ name: "keywords", label: "Searches", type: "list", hint: "One per line. Leave empty to re-check the saved list" }, domain()] },
  search_console_report: { label: "Search Console report", what: "Real Google clicks: pages losing traffic and searches within reach.", group: "Keywords", needs: "search_console", fields: [days(28)] },
  create_content_brief: { label: "Create a content brief", what: "Reads the top pages and says what ours must cover.", group: "Content", minutes: "1 to 2 min", fields: [{ name: "keyword", label: "Search to win", type: "text", required: true, placeholder: "uber clone app" }, domain()] },
  draft_seo_article: { label: "Draft an article", what: "Writes an article from the brief and company facts, scored and saved as a draft.", group: "Content", needs: "model", minutes: "2 to 4 min", fields: [{ name: "keyword", label: "Search to win", type: "text", required: true }, { name: "product_url", label: "Page to send readers to", type: "url" }, { name: "product_name", label: "Product name", type: "text" }, { name: "angle", label: "Angle", type: "text", placeholder: "For founders on a small budget" }] },
  plan_seo_refresh: { label: "Plan a page refresh", what: "Measures a page's weak points and writes the changes to make.", group: "Content", needs: "model", minutes: "1 to 3 min", fields: [url("Page on our website", { required: true }), { name: "keyword", label: "Search it should rank for", type: "text" }] },
  check_content_quality: { label: "Check content quality", what: "Claims without a source, stock phrases and long sentences on a page.", group: "Content", minutes: "under 1 min", fields: [url("Page", { required: true })] },
  suggest_internal_links: { label: "Suggest internal links", what: "Finds our pages that mention a topic but do not link to its page.", group: "Content", minutes: "1 to 2 min", fields: [url("Page that needs links", { required: true }), { name: "keyword", label: "Phrase to look for", type: "text" }] },
  generate_schema: { label: "Generate schema", what: "JSON-LD for a page, from facts on that page only.", group: "Content", minutes: "under 1 min", fields: [url("Page", { required: true }), { name: "type", label: "Page type", type: "select", options: [{ value: "", label: "Detect" }, { value: "article", label: "Article" }, { value: "service", label: "Service" }, { value: "page", label: "Other page" }] }] },

  // ---------- Intelligence Bot ----------
  analyze_competitors: { label: "Analyse competitors", what: "Finds direct rivals for a search and compares features, SEO and gaps.", group: "Competitors", minutes: "1 to 3 min", fields: [{ name: "keyword", label: "Buying search", type: "text", placeholder: "taxi app development company" }, { name: "competitors", label: "Known competitors", type: "sites", hint: "One website per line" }, { name: "own_url", label: "Our website", type: "url" }, fileFormat] },
  monitor_competitors: { label: "Re-check competitors", what: "What changed on every tracked competitor's site since last time.", group: "Competitors", minutes: "1 to 2 min", fields: [] },
  track_competitor_pricing: { label: "Track pricing", what: "Reads a competitor's plan prices and compares with last time.", group: "Competitors", minutes: "under 1 min", fields: [{ ...domain("Competitor website", ""), required: true }, { name: "history", label: "Also read old versions (Wayback Machine)", type: "checkbox" }] },
  detect_site_changes: { label: "Detect new pages", what: "Pages competitors added, removed or updated.", group: "Competitors", minutes: "about 1 min", fields: [domain("Competitor website", "Leave empty for every tracked competitor")] },
  content_gap_analysis: { label: "Find content gaps", what: "Topics several competitors cover and we do not.", group: "Competitors", minutes: "1 to 2 min", fields: [{ name: "our_domain", label: "Our website", type: "text", required: true, placeholder: "example.com" }, { name: "competitor_domains", label: "Competitors", type: "list", hint: "One per line. Leave empty for the tracked ones" }] },
  hiring_signals: { label: "Read hiring signals", what: "A company's open roles by team and place.", group: "Competitors", minutes: "under 1 min", fields: [{ ...domain("Company website", ""), required: true }] },
  mine_market_reviews: { label: "Mine reviews", what: "What buyers praise and complain about.", group: "Market", minutes: "about 1 min", fields: [{ name: "competitor_name", label: "Competitor", type: "text", required: true }, { name: "themes", label: "Themes to look for", type: "list" }] },
  monitor_news_and_mentions: { label: "Scan the news", what: "Press mentions, with unusual days marked.", group: "Market", minutes: "about 1 min", fields: [{ name: "query", label: "Brand or topic", type: "text", required: true }, days(30)] },
  listen_community: { label: "Listen to communities", what: "Hacker News threads (and Reddit when connected).", group: "Market", minutes: "under 1 min", fields: [{ name: "query", label: "Brand or topic", type: "text", required: true }, days(30)] },
  expand_keywords: { label: "Expand keywords", what: "Every phrase people type around a topic, grouped by intent.", group: "Market", minutes: "about 1 min", fields: [{ name: "seed", label: "Topic", type: "text", required: true }] },
  deep_research: { label: "Research a topic", what: "Searches, reads sites and writes a sourced report.", group: "Research", needs: "model", minutes: "1 to 3 min", fields: [{ name: "topic", label: "Topic", type: "text", required: true }, { name: "competitor_urls", label: "Sites to include", type: "list", hint: "One per line" }, fileFormat] },
  web_search: { label: "Search the web", what: "Live results from several engines.", group: "Research", minutes: "a few seconds", fields: [{ name: "query", label: "Search", type: "text", required: true }] },
  crawl_website: { label: "Read a website", what: "Saves the pages, headings, calls to action and tech used.", group: "Research", minutes: "about 1 min", fields: [url("Website", { required: true }), { name: "max_pages", label: "Pages to read", type: "number", placeholder: "10" }] },
  ingest_product_surface: { label: "Save product facts", what: "Adds what a product page says to the company knowledge.", group: "Strategy", minutes: "under 1 min", fields: [url("Product page"), { name: "summary", label: "Summary", type: "text", required: true }, { name: "title", label: "Title", type: "text" }] },
  synthesize_market_gaps: { label: "Rank market gaps", what: "Turns saved research into unmet needs, scored.", group: "Strategy", needs: "model", minutes: "about 1 min", fields: [] },
  propose_messaging_house: { label: "Propose messaging", what: "Positioning and sourced claims for your approval.", group: "Strategy", needs: "model", minutes: "about 1 min", fields: [] },
  define_kpi_tree: { label: "Define KPI tree", what: "Saves the numbers marketing is steered by.", group: "Strategy", fields: [{ name: "nodes", label: "KPIs", type: "kpis", required: true, placeholder: "Qualified leads | leads_month | north_star | 40", hint: "One per line: name | metric | type | target. Types: north_star, breadth, depth, frequency, quality" }] },

  // ---------- Content & Creative Bot ----------
  draft_social_post: { label: "Write a post", what: "One post for one channel, from company facts and approved claims.", group: "Social", needs: "model", minutes: "under 1 min", fields: [platform(["LinkedIn", "X", "Instagram", "Facebook"]), topic, angle, { name: "link", label: "Link to end with", type: "url" }] },
  draft_carousel: { label: "Make a carousel", what: "A swipeable post with a slide image for each point.", group: "Social", needs: "model", minutes: "under 1 min", fields: [platform(["LinkedIn", "Instagram"]), { name: "slides", label: "Slides (4 to 10)", type: "number", placeholder: "6" }, topic, angle] },
  repurpose_content: { label: "Turn an article into posts", what: "Takes the most useful idea from a saved article or newsletter and writes one post per channel.", group: "Social", needs: "model", minutes: "1 to 2 min", fields: [{ name: "content_id", label: "Article or newsletter", type: "draft", drafts: { kinds: ["article", "newsletter"], statuses: ["draft", "in_review", "approved", "published"] }, hint: "Leave empty for the newest one" }, { name: "platforms", label: "Channels", type: "list", placeholder: "linkedin", hint: "One per line. Leave empty for LinkedIn and X" }] },
  draft_newsletter: { label: "Write a newsletter", what: "One email with a subject line and one useful idea.", group: "Longer pieces", needs: "model", minutes: "under 1 min", fields: [topic, { name: "audience", label: "Readers", type: "text", placeholder: "all subscribers" }] },
  draft_press_release: { label: "Write a press release", what: "Uses only the facts you give and never invents a quote.", group: "Longer pieces", needs: "model", minutes: "under 1 min", fields: [{ name: "headline", label: "Headline", type: "text", required: true }, { name: "details", label: "Facts for this announcement", type: "text" }] },
  draft_community_reply: { label: "Answer a question", what: "A short, honest reply to a question someone asked in public.", group: "Longer pieces", needs: "model", minutes: "under 1 min", fields: [{ name: "question", label: "The question", type: "text", required: true }, { name: "thread", label: "Where it was asked", type: "text", placeholder: "general" }] },

  // ---------- Planner & Scheduler Bot ----------
  plan_content_calendar: { label: "Plan the calendar", what: "Picks topics for the coming days and queues a writing task for each. Nothing is written until you run them.", group: "Plan", needs: "model", minutes: "about 1 min", fields: [{ name: "theme", label: "Theme", type: "text" }, { name: "days", label: "Days to plan (7 to 30)", type: "number", placeholder: "14" }, { name: "posts_per_week", label: "Pieces a week (1 to 10)", type: "number", placeholder: "3" }, { name: "channels", label: "Channels", type: "list", placeholder: "linkedin", hint: "One per line. Leave empty for LinkedIn, blog and newsletter" }] },
  schedule_content: { label: "Give drafts a slot", what: "Puts drafts in the next free slots within each channel's daily limit. It never publishes.", group: "Schedule", minutes: "a few seconds", fields: [{ name: "content_id", label: "Draft", type: "draft", drafts: { kinds: ["social", "newsletter", "article"], statuses: ["draft"], unscheduled: true }, hint: "Leave empty for every draft without a slot" }, { name: "start_date", label: "First day", type: "text", placeholder: "2027-01-15" }, { name: "campaign", label: "Campaign name for tracking links", type: "text" }] },
  review_calendar: { label: "Review the calendar", what: "What is booked, overdue, over the limit or missing on each channel.", group: "Schedule", minutes: "a few seconds", fields: [{ name: "days", label: "Days ahead (7 to 60)", type: "number", placeholder: "14" }] },

  // ---------- Social & CMS Publisher ----------
  publish_article: { label: "Publish an article", what: "Sends an article to your WordPress or custom website after you approve it.", group: "Website", needs: "article_site", minutes: "under 1 min", fields: [toPublish("article", "Article")] },
  check_sent_articles: { label: "Check sent articles", what: "Whether articles sent to the website as drafts are live yet. Changes nothing there.", group: "Website", needs: "article_site", minutes: "under 1 min", fields: [] },
  publish_social_post: { label: "Publish a post", what: "Posts to LinkedIn after you approve it.", group: "Social and email", needs: "linkedin", minutes: "under 1 min", fields: [toPublish("social", "Post")] },
  send_newsletter: { label: "Send a newsletter", what: "Emails subscribers who agreed to it, after you approve it.", group: "Social and email", needs: "email", minutes: "under 1 min", fields: [toPublish("newsletter", "Newsletter")] },
  reply_in_community: { label: "Post a community reply", what: "Posts a saved reply after you approve it.", group: "Social and email", needs: "community", minutes: "under 1 min", fields: [toPublish("community_reply", "Reply")] },

  // ---------- Meta Ads & Analytics Bot ----------
  report_meta_ads: { label: "Weekly ads report", what: "The last 7 full days of Facebook and Instagram ads against the 7 before, with tired ads marked. Read-only.", group: "Ads", needs: "meta_ads", minutes: "about 1 min", fields: [] },
};

// Form values to tool parameters. Empty fields are left out so each tool's own default applies.
export function formParams(form: ToolForm, values: Record<string, string | boolean>): { ok: true; params: Record<string, unknown> } | { ok: false; error: string } {
  const params: Record<string, unknown> = {};
  for (const f of form.fields) {
    const v = values[f.name];
    if (f.type === "checkbox") {
      if (v === true) params[f.name] = true;
      continue;
    }
    const text = typeof v === "string" ? v.trim() : "";
    if (!text) {
      if (f.required) return { ok: false, error: `${f.label} is needed` };
      continue;
    }
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const web = (s: string) => (/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (f.type === "number") {
      const n = Number(text);
      if (!Number.isFinite(n)) return { ok: false, error: `${f.label} must be a number` };
      params[f.name] = n;
    } else if (f.type === "list") params[f.name] = lines;
    else if (f.type === "sites") params[f.name] = lines.map((l) => ({ url: web(l) }));
    else if (f.type === "url") params[f.name] = web(text);
    else if (f.type === "kpis") {
      const nodes = lines.map((l) => l.split("|").map((x) => x.trim()));
      if (nodes.some((n) => n.length < 3 || !n[0] || !n[1])) return { ok: false, error: "Each KPI line needs: name | metric | type" };
      params[f.name] = nodes.map(([name, metric, driver_type, target]) => ({ name, metric, driver_type, ...(target ? { target_value: Number(target) } : {}) }));
    } else params[f.name] = text;
  }
  return { ok: true, params };
}
