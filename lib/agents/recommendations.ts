import { getSupabase } from "@/lib/supabase/server";
import { departmentFor } from "@/lib/agents/registry";

export { departmentFor };

type Recommendation = { action: string; owner: string; why: string; task_id?: string };
type ReportBody = { recommendations?: Recommendation[] } & Record<string, unknown>;

const EXEC_NAMES: Record<string, string> = { cfo: "CFO", coo: "COO", chief_of_staff: "Chief of Staff" };

export async function followupsObjectiveId(businessId: string) {
  const supabase = getSupabase();
  const find = () =>
    supabase.from("objectives").select("id").eq("business_id", businessId).eq("kind", "followups").maybeSingle();

  const { data: existing } = await find();
  if (existing) return existing.id as string;

  const { data: created, error } = await supabase
    .from("objectives")
    .insert({
      business_id: businessId,
      kind: "followups",
      text: "Follow-ups from the executive team",
      target_metric: "n/a",
      target_value: 0,
    })
    .select("id")
    .single();
  if (created) return created.id as string;

  // Lost a race with a parallel click: the unique index let the other insert win.
  const { data: winner } = await find();
  if (winner) return winner.id as string;
  throw new Error(error?.message ?? "could not create the follow-ups objective");
}

export async function acceptRecommendation(reportId: string, index: number) {
  const supabase = getSupabase();
  const { data: report } = await supabase
    .from("reports")
    .select("id, business_id, agent, body")
    .eq("id", reportId)
    .maybeSingle();
  if (!report) return { status: 404, body: { error: "report not found" } };

  const body = report.body as ReportBody;
  const rec = body.recommendations?.[index];
  if (!rec) return { status: 400, body: { error: "no recommendation at that position" } };
  if (rec.task_id) return { status: 409, body: { error: "already turned into a task", taskId: rec.task_id } };

  const agent = departmentFor(rec.owner);
  if (!agent) {
    return { status: 400, body: { error: `'${rec.owner}' is not a department, so there's no agent to give this to` } };
  }

  const objectiveId = await followupsObjectiveId(report.business_id);
  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      objective_id: objectiveId,
      agent,
      status: "queued",
      description: `${rec.action} (Recommended by the ${EXEC_NAMES[report.agent] ?? report.agent}: ${rec.why})`,
    })
    .select("id")
    .single();
  if (error || !task) return { status: 500, body: { error: error?.message ?? "could not create the task" } };

  // ponytail: read-modify-write on the report body; two people accepting different
  // recommendations at the same instant could drop one mark. Fine for one founder.
  const recommendations = [...(body.recommendations ?? [])];
  recommendations[index] = { ...rec, task_id: task.id };
  await supabase.from("reports").update({ body: { ...body, recommendations } }).eq("id", report.id);

  await supabase.from("events").insert({
    business_id: report.business_id,
    task_id: task.id,
    agent: report.agent,
    type: "recommendation_accepted",
    payload: { report_id: report.id, index, action: rec.action, assigned_to: agent },
  });

  return { status: 200, body: { taskId: task.id as string } };
}
