// Starts the local SearXNG search (no Docker) together with the Ai-CEO server,
// and stops it when the server exits. Called from instrumentation.ts, and by the first
// search that finds it down.
//
// Configure in .env.local (all three needed, otherwise this does nothing):
//   SEARXNG_URL=http://127.0.0.1:8888       only local URLs are auto-started
//   SEARXNG_PYTHON=E:\...\searxng\.venv\Scripts\python.exe
//   SEARXNG_LAUNCHER=E:\...\searxng-local\run.py
// Set SEARXNG_AUTOSTART=0 to turn it off. If SearXNG is already running (e.g.
// started by hand), it is reused and left running when the app stops.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, openSync } from "node:fs";
import path from "node:path";

const g = globalThis as { __aiceoSearxng?: ChildProcess | "external"; __aiceoSearxngReady?: Promise<boolean> };

async function isHealthy(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

// Starts it when it is down and resolves once it answers (true) or could not be started (false).
export function searxngReady(): Promise<boolean> {
  return (g.__aiceoSearxngReady ??= ensureLocalSearxng().finally(() => { g.__aiceoSearxngReady = undefined; }));
}

async function ensureLocalSearxng(): Promise<boolean> {
  if (process.env.SEARXNG_AUTOSTART === "0") return false;
  const baseUrl = process.env.SEARXNG_URL?.trim().replace(/\/+$/, "");
  const python = process.env.SEARXNG_PYTHON?.trim();
  const launcher = process.env.SEARXNG_LAUNCHER?.trim();
  if (!baseUrl || !python || !launcher) return false;
  try {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseUrl).hostname)) return false;
  } catch {
    return false;
  }
  if (await isHealthy(baseUrl)) {
    if (!g.__aiceoSearxng) {
      g.__aiceoSearxng = "external";
      console.log(`[searxng] already running at ${baseUrl}`);
    }
    return true;
  }
  // Our own copy is running but too busy to answer: do not start a second one.
  if (g.__aiceoSearxng && g.__aiceoSearxng !== "external") return false;
  if (!existsSync(python) || !existsSync(launcher)) {
    console.warn(`[searxng] not started: SEARXNG_PYTHON or SEARXNG_LAUNCHER path does not exist`);
    return false;
  }

  const logPath = path.join(path.dirname(launcher), "server.log");
  const log = openSync(logPath, "a");
  const child = spawn(python, [launcher], {
    stdio: ["ignore", log, log],
    windowsHide: true,
    // run.py exits by itself when this process dies, even on a hard kill.
    env: { ...process.env, PYTHONIOENCODING: "utf-8", AICEO_PARENT_PID: String(process.pid) },
  });
  g.__aiceoSearxng = child;
  child.unref(); // a script that searched can still end by itself
  console.log(`[searxng] starting local search at ${baseUrl} (log: ${logPath})`);

  child.on("error", (err) => console.warn(`[searxng] could not start: ${err.message}`));
  child.on("exit", (code) => {
    if (g.__aiceoSearxng === child) g.__aiceoSearxng = undefined;
    if (code) console.warn(`[searxng] exited with code ${code}; see ${logPath}`);
  });
  // Stop SearXNG with the app (dev server Ctrl+C, next start shutdown).
  process.once("exit", () => {
    if (child.exitCode === null) child.kill();
  });

  // Starting takes a while on a slow disk.
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (child.exitCode !== null) return false;
    if (await isHealthy(baseUrl)) {
      console.log(`[searxng] ready`);
      return true;
    }
  }
  console.warn(`[searxng] not ready after 60s; see ${logPath}`);
  return false;
}
