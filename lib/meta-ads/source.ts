// Where the report's data comes from: a live account, sample data, or nowhere yet.
// The token stays in server settings, not in department_connections (docs/meta-ads-reporting.md).

export type LiveConfig = { accountId: string; token: string; version: string };
export type Source = { mode: "live"; config: LiveConfig } | { mode: "sample" };

const DEFAULT_VERSION = "v27.0"; // Meta retires a version about a year after release

// True only for a complete live setup; sample data and half-finished settings don't count.
export function isLive(env: Record<string, string | undefined>): boolean {
  try {
    return resolveSource(env).mode === "live";
  } catch {
    return false;
  }
}

export function resolveSource(env: Record<string, string | undefined>): Source {
  const account = env.META_AD_ACCOUNT_ID?.trim();
  const token = env.META_ADS_ACCESS_TOKEN?.trim();
  if (!account && !token) {
    if (env.META_ADS_SAMPLE_DATA?.trim() === "1") return { mode: "sample" };
    throw new Error("Meta Ads is not connected. Set META_AD_ACCOUNT_ID and META_ADS_ACCESS_TOKEN in the server settings.");
  }
  if (!account) throw new Error("Meta Ads is only half set up: META_AD_ACCOUNT_ID is missing.");
  if (!token) throw new Error("Meta Ads is only half set up: META_ADS_ACCESS_TOKEN is missing.");

  const id = /^(?:act_)?(\d+)$/.exec(account)?.[1];
  if (!id) throw new Error("META_AD_ACCOUNT_ID must be the ad account number, with or without act_ in front.");
  if (!/^[\x21-\x7e]+$/.test(token)) throw new Error("META_ADS_ACCESS_TOKEN contains spaces or characters a token can't have.");
  const version = env.META_GRAPH_API_VERSION?.trim() || DEFAULT_VERSION;
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('META_GRAPH_API_VERSION must look like "v27.0".');
  return { mode: "live", config: { accountId: `act_${id}`, token, version } };
}
