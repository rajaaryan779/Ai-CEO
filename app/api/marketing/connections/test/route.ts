import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { isPublicHttpsUrl } from "@/lib/marketing/seo";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { discoverPlatformChannels } from "@/lib/marketing/channel-discovery";
import { endpointUrlError, normalizeEndpoint } from "@/lib/marketing/endpoint-guard";
import { formatServiceRoleError } from "@/lib/agents/supabase-error";
import {
  isMaskedSecretPlaceholder,
  maskConfigSecrets,
  SECRET_CONFIG_KEYS,
  validateConnectorConfig,
} from "@/lib/marketing/connector-schemas";
import { guarded } from "@/lib/auth/guard";
import { guardedFetch } from "@/lib/net/outbound";
import { movesSavedSecret } from "@/lib/marketing/saved-secret-target";

const TestConnectionSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  category: z.enum(["social", "cms", "paid_ads", "analytics", "email", "rag_mcp"]),
  account_label: z.string().trim().max(120).optional(),
  mode: z.enum(["live", "dry_run"]).default("live"),
  config: z.record(z.string(), z.unknown()).default({}),
});

// Config fields that say where a merged saved secret would be sent.
const URL_CONFIG_KEYS = ["site_url", "endpoint_url"] as const;

type VerifyResult = {
  ok: boolean;
  detail: string;
  accountHint?: string;
};

async function verifyLivePlatform(platform: string, cfg: Record<string, string>): Promise<VerifyResult> {
  const timeout = AbortSignal.timeout(10_000);

  if (platform === "wordpress") {
    if (!isPublicHttpsUrl(cfg.site_url)) {
      return { ok: false, detail: "WordPress Site URL must be a public https:// URL." };
    }
    const token = Buffer.from(`${cfg.username}:${cfg.application_password}`).toString("base64");
    const res = await guardedFetch(`${cfg.site_url}/wp-json/wp/v2/users/me`, {
      method: "GET",
      headers: { Authorization: `Basic ${token}`, Accept: "application/json" },
      signal: timeout,
    });
    if (!res.ok) {
      return { ok: false, detail: `WordPress returned HTTP ${res.status}` };
    }
    const body = (await res.json().catch(() => ({}))) as { name?: string; slug?: string };
    return {
      ok: true,
      detail: `Authenticated as ${body.name ?? body.slug ?? cfg.username}`,
      accountHint: body.name ?? cfg.site_url,
    };
  }

  if (platform === "youtube") {
    const res = await discoverPlatformChannels("youtube", cfg);
    if (!res.ok) {
      return { ok: false, detail: res.error ?? "YouTube verification failed" };
    }
    const first = res.channels[0];
    return {
      ok: true,
      detail: `Verified YouTube OAuth — found ${res.count} connected channel(s).`,
      accountHint: first?.title,
    };
  }

  if (platform === "facebook" || platform === "instagram" || platform === "threads" || platform === "meta_ads") {
    const res = await fetch("https://graph.facebook.com/v25.0/me", {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.access_token}`, Accept: "application/json" },
      signal: timeout,
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return { ok: false, detail: errBody.error?.message ?? `Meta Graph API returned HTTP ${res.status}` };
    }
    const body = (await res.json().catch(() => ({}))) as { name?: string; id?: string };
    return {
      ok: true,
      detail: `Meta Graph verified (${body.name ?? body.id ?? "OK"})`,
      accountHint: body.name ?? undefined,
    };
  }

  if (platform === "blogspot") {
    const blogId = encodeURIComponent(cfg.blog_id);
    const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.access_token}`, Accept: "application/json" },
      signal: timeout,
    });
    if (!res.ok) {
      return { ok: false, detail: `Blogger API returned HTTP ${res.status}` };
    }
    const body = (await res.json().catch(() => ({}))) as { name?: string; url?: string };
    return {
      ok: true,
      detail: `Verified blog: ${body.name ?? cfg.blog_id}`,
      accountHint: body.name ?? body.url ?? undefined,
    };
  }

  if (platform === "resend") {
    const res = await fetch("https://api.resend.com/domains", {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.api_key}`, Accept: "application/json" },
      signal: timeout,
    });
    if (!res.ok) {
      return { ok: false, detail: `Resend API returned HTTP ${res.status}` };
    }
    const body = (await res.json().catch(() => ({}))) as { data?: Array<{ name?: string }> };
    const count = Array.isArray(body.data) ? body.data.length : 0;
    return {
      ok: true,
      detail: `Resend API key verified (${count} domain${count === 1 ? "" : "s"})`,
      accountHint: cfg.from_email,
    };
  }

  if (platform === "custom_llm_endpoint") {
    const res = await discoverModels({
      provider: "custom",
      apiKey: cfg.api_key ?? "",
      endpointUrl: cfg.endpoint_url ?? "",
      forceRefresh: true,
    });
    if (!res.ok) {
      return { ok: false, detail: res.error ?? "Custom LLM endpoint failed model discovery" };
    }
    return {
      ok: true,
      detail: `Verified custom LLM endpoint — discovered ${res.models.length} model(s).`,
    };
  }

  if (platform === "custom_webhook") {
    if (!isPublicHttpsUrl(cfg.endpoint_url)) {
      return { ok: false, detail: "Webhook Endpoint URL must be a public https:// URL." };
    }
    const payload = JSON.stringify({
      event: "aiceo.connection.test",
      timestamp: new Date().toISOString(),
    });
    const sig = createHmac("sha256", cfg.hmac_secret).update(payload).digest("hex");
    const res = await guardedFetch(cfg.endpoint_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-AiCEO-Signature": `sha256=${sig}`,
      },
      body: payload,
      signal: timeout,
    });
    if (!res.ok) {
      return { ok: false, detail: `Webhook returned HTTP ${res.status}` };
    }
    return {
      ok: true,
      detail: `Signed webhook ping succeeded (HTTP ${res.status})`,
      accountHint: cfg.endpoint_url,
    };
  }

  // OAuth / Service Account platforms without a direct ping endpoint (youtube, linkedin, x, ga4, gsc)
  return {
    ok: true,
    detail: `Required ${platform} credentials validated.`,
  };
}

async function handlePost(request: Request) {
  const parsed = TestConnectionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid request" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { platform, category, account_label, mode, config } = parsed.data;
  const svc = getServiceSupabase();

  // Merge existing secrets if the UI submitted masked placeholders
  const mergedConfig: Record<string, unknown> = { ...config };
  const hasMasked = Object.entries(mergedConfig).some(
    ([k, v]) => SECRET_CONFIG_KEYS.has(k) && isMaskedSecretPlaceholder(v),
  );
  if (hasMasked) {
    const { data: existing, error: readError } = await svc
      .from("department_connections")
      .select("config")
      .eq("business_id", business.id)
      .eq("department", "marketing")
      .eq("platform", platform)
      .maybeSingle();
    if (readError) {
      return NextResponse.json({ error: formatServiceRoleError(readError.message, "Could not load the saved credentials") }, { status: 500 });
    }
    const prevCfg = (existing?.config as Record<string, unknown> | undefined) ?? {};
    // A saved secret is only sent to the URL it was saved with: re-enter it to change the URL.
    for (const urlKey of URL_CONFIG_KEYS) {
      if (urlKey in mergedConfig && normalizeEndpoint(String(mergedConfig[urlKey] ?? "")) !== normalizeEndpoint(String(prevCfg[urlKey] ?? ""))) {
        return NextResponse.json(
          { error: `Re-enter the saved secret to change ${urlKey}: a saved secret is only sent to its saved URL.` },
          { status: 400 },
        );
      }
    }
    for (const [k, v] of Object.entries(mergedConfig)) {
      if (SECRET_CONFIG_KEYS.has(k) && isMaskedSecretPlaceholder(v)) {
        mergedConfig[k] = prevCfg[k] ?? "";
      }
    }
  }

  const validation = validateConnectorConfig(platform, mergedConfig);
  if (!validation.valid) {
    return NextResponse.json(
      { error: validation.errors[0] ?? "Missing required credentials", missing: validation.missing, errors: validation.errors },
      { status: 400 },
    );
  }

  // Enforce SSRF guard even in dry_run for URL-bearing platforms
  if (platform === "wordpress" && !isPublicHttpsUrl(validation.normalized.site_url)) {
    return NextResponse.json({ error: "WordPress Site URL must be a public https:// URL." }, { status: 400 });
  }
  if (platform === "custom_webhook" && !isPublicHttpsUrl(validation.normalized.endpoint_url)) {
    return NextResponse.json({ error: "Webhook Endpoint URL must be a public https:// URL." }, { status: 400 });
  }
  if (platform === "custom_llm_endpoint") {
    const ssrf = await endpointUrlError(validation.normalized.endpoint_url);
    if (ssrf) return NextResponse.json({ error: ssrf }, { status: 400 });
  }

  let verifyDetail = "Saved in dry-run mode (no live API call made).";
  let accountHint: string | undefined;

  if (mode === "live") {
    try {
      const result = await verifyLivePlatform(platform, validation.normalized);
      if (!result.ok) {
        return NextResponse.json({ error: result.detail, verified: false }, { status: 400 });
      }
      verifyDetail = result.detail;
      accountHint = result.accountHint;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection test failed";
      return NextResponse.json({ error: msg, verified: false }, { status: 502 });
    }
  }

  const nextStatus = mode === "live" ? "connected" : "dry_run";
  const finalLabel = account_label?.trim() || accountHint || platform;

  const finalConfig: Record<string, unknown> = {
    ...validation.normalized,
    ...(Array.isArray(mergedConfig.selected_channel_ids)
      ? { selected_channel_ids: mergedConfig.selected_channel_ids }
      : {}),
    ...(Array.isArray(mergedConfig.available_channels)
      ? { available_channels: mergedConfig.available_channels }
      : {}),
    ...(typeof mergedConfig.allow_agent_channel_selection === "boolean"
      ? { allow_agent_channel_selection: mergedConfig.allow_agent_channel_selection }
      : {}),
  };

  const { data, error } = await svc
    .from("department_connections")
    .upsert(
      {
        business_id: business.id,
        department: "marketing",
        platform,
        category,
        account_label: finalLabel,
        status: nextStatus,
        config: finalConfig,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,department,platform" },
    )
    .select()
    .single();

  if (error) {
    const what = mode === "live" ? `${platform} verified (${verifyDetail})` : `${platform} credentials are valid`;
    return NextResponse.json({ error: formatServiceRoleError(error.message, what) }, { status: 500 });
  }

  return NextResponse.json({
    verified: mode === "live",
    detail: verifyDetail,
    connection: data
      ? { ...data, config: maskConfigSecrets(data.config as Record<string, unknown>) }
      : null,
  });
}

export const POST = guarded(handlePost);
