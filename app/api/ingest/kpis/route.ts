import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ingestKpis } from "@/lib/kpis/ingest";

// The link outside tools (Zapier, Make, n8n, a cron job) send KPI numbers to.
// Accepts one point, an array of points, or { points: [...] }.
export async function POST(request: Request) {
  const expected = process.env.INGEST_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { error: "KPI intake is off: set INGEST_TOKEN in the server environment" },
      { status: 503 },
    );
  }

  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const digest = (s: string) => createHash("sha256").update(s).digest();
  if (!timingSafeEqual(digest(given), digest(expected))) {
    return NextResponse.json({ error: "missing or wrong token" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const result = await ingestKpis(body?.points ?? body, "webhook");
  return NextResponse.json(result.body, { status: result.status });
}
