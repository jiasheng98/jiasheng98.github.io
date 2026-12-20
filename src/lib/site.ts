/** Single source of truth for site-wide identity. Fill the TODOs once the brand is settled. */
export const site = {
  name: "Jia Sheng Yeap", // TODO: studio / brand name
  url: "https://jiasheng98.github.io",
  // Public contact email — the "Get in touch" button and footer link appear once set.
  email: "jiashengyeap@gmail.com" as string,
  /** English resume, served from /public. Phone and address are left off on purpose. */
  resume: "/Jia_Sheng_Yeap_Resume.pdf",
  role: "Design & engineering",
  description:
    "Jia Sheng Yeap designs digital products and builds them, from interface to production code.",
  // Shown in the footer; empty hrefs are hidden.
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/jia-sheng-yeap-224277143/" },
    { label: "GitHub", href: "" },
  ] as { label: string; href: string }[],
  locales: ["en", "ja"] as const,
} as const;
