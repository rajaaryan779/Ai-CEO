import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { TOOL_FORMS } from "@/lib/marketing/tool-forms";
import { botScopeFor } from "@/lib/agents/department";
import { getOrCreateDirectObjective } from "@/lib/agents/direct-objective";
import { parseProfile } from "@/lib/company/profile";
import { readJsonObject } from "@/lib/api/guards";
import { guarded } from "@/lib/auth/guard";
import { resolveSite } from "@/lib/connectors/article-site";
import { emailLive } from "@/lib/connectors/email";
import { resolveSource } from "@/lib/meta-ads/source";
import { htmlToText } from "@/lib/marketing/seo";

// Run one of a bot's tools by hand, and read the results.
// GET: recent runs and what is set up. GET ?task=<id>: one full result. POST {tool, params}: start a run.

type Ctx = { params: Promise<{ botId: string }> };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCORES = [
  { kind: "seo_audit", label: "Technical SEO", key: "score", unit: "/100", tool: "audit_technical_seo" },
  { kind: "seo_readiness", label: "GEO (cited by AI)", key: "geo", unit: "/100", tool: "score_ai_readiness" },
  { kind: "seo_readiness", label: "AEO (quoted by AI)", key: "aeo", unit: "/100", tool: "score_ai_readiness" },
  { kind: "seo_citations", label: "Picked by our AI search", key: "picked_pct", unit: "%", tool: "probe_ai_citations" },
] as const;

// "ok", "sample", or what is missing, in words the founder can act on.
function adsStatus(): string {
  try {
    return resolveSource(process.env).mode === "live" ? "ok" : "sample";
  } catch (err) {
    return (err as Error).message;
  }
}

function siteStatus(): string {
  try {
    return resolveSite(process.env) ? "ok" : "none";
  } catch (err) {
    return (err as Error).message;
  }
}

// The text of drafts a run saved, so a writing tool's result can be read in place.
async function savedText(businessId: string, data: Record<string, unknown>): Promise<string | null> {
  const drafts = Array.isArray(data.drafts) ? (data.drafts as Array<{ content_id?: unknown }>) : [];
  const ids = [data.content_id, ...drafts.map((d) => d?.content_id)].filter((id): id is string => typeof id === "string" && UUID_RE.test(id));
  if (!ids.length) return null;
  const { data: rows } = await getSupabase().from("content_items").select("id, kind, channel, title, body").eq("business_id", businessId).in("id", ids);
  return (rows ?? []).map((r) => `## ${r.title}\n\n${r.kind === "article" ? htmlToText(r.body) : r.body}`).join("\n\n---\n\n") || null;
}

async function seoScores(businessId: string, host: string | null) {
  let query = getSupabase()
    .from("intel_snapshots")
    .select("kind, subject, data, captured_at")
    .eq("business_id", businessId)
    .in("kind", ["seo_audit", "seo_readiness", "seo_citations"])
    .order("captured_at", { ascending: false })
    .limit(60);
  if (host) query = query.eq("subject", host);
  const { data } = await query;
  // Site-wide checks only: single pages are saved with their path.
  const rows = (data ?? []).filter((r) => !String(r.subject).includes("/"));
  return SCORES.map(({ kind, key, ...s }) => {
    const latest = rows.find((r) => r.kind === kind);
    const before = latest && rows.find((r) => r.kind === kind && r.subject === latest.subject && r.captured_at < latest.captured_at);
    const num = (r?: { data: unknown }) => { const v = (r?.data as Record<string, unknown> | undefined)?.[key]; return typeof v === "number" ? v : null; };
    return { ...s, value: num(latest), before: num(before || undefined), subject: latest?.subject ?? null, at: latest?.captured_at ?? null };
  });
}

async function handleGet(request: Request, context: Ctx) {
  const { botId } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const supabase = getSupabase();
  const taskId = new URL(request.url).searchParams.get("task");

  if (taskId) {
    if (!UUID_RE.test(taskId)) return NextResponse.json({ error: "bad task id" }, { status: 400 });
    const { data: task } = await supabase
      .from("tasks")
      .select("id, description, status, result, created_at, objectives!inner(business_id)")
      .eq("id", taskId)
      .eq("objectives.business_id", business.id)
      .maybeSingle();
    if (!task) return NextResponse.json({ error: "run not found" }, { status: 404 });
    const result = task.result as { summary?: string; reason?: string; data?: Record<string, unknown> } | null;
    const { report: ownReport, ...data } = result?.data ?? {};
    let report = typeof ownReport === "string" ? ownReport : null;
    // Intelligence tools save their write-up as a document; show that.
    if (!report && typeof data.document_id === "string") {
      const { data: doc } = await supabase.from("documents").select("body").eq("id", data.document_id).eq("business_id", business.id).maybeSingle();
      report = (doc?.body as string | undefined) ?? null;
    }
    if (!report) report = await savedText(business.id, data);
    return NextResponse.json({ id: task.id, description: task.description, status: task.status, created_at: task.created_at, summary: result?.summary ?? null, error: result?.reason ?? null, report, data });
  }

  const profile = parseProfile(business.profile);
  const website = profile.ok ? (profile.profile.website ?? null) : null;
  const host = website ? new URL(website).hostname.toLowerCase().replace(/^www\./, "") : null;
  const usesDrafts = MARKETING_BOTS.find((b) => b.id === botId)?.defaultTools.some((t) => TOOL_FORMS[t]?.fields.some((f) => f.type === "draft"));
  const [{ data: runs, error }, scores, { data: drafts }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, description, status, created_at, summary:result->>summary, error:result->>reason, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id)
      .eq("bot_id", botId)
      .order("created_at", { ascending: false })
      .limit(12),
    botId === "seo" ? seoScores(business.id, host) : Promise.resolve([]),
    usesDrafts
      ? supabase.from("content_items").select("id, kind, channel, title, status, scheduled_for").eq("business_id", business.id).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] }),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    runs: (runs ?? []).map((r) => ({ id: r.id, description: r.description, status: r.status, created_at: r.created_at, summary: r.summary, error: r.error })),
    scores,
    drafts: drafts ?? [],
    setup: {
      website,
      paused: business.status === "paused",
      search_console: Boolean(process.env.GSC_SERVICE_ACCOUNT_JSON?.trim()),
      google_key: Boolean(process.env.GOOGLE_API_KEY?.trim()),
      article_site: siteStatus(),
      linkedin: Boolean(process.env.LINKEDIN_ACCESS_TOKEN && process.env.LINKEDIN_AUTHOR_URN),
      email: emailLive(),
      meta_ads: adsStatus(),
      company: { name: business.name, type: business.type, goal: business.goal, profile: profile.ok ? profile.profile : {} },
    },
  });
}

async function handlePost(request: Request, context: Ctx) {
  const { botId } = await context.params;
  const body = await readJsonObject(request);
  const tool = typeof body.tool === "string" ? body.tool : "";
  const params = body.params && typeof body.params === "object" && !Array.isArray(body.params) ? (body.params as Record<string, unknown>) : {};
  const form = TOOL_FORMS[tool];
  const bot = MARKETING_BOTS.find((b) => b.id === botId);
  if (!bot || !form || !bot.defaultTools.includes(tool)) return NextResponse.json({ error: `${botId} has no tool "${tool}"` }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (business.status === "paused") return NextResponse.json({ error: "Agents are paused. Resume them first." }, { status: 409 });
  const scope = await botScopeFor(business.id, botId);
  if (!scope?.enabled) return NextResponse.json({ error: "This bot is paused. Turn it on in Settings." }, { status: 409 });
  if (scope.blocked.includes(tool)) return NextResponse.json({ error: "This tool is blocked in the bot's settings." }, { status: 409 });

  // Name the draft in the task, not its id.
  const named = { ...params };
  if (typeof params.content_id === "string") {
    const { data: item } = UUID_RE.test(params.content_id)
      ? await getSupabase().from("content_items").select("title").eq("id", params.content_id).eq("business_id", business.id).maybeSingle()
      : { data: null };
    if (!item) return NextResponse.json({ error: "That draft no longer exists. Pick another one." }, { status: 400 });
    named.content_id = item.title;
  }
  const about = Object.values(named).map((v) => (Array.isArray(v) ? v.map((x) => (typeof x === "object" ? ((x as { url?: string; name?: string } | null)?.url ?? (x as { name?: string } | null)?.name ?? "") : x)).join(", ") : String(v))).filter((v) => v && v !== "true").join(" · ").slice(0, 160);
  const { data: task, error } = await getSupabase()
    .from("tasks")
    .insert({ objective_id: await getOrCreateDirectObjective(business.id), agent: "marketing", bot_id: botId, delegated_by: "founder", description: `${form.label}${about ? `: ${about}` : ""}`, priority: "high", status: "queued" })
    .select("id, description, status, created_at")
    .single();
  if (error || !task) return NextResponse.json({ error: error?.message ?? "could not start the run" }, { status: 500 });
  try {
    await enqueue({ kind: "chosen_tool", taskId: task.id as string, tool, params });
  } catch (err) {
    const reason = `could not start: ${err instanceof Error ? err.message : String(err)}`;
    await getSupabase().from("tasks").update({ status: "failed", result: { ok: false, reason } }).eq("id", task.id);
    return NextResponse.json({ error: reason }, { status: 500 });
  }
  return NextResponse.json({ task });
}

export const GET = guarded(handleGet);

export const POST = guarded(handlePost);
