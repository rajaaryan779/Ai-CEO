"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Status = { kind: "ok" | "error"; text: string } | null;
type Option = { value: string; label: string };

const fieldClass =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "something went wrong");
  return json;
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p
      aria-live="polite"
      className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}
    >
      {status?.text}
    </p>
  );
}

export function AddMemberForm({ departments }: { departments: Option[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [owns, setOwns] = useState<string[]>([]);
  const [expert, setExpert] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/team", "POST", { name, title, email, owns, expert_reviewer: expert });
      setName("");
      setTitle("");
      setEmail("");
      setOwns([]);
      setExpert(false);
      setStatus({ kind: "ok", text: "Added to the team." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="member-name">Name</Label>
          <Input id="member-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="member-title">Job title</Label>
          <Input id="member-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="member-email">Email (optional)</Label>
          <Input id="member-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Supervises (gets this department&apos;s approvals and alerts)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {departments.map((d) => (
            <label key={d.value} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={owns.includes(d.value)}
                onChange={(e) =>
                  setOwns((o) => (e.target.checked ? [...o, d.value] : o.filter((x) => x !== d.value)))
                }
              />
              {d.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-1.5 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={expert}
          onChange={(e) => setExpert(e.target.checked)}
        />
        Expert reviewer (signs off public content when the company works in a regulated field)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Adding…" : "Add team member"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function ExpertReviewerToggle({ id, name, on }: { id: string; name: string; on: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function toggle() {
    setPending(true);
    try {
      await send("/api/team", "PATCH", { id, expert_reviewer: !on });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 px-2 text-xs"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      aria-label={on ? `Stop ${name} being an expert reviewer` : `Make ${name} an expert reviewer`}
    >
      {pending ? "Saving…" : on ? "Unmark reviewer" : "Make reviewer"}
    </Button>
  );
}

export function RemoveMemberButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function remove() {
    if (!window.confirm(`Remove ${name} from the team? Their open tasks become unassigned.`)) return;
    setPending(true);
    try {
      await send(`/api/team?id=${encodeURIComponent(id)}`, "DELETE");
      router.refresh();
    } catch {
      setPending(false);
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 border-destructive px-2 text-xs text-destructive hover:bg-destructive/10"
      onClick={remove}
      disabled={pending}
      aria-label={`Remove ${name}`}
    >
      {pending ? "Removing…" : "Remove"}
    </Button>
  );
}

export function AssignTaskForm({ people, objectives }: { people: Option[]; objectives: Option[] }) {
  const router = useRouter();
  const [assignee, setAssignee] = useState(people[0]?.value ?? "");
  const [description, setDescription] = useState("");
  const [objective, setObjective] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  if (!people.length) return <p className="text-sm text-muted-foreground">Add a team member first.</p>;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/team/tasks", "POST", {
        assignee_id: assignee,
        description,
        ...(objective && { objective_id: objective }),
      });
      setDescription("");
      setStatus({ kind: "ok", text: "Assigned." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assign-to">Person</Label>
          <select id="assign-to" className={`h-8 py-0 ${fieldClass}`} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            {people.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assign-goal">Toward goal (optional)</Label>
          <select id="assign-goal" className={`h-8 py-0 ${fieldClass}`} value={objective} onChange={(e) => setObjective(e.target.value)}>
            <option value="">No specific goal</option>
            {objectives.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="assign-text">Task</Label>
        <textarea
          id="assign-text"
          className={`min-h-16 ${fieldClass}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Call Harbor Creative Co. about their annual plan and confirm the discount"
          required
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Assigning…" : "Assign task"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function CompleteTaskButtons({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"done" | "blocked" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function finish(outcome: "done" | "blocked") {
    const note = window.prompt(outcome === "done" ? "What was done? (optional)" : "What's blocking it? (optional)");
    if (note === null) return;
    setPending(outcome);
    setError(null);
    try {
      await send(`/api/tasks/${taskId}/complete`, "POST", { outcome, note });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Button size="sm" onClick={() => finish("done")} disabled={pending !== null}>
        {pending === "done" ? "Saving…" : "Done"}
      </Button>
      <Button size="sm" variant="outline" onClick={() => finish("blocked")} disabled={pending !== null}>
        {pending === "blocked" ? "Saving…" : "Can't do"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
