import { NextResponse } from "next/server";
import { z } from "zod";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { resolveRequestKey } from "@/lib/marketing/request-key";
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

  // A saved key (bot_id) is only sent to its saved endpoint; caller URLs are SSRF-checked.
  const key = await resolveRequestKey({
    provider: parsed.data.provider,
    apiKey: parsed.data.api_key,
    endpointUrl: parsed.data.endpoint_url,
    botId: parsed.data.bot_id,
  });
  if (!key.ok) return NextResponse.json({ error: key.error }, { status: key.status });

  const result = await discoverModels({
    provider: parsed.data.provider,
    apiKey: key.apiKey,
    endpointUrl: key.endpointUrl,
    customHeaders: parsed.data.custom_headers,
    forceRefresh: parsed.data.force_refresh,
  });

  return NextResponse.json(result);
}

export const POST = guarded(handlePost);
