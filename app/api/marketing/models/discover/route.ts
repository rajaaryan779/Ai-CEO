import { NextResponse } from "next/server";
import { z } from "zod";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { checkStoredKeyTarget, loadStoredSecret } from "@/lib/agents/stored-secret";
import { guarded } from "@/lib/auth/guard";

const DiscoverSchema = z.object({
  provider: z.enum(["anthropic", "openai", "openrouter", "gemini", "nvidia", "deepseek", "custom"]).default("anthropic"),
  api_key: z.string().trim().max(500).optional(),
  endpoint_url: z.string().trim().max(500).optional(),
  custom_headers: z.record(z.string(), z.string()).optional(),
  bot_id: z.string().trim().max(60).optional(),
  force_refresh: z.boolean().optional(),
});

async function handlePost(request: Request) {
  const parsed = DiscoverSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid discovery request" }, { status: 400 });
  }

  let apiKey = parsed.data.api_key ?? "";
  let endpointUrl = parsed.data.endpoint_url ?? "";

  // No key in the request: use the bot's saved key, but only with the provider and
  // endpoint it was saved with, so a request can't send the saved key elsewhere.
  if (!apiKey && parsed.data.bot_id) {
    const business = await getPrimaryBusiness().catch(() => null);
    const stored = business ? await loadStoredSecret(business.id, parsed.data.bot_id) : null;
    if (stored) {
      const target = checkStoredKeyTarget(stored, parsed.data.provider, endpointUrl);
      if (!target.ok) {
        return NextResponse.json({ ok: false, error: target.error }, { status: 400 });
      }
      apiKey = stored.apiKey;
      endpointUrl = target.endpointUrl;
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

export const POST = guarded(handlePost);
