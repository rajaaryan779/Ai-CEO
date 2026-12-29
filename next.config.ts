import type { NextConfig } from "next";
import { securityHeaders } from "./lib/auth/headers";

const nextConfig: NextConfig = {
  // Local embeddings (lib/knowledge/embed.ts) load a native ONNX runtime; keep it out of the bundle.
  // The PDF and Word readers are large and only used for uploads, so they are not compiled either.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "unpdf", "mammoth"],
  // Bot skill files are read at runtime (lib/marketing/bot-skills.ts).
  outputFileTracingIncludes: {
    "/**": ["./lib/marketing/skills/**/*.md"],
  },
  outputFileTracingExcludes: {
    "/**": ["./node_modules/onnxruntime-node/**", "./node_modules/onnxruntime-web/**"],
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production") }];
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

export default nextConfig;
