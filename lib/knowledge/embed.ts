// Local embeddings: BAAI bge-small-en-v1.5 (q8 ONNX via transformers.js), 384 dims.
// The model is cached in .local-data/models; nothing leaves the machine.
import path from "node:path";
import { isServerless } from "../jobs/secret.ts";

export const EMBED_MODEL = "Xenova/bge-small-en-v1.5";
export const EMBED_DIM = 384;
const BATCH = 32;
// bge retrieval instruction: queries only, never passages.
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

type Extractor = (texts: string[], opts: { pooling: "cls"; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

// On globalThis so dev hot reloads reuse the loaded model.
const g = globalThis as unknown as { __knowledgeEmbedder?: Promise<Extractor> };

function extractor(): Promise<Extractor> {
  // The embedding model is too big for a serverless function: search there is full-text.
  if (isServerless()) return Promise.reject(new Error("vector search is off on the hosted app; full-text search is used"));
  if (!g.__knowledgeEmbedder) {
    g.__knowledgeEmbedder = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.cacheDir = path.join(process.cwd(), ".local-data", "models");
      return (await pipeline("feature-extraction", EMBED_MODEL, { dtype: "q8" })) as unknown as Extractor;
    })();
    g.__knowledgeEmbedder.catch(() => {
      g.__knowledgeEmbedder = undefined;
    });
  }
  return g.__knowledgeEmbedder;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const run = await extractor();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await run(texts.slice(i, i + BATCH), { pooling: "cls", normalize: true });
    out.push(...res.tolist());
  }
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  return (await embedTexts([QUERY_PREFIX + text.slice(0, 2000)]))[0];
}

// pgvector text format for inserts and RPC params.
export function toPgVector(v: number[]): string {
  return `[${v.map((x) => (Number.isFinite(x) ? Number(x.toFixed(6)) : 0)).join(",")}]`;
}
