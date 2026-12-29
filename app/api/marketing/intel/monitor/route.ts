import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { MONITOR_INTERVAL, MONITOR_STATE_EVENT } from "@/lib/intelligence/monitoring";
import { claimScheduledRun } from "@/lib/jobs/monitor";
import { guarded } from "@/lib/auth/guard";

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

async function handleGet() {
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

async function handlePost(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  try {
    if (body.action === "run") {
      if (business.status === "paused") return NextResponse.json({ error: "agents are paused — resume them first" }, { status: 400 });
      await enqueue({ kind: "monitor", businessId: business.id, trigger: "manual" });
      return NextResponse.json({ started: true });
    }
    if (body.action === "enable") {
      await setState(business.id, { enabled: true, loop_id: crypto.randomUUID() });
      // The first check runs now; lib/jobs/sweep.ts starts each daily one after it.
      await claimScheduledRun(business.id);
      await enqueue({ kind: "monitor", businessId: business.id, trigger: "scheduled" });
      return NextResponse.json({ enabled: true });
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

async function handleDelete() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    await setState(business.id, { enabled: false, loop_id: null });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
  return NextResponse.json({ enabled: false });
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);
