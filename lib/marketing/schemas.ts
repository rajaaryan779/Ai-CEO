import { z } from "zod";

export const DepartmentSettingsPatchSchema = z.object({
  timezone: z.string().trim().min(1).max(64).optional(),
  daily_spend_cap_usd: z.coerce.number().min(0).max(100_000).optional(),
  ad_daily_cap_usd: z.coerce.number().min(0).max(1_000_000).optional(),
  auto_route: z.boolean().optional(),
  auto_handoff: z.boolean().optional(),
  feedback_loop_enabled: z.boolean().optional(),
  channel_caps: z.record(z.string(), z.coerce.number().int().min(0).max(50)).optional(),
});

export const BotConfigPatchSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  role_summary: z.string().trim().min(1).max(300).optional(),
  model_tier: z.enum(["haiku", "sonnet", "opus"]).optional(),
  enabled: z.boolean().optional(),
  daily_budget_usd: z.coerce.number().min(0).max(10_000).optional(),
  credit_cap_usd: z.coerce.number().min(0).max(100_000).optional(),
  credit_window: z.enum(["daily", "calendar_month_utc", "lifetime"]).optional(),
  heartbeat_enabled: z.boolean().optional(),
  heartbeat_interval_sec: z.coerce.number().int().min(60).max(86400).optional(),
  max_concurrent_runs: z.coerce.number().int().min(1).max(20).optional(),
  system_prompt_override: z.string().max(4000).nullable().optional(),
  allowed_tools: z.array(z.string()).optional(),
  approval_tools: z.array(z.string()).optional(),
  blocked_tools: z.array(z.string()).optional(),
  handoff_targets: z.array(z.string()).optional(),
});

export const ClaimCreateSchema = z.object({
  claim_text: z.string().trim().min(3).max(500),
  metric_value: z.string().trim().max(80).optional(),
  source_ref: z.string().trim().min(1).max(300),
  expires_at: z.string().nullable().optional(),
});

export const ClaimPatchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "retired"]),
});

export const SchedulePatchSchema = z.object({
  id: z.string().uuid(),
  scheduled_for: z.string().min(1),
  channel: z.string().trim().min(1).max(60).optional(),
});

export const DispatchGoalSchema = z.object({
  text: z.string().trim().min(5).max(500),
  target_metric: z.string().trim().min(1).max(80).default("leads_per_week"),
  target_value: z.coerce.number().default(50),
  run_now: z.boolean().default(true),
});

export const BudgetPolicyUpsertSchema = z.object({
  scope_type: z.enum(["company", "department", "agent"]),
  scope_id: z.string().trim().min(1).max(80),
  window_kind: z.enum(["daily", "calendar_month_utc", "lifetime"]),
  amount_usd: z.coerce.number().min(0).max(1_000_000),
  warn_percent: z.coerce.number().int().min(1).max(100).default(80),
  hard_stop_enabled: z.boolean().default(true),
  is_active: z.boolean().default(true),
});
