// Sales tools (docs/departments/sales.md §6). score_lead, add_contact and
// update_deal_stage work on the real pipeline tables with the rules in code
// (lib/sales/*). draft_outreach and offer_discount are still mocks until
// phases 3 and 4 (templates, the email guard, the discount ladder).

import type { ToolCtx } from "@/lib/agents/registry";
import { scoreLead } from "@/lib/sales/score";
import { addContact, findContact, moveDeal, SalesError } from "@/lib/sales/pipeline";
import { getSupabase } from "@/lib/supabase/server";

export type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };

function need(ctx: ToolCtx | undefined) {
  if (!ctx) throw new Error("sales tools need the business and task they run for");
  return ctx;
}

// A refusal from the rules reads as "denied: why", so the failed task says why.
async function ruled<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof SalesError && err.status === 422) throw new Error(`denied: ${err.message}`);
    throw err;
  }
}

const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

export async function score_lead(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const { businessId } = need(ctx);
  const contact = await findContact(businessId, String(params.contact ?? params.lead_name ?? ""));
  const { score, reasons } = scoreLead({
    team_size: num(params.team_size),
    role: (params.role as string) ?? contact.role,
    industry: params.industry as string,
    intent: params.intent as string,
    active_users_first_week: num(params.active_users_first_week),
  });
  const { error } = await getSupabase().from("contacts").update({ fit_score: score }).eq("id", contact.id);
  if (error) throw new Error(`could not save the score: ${error.message}`);
  return {
    status: "ok",
    summary: `Scored ${contact.name}${contact.company ? ` (${contact.company})` : ""} at ${score}/100: ${reasons.filter((r) => !r.startsWith("0")).join("; ") || "no fit or intent signals"}`,
    data: { contact_id: contact.id, score, reasons },
  };
}

export async function add_contact(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const { businessId } = need(ctx);
  const { contact } = await ruled(() => addContact(businessId, params, "sales"));
  return {
    status: "ok",
    summary: `Added ${contact.name} <${contact.email}> with consent basis ${params.consent_basis}`,
    data: { contact_id: contact.id },
  };
}

export async function update_deal_stage(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const { businessId } = need(ctx);
  let dealId = String(params.deal_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(dealId)) {
    // The agent named the buyer, not the deal: use that contact's open deal.
    const contact = await findContact(businessId, dealId);
    const { data: deal } = await getSupabase()
      .from("deals")
      .select("id")
      .eq("contact_id", contact.id)
      .not("stage", "in", "(closed_won,closed_lost)")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!deal) throw new Error(`${contact.name} has no open deal`);
    dealId = deal.id;
  }
  const moved = await ruled(() => moveDeal(businessId, dealId, params, "sales"));
  return { status: "ok", summary: `Moved the deal from ${moved.from} to ${moved.to}`, data: moved };
}

export async function draft_outreach(params: Record<string, unknown>): Promise<ToolResult> {
  const leadName = String(params.lead_name ?? "unknown lead");
  const channel = String(params.channel ?? "email");
  return {
    status: "ok",
    summary: `Drafted ${channel} outreach to "${leadName}"`,
    data: { lead_name: leadName, channel },
  };
}

export async function offer_discount(params: Record<string, unknown>): Promise<ToolResult> {
  const leadName = String(params.lead_name ?? "unknown lead");
  const amountUsd = Number(params.amount_usd ?? 0);
  return {
    status: "ok",
    summary: `Offered "${leadName}" a $${amountUsd} discount`,
    data: { lead_name: leadName, amount_usd: amountUsd },
  };
}

export const salesTools = { score_lead, add_contact, update_deal_stage, draft_outreach, offer_discount };
