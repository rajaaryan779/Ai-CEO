// Pure rules for how a slide or card looks (no network, no database), checked by
// brand.check.mjs. Colours and the logo come from the company profile only; with
// none saved the slides stay neutral.

export const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
// PNG or JPEG kept inside the profile itself, so drawing a slide never fetches a URL.
export const LOGO_PATTERN = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
export const LOGO_MAX_CHARS = 200_000; // about 150 KB of image

const NEUTRAL_DARK = "#0b1220";
const NEUTRAL_LIGHT = "#f8fafc";
const WHITE = "#ffffff";
const INK = "#0f172a";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG contrast ratio, 1 (none) to 21 (black on white).
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(a: string, b: string, weight: number) {
  const other = rgb(b);
  return `#${rgb(a).map((c, i) => Math.round(c * (1 - weight) + other[i] * weight).toString(16).padStart(2, "0")).join("")}`;
}

export type Surface = { background: string; text: string; muted: string; accent: string };

function surface(background: string, accents: (string | undefined)[]): Surface {
  const text = contrast(background, WHITE) >= contrast(background, INK) ? WHITE : INK;
  // Softer than the main text, but never below the contrast small text needs.
  const soft = mix(text, background, 0.28);
  // An accent that would disappear into the background is replaced by the text colour.
  const accent = accents.find((c) => c && contrast(background, c) >= 3) ?? text;
  return { background, text, muted: contrast(background, soft) >= 4.5 ? soft : text, accent };
}

const colour = (v: unknown) => (typeof v === "string" && COLOR_PATTERN.test(v.trim()) ? v.trim().toLowerCase() : undefined);

// `bold` is for the first and last slide, `plain` for the ones that are read.
export function cardTheme(profile: { brand_color?: unknown; accent_color?: unknown }) {
  const brand = colour(profile.brand_color);
  const accent = colour(profile.accent_color);
  return {
    bold: surface(brand ?? NEUTRAL_DARK, [accent]),
    plain: surface(brand ? WHITE : NEUTRAL_LIGHT, [brand, accent]),
  };
}

// Pixel size of a PNG or JPEG, so a logo can be drawn without being stretched.
export function imageSize(dataUri: string): { width: number; height: number } | null {
  if (!LOGO_PATTERN.test(dataUri)) return null;
  const bytes = Uint8Array.from(atob(dataUri.slice(dataUri.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  const word = (i: number) => (bytes[i] << 8) | bytes[i + 1];
  let size: { width: number; height: number } | null = null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes.length >= 24) {
    size = { width: word(16) * 65536 + word(18), height: word(20) * 65536 + word(22) };
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let i = 2; i + 8 < bytes.length && bytes[i] === 0xff; i += 2 + word(i + 2)) {
      const marker = bytes[i + 1];
      // A "start of frame" segment holds the size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        size = { width: word(i + 7), height: word(i + 5) };
        break;
      }
    }
  }
  return size && size.width > 0 && size.height > 0 ? size : null;
}

// Fits the logo in a box, keeping its shape.
export function logoBox(dataUri: unknown, maxWidth = 260, maxHeight = 72) {
  if (typeof dataUri !== "string") return null;
  const size = imageSize(dataUri);
  if (!size) return null;
  const scale = Math.min(maxWidth / size.width, maxHeight / size.height);
  return { src: dataUri, width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

export type CardKind = "cover" | "point" | "closing" | "single";

export function cardKind(slide: number, total: number): CardKind {
  if (!total) return "single";
  if (slide === 1) return "cover";
  return slide === total ? "closing" : "point";
}

// The line a single-post card shows: the post's own first line when it is short
// enough to be a headline, else the draft's internal title.
export function headlineFor(title: string, body: string) {
  const first = body.split("\n")[0]?.trim() ?? "";
  return first.length >= 12 && first.length <= 140 ? first : title;
}
