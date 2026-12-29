import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicHttpsUrl, isPublicIp } from "../lib/intelligence/url-safety.ts";
import { assertSafeOutbound, outboundRestricted } from "../lib/net/outbound.ts";

for (const ip of [
  "0.0.0.0", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.100.100.200", "127.0.0.1", "127.1.2.3", "169.254.169.254", "172.16.0.1",
  "172.31.255.255", "192.0.0.1", "192.0.2.5", "192.168.1.1", "198.18.0.1", "198.19.255.255", "198.51.100.1", "203.0.113.9", "224.0.0.1",
  "255.255.255.255", "::", "::1", "fc00::1", "fd12:3456::1", "fe80::1", "fec0::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1",
  "::ffff:10.0.0.1", "::ffff:a9fe:a9fe", "::127.0.0.1", "64:ff9b::7f00:1", "2001:db8::1", "2002:7f00:1::", "not-an-ip", "",
]) {
  test(`treats ${ip || "an empty string"} as private`, () => assert.equal(isPublicIp(ip), false));
}
for (const ip of ["1.1.1.1", "8.8.8.8", "93.184.216.34", "100.63.0.1", "100.128.0.1", "172.15.0.1", "172.32.0.1", "192.169.0.1", "223.255.255.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
  test(`treats ${ip} as public`, () => assert.equal(isPublicIp(ip), true));
}

for (const url of [
  "http://example.com", "ftp://example.com", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "https://localhost",
  "https://127.0.0.1", "https://[::1]", "https://2130706433", "https://0x7f000001", "https://0177.0.0.1", "https://169.254.169.254/latest",
  "https://user:pw@example.com", "https://a@example.com", "https://metadata.google.internal", "https://printer.local", "https://db.internal",
  "https://router.lan", "https://intranet", "https://ex%2ample.com", "not a url", "",
]) {
  test(`refuses ${url || "an empty address"}`, async () => {
    assert.equal(isPublicHttpsUrl(url), false);
    await assert.rejects(assertSafeOutbound(url, true));
  });
}
for (const url of ["https://api.openai.com/v1", "https://example.com:8443/path?q=1", "https://sub.domain.co.in"]) {
  test(`accepts the shape of ${url}`, () => assert.equal(isPublicHttpsUrl(url), true));
}

test("hosted servers are restricted", () => assert.equal(outboundRestricted({ NODE_ENV: "production" }), true));
test("local development keeps localhost", async () => {
  assert.equal(outboundRestricted({ NODE_ENV: "development" }), false);
  await assertSafeOutbound("http://localhost:11434/v1", false);
});
