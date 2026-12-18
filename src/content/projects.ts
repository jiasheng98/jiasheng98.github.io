/**
 * Projects on the homepage gallery, in order. Each entry becomes one square tile; `href` is its
 * case study page.
 */
export type Project = {
  slug: string;
  title: string;
  /** A few words under the title. */
  tagline: string;
  year: string;
  href: string;
  /** Square image for the tile; with a live scene, shown until it has loaded. */
  image: { src: string; alt: string };
  /**
   * Optional live 3D scene for the tile: which scene, the progress it rests on and the one it
   * moves to while hovered. `desk` is GPTChart.ai's desk, `race` KeibaGo.ai's race at Tokyo.
   */
  scene?: { kind: "desk" | "race"; rest: number; hover: number };
};

export const projects: Project[] = [
  {
    slug: "gptchart",
    title: "GPTChart.ai",
    tagline: "Your AI chart analyst.",
    year: "2025",
    href: "/work/gptchart/",
    image: {
      src: "/work/gptchart/tile.webp",
      alt: "A desk at night: a laptop and a tablet running GPTChart.ai, beside a coffee.",
    },
    // Rest on the desk; on hover the camera pushes in to the tablet.
    scene: { kind: "desk", rest: 0.045, hover: 0.1 },
  },
  {
    slug: "keibago",
    title: "KeibaGo.ai",
    tagline: "An agentic system for horse racing.",
    year: "2026",
    href: "/work/keibago/",
    image: {
      src: "/work/keibago/tile.webp",
      alt: "Tokyo Racecourse on a clear afternoon: eight horses galloping down the turf in front of the stand, numbers floating over them.",
    },
    // Rest on the wide shot of the field; on hover the camera eases in a little closer.
    scene: { kind: "race", rest: 0, hover: -1 },
  },
];
