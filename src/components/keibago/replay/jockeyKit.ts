import * as THREE from "three";
import { ATLAS, BANDS, PANELS, ROUGHNESS } from "./jockeyBody";

/**
 * What the jockey wears, painted onto the atlas laid out in jockeyBody.ts: the silks (the
 * card's 勝負服 image when there is one, otherwise a pattern fixed by the horse's name), the
 * cap in the 枠 colour, white breeches and gloves, black boots with tan tops.
 */

const SILK_COLORS = [
  "#c8102e",
  "#0b3d91",
  "#ffd100",
  "#00843d",
  "#ffffff",
  "#111111",
  "#7a2582",
  "#f47b20",
  "#00a3e0",
  "#e4007f",
];

const SILK_PATTERNS = ["plain", "hoops", "sash", "halves", "stars", "chevron"] as const;

export type SilksLook = {
  primary: string;
  secondary: string;
  pattern: (typeof SILK_PATTERNS)[number];
};

export const nameHash = (text: string) =>
  Array.from(text).reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);

const pick = <T>(items: readonly T[], seed: number) => items[seed % items.length];

/** The silks drawn for a horse when its card has no 勝負服 image, fixed by its name. */
export const silksLook = (horseName: string, horseNumber: number): SilksLook => {
  // Unsigned shifts: the hash is a 32-bit unsigned number, and >> would go negative.
  // Mixed, so names a letter apart still get unrelated silks.
  let seed = nameHash(horseName || String(horseNumber));
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
  seed = (seed ^ (seed >>> 16)) >>> 0;
  const primary = pick(SILK_COLORS, seed >>> 2);
  // A second colour that differs from the first, so a pattern always shows.
  const others = SILK_COLORS.filter((color) => color !== primary);
  return {
    primary,
    secondary: pick(others, (seed >>> 6) + 3),
    pattern: pick(SILK_PATTERNS, seed >>> 9),
  };
};

/** A silks pattern in a 128 × 128 square at the context's origin. */
const drawSilks = (ctx: CanvasRenderingContext2D, look: SilksLook) => {
  const { primary, secondary, pattern } = look;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = secondary;
  if (pattern === "hoops") {
    for (let y = 8; y < 128; y += 32) ctx.fillRect(0, y, 128, 14);
  } else if (pattern === "sash") {
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(20, 0);
    ctx.lineTo(128, 108);
    ctx.lineTo(108, 128);
    ctx.fill();
  } else if (pattern === "halves") {
    ctx.fillRect(0, 0, 64, 128);
  } else if (pattern === "stars") {
    for (let y = 16; y < 128; y += 32) {
      for (let x = 16; x < 128; x += 32) {
        ctx.beginPath();
        ctx.arc(x + ((y / 32) % 2) * 16, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === "chevron") {
    for (let y = -16; y < 160; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 24);
      ctx.lineTo(128, y);
      ctx.lineTo(128, y + 14);
      ctx.lineTo(64, y + 38);
      ctx.lineTo(0, y + 14);
      ctx.fill();
    }
  }
};

const KIT = {
  breeches: "#f3f1ea",
  boot: "#121212",
  bootTop: "#8a5a32",
  skin: "#d9ad8a",
  glove: "#f1efe9",
};

/** Paints `fill(part)` for every band of kit around the silks. */
const paintKit = (
  ctx: CanvasRenderingContext2D,
  fill: (part: keyof typeof ROUGHNESS) => string,
  cap: string,
) => {
  const { jacket, sleeve, leg } = PANELS;
  const band = (x: number, w: number, from: number, to: number, part: keyof typeof ROUGHNESS) => {
    ctx.fillStyle = fill(part);
    ctx.fillRect(x, from, w, to - from);
  };
  band(jacket.x, jacket.w, 0, BANDS.collar, "skin");
  band(jacket.x, jacket.w, BANDS.hem, ATLAS.height, "breeches");
  band(sleeve.x, sleeve.w, BANDS.cuff, ATLAS.height, "glove");
  band(leg.x, leg.w, 0, BANDS.bootTop, "breeches");
  band(leg.x, leg.w, BANDS.bootTop, BANDS.boot, "bootTop");
  band(leg.x, leg.w, BANDS.boot, ATLAS.height, "boot");
  ctx.fillStyle = cap;
  ctx.fillRect(PANELS.cap.x, PANELS.cap.y, PANELS.cap.w, PANELS.cap.h);
  band(PANELS.skin.x, PANELS.skin.w, PANELS.skin.y, PANELS.skin.y + PANELS.skin.h, "skin");
};

/** One jockey's atlas: silks in a pattern, the cap in `capColor`, and the kit. */
export const jockeyAtlas = (look: SilksLook, capColor: string) => {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS.width;
  canvas.height = ATLAS.height;
  const ctx = canvas.getContext("2d")!;
  const { jacket, sleeve } = PANELS;
  ctx.save();
  ctx.translate(jacket.x, BANDS.collar);
  ctx.scale(jacket.w / 128, (BANDS.hem - BANDS.collar) / 128);
  drawSilks(ctx, look);
  ctx.restore();
  for (let y = 0; y < BANDS.cuff; y += 128) {
    ctx.save();
    ctx.translate(sleeve.x, y);
    drawSilks(ctx, look);
    ctx.restore();
  }
  paintKit(ctx, (part) => KIT[part as keyof typeof KIT] ?? "#ffffff", capColor);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, texture };
};

/**
 * The card's 勝負服 over the drawn pattern. The image shows the jacket from the front, body in
 * the middle and a sleeve either side.
 */
export const paintSilksImage = (canvas: HTMLCanvasElement, image: HTMLImageElement) => {
  const ctx = canvas.getContext("2d")!;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const { jacket, sleeve } = PANELS;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    image,
    w * 0.32,
    h * 0.2,
    w * 0.36,
    h * 0.5,
    jacket.x,
    BANDS.collar,
    jacket.w,
    BANDS.hem - BANDS.collar,
  );
  ctx.drawImage(image, w * 0.06, h * 0.25, w * 0.14, h * 0.4, sleeve.x, 0, sleeve.w, BANDS.cuff);
};

let roughness: THREE.CanvasTexture | null = null;

/** Roughness in the atlas layout, shared by every jockey. */
export const roughnessAtlas = () => {
  if (roughness) return roughness;
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS.width;
  canvas.height = ATLAS.height;
  const ctx = canvas.getContext("2d")!;
  const grey = (value: number) => {
    const level = Math.round(value * 255);
    return `rgb(${level},${level},${level})`;
  };
  ctx.fillStyle = grey(ROUGHNESS.silks);
  ctx.fillRect(0, 0, ATLAS.width, ATLAS.height);
  paintKit(ctx, (part) => grey(ROUGHNESS[part]), grey(ROUGHNESS.cap));
  roughness = new THREE.CanvasTexture(canvas);
  return roughness;
};
