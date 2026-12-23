import { z } from "zod";
import { isTimeZone } from "./calendar";

export const DepartmentSettingsPatchSchema = z.object({
  timezone: z.string().trim().min(1).max(64).refine(isTimeZone, "use a time zone name such as Asia/Kolkata").optional(),
  daily_spend_cap_usd: z.coerce.number().min(0).max(100_000).optional(),
  ad_daily_cap_usd: z.coerce.number().min(0).max(1_000_000).optional(),
  auto_route: z.boolean().optional(),
  auto_handoff: z.boolean().optional(),
  feedback_loop_enabled: z.boolean().optional(),
  knowledge_scope: z.enum(["department_only", "global_and_department", "global_only"]).optional(),
  channel_caps: z.record(z.string(), z.coerce.number().int().min(0).max(50)).optional(),
});

export const ManualPostCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  kind: z.enum(["social", "article", "newsletter", "press", "community_reply"]).default("social"),
  channel: z.string().trim().min(1).max(60),
  body: z.string().trim().min(1).max(20000),
  scheduled_for: z.string().min(1),
  post_format: z.enum(["text", "image", "carousel", "pdf_carousel", "video", "reel"]).default("text"),
  media_urls: z.array(z.string().trim().url()).max(10).default([]),
  video_url: z.string().trim().url().optional(),
});

export const DepartmentUploadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  kind: z.enum(["sop", "playbook", "faq", "policy", "pricing", "brand", "messaging", "other"]).default("playbook"),
  body: z.string().trim().min(10).max(200000),
  scope: z.enum(["department", "global"]).default("department"),
});

export const DepartmentConnectionUpsertSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  category: z.enum(["social", "cms", "paid_ads", "analytics", "email", "rag_mcp"]),
  account_label: z.string().trim().max(120).optional(),
  status: z.enum(["connected", "dry_run", "disconnected"]).default("dry_run"),
  config: z.record(z.string(), z.unknown()).default({}),
});

export const BotConfigPatchSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  reports_to: z.string().trim().min(1).max(60).optional(),
  role_summary: z.string().trim().min(1).max(300).optional(),
  adapter_type: z
    .enum(["claude_local", "anthropic_api", "openai_api", "openrouter", "gemini_api", "nvidia_api", "deepseek_api", "custom_http"])
    .optional(),
  model_tier: z.enum(["haiku", "sonnet", "opus"]).optional(),
  model_id: z.string().trim().max(160).nullable().optional(),
  endpoint_url: z.string().trim().max(500).nullable().optional(),
  custom_headers: z.record(z.string().trim().min(1).max(80), z.string().max(1000)).optional(),
  enabled: z.boolean().optional(),
  daily_budget_usd: z.coerce.number().min(0).max(10_000).optional(),
  credit_cap_usd: z.coerce.number().min(0).max(100_000).optional(),
  credit_window: z.enum(["daily", "calendar_month_utc", "lifetime"]).optional(),
  heartbeat_enabled: z.boolean().optional(),
  heartbeat_interval_sec: z.coerce.number().int().min(60).max(86400).optional(),
  timeout_sec: z.coerce.number().int().min(10).max(3600).optional(),
  grace_sec: z.coerce.number().int().min(0).max(300).optional(),
  wake_on_demand: z.boolean().optional(),
  cooldown_sec: z.coerce.number().int().min(0).max(86400).optional(),
  max_concurrent_runs: z.coerce.number().int().min(1).max(20).optional(),
  continue_after_max_turn: z.boolean().optional(),
  continuation_attempts: z.coerce.number().int().min(0).max(10).optional(),
  continuation_delay_sec: z.coerce.number().int().min(0).max(600).optional(),
  env_vars: z.record(z.string().trim().min(1).max(80), z.string().max(2000)).optional(),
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
