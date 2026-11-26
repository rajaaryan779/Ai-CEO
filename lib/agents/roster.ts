import {
  Briefcase,
  Cog,
  Crown,
  Handshake,
  Landmark,
  Megaphone,
  NotebookPen,
  type LucideIcon,
} from "lucide-react";
import { DEPARTMENT_IDS, departmentDef } from "@/lib/agents/registry";

// Every agent the founder sees, in display order: the executive team, then the
// departments from the registry. Shared by the Agents page and the Overview team strip.
export type RosterAgent = {
  id: string;
  name: string;
  icon: LucideIcon;
  role: string;
  tools: readonly string[];
  executive: boolean;
};

const DEPARTMENT_ICON: Record<string, LucideIcon> = {
  marketing: Megaphone,
  sales: Handshake,
};

const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;

export const EXECUTIVE_ROSTER: RosterAgent[] = [
  { id: "ceo", name: "CEO", icon: Crown, role: "Turns objectives into plans for the departments. Never acts directly.", tools: [], executive: true },
  { id: "cfo", name: "CFO", icon: Landmark, role: "Watches cash, burn, runway, revenue and what the agents spend.", tools: [], executive: true },
  { id: "coo", name: "COO", icon: Cog, role: "Finds failed, stuck and slow work, and says what to retry or escalate.", tools: [], executive: true },
  {
    id: "chief_of_staff",
    name: "Chief of Staff",
    icon: NotebookPen,
    role: "Writes your daily brief: what happened, what needs you, top risks.",
    tools: [],
    executive: true,
  },
];

export const DEPARTMENT_ROSTER: RosterAgent[] = DEPARTMENT_IDS.map((id) => {
  const def = departmentDef(id);
  return {
    id,
    name: def.name,
    icon: DEPARTMENT_ICON[id] ?? Briefcase,
    role: sentence(def.summary),
    tools: Object.keys(def.tools),
    executive: false,
  };
});

export const ROSTER: RosterAgent[] = [...EXECUTIVE_ROSTER, ...DEPARTMENT_ROSTER];

export type WorkState = { running: number; awaiting: number; queued: number };

// How many of an agent's tasks are running, waiting on a person, or queued.
export function workState(tasks: { agent: string; status: string }[], agent: string): WorkState {
  const mine = tasks.filter((t) => t.agent === agent);
  const count = (s: string) => mine.filter((t) => t.status === s).length;
  return { running: count("running"), awaiting: count("needs_approval"), queued: count("queued") };
}
