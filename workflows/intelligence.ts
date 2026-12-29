import { sleep } from "workflow";
import { start } from "workflow/api";
import { getSupabase } from "@/lib/supabase/server";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { intelligenceSignalTools } from "@/lib/tools/intelligence-signals";
import { seoTools } from "@/lib/tools/seo";
import { parseProfile } from "@/lib/company/profile";
import {
  MONITOR_INTERVAL,
  MONITOR_STATE_EVENT,
  PRICING_CAP,
  dataProblems,
  isCurrentLoop,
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
  "use step";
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
  "use step";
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
  "use step";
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

async function isCurrentLoopStep(businessId: string, loopId: string): Promise<boolean> {
  "use step";
  const { data } = await getSupabase()
    .from("events")
    .select("payload")
    .eq("business_id", businessId)
    .eq("type", MONITOR_STATE_EVENT)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return isCurrentLoop(data?.payload as MonitorState, loopId);
}

/**
 * One model-free monitoring pass: competitor homepages, sitemaps, pricing
 * (up to PRICING_CAP competitors) and news for the business name. Skipped while
 * the business is paused. Logs intelligence_refresh and reports to the CEO.
 */
export async function refreshIntelligenceWorkflow(businessId: string, trigger: "manual" | "scheduled" = "manual") {
  "use workflow";
  const plan = await planStep(businessId);
  if (plan.paused) return { businessId, skipped: "paused" as const };
  const outcomes: MonitorOutcome[] = [];
  for (const call of plan.calls) outcomes.push(await runCheckStep(businessId, call));
  const summary = await reportStep(businessId, trigger, outcomes);
  return { businessId, summary };
}

/**
 * Daily monitoring, one run per day: check, monitor, sleep, then continue as a
 * fresh run (keeps each event log small). Only the loop named by the latest
 * intelligence_monitor event does any work; a disabled or replaced loop exits
 * the next time it wakes.
 */
export async function intelligenceMonitorLoop(businessId: string, loopId: string): Promise<{ stopped: true } | { continuedAs: string }> {
  "use workflow";
  if (!(await isCurrentLoopStep(businessId, loopId))) return { stopped: true };
  await refreshIntelligenceWorkflow(businessId, "scheduled");
  await sleep(MONITOR_INTERVAL);
  if (!(await isCurrentLoopStep(businessId, loopId))) return { stopped: true };
  const next = await start(intelligenceMonitorLoop, [businessId, loopId]);
  return { continuedAs: next.runId };
}
