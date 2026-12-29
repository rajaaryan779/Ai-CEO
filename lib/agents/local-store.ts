import { isServerless } from "../jobs/secret.ts";
import fs from "node:fs";
import path from "node:path";

export type LocalSecretRecord = {
  provider: string;
  api_key_masked: string;
  api_key_secret: string;
  endpoint_url: string | null;
  model_id?: string | null;
  adapter_type?: string | null;
  updated_at: string;
};

export type LocalChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  session_id?: string | null;
  task_id?: string | null;
  priority?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
};

export type LocalChatSession = {
  id: string;
  business_id: string;
  agent_key: string;
  session_number: number;
  parent_session_id: string | null;
  status: "active" | "compacting" | "compacted";
  turn_count: number;
  estimated_tokens: number;
  compacted_summary: Record<string, unknown> | null;
  compacted_at: string | null;
  created_at: string;
  updated_at: string;
};

type StoreData = {
  secrets: Record<string, LocalSecretRecord>;
  messages: Record<string, LocalChatMessage[]>;
  sessions: Record<string, LocalChatSession[]>;
};

const STORE_DIR = path.join(process.cwd(), ".local-data");
const STORE_PATH = path.join(STORE_DIR, "agent-store.json");

// Every function here reads, mutates and writes synchronously, so calls in one process
// cannot interleave. A missing file is an empty store; an unreadable one throws, because
// treating it as empty would let the next write erase the only copy of saved API keys.
function readStore(): StoreData {
  let raw: string;
  try {
    raw = fs.readFileSync(STORE_PATH, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { secrets: {}, messages: {}, sessions: {} };
    throw err;
  }
  let parsed: Partial<StoreData>;
  try {
    parsed = JSON.parse(raw) as Partial<StoreData>;
  } catch (err) {
    throw new Error(
      `.local-data/agent-store.json is not valid JSON (${err instanceof Error ? err.message : String(err)}); fix or restore it — refusing to overwrite.`,
    );
  }
  return {
    secrets: parsed.secrets ?? {},
    messages: parsed.messages ?? {},
    sessions: parsed.sessions ?? {},
  };
}

// Write a temp file then rename over the store, so a crash mid-write never leaves a
// truncated file. Windows can briefly refuse the rename while another reader holds it.
function writeStore(data: StoreData) {
  // A hosted server has a read-only disk, and API keys must not land in temporary files.
  if (isServerless()) throw new Error("could not save to the database, and the hosted app has nowhere else to keep it");
  fs.mkdirSync(STORE_DIR, { recursive: true });
  const tmp = `${STORE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, STORE_PATH);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (attempt >= 4 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) {
        fs.rmSync(tmp, { force: true });
        throw err;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
    }
  }
}

function secretKey(businessId: string, botId: string) {
  return `${businessId}::${botId}`;
}

function chatKey(businessId: string, agentKey: string) {
  return `${businessId}::${agentKey}`;
}

export function getLocalSecret(businessId: string, botId: string): LocalSecretRecord | null {
  const store = readStore();
  return store.secrets[secretKey(businessId, botId)] ?? null;
}

export function listLocalSecrets(businessId: string): Map<string, LocalSecretRecord> {
  const store = readStore();
  const prefix = `${businessId}::`;
  const map = new Map<string, LocalSecretRecord>();
  for (const [k, v] of Object.entries(store.secrets)) {
    if (k.startsWith(prefix)) {
      map.set(k.slice(prefix.length), v);
    }
  }
  return map;
}

export function setLocalSecret(businessId: string, botId: string, record: LocalSecretRecord) {
  const store = readStore();
  store.secrets[secretKey(businessId, botId)] = record;
  writeStore(store);
}

export function deleteLocalSecret(businessId: string, botId: string) {
  const store = readStore();
  delete store.secrets[secretKey(businessId, botId)];
  writeStore(store);
}

export function patchLocalSecretMeta(
  businessId: string,
  botId: string,
  patch: { model_id?: string | null; adapter_type?: string | null; endpoint_url?: string | null },
) {
  const store = readStore();
  const key = secretKey(businessId, botId);
  const existing = store.secrets[key];
  if (!existing) return;
  store.secrets[key] = {
    ...existing,
    ...(patch.model_id !== undefined ? { model_id: patch.model_id } : {}),
    ...(patch.adapter_type !== undefined ? { adapter_type: patch.adapter_type } : {}),
    ...(patch.endpoint_url !== undefined ? { endpoint_url: patch.endpoint_url } : {}),
    updated_at: new Date().toISOString(),
  };
  writeStore(store);
}

export function getLocalMessages(businessId: string, agentKey: string): LocalChatMessage[] {
  const store = readStore();
  return store.messages[chatKey(businessId, agentKey)] ?? [];
}

export function appendLocalMessage(businessId: string, agentKey: string, msg: LocalChatMessage) {
  const store = readStore();
  const key = chatKey(businessId, agentKey);
  const existing = store.messages[key] ?? [];
  store.messages[key] = [...existing.slice(-299), msg];
  writeStore(store);
}

export function getLocalSessionMessages(businessId: string, agentKey: string, sessionId: string): LocalChatMessage[] {
  return getLocalMessages(businessId, agentKey).filter((m) => m.session_id === sessionId);
}

export function getLocalActiveSession(businessId: string, agentKey: string): LocalChatSession | null {
  const store = readStore();
  const list = store.sessions[chatKey(businessId, agentKey)] ?? [];
  return list.find((s) => s.status === "active" || s.status === "compacting") ?? null;
}

export function getLocalSessionById(businessId: string, agentKey: string, sessionId: string): LocalChatSession | null {
  const store = readStore();
  const list = store.sessions[chatKey(businessId, agentKey)] ?? [];
  return list.find((s) => s.id === sessionId) ?? null;
}

export function createLocalSession(session: LocalChatSession): LocalChatSession {
  const store = readStore();
  const key = chatKey(session.business_id, session.agent_key);
  const list = store.sessions[key] ?? [];
  store.sessions[key] = [...list.slice(-29), session];
  writeStore(store);
  return session;
}

export function updateLocalSession(
  businessId: string,
  agentKey: string,
  sessionId: string,
  patch: Partial<LocalChatSession>,
): LocalChatSession | null {
  const store = readStore();
  const key = chatKey(businessId, agentKey);
  const list = store.sessions[key] ?? [];
  const idx = list.findIndex((s) => s.id === sessionId);
  if (idx === -1) return null;
  const updated: LocalChatSession = {
    ...list[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  list[idx] = updated;
  store.sessions[key] = list;
  writeStore(store);
  return updated;
}
