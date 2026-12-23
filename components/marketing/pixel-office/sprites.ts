import { CHARACTER_APPEARANCES, PALETTE, type CharacterAppearance } from "./palette";

export type SpritePose =
  | "sit_type_0"
  | "sit_type_1"
  | "sit_idle_0"
  | "sit_idle_1"
  | "walk_se_0"
  | "walk_se_1"
  | "walk_sw_0"
  | "walk_sw_1"
  | "walk_ne_0"
  | "walk_ne_1"
  | "walk_nw_0"
  | "walk_nw_1"
  | "coffee_sip_0"
  | "coffee_sip_1"
  | "read_armchair_0"
  | "read_armchair_1"
  | "collab_talk_0"
  | "collab_talk_1";

// 16x24 pixel-matrix pose templates ('.' = transparent, 'O' = dark outline, 'H/h' = hair,
// 'S/s' = skin, 'E' = eye, 'T/t' = shirt, 'P/p' = pants, 'B' = shoes, 'A' = mug/book)
const HEAD_FRONT = [
  "....OOOOOOOO....",
  "...OHHHHHHHHO...",
  "..OHhHHHHHHhHO..",
  "..OHHHHHHHHHHO..",
  "..OHHSSSSSSHHO..",
  "..OHSSESSSESHO..",
  "..OSSSSSSsSSSO..",
  "...OSSSSSSSSO...",
  "...OSSSSSSSSO...",
  "....OOOOOOOO....",
];

const HEAD_BACK = [
  "....OOOOOOOO....",
  "...OHHHHHHHHO...",
  "..OHhHHHHHHhHO..",
  "..OHHHHHHHHHHO..",
  "..OHHHHHHHHHHO..",
  "..OHHHHHHHHHHO..",
  "..OHHHHHHHHHO...",
  "...OHHHHHHHHO...",
  "...OSSSSSSSSO...",
  "....OOOOOOOO....",
];

const BODY_SIT_0 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTTTTO..",
  "..OSTTTTTTTTtO..",
  "..OOtTTTTTTtSO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

const BODY_SIT_1 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTTTTO..",
  "..OTTTTTTTTTSO..",
  "..OStTTTTTTtOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

const BODY_WALK_0 = [
  "...OTTTTTTTTO...",
  "..OSTTTTTTTTSO..",
  "..OOTTTTTTTtOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "..OPPO....OPPO..",
  "..OBBO....OBBO..",
  "................",
  "................",
];

const BODY_WALK_1 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTTTTO..",
  "..OStTTTTTTtSO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "....OPPPPPPO....",
  "....OPP..PPO....",
  "....OBB..OBB....",
  "................",
  "................",
];

const BODY_COFFEE_0 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTTTTO..",
  "..OTTTTTTTTSAO..",
  "..OOTTTTTTTtOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

const BODY_COFFEE_1 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTSAAO..",
  "..OTTTTTTTTtOO..",
  "..OOTTTTTTTtOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

const BODY_READ_0 = [
  "...OTTTTTTTTO...",
  "..OTTTTTTTTTTO..",
  "..OTSAAAAAATSO..",
  "..OOSAAAAAASOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

const BODY_TALK_0 = [
  "...OTTTTTTTTO...",
  "..OSTTTTTTTTTO..",
  "..OOTTTTTTTtOO..",
  "...OTTTTTTTTO...",
  "...OPPPPPPPPO...",
  "...OPPP..PPPO...",
  "...OPPO..OPPO...",
  "...OBBO..OBBO...",
  "................",
  "................",
];

function buildMatrix(pose: SpritePose): string[] {
  const topPad = pose.endsWith("_1") && (pose.startsWith("walk") || pose.startsWith("sit_type"))
    ? ["................", "................", "................"]
    : ["................", "................", "................", "................"];

  const head = pose.startsWith("walk_n") ? HEAD_BACK : HEAD_FRONT;
  let body = BODY_SIT_0;
  if (pose === "sit_type_1" || pose === "sit_idle_1") body = BODY_SIT_1;
  else if (pose.endsWith("_0") && pose.startsWith("walk")) body = BODY_WALK_0;
  else if (pose.endsWith("_1") && pose.startsWith("walk")) body = BODY_WALK_1;
  else if (pose === "coffee_sip_0") body = BODY_COFFEE_0;
  else if (pose === "coffee_sip_1") body = BODY_COFFEE_1;
  else if (pose.startsWith("read_armchair")) body = BODY_READ_0;
  else if (pose.startsWith("collab_talk")) body = BODY_TALK_0;

  return [...topPad, ...head, ...body].slice(0, 24);
}

function colorForToken(token: string, app: CharacterAppearance, pose: SpritePose): string | null {
  switch (token) {
    case ".": return null;
    case "O": return PALETTE.outline;
    case "H": return app.hair;
    case "h": return app.hairHi;
    case "S": return app.skin;
    case "s": return app.skinShade;
    case "E": return PALETTE.outline;
    case "T": return app.shirt;
    case "t": return app.shirtShade;
    case "P": return app.pants;
    case "p": return app.pantsShade;
    case "B": return "#271c16";
    case "A": return pose.startsWith("read_") ? "#fef3c7" : "#f5f5f4";
    default: return null;
  }
}

export class SpriteCache {
  private cache = new Map<string, HTMLCanvasElement>();

  get(botId: string, pose: SpritePose): HTMLCanvasElement {
    const key = `${botId}:${pose}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const app = CHARACTER_APPEARANCES[botId] ?? CHARACTER_APPEARANCES.intel;
    const flipX = pose.startsWith("walk_sw") || pose.startsWith("walk_nw");
    const canonical = pose
      .replace("walk_sw_", "walk_se_")
      .replace("walk_nw_", "walk_ne_") as SpritePose;

    const matrix = buildMatrix(canonical);
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 24;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;

    for (let y = 0; y < matrix.length; y++) {
      const row = matrix[y];
      for (let x = 0; x < row.length; x++) {
        const col = colorForToken(row[x], app, canonical);
        if (!col) continue;
        ctx.fillStyle = col;
        const drawX = flipX ? 15 - x : x;
        ctx.fillRect(drawX, y, 1, 1);
      }
    }

    // Signature pixel accessories
    if (app.accessory === "glasses" && !canonical.startsWith("walk_n")) {
      ctx.fillStyle = "#93c5fd";
      ctx.fillRect(flipX ? 10 : 5, 9, 2, 1);
      ctx.fillRect(flipX ? 4 : 9, 9, 2, 1);
    } else if (app.accessory === "beret") {
      ctx.fillStyle = "#fbcfe8";
      ctx.fillRect(4, 3, 7, 2);
    } else if (app.accessory === "headset") {
      ctx.fillStyle = "#e4e4e7";
      ctx.fillRect(flipX ? 13 : 2, 8, 1, 3);
    } else if (app.accessory === "pin") {
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(6, 15, 2, 2);
    }

    this.cache.set(key, canvas);
    return canvas;
  }
}
