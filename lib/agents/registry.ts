import { marketingTools } from "@/lib/tools/marketing";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { salesTools } from "@/lib/tools/sales";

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
  tools: Record<string, { params: string; run: ToolFn; public?: true }>;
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
      "You are the Marketing agent, responsible for bringing in leads and for the brand. Search brings most leads, so favour SEO work that targets buying searches and sends readers to a product page or a discovery call.",
    customerFacing: true,
    tools: {
      draft_social_post: { params: "{platform, topic}", run: marketingTools.draft_social_post },
      draft_newsletter: { params: "{topic, audience}", run: marketingTools.draft_newsletter },
      draft_press_release: { params: "{headline}", run: marketingTools.draft_press_release },
      draft_community_reply: {
        params: "{thread, question}, where thread is the community channel or thread and question is what was asked",
        run: marketingTools.draft_community_reply,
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
          "{keyword, product_url?, product_name?, angle?} where keyword is the search phrase to rank for (prefer buying searches such as 'uber clone script' or 'cost to build a food delivery app'), product_url is the company page readers should go to, and angle is an optional slant",
        run: marketingTools.draft_seo_article,
      },
      plan_seo_refresh: {
        params: "{url, keyword?} where url is an existing page on the company website to improve and keyword is the search it should rank for",
        run: marketingTools.plan_seo_refresh,
      },
      publish_article: {
        params: "{content_id}, the id of an approved draft saved by draft_seo_article",
        run: marketingTools.publish_article,
        public: true,
      },
      ingest_product_surface: {
        params: "{url?, summary, title?} to index product facts into hybrid knowledge chunks",
        run: intelligenceTools.ingest_product_surface,
      },
      monitor_competitors: {
        params: "{name, domain, url?, summary?} to track competitor changes via content hash",
        run: intelligenceTools.monitor_competitors,
      },
      mine_market_reviews: {
        params: "{competitor_name, themes[]} to log buyer switch-signals from reviews",
        run: intelligenceTools.mine_market_reviews,
      },
      synthesize_market_gaps: {
        params: "{gaps: [{job_statement, segment, importance, satisfaction, search_keyword?}]} ranked by ODI score",
        run: intelligenceTools.synthesize_market_gaps,
      },
      propose_messaging_house: {
        params: "{title, body, claims?: [{claim_text, metric_value?, source_ref}]}",
        run: intelligenceTools.propose_messaging_house,
      },
      define_kpi_tree: {
        params: "{nodes: [{name, metric, driver_type, target_value?}]}",
        run: intelligenceTools.define_kpi_tree,
      },
      web_search: {
        params: "{query, max_results?} for live multi-engine web research",
        run: intelligenceTools.web_search,
      },
      crawl_website: {
        params: "{url, max_pages?, max_depth?} for compliant public website crawling",
        run: intelligenceTools.crawl_website,
      },
      deep_research: {
        params: "{topic, competitor_urls?: string[]} for multi-query search + crawl synthesis",
        run: intelligenceTools.deep_research,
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
          "{contact, product_type?, budget_usd?, launch_within_days?, intent?} where contact is the email, name or company, product_type is what they want built (e.g. Uber clone, food delivery app, custom SaaS), and intent is discovery_call, quote_request or demo_view",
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
