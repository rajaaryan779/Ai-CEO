"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Option = { value: string; label: string };
type Permission = "approval" | "allowed" | "blocked";
export type McpServerView = {
  id: string;
  name: string;
  departments: string[];
  transport: "http" | "stdio";
  auth: "none" | "oauth";
  signedIn: boolean;
  url: string | null;
  command: string | null;
  args: string[];
  token_env: string | null;
  headers: Record<string, string>;
  env_vars: string[];
  publishes: boolean;
  status: "untested" | "ok" | "error";
  last_error: string | null;
  // Formatted on the server, so the client renders the same text (no hydration mismatch).
  tested: string | null;
  tools: { id: string; name: string; description: string; permission: Permission }[];
};

const fieldClass =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function send(url: string, body: unknown, method = "POST") {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "something went wrong");
  return json;
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Check({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={"flex items-center gap-2 text-sm " + (disabled ? "opacity-50" : "")}>
      <input type="checkbox" className="size-4 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

// "All departments" or any set of departments; {"*"} means all.
function DepartmentPicker({ value, onChange, options, disabled }: { value: string[]; onChange: (v: string[]) => void; options: Option[]; disabled?: boolean }) {
  const all = value.includes("*");
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">Who can use it</legend>
      <Check checked={all} onChange={(v) => onChange(v ? ["*"] : [])}>
        All departments
      </Check>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        {options.map((o) => (
          <Check
            key={o.value}
            checked={all || value.includes(o.value)}
            disabled={all}
            onChange={(v) => onChange(v ? [...value, o.value] : value.filter((d) => d !== o.value))}
          >
            {o.label}
          </Check>
        ))}
      </div>
    </fieldset>
  );
}

// "X-Api-Key=MCP_HUBSPOT_KEY" lines -> {"X-Api-Key": "MCP_HUBSPOT_KEY"}
const parseHeaders = (text: string) =>
  Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((l) => l.split("="))
      .filter(([k, v]) => k?.trim() && v?.trim())
      .map(([k, v]) => [k.trim(), v.trim()]),
  );
const splitList = (text: string) => text.split(/[\s,]+/).filter(Boolean);

const EMPTY = { name: "", transport: "http", auth: "none", url: "", command: "", args: "", token_env: "", headers: "", env_vars: "" };

export function AddMcpServerForm({ departments }: { departments: Option[] }) {
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [depts, setDepts] = useState<string[]>(["*"]);
  const [publishes, setPublishes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));
  const http = f.transport === "http";
  const oauth = http && f.auth === "oauth";
  const tokenName = f.token_env || `MCP_${(f.name || "wordpress").toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_TOKEN`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/mcp/servers", {
        name: f.name.trim(),
        transport: f.transport,
        departments: depts,
        publishes,
        ...(http
          ? { auth: f.auth, url: f.url, token_env: oauth ? "" : f.token_env, headers: parseHeaders(f.headers) }
          : { command: f.command, args: splitList(f.args), env_vars: splitList(f.env_vars) }),
      });
      setF(EMPTY);
      setDepts(["*"]);
      setPublishes(false);
      setStatus({ kind: "ok", text: oauth ? "Added. Press Sign in below, then Test." : "Added. Press Test below to list its tools." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="m-name" label="Name" hint="A short slug, e.g. wordpress or hubspot. Tools show up as mcp__name__tool.">
          <Input id="m-name" value={f.name} onChange={set("name")} placeholder="wordpress" required pattern="[a-z][a-z0-9\-]{0,31}" />
        </Field>
        <Field id="m-transport" label="Connection type">
          <select id="m-transport" className={`h-8 ${fieldClass} py-0`} value={f.transport} onChange={set("transport")}>
            <option value="http">Web address (HTTP)</option>
            <option value="stdio">Local command (stdio, development only)</option>
          </select>
        </Field>
      </div>
      {http ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id="m-url" label="Server URL" hint="https, or http://localhost while developing.">
              <Input id="m-url" type="url" value={f.url} onChange={set("url")} placeholder="https://example.com/mcp" required />
            </Field>
            <Field
              id="m-auth"
              label="How it signs in"
              hint={oauth ? "After adding it, press Sign in and log in on the app's own page. Works for servers like Notion, HubSpot or Linear." : undefined}
            >
              <select id="m-auth" className={`h-8 ${fieldClass} py-0`} value={f.auth} onChange={set("auth")}>
                <option value="none">API key, or no login</option>
                <option value="oauth">OAuth sign-in (log in on the app&apos;s page)</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {!oauth && (
            <Field
              id="m-token"
              label="Token variable name (optional)"
              hint={
                <>
                  Sent as a Bearer token. Add <code className="font-mono">{tokenName}=...</code> to .env.local and restart. The token
                  itself is never saved here.
                </>
              }
            >
              <Input id="m-token" value={f.token_env} onChange={set("token_env")} placeholder={tokenName} className="font-mono" />
            </Field>
            )}
            <Field id="m-headers" label="Extra headers (optional)" hint="One per line: header name = variable name, e.g. X-Api-Key=MCP_HUBSPOT_KEY">
              <textarea id="m-headers" className={`min-h-16 font-mono ${fieldClass}`} value={f.headers} onChange={set("headers")} />
            </Field>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field id="m-command" label="Command" hint="e.g. npx or node">
            <Input id="m-command" value={f.command} onChange={set("command")} placeholder="npx" required className="font-mono" />
          </Field>
          <Field id="m-args" label="Arguments" hint="Separated by spaces">
            <Input id="m-args" value={f.args} onChange={set("args")} placeholder="-y some-mcp-server" className="font-mono" />
          </Field>
          <Field id="m-env" label="Variables to pass (optional)" hint="Names only, from .env.local">
            <Input id="m-env" value={f.env_vars} onChange={set("env_vars")} placeholder="MCP_NOTION_TOKEN" className="font-mono" />
          </Field>
        </div>
      )}
      <DepartmentPicker value={depts} onChange={setDepts} options={departments} />
      <Check checked={publishes} onChange={setPublishes}>
        Can publish: its tools put words in front of customers, so they also go through the publish check
      </Check>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving || depts.length === 0}>
          {saving ? "Adding…" : "Add server"}
        </Button>
        <p aria-live="polite" className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}>
          {status?.text}
        </p>
      </div>
    </form>
  );
}

const STATUS = {
  ok: { label: "Working", variant: "default" },
  error: { label: "Error", variant: "destructive" },
  untested: { label: "Not tested", variant: "outline" },
} as const;

const PERMISSIONS: { value: Permission; label: string }[] = [
  { value: "approval", label: "Needs approval" },
  { value: "allowed", label: "Allowed" },
  { value: "blocked", label: "Blocked" },
];

function ToolPermission({ id, name, permission }: { id: string; name: string; permission: Permission }) {
  const router = useRouter();
  const [value, setValue] = useState(permission);
  const [error, setError] = useState<string | null>(null);
  async function change(next: Permission) {
    const before = value;
    setValue(next);
    setError(null);
    try {
      await send(`/api/mcp/tools/${id}`, { permission: next }, "PATCH");
      router.refresh();
    } catch (err) {
      setValue(before);
      setError((err as Error).message);
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label={`Permission for ${name}`}
        className={`h-8 w-full sm:w-40 ${fieldClass} py-0`}
        value={value}
        onChange={(e) => change(e.target.value as Permission)}
      >
        {PERMISSIONS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function McpServerItem({ server, departments }: { server: McpServerView; departments: Option[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [depts, setDepts] = useState(server.departments);

  async function act(action: "test" | "remove" | "update" | "signin", extra: Record<string, unknown> = {}) {
    if (action === "remove" && !window.confirm(`Remove ${server.name}? Agents stop seeing its tools and its permissions are deleted.`)) return;
    setBusy(action);
    setMessage(null);
    try {
      const res = await send(`/api/mcp/servers/${server.id}`, { action, ...extra });
      if (action === "signin" && res.redirect) {
        // Off to the provider's login page; it sends the founder back to /connections.
        window.location.assign(res.redirect);
        return;
      }
      if (action === "signin") setMessage({ kind: "ok", text: "Still signed in." });
      if (action === "test") setMessage({ kind: "ok", text: `Connected. Found ${res.tools} tool${res.tools === 1 ? "" : "s"}.` });
      router.refresh();
    } catch (err) {
      setMessage({ kind: "error", text: (err as Error).message });
      if (action === "test") router.refresh();
    } finally {
      setBusy(null);
    }
  }

  const where = server.transport === "http" ? server.url : [server.command, ...server.args].join(" ");
  const oauth = server.auth === "oauth";
  const secrets = [server.token_env && `Bearer ${server.token_env}`, ...Object.entries(server.headers).map(([h, v]) => `${h}: ${v}`), ...server.env_vars]
    .filter(Boolean)
    .join(", ");

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{server.name}</span>
            <Badge variant={STATUS[server.status].variant}>{STATUS[server.status].label}</Badge>
            <Badge variant="outline">{server.transport === "http" ? "HTTP" : "Local command"}</Badge>
            {oauth && <Badge variant={server.signedIn ? "secondary" : "outline"}>{server.signedIn ? "Signed in" : "Not signed in"}</Badge>}
            {server.publishes && <Badge variant="secondary">Can publish</Badge>}
          </span>
          <code className="truncate font-mono text-xs text-muted-foreground">{where}</code>
          <span className="text-xs text-muted-foreground">
            {server.tested ? `Last tested ${server.tested}` : "Never tested"}
            {secrets && ` · secrets from .env.local: ${secrets}`}
          </span>
          {server.status === "error" && server.last_error && <p className="text-xs text-destructive">{server.last_error}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {oauth && (
            <Button size="sm" variant={server.signedIn ? "outline" : "default"} onClick={() => act("signin")} disabled={busy !== null}>
              {busy === "signin" ? "Opening…" : server.signedIn ? "Sign in again" : "Sign in"}
            </Button>
          )}
          <Button size="sm" variant={oauth && !server.signedIn ? "outline" : "default"} onClick={() => act("test")} disabled={busy !== null}>
            {busy === "test" ? "Testing…" : "Test"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => act("remove")} disabled={busy !== null}>
            {busy === "remove" ? "Removing…" : "Remove"}
          </Button>
        </div>
      </div>
      {message && (
        <p aria-live="polite" className={"text-sm " + (message.kind === "error" ? "text-destructive" : "text-success")}>
          {message.text}
        </p>
      )}

      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm">Who can use it and publishing</summary>
        <div className="mt-3 flex flex-col gap-3">
          <DepartmentPicker value={depts} onChange={setDepts} options={departments} disabled={busy !== null} />
          <Check checked={server.publishes} disabled={busy !== null} onChange={(v) => act("update", { publishes: v })}>
            Can publish (its tools also go through the publish check)
          </Check>
          <Button
            size="sm"
            variant="outline"
            className="w-fit"
            disabled={busy !== null || depts.length === 0 || depts.join() === server.departments.join()}
            onClick={() => act("update", { departments: depts })}
          >
            {busy === "update" ? "Saving…" : "Save departments"}
          </Button>
        </div>
      </details>

      {server.tools.length > 0 ? (
        <ul className="flex flex-col divide-y rounded-lg border border-border">
          {server.tools.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-0.5">
                <code className="w-fit rounded bg-muted px-1.5 py-0.5 font-mono text-xs break-all">{t.name}</code>
                {t.description && <span className="text-xs text-muted-foreground">{t.description}</span>}
              </div>
              <ToolPermission id={t.id} name={t.name} permission={t.permission} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">No tools listed yet. Press Test to connect and list them.</p>
      )}
    </li>
  );
}
