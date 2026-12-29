import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { profileForUpdate } from "@/lib/company/profile";
import { readJsonObject } from "@/lib/api/guards";
import { guarded } from "@/lib/auth/guard";

const BasicsSchema = z.object({
  name: z.string({ error: "Company name is required" }).trim().min(1, { error: "Company name is required" }).max(100),
  type: z.string({ error: "Industry is required" }).trim().min(1, { error: "Industry is required" }).max(200),
  goal: z.string({ error: "Main goal is required" }).trim().min(1, { error: "Main goal is required" }).max(500),
});

// ponytail: no login check, same as every other dashboard route today.
// Gate it with the rest once Supabase Auth lands (STEVE_PLAN.md 2.9).
async function handlePut(request: Request) {
  const body = await readJsonObject(request);
  const basics = BasicsSchema.safeParse(body);
  if (!basics.success) {
    return NextResponse.json({ error: basics.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const parsed = profileForUpdate(body.profile);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, name, type, goal, profile")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const before: Record<string, unknown> = { ...business.profile, name: business.name, type: business.type, goal: business.goal };
  const after: Record<string, unknown> = { ...(parsed.profile ?? business.profile), ...basics.data };
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );

  const { error } = await supabase
    .from("businesses")
    .update(parsed.profile ? { ...basics.data, profile: parsed.profile } : basics.data)
    .eq("id", business.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (changed.length) {
    await supabase.from("events").insert({
      business_id: business.id,
      agent: "system",
      type: "company_profile_updated",
      payload: { changed },
    });
  }
  return NextResponse.json({ changed });
}

export const PUT = guarded(handlePut);
