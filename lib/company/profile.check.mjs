// Run: node lib/company/profile.check.mjs
import assert from "node:assert/strict";
import { parseProfile, profileForUpdate, runwayMonths, profileCompleteness, companyBrief } from "./profile.ts";

const ok = parseProfile({ mission: "  Help small teams ship  ", pricing: "", stage: "seed", cash_usd: 240000, monthly_burn_usd: 20000, extra: "dropped" });
assert.equal(ok.ok, true);
assert.deepEqual(ok.profile, { mission: "Help small teams ship", stage: "seed", cash_usd: 240000, monthly_burn_usd: 20000 });

assert.match(parseProfile({ cash_usd: -5 }).error, /Cash in bank \(USD\): can't be negative/);
assert.match(parseProfile({ stage: "unicorn" }).error, /Stage: must be one of/);
assert.match(parseProfile({ team_size: 2.5 }).error, /whole number/);
assert.match(parseProfile({ mission: "x".repeat(501) }).error, /under 500 characters/);
assert.equal(parseProfile(null).ok, true);

// PUT /api/company: omitted keeps the stored profile, non-objects are rejected, objects are parsed.
assert.deepEqual(profileForUpdate(undefined), { ok: true });
for (const bad of ["notobj", null, 5, true, ["a"]]) assert.equal(profileForUpdate(bad).error, "profile must be an object");
assert.deepEqual(profileForUpdate({ mission: "m", pricing: "" }), { ok: true, profile: { mission: "m" } });
assert.match(profileForUpdate({ cash_usd: -1 }).error, /can't be negative/);

assert.equal(runwayMonths({ cash_usd: 240000, monthly_burn_usd: 20000 }), 12);
assert.equal(runwayMonths({ cash_usd: 240000, monthly_burn_usd: 0 }), null);
assert.equal(runwayMonths({ cash_usd: 240000 }), null);
assert.equal(runwayMonths({ cash_usd: 0, monthly_burn_usd: 1000 }), 0);

assert.deepEqual(profileCompleteness({ mission: "m", red_lines: "  " }), { filled: 1, total: 16 });

const brief = companyBrief(
  { name: "Loopline", type: "SaaS", goal: "Grow MRR" },
  { product: "Task boards", red_lines: "- No discounts over 20%\n\n* Never email cold lists", cash_usd: 240000, monthly_burn_usd: 20000 },
);
assert.equal(
  brief,
  [
    "Company: Loopline (SaaS)",
    "Main goal: Grow MRR",
    "Product: Task boards",
    "Cash in bank (USD): $240,000",
    "Monthly burn (USD): $20,000",
    "Red lines (never do):",
    "- No discounts over 20%",
    "- Never email cold lists",
    "Runway: 12.0 months",
  ].join("\n"),
);
assert.match(companyBrief({ name: "Loopline" }, {}), /not filled in yet/);

console.log("profile checks passed");
