/** Single source of truth for site-wide identity. Fill the TODOs once the brand is settled. */
export const site = {
  name: "Jia Sheng Yeap", // TODO: studio / brand name
  url: "https://jiasheng98.github.io",
  // TODO: public contact email — the "Get in touch" button and footer link appear once set.
  email: "" as string,
  role: "Design & engineering",
  description:
    "Jia Sheng Yeap designs digital products and builds them, from interface to production code.",
  // Shown in the footer; empty hrefs are hidden. TODO: add your profiles.
  links: [
    { label: "GPTChart.ai", href: "https://gptchart.ai" },
    { label: "KeibaGo.ai", href: "https://keibago.ai" },
    { label: "LinkedIn", href: "" },
    { label: "GitHub", href: "" },
  ] as { label: string; href: string }[],
  locales: ["en", "ja"] as const,
} as const;
