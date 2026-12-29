import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { guarded } from "@/lib/auth/guard";

const QuerySchema = z.object({
  q: z.string().trim().min(1, "q is required").max(2000),
  agent_key: z.string().trim().min(1).max(80).optional(),
  department: z.string().trim().min(1).max(60).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

async function handleGet(request: Request) {
  const sp = new URL(request.url).searchParams;
  const parsed = QuerySchema.safeParse({
    q: sp.get("q") ?? "",
    agent_key: sp.get("agent_key") || undefined,
    department: sp.get("department") || undefined,
    limit: sp.get("limit") || undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid query" }, { status: 400 });
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    const result = await retrieveKnowledge({
      businessId: business.id,
      query: parsed.data.q,
      agentKey: parsed.data.agent_key,
      department: parsed.data.department,
      limit: parsed.data.limit,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const GET = guarded(handleGet);
