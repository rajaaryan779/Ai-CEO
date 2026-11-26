"use client";

import { Moon, Sun } from "lucide-react";

// Dark is the default. The choice lives in localStorage and is applied before
// paint by the inline script in app/layout.tsx, so pages never flash.
// The icon follows the html class through CSS, so server and client render the same markup.
// Where the browser supports it, the switch crossfades (View Transitions); reduced motion skips that.
export function ThemeToggle({ className = "" }: { className?: string }) {
  function apply() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // private mode or blocked storage: the switch still works for this page
    }
  }

  function toggle() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce && "startViewTransition" in document) document.startViewTransition(apply);
    else apply();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark theme"
      title="Light or dark theme"
      className={
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground " +
        className
      }
    >
      <Sun className="theme-icon hidden size-4 dark:block" aria-hidden />
      <Moon className="theme-icon size-4 dark:hidden" aria-hidden />
    </button>
  );
}
