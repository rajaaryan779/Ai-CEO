// Run: node lib/mcp/names.check.mjs
import assert from "node:assert/strict";
import { mcpToolName, paramSummary, parseMcpToolName, resultSummary, servesDepartment, textOfArgs } from "./names.ts";

assert.equal(mcpToolName("wordpress", "create_post"), "mcp__wordpress__create_post");
assert.deepEqual(parseMcpToolName("mcp__wordpress__create_post"), { server: "wordpress", tool: "create_post" });
assert.deepEqual(parseMcpToolName("mcp__my-wp__a__b"), { server: "my-wp", tool: "a__b" });
assert.equal(parseMcpToolName("draft_social_post"), null);
assert.equal(parseMcpToolName("mcp____x"), null);
assert.equal(parseMcpToolName("mcp__wp__"), null);

assert.equal(
  paramSummary({ type: "object", properties: { text: { type: "string" }, times: { type: "number" } }, required: ["text"] }),
  "{text: string, times?: number}",
);
assert.equal(paramSummary({ properties: { mode: { enum: ["a", "b"] }, x: {} } }), '{mode?: "a" | "b", x?: any}');
assert.equal(paramSummary(undefined), "{}");

assert.equal(servesDepartment(["*"], "marketing"), true);
assert.equal(servesDepartment(["sales"], "marketing"), false);
assert.equal(servesDepartment(["sales", "marketing"], "marketing"), true);

assert.equal(textOfArgs({ title: "Hi", body: "There", n: 3 }), "Hi\nThere");
assert.equal(resultSummary([{ type: "text", text: "echo:  hi\n" }, { type: "image" }]), "echo: hi [image]");
assert.equal(resultSummary([{ type: "text", text: "x".repeat(400) }]).length, 300);

console.log("mcp name checks passed");
