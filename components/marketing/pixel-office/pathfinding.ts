export const GRID_W = 14;
export const GRID_H = 12;

export type TilePos = { tx: number; ty: number };

export const DESK_SEATS: Record<string, { seat: TilePos; desk: TilePos }> = {
  intel: { seat: { tx: 3, ty: 5 }, desk: { tx: 3, ty: 4 } },
  seo: { seat: { tx: 6, ty: 5 }, desk: { tx: 6, ty: 4 } },
  creative: { seat: { tx: 9, ty: 5 }, desk: { tx: 9, ty: 4 } },
  scheduler: { seat: { tx: 4, ty: 9 }, desk: { tx: 4, ty: 8 } },
  publisher: { seat: { tx: 7, ty: 9 }, desk: { tx: 7, ty: 8 } },
  analytics: { seat: { tx: 10, ty: 9 }, desk: { tx: 10, ty: 8 } },
};

export const LOUNGE_ZONES = {
  coffee_0: { tx: 2, ty: 3 },
  coffee_1: { tx: 3, ty: 2 },
  armchair: { tx: 1, ty: 8 },
} as const;

export const HEAD_PODIUM: TilePos = { tx: 6, ty: 2 };
export const CEO_TERMINAL: TilePos = { tx: 6, ty: 0 };

const BLOCKED = new Set<string>([
  // Left bookshelf & coffee counter
  "0,1", "1,1", "1,2", "2,1", "2,2", "0,9", "0,10", "1,10",
  // Plants
  "1,11", "12,1", "12,11",
  // Marketing Head podium
  "6,2", "7,2",
  // Desks
  "3,4", "6,4", "9,4", "4,8", "7,8", "10,8",
]);

export function isWalkable(tx: number, ty: number, allowTile?: TilePos): boolean {
  if (tx < 1 || ty < 1 || tx >= GRID_W - 1 || ty >= GRID_H) return false;
  if (allowTile && allowTile.tx === tx && allowTile.ty === ty) return true;
  return !BLOCKED.has(`${tx},${ty}`);
}

/**
 * BFS shortest path on the 14x12 isometric tile grid.
 */
export function findPath(start: TilePos, goal: TilePos): TilePos[] {
  if (start.tx === goal.tx && start.ty === goal.ty) return [];
  const key = (p: TilePos) => `${p.tx},${p.ty}`;
  const queue: TilePos[] = [start];
  const parent = new Map<string, TilePos | null>([[key(start), null]]);
  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.tx === goal.tx && cur.ty === goal.ty) {
      const path: TilePos[] = [];
      let trace: TilePos | null = cur;
      while (trace && !(trace.tx === start.tx && trace.ty === start.ty)) {
        path.unshift(trace);
        trace = parent.get(key(trace)) ?? null;
      }
      return path;
    }
    for (const { dx, dy } of dirs) {
      const next = { tx: cur.tx + dx, ty: cur.ty + dy };
      const k = key(next);
      if (!parent.has(k) && isWalkable(next.tx, next.ty, goal)) {
        parent.set(k, cur);
        queue.push(next);
      }
    }
  }
  return [];
}

export function nearestWalkableNeighbor(target: TilePos): TilePos {
  const candidates = [
    { tx: target.tx - 1, ty: target.ty },
    { tx: target.tx + 1, ty: target.ty },
    { tx: target.tx, ty: target.ty + 1 },
    { tx: target.tx, ty: target.ty - 1 },
  ];
  return candidates.find((c) => isWalkable(c.tx, c.ty)) ?? { tx: 5, ty: 6 };
}
