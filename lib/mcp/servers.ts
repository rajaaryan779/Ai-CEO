import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";

// Which departments' agents get a server's tools: {"*"} means all.
export const Departments = z
  .array(z.enum(["*", ...DEPARTMENT_IDS]), { error: "pick at least one department" })
  .min(1, { error: "pick at least one department" })
  .transform((d) => (d.includes("*") ? ["*"] : [...new Set(d)]));

export async function firstBusinessId() {
  const { data } = await getSupabase()
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id as string | undefined;
}
