import { isLive } from "../meta-ads/source.ts";

export type BotModelTier = "haiku" | "sonnet" | "opus";
export type BotWorkStatus = "working" | "awaiting" | "queued" | "idle" | "paused";
export type BotDeskAnimation = "researching" | "typing" | "designing" | "scheduling" | "publishing" | "analyzing";

export type MarketingBotDef = {
  id: string;
  name: string;
  title: string;
  roleSummary: string;
  color: string;
  animation: BotDeskAnimation;
  deskZone: string;
  defaultModelTier: BotModelTier;
  defaultDailyBudgetUsd: number;
  defaultTools: string[];
  defaultHandoffTargets: string[];
  inputs: string;
  outputs: string;
};

export const DEFAULT_CHANNEL_CAPS: Record<string, number> = {
  linkedin: 2,
  x: 2,
  instagram: 2,
  blog: 1,
  newsletter: 1,
};

export const MARKETING_BOTS: MarketingBotDef[] = [
  {
    id: "intel",
    name: "Intelligence Bot",
    title: "Market & Product Analyst",
    roleSummary: "Competitor analysis (SERP discovery, crawl, feature matrix, gaps), competitor diffs, pricing, sitemap & hiring signals, keyword universe, content gaps, news & community mentions, buyer reviews, ODI market gaps & Claims Library.",
    color: "#e11d48",
    animation: "researching",
    deskZone: "Intelligence Desk",
    defaultModelTier: "sonnet",
    defaultDailyBudgetUsd: 1.5,
    defaultTools: [
      "analyze_competitors",
      "web_search",
      "crawl_website",
      "deep_research",
      "ingest_product_surface",
      "monitor_competitors",
      "mine_market_reviews",
      "synthesize_market_gaps",
      "propose_messaging_house",
      "define_kpi_tree",
      "expand_keywords",
      "track_competitor_pricing",
      "detect_site_changes",
      "content_gap_analysis",
      "monitor_news_and_mentions",
      "listen_community",
      "hiring_signals",
    ],
    defaultHandoffTargets: ["seo", "creative"],
    inputs: "Company profile, competitor URLs, buyer reviews",
    outputs: "ODI-ranked market gaps, Messaging House, Claims Library",
  },
  {
    id: "seo",
    name: "SEO / GEO / AEO Bot",
    title: "Search & AI Visibility Specialist",
    roleSummary: "Audits the site, maps buying searches to pages, checks AI answers, and drafts articles, schema and refresh plans.",
    color: "#f97316",
    animation: "typing",
    deskZone: "SEO / GEO Lab",
    defaultModelTier: "sonnet",
    defaultDailyBudgetUsd: 2.0,
    defaultTools: [
      "audit_technical_seo",
      "check_page_speed",
      "score_ai_readiness",
      "search_console_report",
      "map_keywords",
      "check_rankings",
      "probe_ai_citations",
      "scan_brand_mentions",
      "check_content_quality",
      "create_content_brief",
      "suggest_internal_links",
      "generate_schema",
      "generate_llms_txt",
      "monitor_seo_changes",
      "draft_seo_article",
      "plan_seo_refresh",
    ],
    defaultHandoffTargets: ["creative", "publisher"],
    inputs: "Company website, buying keywords, market gaps from the Intelligence Bot",
    outputs: "SEO audits, keyword maps, content briefs, GEO/AEO-scored drafts, JSON-LD",
  },
  {
    id: "creative",
    name: "Content & Creative Bot",
    title: "Copywriter & Visual Designer",
    roleSummary: "Writes social posts, carousels with slide images, newsletters, press releases & community replies from company facts, and turns articles into posts.",
    color: "#ec4899",
    animation: "designing",
    deskZone: "Creative Studio",
    defaultModelTier: "sonnet",
    defaultDailyBudgetUsd: 1.5,
    defaultTools: ["draft_social_post", "draft_carousel", "repurpose_content", "draft_newsletter", "draft_press_release", "draft_community_reply"],
    defaultHandoffTargets: ["scheduler"],
    inputs: "Messaging House, Claims Library, SEO briefs",
    outputs: "Fact-checked drafts and slide images, ready for review",
  },
  {
    id: "scheduler",
    name: "Planner & Scheduler Bot",
    title: "Campaign Calendar Coordinator",
    roleSummary: "Plans the content calendar, gives drafts free slots within channel caps, adds GA4 UTM links & flags gaps.",
    color: "#8b5cf6",
    animation: "scheduling",
    deskZone: "Planner Hub",
    defaultModelTier: "haiku",
    defaultDailyBudgetUsd: 0.75,
    defaultTools: ["plan_content_calendar", "schedule_content", "review_calendar"],
    defaultHandoffTargets: ["publisher"],
    inputs: "Saved drafts, channel caps, business time zone",
    outputs: "Sequenced calendar slots + GA4-aligned UTM links",
  },
  {
    id: "publisher",
    name: "Social & CMS Publisher",
    title: "Multi-Channel Distribution Bot",
    roleSummary: "Publishes approved articles to WordPress or a custom website, posts to LinkedIn and sends newsletters by email.",
    color: "#14b8a6",
    animation: "publishing",
    deskZone: "Publish Terminal",
    defaultModelTier: "haiku",
    defaultDailyBudgetUsd: 0.75,
    defaultTools: ["publish_article", "check_sent_articles", "publish_social_post", "send_newsletter", "reply_in_community"],
    defaultHandoffTargets: ["analytics"],
    inputs: "Founder-approved content_items + Policy & Claims Gate pass",
    outputs: "Articles, LinkedIn posts and newsletters that went out",
  },
  {
    id: "analytics",
    name: "Meta Ads & Analytics Bot",
    title: "Growth Attribution & Paid Media Bot",
    roleSummary: "Reads Meta ad results, compares weeks and flags tired ads. Read-only: it can't change ads or spend.",
    color: "#f59e0b",
    animation: "analyzing",
    deskZone: "Ads & Analytics Command",
    defaultModelTier: "sonnet",
    defaultDailyBudgetUsd: 1.5,
    defaultTools: ["report_meta_ads"],
    defaultHandoffTargets: ["intel", "seo"],
    inputs: "Meta ad results (Insights)",
    outputs: "Weekly ad report with suggestions",
  },
];

const TOOL_TO_BOT = new Map<string, string>();
for (const bot of MARKETING_BOTS) {
  for (const t of bot.defaultTools) TOOL_TO_BOT.set(t, bot.id);
}

// Bots the CEO may assign work to: those with tools, and the ads bot only once a real
// account is connected (its report fails without one, and sample results never reach the CEO).
export function botsForCeo(env: Record<string, string | undefined>): MarketingBotDef[] {
  return MARKETING_BOTS.filter((b) => b.defaultTools.length > 0 && (b.id !== "analytics" || isLive(env)));
}

// The bot that owns a built-in tool, or null for tools no bot owns (MCP tools).
export function botForTool(toolName: string): string | null {
  return TOOL_TO_BOT.get(toolName) ?? null;
}

// A task belongs to a bot by its bot_id; only tasks without one fall back to
// matching the bot's tools or name in the description.
export function isBotTask(bot: MarketingBotDef, task: { description: string; bot_id?: string | null }): boolean {
  if (task.bot_id) return task.bot_id === bot.id;
  const desc = task.description.toLowerCase();
  return bot.defaultTools.some((tool) => desc.includes(tool.replace(/_/g, " ")) || desc.includes(tool)) ||
    desc.includes(bot.id) ||
    desc.includes(bot.name.toLowerCase());
}

export function deriveBotStatus(
  bot: MarketingBotDef,
  tasks: Array<{ status: string; description: string; bot_id?: string | null }>,
  enabled: boolean,
): BotWorkStatus {
  if (!enabled) return "paused";
  const matching = tasks.filter((t) => isBotTask(bot, t));
  if (matching.some((t) => t.status === "running")) return "working";
  if (matching.some((t) => t.status === "needs_approval")) return "awaiting";
  if (matching.some((t) => t.status === "queued")) return "queued";
  return "idle";
}
