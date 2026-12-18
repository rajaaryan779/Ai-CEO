// Hiring signals for hiring_signals: find a company's public ATS board in its
// site's HTML, parse the public Greenhouse / Lever / Ashby job APIs into one
// role shape, count, diff and keyword-tag roles. Pure functions, no IO.

export type Ats = "greenhouse" | "lever" | "ashby";
export type AtsBoard = { ats: Ats; token: string };

export type Role = {
  id: string;
  title: string;
  department: string;
  location: string;
  remote: boolean;
  posted_at: string;
  url: string;
};

const BOARD_PATTERNS: Array<[Ats, RegExp]> = [
  ["greenhouse", /\b(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?([a-z0-9_-]+)/gi],
  ["greenhouse", /\bboards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9_-]+)/gi],
  ["lever", /\bjobs\.(?:eu\.)?lever\.co\/([a-z0-9_.-]+)/gi],
  ["ashby", /\bjobs\.ashbyhq\.com\/([a-z0-9_.%-]+)/gi],
];
const NOT_TOKENS = new Set(["embed", "js", "jobs", "v1", "api", "static", "assets", "favicon.ico"]);

export function findAtsBoards(html: string): AtsBoard[] {
  const out: AtsBoard[] = [];
  const seen = new Set<string>();
  for (const [ats, re] of BOARD_PATTERNS) {
    for (const m of html.matchAll(re)) {
      const token = decodeURIComponent(m[1]).replace(/\.$/, "");
      if (!token || NOT_TOKENS.has(token.toLowerCase())) continue;
      const k = `${ats}:${token.toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ ats, token });
    }
  }
  return out;
}

// Same-site links to a careers/jobs page, best first.
export function findCareersLinks(html: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const host = base.hostname.replace(/^www\./, "");
  const scored: Array<{ url: string; score: number }> = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const hrefHit = /\/(careers?|jobs|join(-us)?|work-with-us|hiring|open-positions)(\/|$|\?)/i.test(m[1]);
    const textHit = /^(careers?|jobs|join us|we'?re hiring|work with us|open (roles|positions))$/i.test(text);
    if (!hrefHit && !textHit) continue;
    try {
      const u = new URL(m[1], base);
      const sameSite = u.hostname.replace(/^www\./, "").endsWith(host);
      if (!sameSite || !/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      scored.push({ url: u.toString(), score: (hrefHit ? 0 : 1) + u.pathname.length / 1000 });
    } catch {
      // bad href
    }
  }
  return [...new Set(scored.sort((a, b) => a.score - b.score).map((s) => s.url))].slice(0, 3);
}

const REMOTE_RE = /\bremote\b|\banywhere\b|\bdistributed\b/i;

export function parseGreenhouse(body: unknown): Role[] {
  const jobs = (body as { jobs?: unknown[] })?.jobs;
  if (!Array.isArray(jobs)) return [];
  return jobs.map((raw) => {
    const j = raw as {
      id?: number;
      title?: string;
      updated_at?: string;
      first_published?: string;
      absolute_url?: string;
      location?: { name?: string };
      departments?: Array<{ name?: string }>;
    };
    const location = String(j.location?.name ?? "").trim();
    return {
      id: `greenhouse:${j.id}`,
      title: String(j.title ?? "").trim(),
      department: String(j.departments?.[0]?.name ?? "").trim() || "Unspecified",
      location: location || "Unspecified",
      remote: REMOTE_RE.test(location),
      posted_at: String(j.first_published ?? j.updated_at ?? ""),
      url: String(j.absolute_url ?? ""),
    };
  });
}

export function parseLever(body: unknown): Role[] {
  if (!Array.isArray(body)) return [];
  return body.map((raw) => {
    const j = raw as {
      id?: string;
      text?: string;
      createdAt?: number;
      hostedUrl?: string;
      workplaceType?: string;
      categories?: { team?: string; department?: string; location?: string };
    };
    const location = String(j.categories?.location ?? "").trim();
    return {
      id: `lever:${j.id}`,
      title: String(j.text ?? "").trim(),
      department: String(j.categories?.department || j.categories?.team || "").trim() || "Unspecified",
      location: location || "Unspecified",
      remote: j.workplaceType === "remote" || REMOTE_RE.test(location),
      posted_at: typeof j.createdAt === "number" ? new Date(j.createdAt).toISOString() : "",
      url: String(j.hostedUrl ?? ""),
    };
  });
}

export function parseAshby(body: unknown): Role[] {
  const jobs = (body as { jobs?: unknown[] })?.jobs;
  if (!Array.isArray(jobs)) return [];
  return jobs
    .map((raw) => raw as {
      id?: string;
      title?: string;
      department?: string;
      team?: string;
      location?: string;
      isRemote?: boolean;
      workplaceType?: string;
      publishedAt?: string;
      jobUrl?: string;
      isListed?: boolean;
    })
    .filter((j) => j.isListed !== false)
    .map((j) => {
      const location = String(j.location ?? "").trim();
      return {
        id: `ashby:${j.id ?? j.jobUrl}`,
        title: String(j.title ?? "").trim(),
        department: String(j.department || j.team || "").trim() || "Unspecified",
        location: location || "Unspecified",
        remote: j.isRemote === true || /remote/i.test(String(j.workplaceType ?? "")) || REMOTE_RE.test(location),
        posted_at: String(j.publishedAt ?? ""),
        url: String(j.jobUrl ?? ""),
      };
    });
}

export function countBy(roles: Role[], key: "department" | "location", n = 15): Array<{ name: string; count: number }> {
  const m = new Map<string, number>();
  for (const r of roles) m.set(r[key], (m.get(r[key]) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([name, count]) => ({ name, count }));
}

export const HIRING_KEYWORDS: Record<string, RegExp> = {
  ai: /\b(ai|a\.i\.|ml|llm|genai|machine learning|artificial intelligence|deep learning|data scien\w*)\b/i,
  enterprise: /\benterprise\b|\bstrategic accounts?\b|\bkey accounts?\b/i,
  sales: /\b(sales|account executive|ae|sdr|bdr|business development|account manager|revenue)\b/i,
  partnerships: /\bpartner(ship)?s?\b|\balliances?\b|\bchannel\b/i,
  product_engineering: /\b(engineer|developer|sre|devops|architect)\b/i,
  marketing: /\bmarketing\b|\bgrowth\b|\bseo\b|\bcontent\b|\bbrand\b/i,
};

export function keywordHits(roles: Role[]): Record<string, { count: number; examples: string[] }> {
  const out: Record<string, { count: number; examples: string[] }> = {};
  for (const [k, re] of Object.entries(HIRING_KEYWORDS)) {
    const hits = roles.filter((r) => re.test(`${r.title} ${r.department}`));
    out[k] = { count: hits.length, examples: hits.slice(0, 3).map((r) => r.title) };
  }
  return out;
}

export type RoleDiff = { opened: Role[]; closed: Role[]; new_locations: string[] };

const roleKey = (r: Role) => r.id && !r.id.endsWith(":undefined") ? r.id : `${r.title.toLowerCase()}|${r.location.toLowerCase()}`;

export function diffRoles(prev: Role[], next: Role[]): RoleDiff {
  const a = new Map(prev.map((r) => [roleKey(r), r]));
  const b = new Map(next.map((r) => [roleKey(r), r]));
  const prevLocs = new Set(prev.map((r) => r.location.toLowerCase()));
  return {
    opened: [...b].filter(([k]) => !a.has(k)).map(([, r]) => r),
    closed: [...a].filter(([k]) => !b.has(k)).map(([, r]) => r),
    new_locations: prev.length ? [...new Set(next.map((r) => r.location))].filter((l) => !prevLocs.has(l.toLowerCase())) : [],
  };
}

// Public job-board API URL for a board.
export function atsApiUrl(board: AtsBoard): string {
  const t = encodeURIComponent(board.token);
  if (board.ats === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${t}/jobs?content=true`;
  if (board.ats === "lever") return `https://api.lever.co/v0/postings/${t}?mode=json`;
  return `https://api.ashbyhq.com/posting-api/job-board/${t}?includeCompensation=true`;
}

export function parseAtsResponse(ats: Ats, body: unknown): Role[] {
  return ats === "greenhouse" ? parseGreenhouse(body) : ats === "lever" ? parseLever(body) : parseAshby(body);
}
