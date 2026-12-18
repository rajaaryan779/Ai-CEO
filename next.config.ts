import { withWorkflow } from "workflow/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local embeddings (lib/knowledge/embed.ts) load a native ONNX runtime; keep it out of the bundle.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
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

export default withWorkflow(nextConfig);
