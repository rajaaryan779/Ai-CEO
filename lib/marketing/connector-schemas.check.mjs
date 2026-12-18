// Run: node lib/marketing/connector-schemas.check.mjs
import assert from "node:assert/strict";
import {
  CONNECTOR_SCHEMAS,
  SECRET_CONFIG_KEYS,
  maskConfigSecrets,
  validateConnectorConfig,
} from "./connector-schemas.ts";

// All 13 required platforms must be defined
const EXPECTED_PLATFORMS = [
  "facebook",
  "instagram",
  "threads",
  "youtube",
  "linkedin",
  "x",
  "wordpress",
  "blogspot",
  "custom_webhook",
  "meta_ads",
  "ga4",
  "gsc",
  "resend",
];

for (const p of EXPECTED_PLATFORMS) {
  assert.ok(CONNECTOR_SCHEMAS[p], `Missing schema for platform: ${p}`);
  assert.ok(Array.isArray(CONNECTOR_SCHEMAS[p].fields), `Fields must be array for: ${p}`);
  assert.ok(CONNECTOR_SCHEMAS[p].fields.length >= 2, `Expected at least 2 fields for: ${p}`);
}

// WordPress requires site_url, username, application_password
{
  const bad = validateConnectorConfig("wordpress", { site_url: "https://example.com" });
  assert.equal(bad.valid, false);
  assert.deepEqual(bad.missing.sort(), ["application_password", "username"]);

  const good = validateConnectorConfig("wordpress", {
    site_url: "https://example.com/",
    username: "admin",
    application_password: "abcd 1234 efgh 5678",
  });
  assert.equal(good.valid, true);
  assert.equal(good.normalized.site_url, "https://example.com");
}

// Meta platforms (facebook, instagram, threads, meta_ads) require access_token + target ID
{
  assert.equal(validateConnectorConfig("facebook", { page_id: "123" }).valid, false);
  assert.equal(validateConnectorConfig("facebook", { page_id: "123", access_token: "EAAB..." }).valid, true);

  assert.equal(validateConnectorConfig("instagram", { access_token: "EAAB..." }).valid, false);
  assert.equal(validateConnectorConfig("instagram", { ig_user_id: "17841", access_token: "EAAB..." }).valid, true);

  assert.equal(validateConnectorConfig("threads", { threads_user_id: "999" }).valid, false);
  assert.equal(validateConnectorConfig("threads", { threads_user_id: "999", access_token: "THAA..." }).valid, true);

  assert.equal(validateConnectorConfig("meta_ads", { ad_account_id: "act_1" }).valid, false);
  assert.equal(validateConnectorConfig("meta_ads", { ad_account_id: "act_1", access_token: "EAAB..." }).valid, true);
}

// Blogspot requires blog_id + access_token
{
  assert.equal(validateConnectorConfig("blogspot", { blog_id: "12345" }).valid, false);
  assert.equal(validateConnectorConfig("blogspot", { blog_id: "12345", access_token: "ya29.abc" }).valid, true);
}

// Custom webhook requires endpoint_url + hmac_secret
{
  assert.equal(validateConnectorConfig("custom_webhook", { endpoint_url: "https://hooks.example.com/in" }).valid, false);
  assert.equal(
    validateConnectorConfig("custom_webhook", {
      endpoint_url: "https://hooks.example.com/in",
      hmac_secret: "super-secret-signing-key",
    }).valid,
    true,
  );
}

// Resend requires api_key + from_email
{
  assert.equal(validateConnectorConfig("resend", { api_key: "re_1234567890" }).valid, false);
  assert.equal(
    validateConnectorConfig("resend", { api_key: "re_1234567890", from_email: "hello@oyelabs.com" }).valid,
    true,
  );
}

// YouTube, LinkedIn, X, GA4, GSC
{
  assert.equal(
    validateConnectorConfig("youtube", {
      channel_id: "UC123",
      client_id: "cid",
      client_secret: "csec",
      refresh_token: "rtok",
    }).valid,
    true,
  );
  assert.equal(validateConnectorConfig("linkedin", { organization_id: "urn:li:organization:1", access_token: "AQV..." }).valid, true);
  assert.equal(validateConnectorConfig("x", { account_handle: "@oyelabs", access_token: "tok" }).valid, true);
  assert.equal(
    validateConnectorConfig("ga4", {
      property_id: "123456789",
      service_account_json: '{"type":"service_account","project_id":"p"}',
    }).valid,
    true,
  );
  assert.equal(
    validateConnectorConfig("ga4", {
      property_id: "123456789",
      service_account_json: "not-json",
    }).valid,
    false,
  );
  assert.equal(
    validateConnectorConfig("gsc", {
      site_url: "https://oyelabs.com/",
      service_account_json: '{"type":"service_account","project_id":"p"}',
    }).valid,
    true,
  );
}

// Secret masking
{
  for (const k of ["access_token", "application_password", "api_key", "client_secret", "hmac_secret", "service_account_json"]) {
    assert.ok(SECRET_CONFIG_KEYS.has(k), `SECRET_CONFIG_KEYS should include ${k}`);
  }
  const masked = maskConfigSecrets({
    site_url: "https://oyelabs.com",
    username: "admin",
    access_token: "EAABsbCS1234567890SECRET",
    application_password: "abcd 1234 efgh 5678",
    api_key: "re_1234567890abcdef",
    client_secret: "short",
    hmac_secret: "my_very_long_hmac_secret_value",
    service_account_json: '{"type":"service_account","private_key":"-----BEGIN PRIVATE KEY-----"}',
  });
  assert.equal(masked.site_url, "https://oyelabs.com");
  assert.equal(masked.username, "admin");
  assert.ok(!String(masked.access_token).includes("SECRET"));
  assert.ok(String(masked.access_token).endsWith("****"));
  assert.ok(!String(masked.application_password).includes("5678"));
  assert.ok(!String(masked.api_key).includes("abcdef"));
  assert.equal(masked.client_secret, "****");
  assert.ok(!String(masked.hmac_secret).includes("secret_value"));
  assert.ok(!String(masked.service_account_json).includes("BEGIN PRIVATE KEY"));
}

console.log("connector-schemas checks passed");
