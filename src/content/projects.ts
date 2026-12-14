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
   * Optional live 3D scene for the tile: the scene progress it rests on and the one it moves to
   * while hovered. Only GPTChart.ai has one.
   */
  scene?: { rest: number; hover: number };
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
    scene: { rest: 0.045, hover: 0.1 },
  },
];
