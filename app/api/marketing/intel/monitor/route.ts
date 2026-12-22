import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { MONITOR_INTERVAL, MONITOR_STATE_EVENT } from "@/lib/intelligence/monitoring";
import { intelligenceMonitorLoop, refreshIntelligenceWorkflow } from "@/workflows/intelligence";

// Intelligence Bot scheduled monitoring.
// GET: { enabled, interval, last_run }. POST {action: "run" | "enable" | "disable"}. DELETE = disable.

async function latestEvent(businessId: string, type: string) {
  const { data } = await getSupabase()
    .from("events")
    .select("payload, created_at")
    .eq("business_id", businessId)
    .eq("type", type)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function setState(businessId: string, payload: { enabled: boolean; loop_id: string | null }) {
  const { error } = await getSupabase()
    .from("events")
    .insert({ business_id: businessId, agent: "marketing", type: MONITOR_STATE_EVENT, payload });
  if (error) throw new Error(`could not save monitoring state: ${error.message}`);
}

export async function GET() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const [state, last] = await Promise.all([latestEvent(business.id, MONITOR_STATE_EVENT), latestEvent(business.id, "intelligence_refresh")]);
  const lastPayload = (last?.payload ?? {}) as { summary?: string; trigger?: string; results?: unknown[] };
  return NextResponse.json({
    enabled: (state?.payload as { enabled?: boolean } | undefined)?.enabled === true,
    interval: MONITOR_INTERVAL,
    last_run: last ? { at: last.created_at, trigger: lastPayload.trigger ?? null, summary: lastPayload.summary ?? null, results: lastPayload.results ?? [] } : null,
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  try {
    if (body.action === "run") {
      if (business.status === "paused") return NextResponse.json({ error: "agents are paused — resume them first" }, { status: 400 });
      const run = await start(refreshIntelligenceWorkflow, [business.id, "manual"]);
      return NextResponse.json({ started: true, runId: run.runId });
    }
    if (body.action === "enable") {
      // Recording the new loop first makes any older loop stale: it exits when it next wakes.
      const loopId = crypto.randomUUID();
      await setState(business.id, { enabled: true, loop_id: loopId });
      const run = await start(intelligenceMonitorLoop, [business.id, loopId]);
      return NextResponse.json({ enabled: true, runId: run.runId });
    }
    if (body.action === "disable") {
      await setState(business.id, { enabled: false, loop_id: null });
      return NextResponse.json({ enabled: false });
    }
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
  return NextResponse.json({ error: 'action must be "run", "enable" or "disable"' }, { status: 400 });
}

export async function DELETE() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    await setState(business.id, { enabled: false, loop_id: null });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
  return NextResponse.json({ enabled: false });
}
