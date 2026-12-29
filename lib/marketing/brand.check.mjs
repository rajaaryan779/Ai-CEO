// Run: node lib/marketing/brand.check.mjs
import assert from "node:assert/strict";
import { cardKind, cardTheme, contrast, headlineFor, imageSize, logoBox } from "./brand.ts";

assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);

// Nothing saved: neutral, nothing invented.
const neutral = cardTheme({});
assert.equal(neutral.bold.background, "#0b1220");
assert.equal(neutral.plain.background, "#f8fafc");
assert.equal(neutral.bold.accent, neutral.bold.text);
assert.deepEqual(cardTheme({ brand_color: "red", accent_color: "javascript:1" }), neutral);

// Every brand colour, light or dark, stays readable.
for (const brand_color of ["#000000", "#ffffff", "#1d4ed8", "#fde047", "#22c55e", "#808080", "#ff0000", "#777777"]) {
  for (const s of Object.values(cardTheme({ brand_color, accent_color: "#f97316" }))) {
    assert.ok(contrast(s.background, s.text) >= 4.4, `${brand_color} text on ${s.background}`);
    assert.ok(contrast(s.background, s.muted) >= 4.4, `${brand_color} muted on ${s.background}`);
    assert.ok(contrast(s.background, s.accent) >= 3, `${brand_color} accent on ${s.background}`);
  }
}
assert.equal(cardTheme({ brand_color: "#1D4ED8" }).bold.background, "#1d4ed8");
assert.equal(cardTheme({ brand_color: "#1d4ed8" }).plain.accent, "#1d4ed8");

const png = (w, h) => {
  const b = Buffer.alloc(24);
  b.set([0x89, 0x50, 0x4e, 0x47]);
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return `data:image/png;base64,${b.toString("base64")}`;
};
assert.deepEqual(imageSize(png(400, 100)), { width: 400, height: 100 });
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 50, 0, 200, 1, 1, 17, 0]);
assert.deepEqual(imageSize(`data:image/jpeg;base64,${jpeg.toString("base64")}`), { width: 200, height: 50 });
assert.equal(imageSize("https://example.com/logo.png"), null);
assert.equal(imageSize("data:image/svg+xml;base64,PHN2Zz4="), null);
assert.equal(imageSize(png(0, 10)), null);
assert.deepEqual(logoBox(png(400, 100)), { src: png(400, 100), width: 260, height: 65 });
assert.equal(logoBox(undefined), null);

assert.deepEqual([1, 2, 5].map((n) => cardKind(n, 5)), ["cover", "point", "closing"]);
assert.equal(cardKind(1, 0), "single");

assert.equal(headlineFor("internal name", "Discharge summaries take too long.\n\nMore."), "Discharge summaries take too long.");
assert.equal(headlineFor("internal name", `${"a".repeat(141)}\n`), "internal name");

console.log("brand checks passed");
