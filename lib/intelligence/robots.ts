// robots.txt parsing and matching with google/robotstxt (Apache-2.0) semantics,
// as standardised in RFC 9309:
// - rules from every group naming our user-agent token are merged; when any
//   specific group matches, the `*` group is ignored entirely
// - the longest matching pattern wins; a tie between Allow and Disallow allows
// - `*` matches any run of characters, `$` anchors only as the last character
// - Sitemap: lines are global, outside any group
// No imports, so lib/intelligence/research.check.mjs can run it directly.

export type RobotsRules = { allow: string[]; disallow: string[]; sitemaps: string[] };

const KEY_ALIASES: Record<string, string> = {
  "user-agent": "user-agent", useragent: "user-agent", "user agent": "user-agent",
  allow: "allow",
  disallow: "disallow", dissallow: "disallow", dissalow: "disallow", disalow: "disallow", diasllow: "disallow", disallaw: "disallow",
  sitemap: "sitemap", "site-map": "sitemap",
};

export function parseRobotsTxt(text: string, userAgent: string): RobotsRules {
  const token = (userAgent.match(/^[A-Za-z_-]+/)?.[0] ?? "").toLowerCase();
  const specific = { allow: [] as string[], disallow: [] as string[], matched: false };
  const global = { allow: [] as string[], disallow: [] as string[] };
  const sitemaps: string[] = [];

  let groupAgents: string[] = [];
  let inRules = false; // an Allow/Disallow closed the current user-agent list

  for (const raw of text.replace(/^﻿/, "").split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const sep = line.indexOf(":");
    if (sep < 0) continue;
    const key = KEY_ALIASES[line.slice(0, sep).trim().toLowerCase()];
    const value = line.slice(sep + 1).trim();
    if (!key) continue;

    if (key === "sitemap") {
      if (value && !sitemaps.includes(value)) sitemaps.push(value);
      continue;
    }
    if (key === "user-agent") {
      if (inRules) {
        groupAgents = [];
        inRules = false;
      }
      const agent = value.split(/\s/)[0].toLowerCase();
      groupAgents.push(agent);
      if (token && agent === token) specific.matched = true;
      continue;
    }
    inRules = true;
    const forUs = token !== "" && groupAgents.includes(token);
    const forAll = groupAgents.includes("*");
    const target = forUs ? specific : forAll ? global : null;
    if (!target) continue;
    (key === "allow" ? target.allow : target.disallow).push(value);
  }
  const chosen = specific.matched ? specific : global;
  return { allow: chosen.allow, disallow: chosen.disallow, sitemaps };
}

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .replace(/[.+?^{}()|[\]\\$]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

// Length of the pattern when it matches the path, else -1.
function matchPriority(path: string, pattern: string): number {
  if (pattern === "") return -1;
  return patternToRegExp(pattern).test(path) ? pattern.length : -1;
}

// `pathWithQuery` is the URL path plus any ?query, without the fragment.
export function isAllowedByRobots(pathWithQuery: string, rules: Pick<RobotsRules, "allow" | "disallow">): boolean {
  const path = pathWithQuery || "/";
  if (path === "/robots.txt") return true;
  const best = (patterns: string[]) => Math.max(-1, ...patterns.map((p) => matchPriority(path, p)));
  const allow = best(rules.allow);
  const disallow = best(rules.disallow);
  if (allow <= 0 && disallow <= 0) return true;
  return !(disallow > allow);
}
