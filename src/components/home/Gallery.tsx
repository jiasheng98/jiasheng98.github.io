"use client";

import { useEffect, useMemo, useState } from "react";

import { Loader } from "@/components/exploded/Loader";
import { projects } from "@/content/projects";

import { Tile } from "./Tile";

/** Projects whose tile is a live 3D scene; the loader waits for each of them to draw. */
const LIVE = projects.filter((project) => project.scene).map((project) => project.slug);

/**
 * The homepage: a seamless gallery of square tiles, one per project — three to a row on desktop,
 * one on phones — flush edge to edge, with no gaps, borders or rounding. A loading screen covers
 * it until every live scene has drawn, so the gallery appears complete.
 */
export function Gallery() {
  const [percent, setPercent] = useState<Record<string, number>>({});
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [timedOut, setTimedOut] = useState(false);

  // Stable callbacks per project, so the scenes don't re-run their effects on every render.
  const report = useMemo(
    () =>
      Object.fromEntries(
        LIVE.map((slug) => [
          slug,
          {
            onProgress: (p: number) => setPercent((all) => ({ ...all, [slug]: p })),
            onReady: () => setReady((all) => ({ ...all, [slug]: true })),
          },
        ]),
      ),
    [],
  );

  // Safety net: lift the loader anyway if WebGL fails or an asset hangs.
  useEffect(() => {
    const id = window.setTimeout(() => setTimedOut(true), 15000);
    return () => window.clearTimeout(id);
  }, []);

  const done = timedOut || LIVE.every((slug) => ready[slug]);
  const progress = LIVE.length
    ? LIVE.reduce((sum, slug) => sum + (percent[slug] ?? 0), 0) / LIVE.length
    : 100;

  return (
    <>
      <Loader progress={progress} done={done} />
      <ul className="grid grid-cols-1 pt-16 md:grid-cols-3">
        {projects.map((project, i) => (
          <li key={project.slug}>
            <Tile project={project} index={i} {...report[project.slug]} />
          </li>
        ))}
      </ul>
    </>
  );
}
