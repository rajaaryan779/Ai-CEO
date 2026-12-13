import { readFileSync } from "node:fs";
import path from "node:path";

// Each marketing sub-bot can ship a SKILL file at lib/marketing/skills/<bot_id>.md:
// its procedures, tool guide and quality rules. It is added to the bot's chat
// persona and to its tool-choosing prompt. next.config.ts traces the folder so
// production builds include it.
const cache = new Map<string, string>();

export function botSkill(botId: string): string {
  if (!/^[a-z_]+$/.test(botId)) return "";
  if (cache.has(botId)) return cache.get(botId)!;
  let text = "";
  try {
    text = readFileSync(path.join(process.cwd(), "lib", "marketing", "skills", `${botId}.md`), "utf8")
      .replace(/^---[\s\S]*?---\s*/, "")
      .trim();
  } catch {
    // no skill file for this bot
  }
  cache.set(botId, text);
  return text;
}
