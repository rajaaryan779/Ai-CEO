import { NextResponse } from "next/server";
import { z } from "zod";
import { editDraft } from "@/lib/marketing/draft-actions";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

// Either the founder's own words (title and text) or one of the offered opening lines.
const Change = z.union([
  z.object({ title: z.string().trim().min(1).max(500), body: z.string().trim().min(1).max(100_000) }).strict(),
  z.object({ opening: z.string().min(1).max(200) }).strict(),
]);

// The founder's own edit of a draft. It goes back to "draft" and is checked again; the publish gate
// reads the new text before it can go out. A post waiting for approval or already live can't be
// changed here, so what was approved is what gets published.
async function handlePatch(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Change.safeParse(await request.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    return NextResponse.json({ error: "A draft needs a title and some text." }, { status: 400 });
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
