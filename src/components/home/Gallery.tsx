import type { CSSProperties } from "react";

import { projects } from "@/content/projects";

import { Tile } from "./Tile";

/**
 * The homepage: a full-screen gallery of square tiles, one per project, centred in the screen.
 * Tiles sit side by side (up to three a row), sized to fit the height; phones stack them.
 */
export function Gallery() {
  const style = {
    "--n": Math.min(projects.length, 3),
    // As big as fits: a share of the screen height (less header and caption), capped, or an
    // equal share of the width.
    "--tile":
      "min(calc(100svh - 18rem), 600px, calc((100vw - 2.5rem - (var(--cols) - 1) * 1.5rem) / var(--cols)))",
  } as CSSProperties;
  return (
    <div
      style={style}
      className="flex min-h-svh items-center justify-center px-5 pt-24 pb-12 [--cols:1] md:[--cols:var(--n)]"
    >
      <ul
        className="grid gap-x-6 gap-y-12"
        style={{ gridTemplateColumns: "repeat(var(--cols), var(--tile))" }}
      >
        {projects.map((project, i) => (
          <li key={project.slug}>
            <Tile project={project} index={i} />
          </li>
        ))}
      </ul>
    </div>
  );
}
