import Link from "next/link";
import { Bot, BookOpen, Building2, Columns3, Database, FileText, LayoutDashboard, Megaphone, Plug, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { PulseDot } from "@/components/pulse-dot";
import { PauseToggle } from "@/components/pause-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV: readonly { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/company", label: "Company", icon: Building2 },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen },
  { href: "/drafts", label: "Drafts", icon: FileText },
  { href: "/agents", label: "Agents", icon: Bot },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/pipeline", label: "Pipeline", icon: Columns3 },
  { href: "/team", label: "Team", icon: Users },
  { href: "/rules", label: "Rules", icon: ShieldCheck },
  { href: "/data", label: "Data", icon: Database },
  { href: "/connections", label: "Connections", icon: Plug },
] as const;

export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className + " shrink-0"} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#dc2626" />
      <rect width="32" height="16" rx="8" fill="#fff" fillOpacity="0.08" />
      <path d="M9 22 L16 9 L23 22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.2 17.5 H19.8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Ai-CEO home">
      <Mark />
      <span className="font-display text-[15px] text-foreground">
        Ai<span className="text-primary">-</span>CEO
      </span>
    </Link>
  );
}

function Status({ paused }: { paused: boolean }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium " +
        (paused ? "bg-attention-soft text-attention" : "bg-success/10 text-success")
      }
    >
      {paused ? (
        <span className="size-1.5 rounded-full bg-attention" />
      ) : (
        <PulseDot className="size-1.5 rounded-full bg-success" />
      )}
      {paused ? "Agents paused" : "Agents live"}
    </span>
  );
}

function SignOut() {
  return (
    <form method="post" action="/api/auth/logout">
      <button type="submit" className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
        Sign out
      </button>
    </form>
  );
}

// Desktop: a fixed left sidebar (the layout pads the page by its width).
// Phone and tablet: a sticky top bar whose nav scrolls sideways.
export function SiteHeader({ paused, current }: { paused: boolean; current: string }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-14 items-center px-5">
          <Wordmark />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 px-3 py-4">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = current === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 " +
                  (active
                    ? "bg-sidebar-accent text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground")
                }
              >
                {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" />}
                <Icon
                  className={"size-4 shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110 " + (active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}
                  aria-hidden
                />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex flex-col gap-3 border-t border-sidebar-border p-4">
          <div className="flex items-center justify-between gap-2">
            <Status paused={paused} />
            <ThemeToggle />
          </div>
          <PauseToggle paused={paused} />
          <SignOut />
        </div>
      </aside>

      <div className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Wordmark />
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex">
              <Status paused={paused} />
            </span>
            <ThemeToggle />
            <PauseToggle paused={paused} />
            <SignOut />
          </div>
        </div>
        <nav
          aria-label="Main"
          className="flex items-center gap-1 overflow-x-auto px-3 pb-2 text-sm whitespace-nowrap [scrollbar-width:none]"
        >
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = current === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors duration-150 " +
                  (active ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:text-foreground")
                }
              >
                <Icon className={"size-3.5 " + (active ? "text-primary" : "")} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
