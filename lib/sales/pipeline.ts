// Pipeline writes shared by the Sales tools and the Pipeline page's routes.
// Every rule lives in the pure modules (stages.ts, score.ts); this file only
// loads, checks and saves.

import { getSupabase } from "@/lib/supabase/server";
import { checkMove, isStage, type Stage } from "@/lib/sales/stages";
import { consentRefusal } from "@/lib/sales/score";

export class SalesError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function firstBusinessId() {
  const { data } = await getSupabase()
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!data) throw new SalesError(400, "no business seeded");
  return data.id as string;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export type ContactInput = {
  email?: unknown;
  name?: unknown;
  company?: unknown;
  role?: unknown;
  timezone?: unknown;
  consent_basis?: unknown;
  source_url?: unknown;
};

// Adds a contact. Denied in code without a valid consent basis (§6, §7).
// With dealValueUsd (a person on the Pipeline page) it also opens a deal in Qualified.
export async function addContact(businessId: string, input: ContactInput, by: string, dealValueUsd?: number) {
  const refusal = consentRefusal(input.consent_basis, str(input.source_url));
  if (refusal) throw new SalesError(422, refusal);
  const email = str(input.email)?.toLowerCase();
  const name = str(input.name);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new SalesError(400, "a valid email is required");
  if (!name) throw new SalesError(400, "a name is required");

  const supabase = getSupabase();
  const { data: contact, error } = await supabase
    .from("contacts")
    .insert({
      business_id: businessId,
      email,
      name,
      company: str(input.company),
      role: str(input.role),
      timezone: str(input.timezone),
      consent_basis: input.consent_basis,
      source_url: str(input.source_url),
      status: dealValueUsd === undefined ? "new" : "accepted",
    })
    .select("id, email, name, company")
    .single();
  if (error?.code === "23505") throw new SalesError(409, `${email} is already a contact`);
  if (error) throw new Error(`could not save the contact: ${error.message}`);

  if (dealValueUsd === undefined) return { contact, deal: null };
  const evidence = `Added by a person with consent basis ${input.consent_basis}`;
  const { data: deal, error: dealError } = await supabase
    .from("deals")
    .insert({ business_id: businessId, contact_id: contact.id, value_usd: dealValueUsd, evidence: { qualified: evidence } })
    .select("id, stage")
    .single();
  if (dealError) throw new Error(`could not open the deal: ${dealError.message}`);
  await supabase.from("deal_stage_changes").insert({ deal_id: deal.id, from_stage: null, to_stage: "qualified", evidence, by_agent: by });
  return { contact, deal };
}

export type MoveInput = { stage?: unknown; evidence?: unknown; lost_reason?: unknown };

// Moves a deal if the exit-criteria check allows it; otherwise a 422 with the plain reason.
export async function moveDeal(businessId: string, dealId: string, input: MoveInput, by: string) {
  const supabase = getSupabase();
  const { data: deal } = await supabase
    .from("deals")
    .select("id, stage, evidence")
    .eq("id", dealId)
    .eq("business_id", businessId)
    .maybeSingle();
  if (!deal) throw new SalesError(404, `no deal with id ${dealId}`);

  const from = deal.stage as Stage;
  const to = String(input.stage ?? "");
  const evidence = str(input.evidence);
  const lostReason = str(input.lost_reason);
  const check = checkMove({ from, to, evidence, lostReason, by });
  if (!check.ok || !isStage(to)) throw new SalesError(422, check.ok ? "unknown stage" : check.reason);

  const note = evidence ?? `Lost: ${lostReason}`;
  // Only moves if nobody moved it since we read it.
  const { data: moved, error } = await supabase
    .from("deals")
    .update({
      stage: to,
      evidence: { ...(deal.evidence as Record<string, string>), [to]: note },
      lost_reason: to === "closed_lost" ? lostReason : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", deal.id)
    .eq("stage", from)
    .select("id, stage")
    .maybeSingle();
  if (error) throw new Error(`could not move the deal: ${error.message}`);
  if (!moved) throw new SalesError(409, "the deal was moved by someone else; refresh and try again");
  await supabase.from("deal_stage_changes").insert({ deal_id: deal.id, from_stage: from, to_stage: to, evidence: note, by_agent: by });
  return { deal_id: deal.id, from, to };
}

// A contact by id, email, name or company, for tools the agent calls with what the task says.
export async function findContact(businessId: string, ref: string) {
  const supabase = getSupabase();
  const base = () => supabase.from("contacts").select("id, email, name, company, role").eq("business_id", businessId);
  const clean = ref.trim();
  const { data } = /^[0-9a-f-]{36}$/i.test(clean)
    ? await base().eq("id", clean).limit(2)
    : clean.includes("@")
      ? await base().ilike("email", clean).limit(2)
      : await base().or(`name.ilike.${clean.replace(/[,()*%]/g, " ")},company.ilike.${clean.replace(/[,()*%]/g, " ")}`).limit(2);
  if (!data?.length) throw new SalesError(404, `no contact matches "${clean}"`);
  if (data.length > 1) throw new SalesError(409, `more than one contact matches "${clean}"; use the email`);
  return data[0];
}
