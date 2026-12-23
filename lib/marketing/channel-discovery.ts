export type DiscoveredChannel = {
  id: string;
  title: string;
  handle?: string;
  subscribers?: string;
  thumbnail?: string;
  platform: string;
};

export type ChannelDiscoveryResult = {
  ok: boolean;
  platform: string;
  count: number;
  channels: DiscoveredChannel[];
  error?: string;
};

const TIMEOUT_MS = 8_000;

async function exchangeGoogleRefreshToken(cfg: Record<string, string>): Promise<string | null> {
  const clientId = (cfg.client_id ?? "").trim();
  const clientSecret = (cfg.client_secret ?? "").trim();
  const refreshToken = (cfg.refresh_token ?? "").trim();
  if (!clientId || !clientSecret || !refreshToken) return null;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { access_token?: string };
  return json.access_token ?? null;
}

export async function discoverPlatformChannels(
  platform: string,
  cfg: Record<string, string>,
): Promise<ChannelDiscoveryResult> {
  try {
    if (platform === "youtube") {
      let token = (cfg.access_token ?? "").trim();
      if (!token) {
        token = (await exchangeGoogleRefreshToken(cfg)) ?? "";
      }
      if (!token) {
        return {
          ok: false,
          platform,
          count: 0,
          channels: [],
          error: "Could not obtain YouTube OAuth access token. Check Client ID, Client Secret, and Refresh Token.",
        };
      }

      const res = await fetch(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true&maxResults=50",
        {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          ok: false,
          platform,
          count: 0,
          channels: [],
          error: err.error?.message ?? `YouTube API returned HTTP ${res.status}`,
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        items?: Array<{
          id?: string;
          snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string } } };
          statistics?: { subscriberCount?: string };
        }>;
      };
      const channels: DiscoveredChannel[] = (data.items ?? [])
        .filter((item) => typeof item.id === "string" && item.id.length > 0)
        .map((item) => ({
          id: item.id!,
          title: item.snippet?.title ?? item.id!,
          handle: item.snippet?.customUrl,
          subscribers: item.statistics?.subscriberCount,
          thumbnail: item.snippet?.thumbnails?.default?.url,
          platform: "youtube",
        }));

      return { ok: true, platform, count: channels.length, channels };
    }

    if (platform === "facebook" || platform === "instagram") {
      const token = (cfg.access_token ?? "").trim();
      if (!token) {
        return { ok: false, platform, count: 0, channels: [], error: "Access token is required." };
      }
      const res = await fetch(
        "https://graph.facebook.com/v25.0/me/accounts?fields=id,name,instagram_business_account{id,username}",
        {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          ok: false,
          platform,
          count: 0,
          channels: [],
          error: err.error?.message ?? `Meta Graph API returned HTTP ${res.status}`,
        };
      }
      const json = (await res.json().catch(() => ({}))) as {
        data?: Array<{
          id?: string;
          name?: string;
          instagram_business_account?: { id?: string; username?: string };
        }>;
      };
      const channels: DiscoveredChannel[] = [];
      for (const page of json.data ?? []) {
        if (platform === "facebook" && page.id) {
          channels.push({ id: page.id, title: page.name ?? page.id, platform: "facebook" });
        } else if (platform === "instagram" && page.instagram_business_account?.id) {
          channels.push({
            id: page.instagram_business_account.id,
            title: page.instagram_business_account.username
              ? `@${page.instagram_business_account.username}`
              : page.name ?? page.instagram_business_account.id,
            platform: "instagram",
          });
        }
      }
      return { ok: true, platform, count: channels.length, channels };
    }

    return { ok: false, platform, count: 0, channels: [], error: `Channel discovery not supported for ${platform}` };
  } catch (err) {
    return {
      ok: false,
      platform,
      count: 0,
      channels: [],
      error: err instanceof Error ? err.message : "Channel discovery failed",
    };
  }
}
