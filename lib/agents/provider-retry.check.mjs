import assert from "node:assert/strict";
import { fetchWhenBusy } from "./provider-retry.ts";

const real = globalThis.fetch;
const run = async (statuses) => {
  let calls = 0;
  globalThis.fetch = async () => new Response("{}", { status: statuses[Math.min(calls++, statuses.length - 1)] });
  const res = await fetchWhenBusy("https://x.test", {}, [1, 1, 1]);
  return [res.status, calls];
};
assert.deepEqual(await run([503, 429, 200]), [200, 3], "retries while busy");
assert.deepEqual(await run([404]), [404, 1], "a real error is not retried");
assert.deepEqual(await run([503]), [503, 4], "gives up after the last wait");
globalThis.fetch = real;
console.log("provider-retry checks passed");
