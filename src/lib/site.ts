/** Single source of truth for site-wide identity. Fill the TODOs once the brand is settled. */
export const site = {
  name: "Jia Sheng Yeap", // TODO: studio / brand name
  url: "https://jiasheng98.github.io",
  // TODO: public contact email — the "Get in touch" button and footer link appear once set.
  email: "" as string,
  description: "Product design and front-end studio.", // TODO: final positioning line
  locales: ["en", "ja"] as const,
} as const;
