import { z } from "zod";
import { COLOR_PATTERN, LOGO_MAX_CHARS, LOGO_PATTERN } from "../marketing/brand.ts";

export const STAGES = ["idea", "pre-seed", "seed", "series-a", "growth"] as const;

const text = (max: number) =>
  z.string({ error: "must be text" }).trim().max(max, { error: `keep it under ${max} characters` }).optional();
const amount = z.number({ error: "must be a number" }).nonnegative({ error: "can't be negative" }).optional();

export const ProfileSchema = z.object({
  mission: text(500),
  product: text(1000),
  customers: text(1000),
  value_proposition: text(500),
  pricing: text(500),
  stage: z.enum(STAGES, { error: `must be one of: ${STAGES.join(", ")}` }).optional(),
  team_size: z.number({ error: "must be a number" }).int({ error: "must be a whole number" }).nonnegative().optional(),
  cash_usd: amount,
  monthly_burn_usd: amount,
  north_star_metric: text(64),
  brand_voice: text(500),
  competitors: text(1000),
  // How slide images look (lib/marketing/brand.ts). Left out of agent prompts.
  brand_color: z.string().trim().regex(COLOR_PATTERN, { error: "must be a colour like #1d4ed8" }).optional(),
  accent_color: z.string().trim().regex(COLOR_PATTERN, { error: "must be a colour like #f97316" }).optional(),
  logo: z
    .string()
    .max(LOGO_MAX_CHARS, { error: "keep the logo under 150 KB" })
    .regex(LOGO_PATTERN, { error: "must be a PNG or JPEG image" })
    .optional(),
  red_lines: text(2000),
  // Printed in every newsletter footer; send_newsletter refuses without it.
  postal_address: text(300),
  // SEO articles link back to it and end with a call to action on its contact page.
  website: z
    .string({ error: "must be text" })
    .trim()
    .regex(/^https:\/\/[^\s/]+\.[^\s/]+(\/\S*)?$/, { error: "must be a full https:// address" })
    .optional(),
  // What marketing may spend in total for now (ads, tools, freelancers); agents plan around it.
  marketing_budget_usd: amount,
  // Health, finance, legal: public content needs an expert reviewer's sign-off
  // (lib/policy/sign-off.ts). Missing means false.
  regulated: z.boolean({ error: "must be true or false" }).optional(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const PROFILE_FIELDS: { key: keyof Profile; label: string }[] = [
  { key: "mission", label: "Mission" },
  { key: "product", label: "Product" },
  { key: "customers", label: "Customers" },
  { key: "value_proposition", label: "Why customers choose us" },
  { key: "pricing", label: "Pricing" },
  { key: "stage", label: "Stage" },
  { key: "team_size", label: "Team size" },
  { key: "cash_usd", label: "Cash in bank (USD)" },
  { key: "monthly_burn_usd", label: "Monthly burn (USD)" },
  { key: "north_star_metric", label: "North-star metric" },
  { key: "brand_voice", label: "Brand voice" },
  { key: "competitors", label: "Competitors" },
  { key: "red_lines", label: "Red lines (never do)" },
  { key: "postal_address", label: "Postal address" },
  { key: "website", label: "Website" },
  { key: "marketing_budget_usd", label: "Marketing budget (USD)" },
];

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// Forms send "" for untouched fields; treat those as "not filled" instead of failing validation.
export function parseProfile(input: unknown): { ok: true; profile: Profile } | { ok: false; error: string } {
  const raw = input && typeof input === "object" ? Object.entries(input).filter(([, v]) => !isBlank(v)) : [];
  const parsed = ProfileSchema.safeParse(Object.fromEntries(raw));
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues
        .slice(0, 5)
        .map((i) => `${PROFILE_FIELDS.find((f) => f.key === i.path[0])?.label ?? String(i.path[0]).replace("_", " ")}: ${i.message}`)
        .join("; "),
    };
  }
  return { ok: true, profile: Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => !isBlank(v))) };
}

// PUT /api/company: an omitted profile keeps the stored one; anything but a plain object is
// rejected instead of being read as "empty" (which used to wipe the stored profile).
// `profile: undefined` in the result means "leave the stored profile untouched".
export function profileForUpdate(input: unknown): { ok: true; profile?: Profile } | { ok: false; error: string } {
  if (input === undefined) return { ok: true };
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "profile must be an object" };
  }
  return parseProfile(input);
}

export function runwayMonths(profile: Profile) {
  return profile.cash_usd != null && profile.monthly_burn_usd ? profile.cash_usd / profile.monthly_burn_usd : null;
}

export function profileCompleteness(profile: Profile) {
  return { filled: PROFILE_FIELDS.filter((f) => !isBlank(profile[f.key])).length, total: PROFILE_FIELDS.length };
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

// The block every agent's prompt gets, so plans are about this company, not a generic one.
export function companyBrief(business: { name: string; type?: string | null; goal?: string | null }, profile: Profile) {
  const lines = [`Company: ${business.name}${business.type ? ` (${business.type})` : ""}`];
  if (business.goal) lines.push(`Main goal: ${business.goal}`);

  for (const { key, label } of PROFILE_FIELDS) {
    const value = profile[key];
    if (isBlank(value)) continue;
    if (key === "red_lines") {
      const items = String(value)
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*\s]+/, "").trim())
        .filter(Boolean);
      lines.push(`${label}:`, ...items.map((l) => `- ${l}`));
    } else if (key === "cash_usd" || key === "monthly_burn_usd") {
      lines.push(`${label}: ${usd(value as number)}`);
    } else {
      lines.push(`${label}: ${value}`);
    }
  }

  const runway = runwayMonths(profile);
  if (runway !== null) lines.push(`Runway: ${runway.toFixed(1)} months`);
  if (profileCompleteness(profile).filled === 0) {
    lines.push("Company profile: not filled in yet, so keep plans generic and conservative.");
  }
  return lines.join("\n");
}
