import { PALETTE } from "./palette";
import { GRID_H, GRID_W } from "./pathfinding";

export const LOGICAL_W = 440;
export const LOGICAL_H = 250;
export const TILE_W = 32;
export const TILE_H = 16;
export const ORIGIN_X = 220;
export const ORIGIN_Y = 58;

export function isoToScreen(tx: number, ty: number, tz = 0): { sx: number; sy: number } {
  return {
    sx: Math.round(ORIGIN_X + (tx - ty) * (TILE_W / 2)),
    sy: Math.round(ORIGIN_Y + (tx + ty) * (TILE_H / 2) - tz * 16),
  };
}

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  fill: string,
  stroke?: string,
  wScale = 1,
  hScale = 1,
  tz = 0,
) {
  const { sx, sy } = isoToScreen(tx, ty, tz);
  const hw = (TILE_W / 2) * wScale;
  const hh = (TILE_H / 2) * hScale;
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh);
  ctx.lineTo(sx + hw, sy);
  ctx.lineTo(sx, sy + hh);
  ctx.lineTo(sx - hw, sy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function bakeStaticRoom(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = LOGICAL_W;
  canvas.height = LOGICAL_H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  // Sky / backdrop
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // 1. Isometric Wood-Plank Floor
  const woodShades = [PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark, PALETTE.woodDeep];
  for (let tx = 0; tx < GRID_W; tx++) {
    for (let ty = 0; ty < GRID_H; ty++) {
      const shade = woodShades[(tx * 3 + ty * 5) % woodShades.length];
      drawIsoDiamond(ctx, tx, ty, shade, PALETTE.outline);
    }
  }

  // 2. Left Brick Wall (tx = 0, ty = 0..11)
  for (let ty = 0; ty < GRID_H; ty++) {
    const { sx, sy } = isoToScreen(-0.5, ty);
    ctx.fillStyle = ty % 2 === 0 ? PALETTE.brickA : PALETTE.brickB;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + TILE_W / 2, sy + TILE_H / 2);
    ctx.lineTo(sx + TILE_W / 2, sy + TILE_H / 2 - 44);
    ctx.lineTo(sx, sy - 44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.stroke();
  }

  // Sunlit Window on Left Wall (ty = 3..6)
  const winTop = isoToScreen(-0.4, 3, 2.2);
  const winBot = isoToScreen(-0.4, 6, 0.7);
  ctx.fillStyle = "rgba(125, 211, 252, 0.35)";
  ctx.beginPath();
  ctx.moveTo(winTop.sx, winTop.sy);
  ctx.lineTo(winBot.sx, winBot.sy - 20);
  ctx.lineTo(winBot.sx, winBot.sy + 6);
  ctx.lineTo(winTop.sx, winTop.sy + 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.outline;
  ctx.stroke();

  // Warm Sunbeam on Wood Floor
  const beamA = isoToScreen(1, 3);
  const beamB = isoToScreen(4, 3);
  const beamC = isoToScreen(4, 6);
  const beamD = isoToScreen(1, 6);
  ctx.fillStyle = "rgba(253, 230, 138, 0.11)";
  ctx.beginPath();
  ctx.moveTo(beamA.sx, beamA.sy);
  ctx.lineTo(beamB.sx, beamB.sy);
  ctx.lineTo(beamC.sx, beamC.sy);
  ctx.lineTo(beamD.sx, beamD.sy);
  ctx.closePath();
  ctx.fill();

  // 3. Back Slate Wall (ty = 0, tx = 0..13)
  for (let tx = 0; tx < GRID_W; tx++) {
    const { sx, sy } = isoToScreen(tx, -0.5);
    ctx.fillStyle = tx % 2 === 0 ? PALETTE.slateA : PALETTE.slateB;
    ctx.beginPath();
    ctx.moveTo(sx - TILE_W / 2, sy + TILE_H / 2);
    ctx.lineTo(sx, sy);
    ctx.lineTo(sx, sy - 44);
    ctx.lineTo(sx - TILE_W / 2, sy + TILE_H / 2 - 44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.stroke();
  }

  // 4. Cozy Lounge Rug (tx = 1..3, ty = 7..10)
  for (let tx = 1; tx <= 3; tx++) {
    for (let ty = 7; ty <= 10; ty++) {
      const isEdge = tx === 1 || tx === 3 || ty === 7 || ty === 10;
      drawIsoDiamond(ctx, tx, ty, isEdge ? PALETTE.rugRed : PALETTE.rugInner, PALETTE.rugGold, 0.92, 0.92);
    }
  }

  // 5. Mission Log Whiteboard (tx = 9..11, ty = -0.3)
  const wb = isoToScreen(10, -0.2, 1.4);
  ctx.fillStyle = PALETTE.whiteboard;
  ctx.fillRect(wb.sx - 24, wb.sy - 14, 48, 22);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(wb.sx - 24, wb.sy - 14, 48, 22);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(wb.sx - 20, wb.sy - 8, 10, 6);
  ctx.fillStyle = "#ea580c";
  ctx.fillRect(wb.sx - 5, wb.sy - 8, 10, 6);
  ctx.fillStyle = "#0d9488";
  ctx.fillRect(wb.sx + 10, wb.sy - 8, 10, 6);

  return canvas;
}

export function drawCoffeeBar(ctx: CanvasRenderingContext2D, t: number) {
  // Counter at (1.5, 1.5)
  const p = isoToScreen(1.5, 1.5);
  ctx.fillStyle = PALETTE.coffeeWood;
  ctx.fillRect(p.sx - 20, p.sy - 12, 40, 14);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 20, p.sy - 12, 40, 14);
  // Espresso Machine
  ctx.fillStyle = "#d4d4d8";
  ctx.fillRect(p.sx - 8, p.sy - 20, 14, 10);
  ctx.strokeRect(p.sx - 8, p.sy - 20, 14, 10);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(p.sx - 3, p.sy - 17, 3, 2);
  // Animated rising steam pixels
  const steamY = Math.floor((t * 3) % 4);
  ctx.fillStyle = "rgba(244, 244, 245, 0.65)";
  ctx.fillRect(p.sx - 2, p.sy - 22 - steamY, 2, 2);
  ctx.fillRect(p.sx + 2, p.sy - 24 - ((steamY + 2) % 4), 2, 2);

  // Two Bar Stools at (2,3) and (3,2)
  for (const [tx, ty] of [
    [2, 3],
    [3, 2],
  ]) {
    const s = isoToScreen(tx, ty);
    ctx.fillStyle = PALETTE.deskFront;
    ctx.fillRect(s.sx - 4, s.sy - 6, 8, 5);
    ctx.strokeStyle = PALETTE.outline;
    ctx.strokeRect(s.sx - 4, s.sy - 6, 8, 5);
  }
}

export function drawArmchair(ctx: CanvasRenderingContext2D) {
  const p = isoToScreen(1, 8);
  ctx.fillStyle = PALETTE.armchair;
  ctx.fillRect(p.sx - 9, p.sy - 13, 18, 13);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 9, p.sy - 13, 18, 13);
  ctx.fillStyle = PALETTE.armchairLight;
  ctx.fillRect(p.sx - 7, p.sy - 10, 14, 7);
}

export function drawBookshelf(ctx: CanvasRenderingContext2D) {
  const p = isoToScreen(0.5, 10);
  ctx.fillStyle = PALETTE.coffeeWood;
  ctx.fillRect(p.sx - 10, p.sy - 24, 20, 24);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 10, p.sy - 24, 20, 24);
  const colors = ["#dc2626", "#f59e0b", "#10b981", "#3b82f6", "#ec4899"];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = colors[(row + i) % colors.length];
      ctx.fillRect(p.sx - 8 + i * 3, p.sy - 21 + row * 10, 2, 7);
    }
  }
}

export function drawPlant(ctx: CanvasRenderingContext2D, tx: number, ty: number) {
  const p = isoToScreen(tx, ty);
  ctx.fillStyle = PALETTE.pot;
  ctx.fillRect(p.sx - 4, p.sy - 6, 8, 6);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 4, p.sy - 6, 8, 6);
  ctx.fillStyle = PALETTE.plantDark;
  ctx.fillRect(p.sx - 6, p.sy - 12, 12, 6);
  ctx.fillStyle = PALETTE.plantLight;
  ctx.fillRect(p.sx - 4, p.sy - 15, 8, 5);
}

export function drawServerRack(ctx: CanvasRenderingContext2D, t: number) {
  const p = isoToScreen(2.5, 0.2);
  ctx.fillStyle = "#18181b";
  ctx.fillRect(p.sx - 12, p.sy - 30, 24, 30);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 12, p.sy - 30, 24, 30);
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = "#27272a";
    ctx.fillRect(p.sx - 9, p.sy - 27 + r * 6, 18, 4);
    const blink = Math.floor(t * 3 + r) % 2 === 0;
    ctx.fillStyle = blink ? "#22c55e" : "#15803d";
    ctx.fillRect(p.sx - 7, p.sy - 26 + r * 6, 2, 2);
    ctx.fillStyle = r % 2 === 0 ? "#dc2626" : "#38bdf8";
    ctx.fillRect(p.sx - 3, p.sy - 26 + r * 6, 2, 2);
  }
}

export function drawCeoTerminal(ctx: CanvasRenderingContext2D, t: number) {
  const p = isoToScreen(6, 0.1);
  ctx.fillStyle = "#27272a";
  ctx.fillRect(p.sx - 9, p.sy - 14, 18, 14);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 9, p.sy - 14, 18, 14);
  const bob = Math.round(Math.sin(t * 2.5) * 2);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(p.sx - 5, p.sy - 26 + bob, 10, 10);
  ctx.strokeRect(p.sx - 5, p.sy - 26 + bob, 10, 10);
  ctx.fillStyle = "#fca5a5";
  ctx.fillRect(p.sx - 2, p.sy - 23 + bob, 4, 4);
}

export function drawHeadPodium(ctx: CanvasRenderingContext2D) {
  const p = isoToScreen(6.2, 2);
  ctx.fillStyle = "#27272a";
  ctx.fillRect(p.sx - 18, p.sy - 12, 36, 12);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 18, p.sy - 12, 36, 12);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(p.sx - 18, p.sy - 14, 36, 3);
}

export function drawRetroDesk(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  accent: string,
  isWorking: boolean,
  t: number,
) {
  const p = isoToScreen(tx, ty);
  // Desk shadow
  ctx.fillStyle = "rgba(9, 9, 11, 0.38)";
  ctx.fillRect(p.sx - 16, p.sy - 2, 32, 8);
  // Wooden Desk Body
  ctx.fillStyle = PALETTE.deskFront;
  ctx.fillRect(p.sx - 15, p.sy - 10, 30, 10);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeRect(p.sx - 15, p.sy - 10, 30, 10);
  // Desk Top
  ctx.fillStyle = PALETTE.deskTop;
  ctx.fillRect(p.sx - 16, p.sy - 14, 32, 5);
  ctx.strokeRect(p.sx - 16, p.sy - 14, 32, 5);

  // Retro CRT Monitor
  ctx.fillStyle = PALETTE.crtCase;
  ctx.fillRect(p.sx - 7, p.sy - 25, 14, 11);
  ctx.strokeRect(p.sx - 7, p.sy - 25, 14, 11);
  ctx.fillStyle = isWorking ? PALETTE.crtScreenOn : PALETTE.crtScreenOff;
  ctx.fillRect(p.sx - 5, p.sy - 23, 10, 7);
  if (isWorking) {
    const barW = 3 + (Math.floor(t * 6) % 6);
    ctx.fillStyle = accent;
    ctx.fillRect(p.sx - 4, p.sy - 22, barW, 2);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(p.sx - 4, p.sy - 19, 7, 2);
  }

  // Desk Lamp
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(p.sx - 13, p.sy - 18, 4, 3);
}
