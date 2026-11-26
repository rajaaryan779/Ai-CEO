import { NextResponse } from "next/server";
import { ingestKpis } from "@/lib/kpis/ingest";

// ponytail: no login check, same as every other dashboard route today.
// Gate it with the rest once Supabase Auth lands (STEVE_PLAN.md 2.9).
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await ingestKpis(body?.points, body?.source === "csv" ? "csv" : "manual");
  return NextResponse.json(result.body, { status: result.status });
}
