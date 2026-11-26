import { z } from "zod";

export type IntakeSource = "manual" | "csv" | "webhook";
export type KpiPoint = { metric: string; value: number; ts: string };

export const MAX_POINTS = 1000;

// Tools like Zapier send numbers as strings, and people name the time column "date".
const toNumber = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? Number(v.trim()) : v);
const dateAlias = (v: unknown) =>
  v && typeof v === "object" && !("ts" in v) && "date" in v ? { ...v, ts: (v as { date: unknown }).date } : v;

const PointSchema = z.preprocess(
  dateAlias,
  z.object({
    metric: z
      .string({ error: "metric is required" })
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9_]{0,63}$/, { error: "metric must be a short name like mrr or churn_rate" }),
    value: z.preprocess(toNumber, z.number({ error: "value must be a number" })),
    ts: z
      .string({ error: "date must be text like 2026-11-24" })
      .trim()
      .optional()
      .refine((s) => !s || !Number.isNaN(Date.parse(s)), {
        error: "date must look like 2026-11-24 or 2026-11-24T09:30:00Z",
      })
      .refine((s) => !s || Date.parse(s) <= Date.now() + 864e5, { error: "date can't be in the future" }),
  }),
);

const BatchSchema = z
  .array(PointSchema)
  .min(1, { error: "send at least one data point" })
  .max(MAX_POINTS, { error: `send at most ${MAX_POINTS} data points at a time` });

export function validatePoints(input: unknown): { ok: true; points: KpiPoint[] } | { ok: false; error: string } {
  const list = Array.isArray(input) ? input : input == null ? [] : [input];
  const parsed = BatchSchema.safeParse(list);
  if (!parsed.success) {
    const messages = parsed.error.issues
      .slice(0, 5)
      .map((i) => (typeof i.path[0] === "number" ? `row ${i.path[0] + 1}: ${i.message}` : i.message));
    return { ok: false, error: messages.join("; ") };
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    points: parsed.data.map((p) => ({
      metric: p.metric,
      value: p.value,
      ts: p.ts ? new Date(p.ts).toISOString() : now,
    })),
  };
}
