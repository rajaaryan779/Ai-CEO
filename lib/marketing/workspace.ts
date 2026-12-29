import { getSupabase } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/supabase/admin";
import {
  DEFAULT_CHANNEL_CAPS,
  MARKETING_BOTS,
  deriveBotStatus,
  isBotTask,
  type BotModelTier,
  type BotWorkStatus,
  type MarketingBotDef,
} from "@/lib/marketing/bots";
import { supervisorOf, teamFor } from "@/lib/team";
import { budgetPoliciesFor, spendCentsInWindow, todaySpendUsd } from "@/lib/policy/budget";
import type { BudgetPolicyRecord } from "@/lib/policy/budget-math";
import { servesDepartment } from "@/lib/mcp/names";
import { normalizeKnowledgeScope, type KnowledgeScope } from "@/lib/marketing/rag";
import { listLocalSecrets } from "@/lib/agents/local-store";

export type MergedMarketingBot = MarketingBotDef & {
  display_name: string;
  reports_to: string;
  role_summary: string;
  adapter_type: string;
  model_tier: BotModelTier;
  model_id: string | null;
  endpoint_url: string | null;
  custom_headers: Record<string, string>;
  enabled: boolean;
  daily_budget_usd: number;
  credit_cap_usd: number | null;
  credit_window: "daily" | "calendar_month_utc" | "lifetime";
  credit_spent_usd: number;
  heartbeat_enabled: boolean;
  heartbeat_interval_sec: number;
  timeout_sec: number;
  grace_sec: number;
  wake_on_demand: boolean;
  cooldown_sec: number;
  max_concurrent_runs: number;
  continue_after_max_turn: boolean;
  continuation_attempts: number;
  continuation_delay_sec: number;
  env_vars: Record<string, string>;
  api_provider: string | null;
  api_key_masked: string | null;
  api_endpoint_url: string | null;
  system_prompt_override: string | null;
  allowed_tools: string[];
  approval_tools: string[];
  blocked_tools: string[];
  handoff_targets: string[];
  status: BotWorkStatus;
  active_task: string | null;
  task_counts: { running: number; queued: number; awaiting: number; done: number };
  /** Ids of this bot's tasks among the recent ones, to match events by task_id. */
  task_ids: string[];
  /** What it really runs on, e.g. "nvidia · nvidia/nemotron-…" or "Claude Code (sonnet)". No secrets. */
  effective_model: string;
};

// Mirrors resolveAgentModelConfig in lib/agents/llm-adapter.ts: a saved per-agent key
// switches a claude_local bot to that provider's API.
const ADAPTER_PROVIDER: Record<string, string> = {
  anthropic_api: "anthropic",
  openai_api: "openai",
  openrouter: "openrouter",
  gemini_api: "gemini",
  nvidia_api: "nvidia",
  deepseek_api: "deepseek",
  custom_http: "custom",
};

function effectiveModelLabel(adapter: string, tier: string, modelId: string | null, keyProvider: string | null): string {
  const provider = keyProvider ?? (adapter !== "claude_local" ? ADAPTER_PROVIDER[adapter] ?? adapter : null);
  if (!provider) return `Claude Code (${tier})`;
  return `${provider} · ${modelId ?? "provider default"}`;
}

export type DepartmentSettingsState = {
  timezone: string;
  daily_spend_cap_usd: number;
  ad_daily_cap_usd: number;
  auto_route: boolean;
  auto_handoff: boolean;
  feedback_loop_enabled: boolean;
  knowledge_scope: KnowledgeScope;
  channel_caps: Record<string, number>;
};

export async function getPrimaryBusiness() {
  const { data } = await getSupabase()
    .from("businesses")
    .select("id, name, type, goal, status, profile")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data;
}

type BotSecretInfo = {
  provider: string;
  api_key_masked: string;
  endpoint_url: string | null;
  model_id?: string | null;
  adapter_type?: string | null;
};

export async function loadBotSecretsSafe(businessId: string): Promise<Map<string, BotSecretInfo>> {
  const map = new Map<string, BotSecretInfo>();
  for (const [botId, rec] of listLocalSecrets(businessId)) {
    map.set(botId, {
      provider: rec.provider,
      api_key_masked: rec.api_key_masked,
      endpoint_url: rec.endpoint_url,
      model_id: rec.model_id ?? null,
      adapter_type: rec.adapter_type ?? null,
    });
  }
  try {
    const svc = getServiceSupabase();
    const { data, error } = await svc
      .from("bot_secrets")
      .select("bot_id, provider, api_key_masked, endpoint_url")
      .eq("business_id", businessId);
    if (!error && data) {
      for (const row of data) {
        const local = map.get(row.bot_id as string);
        map.set(row.bot_id as string, {
          ...local,
          provider: (row.provider as string) ?? "anthropic",
          api_key_masked: row.api_key_masked as string,
          endpoint_url: (row.endpoint_url as string | null) ?? null,
        });
      }
    }
  } catch {
    // SUPABASE_SERVICE_ROLE_KEY or bot_secrets table may not be configured yet
  }
  return map;
}

export async function getMarketingWorkspaceData() {
  const business = await getPrimaryBusiness();
  if (!business) return null;

  const supabase = getSupabase();
  const [
    settingsRes,
    botConfigsRes,
    botSecretsMap,
    handoffsRes,
    tasksRes,
    contentRes,
    claimsRes,
    gapsRes,
    eventsRes,
    reportsRes,
    mcpRes,
    team,
    policies,
    incidentsRes,
    spentToday,
    docsRes,
    deptConnsRes,
    taskTotalRes,
    taskDoneRes,
  ] = await Promise.all([
    supabase.from("marketing_department_settings").select("*").eq("business_id", business.id).maybeSingle(),
    supabase.from("marketing_bot_configs").select("*").eq("business_id", business.id),
    loadBotSecretsSafe(business.id),
    supabase.from("marketing_handoffs").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(25),
    supabase
      .from("tasks")
      .select("id, description, status, created_at, result, bot_id, objectives!inner(business_id, text)")
      .eq("objectives.business_id", business.id)
      .eq("agent", "marketing")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("content_items")
      .select("id, title, kind, channel, status, scheduled_for, post_format, media_urls, video_url, gate, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("claims_library").select("*").eq("business_id", business.id).order("created_at", { ascending: false }),
    supabase
      .from("market_gaps")
      .select("id, job_statement, segment, opportunity_score, search_keyword, status")
      .eq("business_id", business.id)
      .order("opportunity_score", { ascending: false })
      .limit(10),
    supabase
      .from("events")
      .select("id, type, agent, payload, created_at, task_id")
      .eq("business_id", business.id)
      .in("agent", ["marketing", "ceo"])
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("reports")
      .select("id, headline, summary, created_at")
      .eq("business_id", business.id)
      .eq("agent", "marketing")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("mcp_servers").select("id, name, departments, status").eq("business_id", business.id),
    teamFor(business.id),
    budgetPoliciesFor(business.id),
    supabase
      .from("budget_incidents")
      .select("*")
      .eq("business_id", business.id)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(10),
    todaySpendUsd("marketing"),
    supabase
      .from("documents")
      .select("id, title, kind, department, created_at, updated_at")
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .limit(40),
    supabase
      .from("department_connections")
      .select("*")
      .eq("business_id", business.id)
      .eq("department", "marketing"),
    // Real totals for the header; `tasks` above is only the latest 40.
    supabase
      .from("tasks")
      .select("id, objectives!inner(business_id)", { count: "exact", head: true })
      .eq("objectives.business_id", business.id)
      .eq("agent", "marketing"),
    supabase
      .from("tasks")
      .select("id, objectives!inner(business_id)", { count: "exact", head: true })
      .eq("objectives.business_id", business.id)
      .eq("agent", "marketing")
      .eq("status", "done"),
  ]);

  const s = settingsRes.data;
  const settings: DepartmentSettingsState = {
    timezone: s?.timezone ?? "UTC",
    daily_spend_cap_usd: s ? Number(s.daily_spend_cap_usd) : 5,
    ad_daily_cap_usd: s ? Number(s.ad_daily_cap_usd) : 0,
    auto_route: s?.auto_route ?? true,
    auto_handoff: s?.auto_handoff ?? true,
    feedback_loop_enabled: s?.feedback_loop_enabled ?? true,
    knowledge_scope: normalizeKnowledgeScope(s?.knowledge_scope),
    channel_caps: (s?.channel_caps as Record<string, number>) ?? DEFAULT_CHANNEL_CAPS,
  };

  const tasks = (tasksRes.data ?? []) as Array<{
    id: string;
    description: string;
    status: string;
    created_at: string;
    result: unknown;
    bot_id: string | null;
  }>;
  const cfgMap = new Map((botConfigsRes.data ?? []).map((c) => [c.bot_id as string, c]));
  const policyByScope = new Map<string, BudgetPolicyRecord>();
  for (const p of policies) {
    if (p.scope_type === "agent") policyByScope.set(p.scope_id, p);
  }

  const bots: MergedMarketingBot[] = await Promise.all(
    MARKETING_BOTS.map(async (def) => {
      const c = cfgMap.get(def.id);
      const enabled = c?.enabled ?? true;
      const botTasks = tasks.filter((t) => isBotTask(def, t));
      const policy = policyByScope.get(`marketing:${def.id}`);
      const creditSpentCents = policy
        ? await spendCentsInWindow(business.id, policy.window_kind, "agent", `marketing:${def.id}`)
        : 0;
      const secret = botSecretsMap.get(def.id);
      const adapterType = (c?.adapter_type as string) ?? secret?.adapter_type ?? "claude_local";
      const modelTier = (c?.model_tier as BotModelTier) ?? def.defaultModelTier;
      const modelId = (c?.model_id as string | null) ?? null;

      return {
        ...def,
        display_name: (c?.display_name as string) ?? def.name,
        title: (c?.title as string) ?? def.title,
        reports_to: (c?.reports_to as string) ?? "marketing",
        role_summary: (c?.role_summary as string) ?? def.roleSummary,
        adapter_type: (c?.adapter_type as string) ?? "claude_local",
        model_tier: modelTier,
        model_id: modelId,
        endpoint_url: (c?.endpoint_url as string | null) ?? null,
        custom_headers: ((c?.custom_headers as Record<string, string>) ?? {}),
        enabled,
        daily_budget_usd: c ? Number(c.daily_budget_usd) : def.defaultDailyBudgetUsd,
        credit_cap_usd: policy ? policy.amount_cents / 100 : null,
        credit_window: policy?.window_kind ?? "lifetime",
        credit_spent_usd: creditSpentCents / 100,
        heartbeat_enabled: c?.heartbeat_enabled ?? false,
        heartbeat_interval_sec: c?.heartbeat_interval_sec ?? 3600,
        timeout_sec: (c?.timeout_sec as number) ?? 300,
        grace_sec: (c?.grace_sec as number) ?? 15,
        wake_on_demand: (c?.wake_on_demand as boolean) ?? true,
        cooldown_sec: (c?.cooldown_sec as number) ?? 60,
        max_concurrent_runs: c?.max_concurrent_runs ?? 2,
        continue_after_max_turn: (c?.continue_after_max_turn as boolean) ?? false,
        continuation_attempts: (c?.continuation_attempts as number) ?? 2,
        continuation_delay_sec: (c?.continuation_delay_sec as number) ?? 10,
        env_vars: ((c?.env_vars as Record<string, string>) ?? {}),
        api_provider: secret?.provider ?? null,
        api_key_masked: secret?.api_key_masked ?? null,
        api_endpoint_url: secret?.endpoint_url ?? null,
        system_prompt_override: (c?.system_prompt_override as string | null) ?? null,
        allowed_tools: (c?.allowed_tools as string[]) ?? def.defaultTools,
        approval_tools: (c?.approval_tools as string[]) ?? [],
        blocked_tools: (c?.blocked_tools as string[]) ?? [],
        handoff_targets: (c?.handoff_targets as string[]) ?? def.defaultHandoffTargets,
        status: deriveBotStatus(def, tasks, enabled),
        active_task: botTasks.find((t) => t.status === "running" || t.status === "needs_approval")?.description ?? null,
        task_counts: {
          running: botTasks.filter((t) => t.status === "running").length,
          queued: botTasks.filter((t) => t.status === "queued").length,
          awaiting: botTasks.filter((t) => t.status === "needs_approval").length,
          done: botTasks.filter((t) => t.status === "done").length,
        },
        task_ids: botTasks.map((t) => t.id),
        effective_model: effectiveModelLabel(adapterType, modelTier, modelId ?? secret?.model_id ?? null, secret?.provider ?? null),
      };
    }),
  );

  const mcpServers = (mcpRes.data ?? []).filter((m) => servesDepartment((m.departments as string[]) ?? [], "marketing"));
  // Messaging Houses waiting for the founder (agents don't see them until approved).
  const { data: messagingDrafts } = await supabase
    .from("documents")
    .select("id, title, version, created_at")
    .eq("business_id", business.id)
    .eq("kind", "messaging")
    .is("approved_at", null)
    .order("created_at", { ascending: false })
    .limit(10);

  return {
    messagingDrafts: (messagingDrafts ?? []) as Array<{ id: string; title: string; version: number | null; created_at: string }>,
    business,
    supervisor: supervisorOf(team, "marketing")?.name ?? null,
    settings,
    bots,
    handoffs: handoffsRes.data ?? [],
    tasks,
    // null when the count query fails (e.g. older schema); fall back to `tasks`.
    taskTotals:
      taskTotalRes.count == null || taskDoneRes.count == null
        ? null
        : { total: taskTotalRes.count, done: taskDoneRes.count },
    contentItems: contentRes.data ?? [],
    claims: claimsRes.data ?? [],
    marketGaps: gapsRes.data ?? [],
    events: eventsRes.data ?? [],
    reports: reportsRes.data ?? [],
    mcpServers,
    budgetPolicies: policies,
    budgetIncidents: incidentsRes.data ?? [],
    spentToday,
    documents: docsRes.data ?? [],
    departmentConnections: deptConnsRes.data ?? [],
  };
}

export type MarketingWorkspaceData = NonNullable<Awaited<ReturnType<typeof getMarketingWorkspaceData>>>;
