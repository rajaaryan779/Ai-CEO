import { NextResponse } from "next/server";
import { z } from "zod";
import { editDraft } from "@/lib/marketing/draft-actions";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

const Change = z
  .object({ body: z.string().max(20_000).optional(), opening: z.string().max(200).optional() })
  .refine((c) => (c.body === undefined) !== (c.opening === undefined), { message: "send either the text or an opening line" });

// The founder's own edit to a draft. It goes back to "draft", so it is approved again before anything goes out.
async function handlePatch(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Change.safeParse(await request.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    return NextResponse.json({ error: parsed.error?.issues[0]?.message ?? "invalid request" }, { status: 400 });
  }
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    const result = await editDraft(business.id, id, parsed.data);
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.error }, { status: result.status });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const PATCH = guarded(handlePatch);
