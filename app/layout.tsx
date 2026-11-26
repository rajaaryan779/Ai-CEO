import type { Metadata } from "next";
import { Geist, Geist_Mono, Unbounded } from "next/font/google";
import { MotionConfig } from "@/components/motion";
import { Spotlight } from "@/components/spotlight";
import { Mark } from "@/components/site-header";
import "./globals.css";

// Geist carries every label, table and number; Unbounded only page titles and the wordmark;
// Geist Mono only code and tool names.
const geist = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-mono", subsets: ["latin"] });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], weight: ["500", "600", "700"] });

// Dark by default; "light" in localStorage switches it off (components/theme-toggle.tsx).
// Also sets --boot: page entrances wait for the splash on a full load, and not on later in-app navigation.
const THEME_SCRIPT = `try{if(localStorage.getItem("theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}var r=document.documentElement.style;r.setProperty("--boot","2.4s");setTimeout(function(){r.setProperty("--boot","0s")},3000);`;

// The splash styles ship inline with the HTML, so the splash works on first paint
// even when the compiled stylesheet is still loading or stale.
const SPLASH_CSS = `@keyframes splash-out{to{opacity:0;visibility:hidden;}}@keyframes splash-fill{from{transform:scaleX(0);}}@keyframes splash-mark{from{opacity:0;transform:scale(0.6) rotate(-12deg);}}@keyframes splash-word{from{opacity:0;filter:blur(10px);letter-spacing:0.25em;}}.splash{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:radial-gradient(520px circle at 50% 46%,color-mix(in oklab,var(--primary) 16%,transparent),transparent 70%),var(--background);pointer-events:none;animation:splash-out 0.55s cubic-bezier(0.4,0,0.2,1) 2.3s forwards;}.splash-inner{display:flex;flex-direction:column;align-items:center;gap:20px;}.splash-word{font-family:var(--font-unbounded),var(--font-sans);font-size:clamp(2.75rem,9vw,5rem);font-weight:600;letter-spacing:-0.04em;line-height:1;color:var(--foreground);}.splash-bar{position:relative;width:168px;height:2px;overflow:hidden;border-radius:999px;background:var(--border);}.splash-bar::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--primary);transform-origin:left;animation:splash-fill 2s cubic-bezier(0.4,0,0.2,1) 0.25s both;}@media (prefers-reduced-motion:no-preference){.splash-mark{animation:splash-mark 0.6s cubic-bezier(0.2,0.9,0.3,1.3) both;}.splash-word{animation:splash-word 0.9s cubic-bezier(0.2,0.7,0.2,1) 0.2s both;}}`;

export const metadata: Metadata = {
  title: "Ai-CEO",
  description: "Your AI operating team: a CEO, executives and departments working inside your rules.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script may drop "dark" before React hydrates, hence suppressHydrationWarning.
    <html lang="en" className={`dark ${geist.variable} ${geistMono.variable} ${unbounded.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: SPLASH_CSS }} />
      </head>
      {/* lg:pl-60 leaves room for the fixed sidebar in components/site-header.tsx. */}
      <body className="flex min-h-full flex-col lg:pl-60">
        <div aria-hidden className="app-backdrop" />
        {/* Splash on every full load: the layout persists across in-app navigation, so it never replays there.
            Pure CSS (SPLASH_CSS above): it leaves on its own even before JavaScript runs. */}
        <div aria-hidden className="splash">
          <div className="splash-inner">
            <Mark className="splash-mark size-16" />
            <span className="splash-word">Ai-CEO</span>
            <span className="splash-bar" />
          </div>
        </div>
        <Spotlight />
        {/* Every motion.* animation reads this once: the single place prefers-reduced-motion is honored. */}
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </body>
    </html>
  );
}
