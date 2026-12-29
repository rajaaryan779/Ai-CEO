import { getSupabase } from "@/lib/supabase/server";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { intelligenceSignalTools } from "@/lib/tools/intelligence-signals";
import { seoTools } from "@/lib/tools/seo";
import { parseProfile } from "@/lib/company/profile";
import {
  MONITOR_STATE_EVENT,
  PRICING_CAP,
  dataProblems,
  monitorDue,
  monitoringPlan,
  subjectOf,
  summarizeRun,
  type MonitorCall,
  type MonitorOutcome,
  type MonitorState,
} from "@/lib/intelligence/monitoring";

// The checks are model-free: crawler, sitemaps, pricing HTML, Google News RSS + GDELT, and our own key pages.
const TOOLS = {
  monitor_competitors: intelligenceTools.monitor_competitors,
  detect_site_changes: intelligenceSignalTools.detect_site_changes,
  track_competitor_pricing: intelligenceSignalTools.track_competitor_pricing,
  monitor_news_and_mentions: intelligenceSignalTools.monitor_news_and_mentions,
  monitor_seo_changes: seoTools.monitor_seo_changes,
};

async function planStep(businessId: string): Promise<{ paused: boolean; calls: MonitorCall[] }> {
  const supabase = getSupabase();
  const { data: business } = await supabase.from("businesses").select("name, status, profile").eq("id", businessId).maybeSingle();
  if (!business || business.status === "paused") return { paused: true, calls: [] };
  const { data: comps } = await supabase
    .from("competitors")
    .select("domain")
    .eq("business_id", businessId)
    .not("domain", "is", null)
    .order("created_at", { ascending: false })
    .limit(PRICING_CAP * 2);
  const profile = parseProfile(business.profile);
  return { paused: false, calls: monitoringPlan((comps ?? []).map((c) => String(c.domain)), business.name as string, profile.ok ? profile.profile.website : null) };
}

// Never throws, so a failed check is recorded once instead of retried.
async function runCheckStep(businessId: string, call: MonitorCall): Promise<MonitorOutcome> {
  const subject = subjectOf(call);
  try {
    // No task: scheduled runs belong to no objective (these tools only need businessId).
    const r = await TOOLS[call.tool](call.params, { businessId, taskId: "" });
    return { tool: call.tool, subject, ok: true, summary: r.summary, problems: dataProblems(r.data) };
  } catch (err) {
    return { tool: call.tool, subject, ok: false, summary: err instanceof Error ? err.message : String(err) };
  }
}

async function reportStep(businessId: string, trigger: string, outcomes: MonitorOutcome[]): Promise<string> {
  const supabase = getSupabase();
  const summary = summarizeRun(outcomes);
  await supabase.from("events").insert({
    business_id: businessId,
    agent: "marketing",
    type: "intelligence_refresh",
    payload: { trigger, summary, results: outcomes },
  });
  // The CEO's next plan reads the latest department reports (lib/agents/ceo.ts).
  if (outcomes.length) {
    await supabase.from("events").insert({
      business_id: businessId,
      agent: "marketing",
      type: "department_report_to_ceo",
      payload: { from_department: "marketing", bot_id: "intel", tool: "scheduled_monitoring", summary, data: { trigger, results: outcomes } },
    });
  }
  return summary;
}

/**
 * One model-free monitoring pass: competitor homepages, sitemaps, pricing
 * (up to PRICING_CAP competitors) and news for the business name. Skipped while
 * the business is paused. Logs intelligence_refresh and reports to the CEO.
 */
export async function refreshIntelligenceWorkflow(businessId: string, trigger: "manual" | "scheduled" = "manual") {
  const plan = await planStep(businessId);
  if (plan.paused) return { businessId, skipped: "paused" as const };
  const outcomes: MonitorOutcome[] = [];
  for (const call of plan.calls) outcomes.push(await runCheckStep(businessId, call));
  const summary = await reportStep(businessId, trigger, outcomes);
  return { businessId, summary };
}

// Daily monitoring, called by the sweep (lib/jobs/sweep.ts): runs when it is on and a day has passed.
export async function runMonitoringIfDue(businessId: string): Promise<boolean> {
  const latest = (type: string) =>
    getSupabase().from("events").select("payload, created_at").eq("business_id", businessId).eq("type", type).order("created_at", { ascending: false }).limit(1);
  const [{ data: state }, { data: last }] = await Promise.all([
    latest(MONITOR_STATE_EVENT).maybeSingle(),
    latest("intelligence_refresh").eq("payload->>trigger", "scheduled").maybeSingle(),
  ]);
  if (!monitorDue(state?.payload as MonitorState, state?.created_at ?? null, last?.created_at ?? null)) return false;
  await refreshIntelligenceWorkflow(businessId, "scheduled");
  return true;
}
