import { NextResponse } from "next/server";
import { firstBusinessId, moveDeal, SalesError } from "@/lib/sales/pipeline";

// POST {stage, evidence?, lost_reason?}: a person moves a deal from the Pipeline page.
// A refusal from the exit criteria comes back as a 422 with the plain reason.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await moveDeal(await firstBusinessId(), id, body, "human"));
  } catch (err) {
    const status = err instanceof SalesError ? err.status : 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}
