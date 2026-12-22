import assert from "node:assert/strict";
import { endpointUrlError, isLocalDevUrl, normalizeEndpoint, storedKeyEndpointAllowed } from "./endpoint-guard.ts";
import { providerErrorMessage } from "../agents/provider-error.ts";

// SSRF: metadata, private IPs, plain http and odd schemes are refused; empty means provider default.
for (const bad of [
  "http://169.254.169.254/latest",
  "https://169.254.169.254/latest",
  "https://10.0.0.5/v1",
  "https://2130706433/v1",
  "https://metadata.google.internal/v1",
  "http://api.example.com/v1",
  "ftp://api.example.com",
  "https://user:pw@api.example.com",
]) {
  assert.ok(await endpointUrlError(bad, false), `should refuse ${bad}`);
}
// Even in development only loopback is allowed, never metadata or LAN hosts.
assert.ok(await endpointUrlError("http://169.254.169.254/latest", true));
assert.ok(await endpointUrlError("http://10.0.0.5/v1", true));
assert.equal(await endpointUrlError("", false), null);
assert.equal(await endpointUrlError(null, false), null);

// Local model servers only in development.
assert.equal(isLocalDevUrl("http://127.0.0.1:11434/v1"), true);
assert.equal(isLocalDevUrl("http://localhost:1234"), true);
assert.equal(isLocalDevUrl("http://[::1]:8000"), true);
assert.equal(isLocalDevUrl("http://127.0.0.2"), false);
assert.equal(await endpointUrlError("http://127.0.0.1:4789/v1", true), null);
assert.ok(await endpointUrlError("http://127.0.0.1:4789/v1", false));

// A saved key goes only to its saved endpoint (or the default when none is requested).
assert.equal(storedKeyEndpointAllowed("", null), true);
assert.equal(storedKeyEndpointAllowed(undefined, "https://x.example.com/v1"), true);
assert.equal(storedKeyEndpointAllowed("http://127.0.0.1:4789/v1", null), false);
assert.equal(storedKeyEndpointAllowed("https://evil.example.com/v1", "https://api.example.com/v1"), false);
assert.equal(storedKeyEndpointAllowed("https://API.example.com/v1/chat/completions", "https://api.example.com/v1/"), true);
assert.equal(normalizeEndpoint("https://Api.Example.com/v1/models/"), "https://api.example.com/v1");

// Provider error bodies keep their detail (NVIDIA returns {detail}).
assert.equal(
  providerErrorMessage({ detail: "Function id 'x': DEGRADED function cannot be invoked" }, "nvidia", 400),
  "nvidia HTTP 400: Function id 'x': DEGRADED function cannot be invoked",
);
assert.equal(providerErrorMessage({ error: { message: "bad key" } }, "openai", 401), "openai HTTP 401: bad key");
assert.equal(providerErrorMessage({ title: "Bad Request", detail: "nope" }, "nvidia", 400), "nvidia HTTP 400: Bad Request — nope");
assert.equal(providerErrorMessage({ error: "rate limited" }, "custom", 429), "custom HTTP 429: rate limited");
assert.equal(providerErrorMessage("<html>", "Gemini", 502), "Gemini HTTP 502");
assert.ok(providerErrorMessage({ detail: "x".repeat(2000) }, "nvidia", 400).length < 450);

console.log("endpoint-guard.check: ok");
