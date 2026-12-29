import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { isMaskedSecretPlaceholder } from "@/lib/marketing/connector-schemas";
import { discoverPlatformChannels } from "@/lib/marketing/channel-discovery";
import { guarded } from "@/lib/auth/guard";

const RequestSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  config: z.record(z.string(), z.unknown()).default({}),
});

async function handlePost(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid request" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.data.config)) {
    if (typeof v === "string") merged[k] = v.trim();
  }

  // Merge stored secret fields when the UI sends masked placeholders
  if (business) {
    try {
      const svc = getServiceSupabase();
      const { data } = await svc
        .from("department_connections")
        .select("config")
        .eq("business_id", business.id)
        .eq("department", "marketing")
        .eq("platform", parsed.data.platform)
        .maybeSingle();
      if (data?.config && typeof data.config === "object") {
        for (const [k, v] of Object.entries(data.config as Record<string, unknown>)) {
          if (typeof v === "string" && (!merged[k] || isMaskedSecretPlaceholder(merged[k]))) {
            merged[k] = v;
          }
        }
      }
    } catch {
      // ignore if service role is unavailable
    }
  }

  const result = await discoverPlatformChannels(parsed.data.platform, merged);
  return NextResponse.json(result);
}

export const POST = guarded(handlePost);
