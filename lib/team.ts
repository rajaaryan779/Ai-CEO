import { getSupabase } from "@/lib/supabase/server";

export type TeamMember = {
  id: string;
  name: string;
  title: string | null;
  email: string | null;
  owns: string[];
  // Signs off public content when the business is regulated (lib/policy/sign-off.ts).
  expert_reviewer: boolean;
};

export async function teamFor(businessId: string): Promise<TeamMember[]> {
  const { data } = await getSupabase()
    .from("team_members")
    .select("id, name, title, email, owns, expert_reviewer")
    .eq("business_id", businessId)
    .order("created_at", { ascending: true });
  return (data ?? []) as TeamMember[];
}

// The person who supervises a department (first match if several do).
export const supervisorOf = (team: TeamMember[], agent: string) => team.find((m) => m.owns.includes(agent)) ?? null;

// The CEO names people freely ("Dev", "Dev Mehta"); match full name first, then first name.
export function findMember(team: TeamMember[], name: string | null | undefined) {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return null;
  return (
    team.find((m) => m.name.toLowerCase() === n) ??
    team.find((m) => m.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]) ??
    null
  );
}

export function teamBrief(team: TeamMember[]) {
  if (!team.length) return "No team members listed yet.";
  return team
    .map(
      (m) =>
        `- ${m.name}${m.title ? ` (${m.title})` : ""}${m.owns.length ? `, supervises: ${m.owns.join(", ")}` : ""}`,
    )
    .join("\n");
}
