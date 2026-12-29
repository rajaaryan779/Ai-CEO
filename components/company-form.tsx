"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Values = Record<string, string>;

const NUMBER_FIELDS = ["team_size", "cash_usd", "monthly_burn_usd", "marketing_budget_usd"];

const textareaClass =
  "min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

export function CompanyForm({
  initial,
  stages,
  metrics,
}: {
  initial: Values;
  stages: readonly string[];
  metrics: { metric: string; label: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const cash = Number(values.cash_usd);
  const burn = Number(values.monthly_burn_usd);
  const runway = values.cash_usd && burn > 0 ? (cash / burn).toFixed(1) : null;

  function pickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 150_000) {
      return setStatus({ kind: "error", text: "The logo must be a PNG or JPEG under 150 KB" });
    }
    const reader = new FileReader();
    reader.onload = () => setValues((v) => ({ ...v, logo: String(reader.result) }));
    reader.readAsDataURL(file);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    const { name, type, goal, ...rest } = values;
    const profile = Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [
        k,
        k === "regulated" ? v === "true" : NUMBER_FIELDS.includes(k) && v.trim() !== "" ? Number(v) : v,
      ]),
    );
    try {
      const res = await fetch("/api/company", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, goal, profile }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "could not save");
      setStatus({
        kind: "ok",
        text: body.changed?.length ? `Saved ${body.changed.length} change${body.changed.length > 1 ? "s" : ""}` : "No changes",
      });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  const field = (key: string, label: string, opts: { hint?: string; area?: boolean; number?: boolean; required?: boolean } = {}) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`co-${key}`}>{label}</Label>
      {opts.area ? (
        <textarea id={`co-${key}`} className={textareaClass} value={values[key] ?? ""} onChange={set(key)} />
      ) : (
        <Input
          id={`co-${key}`}
          type={opts.number ? "number" : "text"}
          min={opts.number ? 0 : undefined}
          step={opts.number ? "any" : undefined}
          inputMode={opts.number ? "decimal" : undefined}
          value={values[key] ?? ""}
          onChange={set(key)}
          required={opts.required}
        />
      )}
      {opts.hint && <p className="text-xs text-muted-foreground">{opts.hint}</p>}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Basics</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {field("name", "Company name", { required: true })}
            {field("type", "Industry and what you are", { required: true, hint: "e.g. SaaS, project management for small teams" })}
            {field("goal", "Main goal right now", { required: true })}
            {field("mission", "Mission", { area: true })}
            {field("postal_address", "Postal address", {
              hint: "Printed in every newsletter footer; newsletters are not sent without it",
            })}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="co-stage">Stage</Label>
                <select
                  id="co-stage"
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base md:text-sm dark:bg-input/30"
                  value={values.stage ?? ""}
                  onChange={set("stage")}
                >
                  <option value="">Not set</option>
                  {stages.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              {field("team_size", "Team size", { number: true })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Product and customers</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {field("product", "What you sell", { area: true })}
            {field("customers", "Who your customers are", { area: true })}
            {field("value_proposition", "Why customers choose you")}
            {field("pricing", "Pricing", { hint: "e.g. $12 per user per month, free plan up to 3 users" })}
            {field("competitors", "Competitors")}
            {field("website", "Website", { hint: "e.g. https://example.com; SEO articles link back to it and end with its contact page" })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Money</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {field("cash_usd", "Cash in bank (USD)", { number: true })}
              {field("monthly_burn_usd", "Monthly burn (USD)", { number: true })}
            </div>
            {field("marketing_budget_usd", "Marketing budget (USD)", {
              number: true,
              hint: "Total marketing may spend for now (ads, tools, freelancers). Agents plan around it; every paid action still needs your approval.",
            })}
            <p className="text-sm">
              Runway:{" "}
              <span className="font-semibold tabular-nums">{runway === null ? "Add cash and burn" : `${runway} months`}</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Brand and rules</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {field("brand_voice", "Brand voice", { hint: "How you sound to customers, e.g. friendly, plain, no hype" })}
            <div className="grid grid-cols-2 gap-3">
              {field("brand_color", "Brand colour", { hint: "Like #1d4ed8. Used on slide images; leave empty for a neutral look" })}
              {field("accent_color", "Accent colour", { hint: "Optional second colour" })}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="co-logo">Logo for slide images</Label>
              <Input id="co-logo" type="file" accept="image/png,image/jpeg" onChange={pickLogo} />
              {values.logo ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a data URI already in the form */}
                  <img src={values.logo} alt="Saved logo" className="h-10 max-w-40 rounded bg-white object-contain p-1" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => setValues((v) => ({ ...v, logo: "" }))}>
                    Remove logo
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">PNG or JPEG under 150 KB. Save the form to keep it.</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="co-north_star_metric">North-star metric</Label>
              <select
                id="co-north_star_metric"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base md:text-sm dark:bg-input/30"
                value={values.north_star_metric ?? ""}
                onChange={set("north_star_metric")}
              >
                <option value="">Not set</option>
                {metrics.map((m) => (
                  <option key={m.metric} value={m.metric}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            {field("red_lines", "Red lines: things agents must never do", {
              area: true,
              hint: "One per line, e.g. Never offer more than 20% off",
            })}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-primary"
                checked={values.regulated === "true"}
                onChange={(e) => setValues((v) => ({ ...v, regulated: String(e.target.checked) }))}
              />
              We work in a regulated field (health, finance, legal): public content needs an expert&apos;s sign-off
            </label>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save company profile"}
        </Button>
        <p
          aria-live="polite"
          className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}
        >
          {status?.text}
        </p>
      </div>
    </form>
  );
}
