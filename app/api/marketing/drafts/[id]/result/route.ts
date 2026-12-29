import { NextResponse } from "next/server";
import { z } from "zod";
import { saveResult } from "@/lib/marketing/draft-actions";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

const count = z.number().int().nonnegative().max(1_000_000_000);
const Result = z.object({ posted_at: z.string().max(40).optional(), views: count.nullable().optional(), interactions: count });

// How a post did, typed in by the founder. Posting hours are chosen from these.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Result.safeParse(await request.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    return NextResponse.json({ error: "enter whole numbers, and when it was posted" }, { status: 400 });
  }
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    const result = await saveResult(business.id, id, parsed.data);
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.error }, { status: result.status });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const POST = guarded(handlePost);
