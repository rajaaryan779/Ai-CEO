// Run: node lib/intelligence/doc-format.check.mjs
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { docFormat, markdownToHtml, renderDocument } from "./doc-format.ts";

for (const v of [undefined, null, "", "md", "Markdown", "pdf", 3]) assert.equal(docFormat(v), "md", String(v));
assert.deepEqual(["Word", ".docx", "doc", "HTML", "htm", "json"].map(docFormat), ["word", "word", "word", "html", "html", "json"]);
assert.equal(renderDocument("t", "# Hi", "md"), "# Hi");

const html = markdownToHtml("A & B", '# T\n\n- one **two**\n- <script>x</script>\n\n1. first\n\n| A | B |\n|---|---|\n| a\\|b | [site](https://x.com/?a=1&b=2) |\n\n[bad](javascript:alert(1))\n\n---');
for (const s of ["<title>A &amp; B</title>", "<li>one <strong>two</strong></li>", "&lt;script&gt;", "<ol><li>first</li></ol>", "<td>a|b</td>", '<a href="https://x.com/?a=1&amp;b=2">site</a>', "<hr>"]) assert.ok(html.includes(s), s);
assert.ok(!html.includes("<script>") && !html.includes('href="javascript'));

// One file per report: Markdown unless a format is named.
const dir = mkdtempSync(path.join(tmpdir(), "deliverables-"));
const home = process.cwd();
process.chdir(dir);
try {
  const { saveDeliverableFile, readDeliverableFile } = await import("./deliverables.ts");
  const save = (format) => saveDeliverableFile({ slug: "My report", title: "My report", markdown: "# Hi", jsonData: { a: 1 }, format });
  const folder = path.join(dir, ".local-data", "deliverables");
  const md = save(undefined);
  assert.deepEqual([md.format, readdirSync(folder).length], ["md", 1]);
  assert.ok(save("word").filename.endsWith(".doc") && save("html").filename.endsWith(".html"));
  assert.equal(readDeliverableFile(save("json").filename).content.toString(), '{\n  "a": 1\n}');
  assert.equal(readdirSync(folder).length, 4);
  // Converting for a download saves nothing.
  const word = readDeliverableFile(md.filename, "word");
  assert.ok(word.filename.endsWith(".doc") && word.content.toString().includes("<h1>Hi</h1>"));
  assert.equal(readdirSync(folder).length, 4);
  assert.equal(readDeliverableFile("../x.md"), null);
} finally {
  process.chdir(home);
  rmSync(dir, { recursive: true, force: true });
}
assert.ok(!existsSync(dir));
console.log("document format checks passed");
