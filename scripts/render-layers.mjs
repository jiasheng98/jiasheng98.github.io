// Captures each layer plane (from /lab/planes/<id>) as a 2× WebP texture for the 3D scene.
// Usage: start `npm run dev`, then `npm run render:layers` (optionally BASE_URL=http://localhost:3000).
// Also writes a content hash per texture to texture-versions.json, which the scene appends to each
// URL so browsers never show a stale cached texture after a re-render.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const OUT_DIR = path.resolve("public/work/gptchart/layers");
// The visual layer is the real screenshot; everything else is drawn in code.
const IDS = ["interaction", "content", "layout", "ia", "strategy", "code"];

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 2 });

for (const id of IDS) {
  await page.goto(`${BASE_URL}/lab/planes/${id}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Hide the Next.js dev-tools badge so it is not baked into the texture.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const png = path.join(OUT_DIR, `${id}.png`);
  await page.locator("#plane").screenshot({ path: png });
  execFileSync("cwebp", ["-quiet", "-q", "88", png, "-o", path.join(OUT_DIR, `${id}.webp`)]);
  rmSync(png);
  console.log(`✓ ${id}`);
}

// The laptop on the desk shows a trade terminal, captured the same way at 1440×900.
{
  const term = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  await term.goto(`${BASE_URL}/lab/terminal/`, { waitUntil: "networkidle" });
  await term.evaluate(() => document.fonts.ready);
  await term.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const png = path.resolve("public/work/gptchart/desk-terminal.png");
  await term.locator("#plane").screenshot({ path: png });
  execFileSync("cwebp", [
    "-quiet",
    "-q",
    "88",
    "-resize",
    "1920",
    "1200",
    png,
    "-o",
    png.replace(".png", ".webp"),
  ]);
  rmSync(png);
  console.log("✓ terminal");
}

await browser.close();

const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10);
const versions = {
  visual: hash(path.resolve("public/work/gptchart/canvas-btc.webp")),
  laptop: hash(path.resolve("public/work/gptchart/desk-terminal.webp")),
  ...Object.fromEntries(IDS.map((id) => [id, hash(path.join(OUT_DIR, `${id}.webp`))])),
};
writeFileSync(
  path.resolve("src/components/exploded/texture-versions.json"),
  `${JSON.stringify(versions, null, 2)}\n`,
);
console.log("✓ texture-versions.json");
