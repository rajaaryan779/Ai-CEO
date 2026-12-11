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
  task_id?: string | null;
  priority?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
};

type StoreData = {
  secrets: Record<string, LocalSecretRecord>;
  messages: Record<string, LocalChatMessage[]>;
};

const STORE_DIR = path.join(process.cwd(), ".local-data");
const STORE_PATH = path.join(STORE_DIR, "agent-store.json");

function readStore(): StoreData {
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      secrets: parsed.secrets ?? {},
      messages: parsed.messages ?? {},
    };
  } catch {
    return { secrets: {}, messages: {} };
  }
}

function writeStore(data: StoreData) {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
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
  store.messages[key] = [...existing.slice(-99), msg];
  writeStore(store);
}
