// A tiny local MCP server for testing MCP connections. Dev fixture only.
// Two harmless tools: echo, and list_drafts (fixed data).
//   stdio: node scripts/mcp-test-server.mjs
//   http:  node scripts/mcp-test-server.mjs --http 3999   (then http://localhost:3999/mcp)
// Over http, if MCP_TEST_TOKEN is set, requests need "Authorization: Bearer <it>".
import http from "node:http";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

function makeServer() {
  const server = new McpServer({ name: "ai-ceo-test", version: "1.0.0" });
  server.registerTool(
    "echo",
    { description: "Repeats the given text back.", inputSchema: { text: z.string(), times: z.number().optional() } },
    async ({ text, times }) => ({ content: [{ type: "text", text: `echo: ${Array(times ?? 1).fill(text).join(" ")}` }] }),
  );
  server.registerTool(
    "list_drafts",
    { description: "Lists blog drafts (fixed test data)." },
    async () => ({
      content: [{ type: "text", text: JSON.stringify([{ id: 1, title: "Hello world" }, { id: 2, title: "Launch notes" }]) }],
    }),
  );
  return server;
}

const at = process.argv.indexOf("--http");
if (at === -1) {
  await makeServer().connect(new StdioServerTransport());
} else {
  const port = Number(process.argv[at + 1] ?? 3999);
  const token = process.env.MCP_TEST_TOKEN;
  http
    .createServer(async (req, res) => {
      if (token && req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      // Stateless: a fresh server and transport per request.
      const server = makeServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    })
    .listen(port, "127.0.0.1", () => console.error(`test MCP server on http://localhost:${port}/mcp`));
}
