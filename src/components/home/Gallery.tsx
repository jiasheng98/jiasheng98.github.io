"use client";

import { useEffect, useMemo, useRef, useState } from "react";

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

  // A phone has the graphics memory for one scene, not several: there, only the tile nearest
  // the middle of the screen runs, and the rest show their posters.
  const [phone, setPhone] = useState<boolean | null>(null);
  const [nearest, setNearest] = useState<string | null>(null);
  const items = useRef<Record<string, HTMLLIElement | null>>({});
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse), (max-width: 767px)");
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!phone) return;
    let frame = 0;
    const pick = () => {
      frame = 0;
      const middle = window.innerHeight / 2;
      let best: string | null = null;
      let distance = Infinity;
      for (const slug of LIVE) {
        const box = items.current[slug]?.getBoundingClientRect();
        if (!box) continue;
        const away = Math.abs(box.top + box.height / 2 - middle);
        if (away < distance) [best, distance] = [slug, away];
      }
      setNearest(best);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [phone]);

  // On a phone the posters are the finished page; the scene fades in over its tile when ready.
  const done = timedOut || phone === true || LIVE.every((slug) => ready[slug]);
  const progress = LIVE.length
    ? LIVE.reduce((sum, slug) => sum + (percent[slug] ?? 0), 0) / LIVE.length
    : 100;

  return (
    <>
      <Loader progress={progress} done={done} />
      <ul className="grid grid-cols-1 pt-16 md:grid-cols-3">
        {projects.map((project, i) => (
          <li
            key={project.slug}
            ref={(el) => {
              items.current[project.slug] = el;
            }}
          >
            <Tile
              project={project}
              index={i}
              live={phone === false || (phone === true && nearest === project.slug)}
              {...report[project.slug]}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
