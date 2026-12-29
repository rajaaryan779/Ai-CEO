"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronRight, Copy, Loader2, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReportView } from "@/components/report-view";
import { TOOL_FORMS, formParams, type ToolField } from "@/lib/marketing/tool-forms";

type Run = { id: string; description: string; status: string; created_at: string; summary: string | null; error: string | null };
type Score = { label: string; unit: string; tool: string; value: number | null; before: number | null; subject: string | null; at: string | null };
type Draft = { id: string; kind: string; channel: string | null; title: string; status: string; scheduled_for: string | null };
type Company = { name: string; type: string | null; goal: string | null; profile: Record<string, unknown> };
type Overview = { runs: Run[]; scores: Score[]; drafts: Draft[]; setup: { website: string | null; paused: boolean; search_console: boolean; google_key: boolean; article_site: string; linkedin: boolean; email: boolean; meta_ads: string; company: Company } };
type RunDetail = Run & { report: string | null; data: Record<string, unknown> };

const STATUS: Record<string, { label: string; className: string }> = {
  queued: { label: "Waiting", className: "text-muted-foreground" },
  running: { label: "Working", className: "text-foreground" },
  done: { label: "Done", className: "text-success" },
  failed: { label: "Failed", className: "text-destructive" },
  needs_approval: { label: "Needs your approval", className: "text-attention" },
};
const isLive = (s?: string) => s === "queued" || s === "running";
const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";
const ago = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : new Date(iso).toLocaleDateString();
};

// Run any of the bot's tools and read the result, without going through chat or a plan.
export function BotWorkTab({ botId, tools, modelProblem, onOpenSettings }: { botId: string; tools: string[]; modelProblem: string | null; onOpenSettings: () => void }) {
  const api = `/api/marketing/bots/${botId}/run`;
  const runnable = tools.filter((t) => TOOL_FORMS[t]);
  const groups = [...new Set(runnable.map((t) => TOOL_FORMS[t].group))];
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tool, setTool] = useState(runnable[0] ?? "");
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch(api).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok && json) setOverview(json as Overview);
    else setError(json?.error ?? "Could not load this bot's runs. Check that the app is running.");
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server on mount
    void refresh();
  }, [refresh]);

  // Follow the open run until it ends.
  useEffect(() => {
    if (!openRun) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      const res = await fetch(`${api}?task=${openRun}`).catch(() => null);
      const json = (await res?.json().catch(() => null)) as RunDetail | null;
      if (stopped) return;
      if (res?.ok && json) {
        setDetail(json);
        if (!isLive(json.status)) return void refresh();
      }
      timer = setTimeout(poll, 4000);
    };
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [openRun, api, refresh]);

  function pick(t: string) {
    setTool(t);
    setValues({});
    setError(null);
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const built = formParams(TOOL_FORMS[tool], values);
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, params: built.params }) }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { task?: Run; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !json?.task) return setError(json?.error ?? "Could not start. Check that the app is running, then try again.");
    setDetail(null);
    setOpenRun(json.task.id);
    void refresh();
  }

  const form = TOOL_FORMS[tool];
  const setup = overview?.setup;
  const missing =
    form?.needs === "model" && modelProblem ? modelProblem
      : form?.needs === "search_console" && setup && !setup.search_console ? "Search Console is not connected. Set GSC_SERVICE_ACCOUNT_JSON in .env.local and add that service account to the property."
        : form?.needs === "google_key" && setup && !setup.google_key ? "Works without a key, but Google often refuses. A free GOOGLE_API_KEY in .env.local makes it reliable."
          : form?.needs === "article_site" && setup && setup.article_site !== "ok"
            ? setup.article_site !== "none" ? setup.article_site : tool === "check_sent_articles" ? "No website is connected yet, so there is nothing to check." : "No website is connected yet, so this is a practice run: nothing is sent."
            : form?.needs === "linkedin" && setup && !setup.linkedin ? "LinkedIn is not connected yet, so this is a practice run: nothing is posted."
              : form?.needs === "email" && setup && !setup.email ? "Email sending is not connected yet, so this is a practice run: nothing is sent."
                : form?.needs === "community" ? "No community can be connected yet, so this is a practice run: nothing is posted."
                  : form?.needs === "meta_ads" && setup && setup.meta_ads !== "ok" ? (setup.meta_ads === "sample" ? "No ad account is connected, so the report uses sample data." : setup.meta_ads)
                    : null;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
      {setup && !setup.website && <WebsiteNotice company={setup.company} onSaved={refresh} />}
      {modelProblem && (
        <Notice title="Writing tools cannot run yet" action={<Button type="button" size="sm" variant="outline" onClick={onOpenSettings}>Open settings</Button>}>
          {modelProblem} Tools that only measure and search still work.
        </Notice>
      )}

      {overview && overview.scores.length > 0 && (
        <section aria-label="Latest scores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {overview.scores.map((s) => (
            <button key={s.label} type="button" onClick={() => pick(s.tool)} className="rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {s.value === null ? <span className="text-base font-medium text-muted-foreground">Not checked</span> : <>{s.value}<span className="text-sm font-normal text-muted-foreground">{s.unit}</span></>}
                {s.value !== null && s.before !== null && s.value !== s.before && (
                  <span className={`ml-2 text-xs font-medium ${s.value > s.before ? "text-success" : "text-destructive"}`}>{s.value > s.before ? "up" : "down"} {Math.abs(s.value - s.before)}</span>
                )}
              </p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{s.at ? `${s.subject}, ${ago(s.at)}` : "Run it below"}</p>
            </button>
          ))}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <nav aria-label="Tools" className="flex flex-col gap-4 self-start">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground lg:hidden">
            Tool
            <select value={tool} onChange={(e) => pick(e.target.value)} className={inputClass}>
              {groups.map((g) => <optgroup key={g} label={g}>{runnable.filter((t) => TOOL_FORMS[t].group === g).map((t) => <option key={t} value={t}>{TOOL_FORMS[t].label}</option>)}</optgroup>)}
            </select>
          </label>
          {groups.map((g) => (
            <div key={g} className="hidden lg:block">
              <h2 className="mb-1 px-3 text-xs font-medium text-muted-foreground">{g}</h2>
              {runnable.filter((t) => TOOL_FORMS[t].group === g).map((t) => (
                <button key={t} type="button" onClick={() => pick(t)} aria-current={t === tool ? "true" : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${t === tool ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"}`}>
                  {TOOL_FORMS[t].label}
                  {t === tool && <ChevronRight className="size-4 text-primary" aria-hidden />}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          {form && (
            <form onSubmit={run} className="rounded-xl border border-border bg-card p-5">
              <h2 className="text-lg font-semibold">{form.label}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{form.what}</p>
              {form.fields.length > 0 && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {form.fields.map((f) => <Field key={`${tool}-${f.name}`} field={f} drafts={overview?.drafts ?? []} value={values[f.name]} onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))} />)}
                </div>
              )}
              {missing && <p className="mt-4 text-sm text-attention">{missing}</p>}
              {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={busy || setup?.paused}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  {busy ? "Starting" : "Run"}
                </Button>
                <span className="text-xs text-muted-foreground">{setup?.paused ? "Agents are paused. Resume them to run tools." : form.minutes ? `Takes ${form.minutes}` : ""}</span>
              </div>
            </form>
          )}

          {openRun && <RunResult run={detail} />}

          <section>
            <h2 className="mb-2 text-sm font-semibold">Recent work</h2>
            {!overview ? <p className="text-sm text-muted-foreground">{error ? "Not loaded." : "Loading"}</p>
              : overview.runs.length === 0 ? <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">Nothing yet. Pick a tool and press Run; results stay here.</p>
                : (
                  <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                    {overview.runs.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => { if (r.id !== openRun) setDetail(null); setOpenRun(r.id); }} aria-expanded={r.id === openRun} className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-accent/50">
                          <span className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="line-clamp-1 font-medium">{r.description.replace(/^(\[[^\]]+\]\s*)+/, "")}</span>
                            <span className="shrink-0 text-xs text-muted-foreground"><span className={STATUS[r.status]?.className}>{STATUS[r.status]?.label ?? r.status}</span>, {ago(r.created_at)}</span>
                          </span>
                          {(r.summary ?? r.error) && <span className="line-clamp-2 text-xs text-muted-foreground">{r.summary ?? r.error}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({ field: f, drafts, value, onChange }: { field: ToolField; drafts: Draft[]; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  const id = `tool-${f.name}`;
  if (f.type === "checkbox") {
    return <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-primary" />{f.label}</label>;
  }
  const text = typeof value === "string" ? value : "";
  const match = f.drafts;
  const choices = match ? drafts.filter((d) => match.kinds.includes(d.kind) && match.statuses.includes(d.status) && !(match.unscheduled && d.scheduled_for)) : [];
  const long = f.type === "list" || f.type === "sites" || f.type === "kpis";
  const common = { id, value: text, required: f.required, placeholder: f.placeholder, "aria-describedby": f.hint ? `${id}-hint` : undefined, className: inputClass };
  return (
    <div className={`flex flex-col gap-1 ${long ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-sm font-medium">{f.label}{f.required ? "" : <span className="font-normal text-muted-foreground"> (optional)</span>}</label>
      {f.type === "select" ? (
        <select {...common} onChange={(e) => onChange(e.target.value)}>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      ) : f.type === "draft" ? (
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          <option value="">{choices.length ? (f.required ? "Choose one" : "Not chosen") : "No draft is ready"}</option>
          {choices.map((d) => <option key={d.id} value={d.id}>{d.title.slice(0, 90)}{d.channel ? ` (${d.channel})` : ""}</option>)}
        </select>
      ) : long ? (
        <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} inputMode={f.type === "number" ? "numeric" : f.type === "url" ? "url" : undefined} onChange={(e) => onChange(e.target.value)} />
      )}
      {f.hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{f.hint}</p>}
    </div>
  );
}

function RunResult({ run }: { run: RunDetail | null }) {
  const [copied, setCopied] = useState(false);
  if (!run) return <section className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground" aria-live="polite">Loading the result</section>;
  const live = isLive(run.status);
  const code = [run.data.script, run.data.body].find((v): v is string => typeof v === "string" && v.length > 0);
  return (
    <section className="rounded-xl border border-border bg-card p-5" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{run.description.replace(/^(\[[^\]]+\]\s*)+/, "")}</h2>
        <Badge variant="outline" className={STATUS[run.status]?.className}>{live && <Loader2 className="size-3 animate-spin" aria-hidden />}{STATUS[run.status]?.label ?? run.status}</Badge>
      </div>
      {live && <p className="mt-2 text-sm text-muted-foreground">You can leave this page; the result will be under Recent work.</p>}
      {run.status === "needs_approval" && <p className="mt-2 text-sm text-attention">Approve or reject it on the Overview page.</p>}
      {run.error && <p className="mt-2 text-sm text-destructive">{run.error}</p>}
      {run.summary && <p className="mt-2 text-sm">{run.summary}</p>}
      {(run.report || code) && (
        <div className="mt-3">
          <Button type="button" size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(code ?? run.report ?? ""); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}{copied ? "Copied" : code ? "Copy the code" : "Copy the report"}
          </Button>
        </div>
      )}
      {run.report && <div className="mt-4 border-t border-border pt-4"><ReportView text={run.report} /></div>}
      {!run.report && run.status === "done" && Object.keys(run.data).length > 0 && (
        <details className="mt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Full data</summary><pre tabIndex={0} className="mt-2 max-h-96 overflow-auto rounded-lg border border-border bg-background p-3 font-mono whitespace-pre-wrap break-all">{JSON.stringify(run.data, null, 2)}</pre></details>
      )}
    </section>
  );
}

function Notice({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-attention/40 bg-attention-soft p-4">
      <div className="flex min-w-0 flex-1 basis-72 gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-attention" aria-hidden />
        <div className="text-sm"><h2 className="font-semibold">{title}</h2><p className="mt-0.5 text-muted-foreground">{children}</p></div>
      </div>
      {action}
    </section>
  );
}

function WebsiteNotice({ company, onSaved }: { company: Company; onSaved: () => Promise<void> }) {
  const router = useRouter();
  const [site, setSite] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const website = /^https?:\/\//i.test(site.trim()) ? site.trim() : `https://${site.trim()}`;
    // The company API replaces the whole profile, so send back what is there plus the website.
    const res = await fetch("/api/company", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: company.name, type: company.type, goal: company.goal, profile: { ...company.profile, website } }) }).catch(() => null);
    const json = await res?.json().catch(() => null);
    setSaving(false);
    if (!res?.ok) return setError(json?.error ?? "Could not save the website");
    await onSaved();
    router.refresh();
  }
  return (
    <Notice title="Add the company website" action={
      <form onSubmit={save} className="flex w-full flex-wrap gap-2 sm:w-auto">
        <input aria-label="Company website" required value={site} onChange={(e) => setSite(e.target.value)} placeholder="example.com" inputMode="url" className={`${inputClass} min-w-0 flex-1 sm:w-64`} />
        <Button type="submit" disabled={saving}>{saving ? "Saving" : "Save"}</Button>
        {error && <p role="alert" className="w-full text-xs text-destructive">{error}</p>}
      </form>
    }>
      Until it is set, every check needs a website typed in, and articles cannot be written.
    </Notice>
  );
}
