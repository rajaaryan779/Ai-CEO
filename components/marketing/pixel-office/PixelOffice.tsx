"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";
import { DESK_SEATS, HEAD_PODIUM, CEO_TERMINAL } from "./pathfinding";
import {
  LOGICAL_H,
  LOGICAL_W,
  bakeStaticRoom,
  drawArmchair,
  drawBookshelf,
  drawCeoTerminal,
  drawCoffeeBar,
  drawHeadPodium,
  drawPlant,
  drawRetroDesk,
  drawServerRack,
  isoToScreen,
} from "./room";
import { SpriteCache } from "./sprites";
import { createInitialActors, tickActors } from "./state-machine";

const STATUS_META: Record<string, { label: string; dot: string }> = {
  working: { label: "Working", dot: "#22c55e" },
  awaiting: { label: "Approve!", dot: "#f59e0b" },
  queued: { label: "Queued", dot: "#38bdf8" },
  paused: { label: "Paused", dot: "#ef4444" },
  idle: { label: "Ready", dot: "#a1a1aa" },
};

const BUBBLE_TAG: Record<string, string> = {
  intel: "ODI Gaps",
  seo: "SEO / GEO",
  creative: "Creative",
  scheduler: "Schedule",
  publisher: "Publish!",
  analytics: "GA4 / Ads",
};

const SHORT_LABEL: Record<string, string> = {
  intel: "Intel",
  seo: "SEO / GEO",
  creative: "Creative",
  scheduler: "Scheduler",
  publisher: "Publisher",
  analytics: "Ads / GA4",
};

type RenderItem = {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
};

const noSubscribe = () => () => {};

export function PixelOffice({
  bots,
  onOpenAgent,
}: {
  bots: MergedMarketingBot[];
  onOpenAgent: (botId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const botsRef = useRef(bots);
  const onOpenAgentRef = useRef(onOpenAgent);
  useEffect(() => {
    botsRef.current = bots;
    onOpenAgentRef.current = onOpenAgent;
  });

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  // False on the server and for the first browser render, true after.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);

  useEffect(() => {
    const container = containerRef.current;
    const displayCanvas = canvasRef.current;
    if (!container || !displayCanvas) return;

    const displayCtx = displayCanvas.getContext("2d")!;
    const bufferCanvas = document.createElement("canvas");
    bufferCanvas.width = LOGICAL_W;
    bufferCanvas.height = LOGICAL_H;
    const bufCtx = bufferCanvas.getContext("2d")!;
    bufCtx.imageSmoothingEnabled = false;

    const staticRoom = bakeStaticRoom();
    const sprites = new SpriteCache();
    const actors = createInitialActors(botsRef.current.map((b) => b.id));

    let viewMetrics = { cw: 960, ch: 540, scale: 2, offsetX: 0, offsetY: 0 };
    const resize = () => {
      const cw = Math.max(320, Math.floor(container.clientWidth));
      const ch = Math.max(260, Math.floor(container.clientHeight));
      const scale = Math.max(1, Math.min(cw / LOGICAL_W, ch / LOGICAL_H));
      const offsetX = Math.floor((cw - LOGICAL_W * scale) / 2);
      const offsetY = Math.floor((ch - LOGICAL_H * scale) / 2);
      displayCanvas.width = cw;
      displayCanvas.height = ch;
      viewMetrics = { cw, ch, scale, offsetX, offsetY };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Hitboxes updated each frame for crisp clicking on walking or seated bots
    let hitBoxes: Array<{ id: string; x1: number; y1: number; x2: number; y2: number }> = [];
    let downPos = { x: 0, y: 0 };

    const pickAt = (clientX: number, clientY: number): string | null => {
      const rect = displayCanvas.getBoundingClientRect();
      const lx = (clientX - rect.left - viewMetrics.offsetX) / viewMetrics.scale;
      const ly = (clientY - rect.top - viewMetrics.offsetY) / viewMetrics.scale;
      for (let i = hitBoxes.length - 1; i >= 0; i--) {
        const b = hitBoxes[i];
        if (lx >= b.x1 && lx <= b.x2 && ly >= b.y1 && ly <= b.y2) return b.id;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit !== hoveredIdRef.current) {
        hoveredIdRef.current = hit;
        setHoveredId(hit);
        displayCanvas.style.cursor = hit ? "pointer" : "default";
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) onOpenAgentRef.current(hit);
    };

    displayCanvas.addEventListener("pointermove", onPointerMove);
    displayCanvas.addEventListener("pointerdown", onPointerDown);
    displayCanvas.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    let last = performance.now();

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      const latestBots = botsRef.current;
      const statusMap = new Map(latestBots.map((b) => [b.id, b.status]));
      const anyWorking = latestBots.some((b) => b.status === "working");
      tickActors(actors, statusMap, dt);

      // Draw static room
      bufCtx.drawImage(staticRoom, 0, 0);

      // Draw floor collaboration cables + animated reporting pulses
      const headScreen = isoToScreen(HEAD_PODIUM.tx, HEAD_PODIUM.ty);
      const ceoScreen = isoToScreen(CEO_TERMINAL.tx, CEO_TERMINAL.ty + 0.5);

      // Cable: Marketing Head <-> AI CEO
      bufCtx.strokeStyle = "rgba(245, 158, 11, 0.5)";
      bufCtx.lineWidth = 1;
      bufCtx.beginPath();
      bufCtx.moveTo(headScreen.sx, headScreen.sy);
      bufCtx.lineTo(ceoScreen.sx, ceoScreen.sy);
      bufCtx.stroke();
      const ceoPulse = (t * 0.7) % 1;
      bufCtx.fillStyle = "#fbbf24";
      bufCtx.fillRect(
        Math.round(headScreen.sx + (ceoScreen.sx - headScreen.sx) * ceoPulse) - 1,
        Math.round(headScreen.sy + (ceoScreen.sy - headScreen.sy) * ceoPulse) - 1,
        2,
        2,
      );

      for (const bot of latestBots) {
        const d = DESK_SEATS[bot.id]?.desk;
        if (!d) continue;
        const ds = isoToScreen(d.tx, d.ty);
        bufCtx.strokeStyle = bot.status === "working" ? "rgba(220, 38, 38, 0.55)" : "rgba(113, 113, 122, 0.35)";
        bufCtx.beginPath();
        bufCtx.moveTo(headScreen.sx, headScreen.sy);
        bufCtx.lineTo(ds.sx, ds.sy);
        bufCtx.stroke();

        if (anyWorking || bot.status === "working") {
          const p = (t * 0.55 + d.tx * 0.17) % 1;
          bufCtx.fillStyle = bot.status === "awaiting" ? "#fbbf24" : "#f87171";
          bufCtx.fillRect(
            Math.round(ds.sx + (headScreen.sx - ds.sx) * p) - 1,
            Math.round(ds.sy + (headScreen.sy - ds.sy) * p) - 1,
            2,
            2,
          );
        }
      }

      // Build depth-sorted drawables
      const drawables: RenderItem[] = [
        { depth: 2.7, draw: (c) => drawServerRack(c, t) },
        { depth: 6.1, draw: (c) => drawCeoTerminal(c, t) },
        { depth: 3.0, draw: (c) => drawCoffeeBar(c, t) },
        { depth: 9.0, draw: (c) => drawArmchair(c) },
        { depth: 10.5, draw: (c) => drawBookshelf(c) },
        { depth: 12.0, draw: (c) => drawPlant(c, 1, 11) },
        { depth: 13.0, draw: (c) => drawPlant(c, 12, 1) },
        { depth: 23.0, draw: (c) => drawPlant(c, 12, 11) },
        {
          depth: HEAD_PODIUM.tx + HEAD_PODIUM.ty + 0.1,
          draw: (c) => {
            drawHeadPodium(c);
            const sp = sprites.get("__marketing_head", Math.floor(t * 2) % 2 === 0 ? "sit_idle_0" : "sit_idle_1");
            const hp = isoToScreen(HEAD_PODIUM.tx + 0.2, HEAD_PODIUM.ty - 0.1);
            c.drawImage(sp, hp.sx - 8, hp.sy - 26);
          },
        },
      ];

      const nextHits: Array<{ id: string; depth: number; x1: number; y1: number; x2: number; y2: number }> = [
        {
          id: "__ceo",
          depth: 6.1,
          x1: ceoScreen.sx - 12,
          y1: ceoScreen.sy - 30,
          x2: ceoScreen.sx + 12,
          y2: ceoScreen.sy + 4,
        },
        {
          id: "__marketing_head",
          depth: HEAD_PODIUM.tx + HEAD_PODIUM.ty + 0.2,
          x1: headScreen.sx - 16,
          y1: headScreen.sy - 28,
          x2: headScreen.sx + 16,
          y2: headScreen.sy + 4,
        },
      ];

      for (const bot of latestBots) {
        const dPos = DESK_SEATS[bot.id]?.desk;
        if (dPos) {
          drawables.push({
            depth: dPos.tx + dPos.ty,
            draw: (c) => drawRetroDesk(c, dPos.tx, dPos.ty, bot.color, bot.status === "working", t),
          });
        }
        const actor = actors.get(bot.id);
        if (actor) {
          const depth = actor.tx + actor.ty + 0.15;
          const pos = isoToScreen(actor.tx, actor.ty);
          drawables.push({
            depth,
            draw: (c) => {
              if (hoveredIdRef.current === bot.id) {
                c.strokeStyle = "#ffffff";
                c.strokeRect(pos.sx - 9, pos.sy - 23, 18, 24);
              }
              const sprite = sprites.get(bot.id, actor.pose);
              c.drawImage(sprite, Math.round(pos.sx - 8), Math.round(pos.sy - 22));
            },
          });
          nextHits.push({
            id: bot.id,
            depth,
            x1: pos.sx - 11,
            y1: pos.sy - 24,
            x2: pos.sx + 11,
            y2: pos.sy + 4,
          });
        }
      }

      drawables.sort((a, b) => a.depth - b.depth);
      for (const item of drawables) item.draw(bufCtx);
      nextHits.sort((a, b) => a.depth - b.depth);
      hitBoxes = nextHits;

      // Blit logical pixel buffer onto display canvas at crisp integer scale
      displayCtx.fillStyle = "#120f12";
      displayCtx.fillRect(0, 0, viewMetrics.cw, viewMetrics.ch);
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.drawImage(
        bufferCanvas,
        0,
        0,
        LOGICAL_W,
        LOGICAL_H,
        viewMetrics.offsetX,
        viewMetrics.offsetY,
        LOGICAL_W * viewMetrics.scale,
        LOGICAL_H * viewMetrics.scale,
      );

      // Position projected DOM bubbles
      const placeBubble = (id: string, sx: number, sy: number) => {
        const el = overlayRefs.current[id];
        if (!el) return;
        const px = viewMetrics.offsetX + sx * viewMetrics.scale;
        const py = viewMetrics.offsetY + sy * viewMetrics.scale;
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = "1";
      };

      placeBubble("__ceo", ceoScreen.sx, ceoScreen.sy - 28);
      placeBubble("__marketing_head", headScreen.sx, headScreen.sy - 28);
      for (const bot of latestBots) {
        const actor = actors.get(bot.id);
        if (!actor) continue;
        const pos = isoToScreen(actor.tx, actor.ty);
        placeBubble(bot.id, pos.sx, pos.sy - 24);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      displayCanvas.removeEventListener("pointermove", onPointerMove);
      displayCanvas.removeEventListener("pointerdown", onPointerDown);
      displayCanvas.removeEventListener("pointerup", onPointerUp);
    };
  }, [bots.length]);

  return (
    <div
      ref={containerRef}
      className="relative h-[480px] w-full overflow-hidden rounded-2xl border border-border bg-[#120f12] shadow-inner sm:h-[600px] lg:h-[640px]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ imageRendering: "pixelated" }}
        aria-label="Retro Pixel-Art Marketing Department Office"
      />

      {mounted && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <button
            type="button"
            ref={(n) => {
              overlayRefs.current["__ceo"] = n;
            }}
            onClick={() => onOpenAgent("__ceo")}
            style={{ opacity: 0 }}
            className="pointer-events-auto absolute left-0 top-0 flex items-center gap-1 rounded border border-red-500/70 bg-zinc-950/90 px-1.5 py-0.5 shadow backdrop-blur-xs hover:border-red-400"
          >
            <span className="size-1.5 shrink-0 rounded-full bg-red-500" />
            <span className="whitespace-nowrap text-[10px] font-bold text-red-400">AI CEO</span>
          </button>

          <button
            type="button"
            ref={(n) => {
              overlayRefs.current["__marketing_head"] = n;
            }}
            onClick={() => onOpenAgent("__marketing_head")}
            style={{ opacity: 0 }}
            className="pointer-events-auto absolute left-0 top-0 flex items-center gap-1 rounded border border-amber-500/70 bg-zinc-950/90 px-1.5 py-0.5 shadow backdrop-blur-xs hover:border-amber-400"
          >
            <span className="size-1.5 shrink-0 rounded-full bg-amber-400" />
            <span className="whitespace-nowrap text-[10px] font-bold text-amber-300">Mktg Head</span>
          </button>

          {bots.map((bot) => {
            const st = STATUS_META[bot.status] ?? STATUS_META.idle;
            const isHovered = hoveredId === bot.id;
            const showDetail = isHovered || bot.status === "working" || bot.status === "awaiting";
            const tag = bot.status === "awaiting" ? "Approve!" : BUBBLE_TAG[bot.id] ?? bot.title;
            const label = showDetail ? bot.display_name : SHORT_LABEL[bot.id] ?? bot.display_name;
            return (
              <button
                key={bot.id}
                type="button"
                ref={(n) => {
                  overlayRefs.current[bot.id] = n;
                }}
                onClick={() => onOpenAgent(bot.id)}
                style={{ opacity: 0 }}
                className={`pointer-events-auto absolute left-0 top-0 flex flex-col items-center rounded border px-1.5 py-0.5 shadow backdrop-blur-xs transition-colors ${
                  isHovered
                    ? "z-20 border-primary bg-zinc-950/95 ring-1 ring-primary/40"
                    : bot.status === "awaiting"
                      ? "z-10 border-amber-500/80 bg-zinc-950/90"
                      : "border-zinc-700/80 bg-zinc-950/85 hover:border-primary/70"
                }`}
              >
                <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-zinc-100">
                  <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: st.dot }} />
                  {label}
                </span>
                {showDetail && (
                  <span className="whitespace-nowrap text-[9px] text-zinc-400">{tag}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
