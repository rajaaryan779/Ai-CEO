import { withWorkflow } from "workflow/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local embeddings (lib/knowledge/embed.ts) load a native ONNX runtime; keep it out of the bundle.
  // The PDF and Word readers are large and only used for uploads, so they are not compiled either.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "unpdf", "mammoth"],
  // Bot skill files are read at runtime (lib/marketing/bot-skills.ts).
  outputFileTracingIncludes: {
    "/**": ["./lib/marketing/skills/**/*.md"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Without this, 2 MB of source map text sits inside the 1 MB workflow route and is parsed on every compile.
export default withWorkflow(nextConfig, { workflows: { sourcemap: false } });
