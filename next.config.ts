import path from "node:path";

import type { NextConfig } from "next";

// Deployed as a static site to GitHub Pages (user site → served from the domain root, no basePath).
const nextConfig: NextConfig = {
  output: "export",
  // Emit /work/foo/index.html so GitHub Pages serves clean URLs without extra rewrites.
  trailingSlash: true,
  images: {
    // next/image optimisation needs a server; static export ships images as-is.
    unoptimized: true,
  },
  turbopack: {
    // Pin the root: a stray lockfile higher up (e.g. ~/yarn.lock) would otherwise be picked as the root.
    root: path.resolve(import.meta.dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
