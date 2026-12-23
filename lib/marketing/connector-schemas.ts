// Pure TypeScript connector credential schemas, validation, and secret masking.
// Zero `@/` imports so it can run directly in Node *.check.mjs scripts and Next.js client/server code.

export type ConnectorFieldType = "text" | "password" | "url" | "email" | "textarea";

export type ConnectorFieldDef = {
  key: string;
  label: string;
  type: ConnectorFieldType;
  required: boolean;
  secret?: boolean;
  placeholder: string;
  help?: string;
};

export type ConnectorSchemaDef = {
  platform: string;
  supportsLiveTest: boolean;
  testDescription: string;
  fields: ConnectorFieldDef[];
};

export const SECRET_CONFIG_KEYS = new Set<string>([
  "access_token",
  "application_password",
  "api_key",
  "client_secret",
  "hmac_secret",
  "service_account_json",
  "refresh_token",
]);

export const CONNECTOR_SCHEMAS: Record<string, ConnectorSchemaDef> = {
  facebook: {
    platform: "facebook",
    supportsLiveTest: true,
    testDescription: "Verifies token against Meta Graph API (GET /v25.0/me).",
    fields: [
      { key: "page_id", label: "Facebook Page ID", type: "text", required: true, placeholder: "102938475610293" },
      {
        key: "access_token",
        label: "Page / System User Access Token",
        type: "password",
        required: true,
        secret: true,
        placeholder: "EAAB...",
      },
    ],
  },
  instagram: {
    platform: "instagram",
    supportsLiveTest: true,
    testDescription: "Verifies token against Meta Graph API (GET /v25.0/me).",
    fields: [
      { key: "ig_user_id", label: "Instagram Business Account ID", type: "text", required: true, placeholder: "17841400000000000" },
      {
        key: "access_token",
        label: "Meta Graph Access Token",
        type: "password",
        required: true,
        secret: true,
        placeholder: "EAAB...",
      },
    ],
  },
  threads: {
    platform: "threads",
    supportsLiveTest: true,
    testDescription: "Verifies token against Meta Graph API (GET /v25.0/me).",
    fields: [
      { key: "threads_user_id", label: "Threads User ID", type: "text", required: true, placeholder: "2491029384756" },
      {
        key: "access_token",
        label: "Threads Access Token",
        type: "password",
        required: true,
        secret: true,
        placeholder: "THAA...",
      },
    ],
  },
  youtube: {
    platform: "youtube",
    supportsLiveTest: true,
    testDescription: "Verifies YouTube OAuth 2.0 credentials and fetches all connected YouTube channels.",
    fields: [
      { key: "channel_id", label: "Default YouTube Channel ID (auto-filled on fetch)", type: "text", required: false, placeholder: "UC... (auto-populated)" },
      { key: "client_id", label: "Google OAuth Client ID", type: "text", required: true, placeholder: "12345.apps.googleusercontent.com" },
      { key: "client_secret", label: "Google OAuth Client Secret", type: "password", required: true, secret: true, placeholder: "GOCSPX-..." },
      { key: "refresh_token", label: "OAuth Refresh Token", type: "password", required: true, secret: true, placeholder: "1//0..." },
    ],
  },
  linkedin: {
    platform: "linkedin",
    supportsLiveTest: false,
    testDescription: "Validates LinkedIn Organization URN and OAuth 2.0 access token.",
    fields: [
      { key: "organization_id", label: "Organization URN or ID", type: "text", required: true, placeholder: "urn:li:organization:123456" },
      { key: "access_token", label: "OAuth 2.0 Access Token", type: "password", required: true, secret: true, placeholder: "AQV..." },
    ],
  },
  x: {
    platform: "x",
    supportsLiveTest: false,
    testDescription: "Validates X (Twitter) API v2 handle and OAuth 2.0 token.",
    fields: [
      { key: "account_handle", label: "X Handle", type: "text", required: true, placeholder: "@example" },
      { key: "access_token", label: "OAuth 2.0 Bearer / User Token", type: "password", required: true, secret: true, placeholder: "AAAA..." },
    ],
  },
  wordpress: {
    platform: "wordpress",
    supportsLiveTest: true,
    testDescription: "Verifies REST API authentication via GET {site_url}/wp-json/wp/v2/users/me.",
    fields: [
      { key: "site_url", label: "WordPress Site URL", type: "url", required: true, placeholder: "https://example.com" },
      { key: "username", label: "WordPress Username", type: "text", required: true, placeholder: "editorial-bot" },
      {
        key: "application_password",
        label: "Application Password",
        type: "password",
        required: true,
        secret: true,
        placeholder: "xxxx xxxx xxxx xxxx xxxx xxxx",
      },
    ],
  },
  blogspot: {
    platform: "blogspot",
    supportsLiveTest: true,
    testDescription: "Verifies Blogger API v3 access via GET /blogger/v3/blogs/{blog_id}.",
    fields: [
      { key: "blog_id", label: "Blogger Blog ID", type: "text", required: true, placeholder: "2399953" },
      { key: "access_token", label: "Google OAuth Access Token", type: "password", required: true, secret: true, placeholder: "ya29...." },
    ],
  },
  custom_webhook: {
    platform: "custom_webhook",
    supportsLiveTest: true,
    testDescription: "Sends a signed POST ping with X-AiCEO-Signature (HMAC-SHA256).",
    fields: [
      { key: "endpoint_url", label: "Webhook Endpoint URL", type: "url", required: true, placeholder: "https://hooks.example.com/publish" },
      { key: "hmac_secret", label: "HMAC-SHA256 Signing Secret", type: "password", required: true, secret: true, placeholder: "whsec_..." },
    ],
  },
  custom_llm_endpoint: {
    platform: "custom_llm_endpoint",
    supportsLiveTest: true,
    testDescription: "Connects to any OpenAI-compatible endpoint (/v1/models) and fetches available models.",
    fields: [
      { key: "endpoint_url", label: "Endpoint URL", type: "url", required: true, placeholder: "https://api.example.com/v1" },
      { key: "api_key", label: "API Key", type: "password", required: true, secret: true, placeholder: "sk-..." },
      { key: "default_model", label: "Selected Model ID", type: "text", required: false, placeholder: "Auto-fetched from endpoint" },
    ],
  },
  meta_ads: {
    platform: "meta_ads",
    supportsLiveTest: true,
    testDescription: "Verifies token against Meta Graph API (GET /v25.0/me).",
    fields: [
      { key: "ad_account_id", label: "Meta Ad Account ID", type: "text", required: true, placeholder: "act_1234567890" },
      { key: "access_token", label: "Marketing API Access Token", type: "password", required: true, secret: true, placeholder: "EAAB..." },
      { key: "pixel_id", label: "Conversions API Pixel ID (optional)", type: "text", required: false, placeholder: "9876543210" },
    ],
  },
  ga4: {
    platform: "ga4",
    supportsLiveTest: false,
    testDescription: "Validates GA4 Property ID and Google Service Account JSON.",
    fields: [
      { key: "property_id", label: "GA4 Property ID", type: "text", required: true, placeholder: "345678901" },
      {
        key: "service_account_json",
        label: "Service Account JSON",
        type: "textarea",
        required: true,
        secret: true,
        placeholder: '{"type":"service_account","project_id":"..."}',
      },
      { key: "measurement_id", label: "Measurement ID (optional)", type: "text", required: false, placeholder: "G-XXXXXXXXXX" },
    ],
  },
  gsc: {
    platform: "gsc",
    supportsLiveTest: false,
    testDescription: "Validates Search Console property URL and Google Service Account JSON.",
    fields: [
      { key: "site_url", label: "Verified Property URL", type: "url", required: true, placeholder: "https://example.com" },
      {
        key: "service_account_json",
        label: "Service Account JSON",
        type: "textarea",
        required: true,
        secret: true,
        placeholder: '{"type":"service_account","project_id":"..."}',
      },
    ],
  },
  resend: {
    platform: "resend",
    supportsLiveTest: true,
    testDescription: "Verifies Resend API key via GET https://api.resend.com/domains.",
    fields: [
      { key: "api_key", label: "Resend API Key", type: "password", required: true, secret: true, placeholder: "re_..." },
      { key: "from_email", label: "Verified From Email", type: "email", required: true, placeholder: "hello@example.com" },
    ],
  },
};

export function isMaskedSecretPlaceholder(value: unknown): boolean {
  return typeof value === "string" && (value === "****" || value.endsWith("...****"));
}

export function maskSecretValue(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (isMaskedSecretPlaceholder(trimmed)) return trimmed;
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 6)}...****`;
}

export function maskConfigSecrets(config: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!config || typeof config !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(config)) {
    if (SECRET_CONFIG_KEYS.has(k) && typeof v === "string" && v.trim().length > 0) {
      out[k] = maskSecretValue(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export type ConnectorValidationResult = {
  valid: boolean;
  missing: string[];
  errors: string[];
  normalized: Record<string, string>;
};

export function validateConnectorConfig(
  platform: string,
  config: Record<string, unknown> | null | undefined,
): ConnectorValidationResult {
  const schema = CONNECTOR_SCHEMAS[platform];
  const raw = config && typeof config === "object" ? config : {};
  const missing: string[] = [];
  const errors: string[] = [];
  const normalized: Record<string, string> = {};

  if (!schema) {
    return {
      valid: false,
      missing: [],
      errors: [`Unsupported platform: ${platform}`],
      normalized: {},
    };
  }

  for (const field of schema.fields) {
    const rawVal = raw[field.key];
    let val = typeof rawVal === "string" ? rawVal.trim() : rawVal != null ? String(rawVal).trim() : "";

    if (!val) {
      if (field.required) missing.push(field.key);
      continue;
    }

    if (field.type === "url") {
      val = val.replace(/\/+$/, "");
      try {
        const parsed = new URL(val);
        if (parsed.protocol !== "https:") {
          errors.push(`${field.label} must use https://`);
        }
      } catch {
        errors.push(`${field.label} must be a valid URL`);
      }
    }

    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      errors.push(`${field.label} must be a valid email address`);
    }

    if (field.key === "service_account_json" && !isMaskedSecretPlaceholder(val)) {
      try {
        const parsed = JSON.parse(val) as Record<string, unknown>;
        if (!parsed || typeof parsed !== "object") {
          errors.push(`${field.label} must be a JSON object`);
        }
      } catch {
        errors.push(`${field.label} must be valid JSON`);
      }
    }

    normalized[field.key] = val;
  }

  if (missing.length > 0) {
    errors.unshift(`Missing required field(s): ${missing.join(", ")}`);
  }

  return {
    valid: missing.length === 0 && errors.length === 0,
    missing,
    errors,
    normalized,
  };
}
