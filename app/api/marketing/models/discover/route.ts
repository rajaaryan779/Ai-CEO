import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-endpoints";
import { getLocalSecret } from "@/lib/agents/local-store";

const DiscoverSchema = z.object({
  provider: z.enum(["anthropic", "openai", "openrouter", "gemini", "nvidia", "deepseek", "custom"]).default("anthropic"),
  api_key: z.string().trim().max(500).optional(),
  endpoint_url: z.string().trim().max(500).optional(),
  custom_headers: z.record(z.string(), z.string()).optional(),
  bot_id: z.string().trim().max(60).optional(),
  force_refresh: z.boolean().optional(),
});

export async function POST(request: Request) {
  const parsed = DiscoverSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid discovery request" }, { status: 400 });
  }

  let apiKey = parsed.data.api_key ?? "";
  let endpointUrl = parsed.data.endpoint_url ?? "";

  // If no API key was supplied in the request, fall back to the bot's stored secret if bot_id is given
  if ((!apiKey || (!endpointUrl && parsed.data.provider === "custom")) && parsed.data.bot_id) {
    try {
      const business = await getPrimaryBusiness();
      if (business) {
        const svc = getServiceSupabase();
        const { data } = await svc
          .from("bot_secrets")
          .select("provider, api_key_secret, endpoint_url")
          .eq("business_id", business.id)
          .eq("bot_id", normalizeSecretLookupKey(parsed.data.bot_id))
          .maybeSingle();
        if (data) {
          if (!apiKey && data.api_key_secret) apiKey = String(data.api_key_secret);
          if (!endpointUrl && data.endpoint_url) endpointUrl = String(data.endpoint_url);
        }
      }
    } catch {
      // Service role key not configured; continue with local fallback
    }
    if (!apiKey || (!endpointUrl && parsed.data.provider === "custom")) {
      try {
        const business = await getPrimaryBusiness();
        if (business) {
          const local = getLocalSecret(business.id, normalizeSecretLookupKey(parsed.data.bot_id));
          if (local) {
            if (!apiKey) apiKey = local.api_key_secret;
            if (!endpointUrl && local.endpoint_url) endpointUrl = local.endpoint_url;
          }
        }
      } catch {
        // ignore
      }
    }
  }

  const result = await discoverModels({
    provider: parsed.data.provider,
    apiKey,
    endpointUrl,
    customHeaders: parsed.data.custom_headers,
    forceRefresh: parsed.data.force_refresh,
  });

  return NextResponse.json(result);
}
