// Run: node lib/marketing/creative.check.mjs
import assert from "node:assert/strict";
import { draftProblems, joinSlides, platformFor, splitSlides, withHashtags } from "./creative.ts";

assert.equal(platformFor("Twitter"), "x");
assert.equal(platformFor("LinkedIn post"), "linkedin");
assert.equal(platformFor(undefined), "linkedin");
assert.throws(() => platformFor("tiktok"), /no writing rules/);

const slides = [{ heading: "One", text: "first\nline" }, { heading: "Two", text: "second" }];
assert.deepEqual(splitSlides(joinSlides("Caption\n\nwith two paragraphs", slides)), {
  caption: "Caption\n\nwith two paragraphs",
  slides: [{ heading: "One", text: "first line" }, { heading: "Two", text: "second" }],
});
assert.equal(splitSlides("just a post").slides.length, 0);

assert.equal(withHashtags("Hi #AI", ["#AI", "health tech", "!"]), "Hi #AI\n\n#healthtech");

const facts = "Plans start at ₹1,50,000 and setup takes 15 days. 25% of beds.";
assert.deepEqual(draftProblems("Setup takes 15 days from ₹1,50,000.", { facts }), []);
// Part of a real number is still an invented number.
assert.match(draftProblems("Setup takes 5 days.", { facts })[0], /5 days/);
assert.match(draftProblems("Saves 5% of time.", { facts })[0], /5%/);
assert.match(draftProblems("Only ₹1,50,0 today.", { facts })[0], /₹1,50,0/);
assert.match(draftProblems("Trusted by 40 hospital customers.", { facts })[0], /40 hospital customers/);
assert.match(draftProblems("Talk to [your name].", { facts })[0], /placeholder/);
assert.match(draftProblems("a".repeat(281), { facts, platform: "x" })[0], /over the 280/);
const claims = [{ claim_text: "40% faster", expires_at: "2020-01-01" }];
assert.match(draftProblems("40% faster", { facts, claims })[0], /expired/);

console.log("creative checks passed");
