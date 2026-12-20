/**
 * Case studies for client and employer work (Steelcase, TTRacing): one shape for each, drawn by
 * components/case-study/WorkCaseStudy. Facts come from the 2023 and 2025 versions of this site
 * and the resumes in its history; the screenshots are the ones those versions showed.
 */

import type { Section, Shot } from "@/components/case-study/parts";

type Captioned = Shot & { caption: string };

export type WorkStudy = {
  /** Shown small above the title: company, place and years. */
  kicker: string;
  title: string;
  summary: string;
  meta: { k: string; v: string }[];
  hero: Shot;
  brief: Section & { body: string; facts: { k: string; v: string }[] };
  work: Section & { shots: Captioned[] };
  /** Phone screens by default; `desktop` shows a second set of desktop screens instead. */
  mobile: Section & { body: string; shots: Captioned[]; desktop?: boolean };
  role: Section & { items: { t: string; b: string }[]; tools: string };
};

const SC = "/work/steelcase";

export const steelcase: WorkStudy = {
  kicker: "Steelcase · Asia Pacific · 2022 – 2024",
  title: "One store, five markets.",
  summary:
    "As Steelcase's UI designer for Asia Pacific, I owned the design of its Shopify store in China, Japan, Singapore, Australia and India, and coded the pages I designed.",
  meta: [
    { k: "Role", v: "User Interface Designer, APAC" },
    { k: "Timeline", v: "Mar 2022 – Apr 2024" },
    { k: "Platform", v: "Shopify, in 5 markets" },
  ],
  hero: {
    src: `${SC}/gaming.webp`,
    alt: "Steelcase store, Hong Kong: the gaming page, “For the Love of the Game”, with a player leaning back in a Steelcase chair",
    w: 1920,
    h: 1073,
  },
  brief: {
    id: "brief",
    label: "Brief",
    title: "The brief",
    takeaway: "A global furniture brand selling direct, market by market.",
    body: "Steelcase sells office and home furniture worldwide. Its Asia Pacific Shopify store had to feel like one brand while each market ran its own launches, languages and campaigns, including a push into gaming.",
    facts: [
      { k: "Markets", v: "China, Japan, Singapore, Australia, India" },
      { k: "Languages", v: "English, Japanese, Chinese" },
      { k: "Goal", v: "Launch pages that lead to a purchase" },
    ],
  },
  work: {
    id: "work",
    label: "Work",
    title: "What I designed",
    takeaway: "Launch pages that tell a story, then get out of the way of buying.",
    shots: [
      {
        src: `${SC}/ljl.webp`,
        alt: "Japanese landing page for the Steelcase × League of Legends Japan League collaboration: two black chairs under the line 快適さから始まる勝利",
        w: 1920,
        h: 1059,
        caption: "League of Legends Japan League collaboration",
      },
      {
        src: `${SC}/karman.webp`,
        alt: "Japanese product spotlight for the Steelcase Karman chair, with Buy now and Learn more buttons",
        w: 1920,
        h: 847,
        caption: "Karman chair spotlight, a shorter path to buy",
      },
    ],
  },
  mobile: {
    id: "mobile",
    label: "Mobile",
    title: "On phones",
    takeaway: "Every page was designed for the phone as carefully as the desktop.",
    body: "Campaign heroes kept their message and both calls to action in the first screen, and product pages kept price, instalments and the main button within reach.",
    shots: [
      {
        src: `${SC}/gaming-mobile.webp`,
        alt: "The gaming page on a phone, headline and two buttons above the photo",
        w: 778,
        h: 1686,
        caption: "Gaming page",
      },
      {
        src: `${SC}/pdp-mobile.webp`,
        alt: "The Gesture chair product page on a phone, with price, instalments and a fixed Select options button",
        w: 780,
        h: 1555,
        caption: "Product page",
      },
    ],
  },
  role: {
    id: "role",
    label: "Role",
    title: "What I did",
    takeaway: "Design and front-end, from wireframe to the live page.",
    items: [
      {
        t: "Owned the store's UI and UX",
        b: "Wireframes, prototypes, visual design and copy for each market's launches.",
      },
      {
        t: "Coded what I designed",
        b: "Built the pages in Shopify with HTML, Liquid, CSS and JavaScript.",
      },
      {
        t: "Made the campaigns move",
        b: "Graphics, motion and animation for regional ads.",
      },
    ],
    tools: "Adobe XD, Photoshop, Illustrator, After Effects, Shopify Liquid",
  },
};

const TT = "/work/ttracing";

export const ttracing: WorkStudy = {
  kicker: "TTRacing · Malaysia · 2020 – 2022",
  title: "A gaming-chair brand, from logo to checkout.",
  summary:
    "At TTRacing I led UX and then creative direction for the whole brand: the Shopify store, campaign pages, social, ads, packaging and the chairs themselves.",
  meta: [
    { k: "Role", v: "UX Lead, then Creative Lead" },
    { k: "Timeline", v: "Dec 2020 – Mar 2022" },
    { k: "Platform", v: "Shopify, web and mobile" },
  ],
  hero: {
    src: `${TT}/home.webp`,
    alt: "TTRacing store homepage: the Airflex V2 Ergochair in red, green, blue, white and black",
    w: 1920,
    h: 1074,
  },
  brief: {
    id: "brief",
    label: "Brief",
    title: "The brief",
    takeaway: "A young brand that had to look as good online as its chairs.",
    body: "TTRacing sells gaming chairs and desks direct, mostly online. The store had to explain why a chair is worth the price, let people choose fabric and edition with confidence, and turn campaign traffic into orders.",
    facts: [
      { k: "Who", v: "Gamers and people working from home" },
      { k: "Need", v: "Trust in a chair they can't sit in" },
      { k: "Goal", v: "A store built for conversion" },
    ],
  },
  work: {
    id: "work",
    label: "Work",
    title: "What I designed",
    takeaway: "Pages that answer the questions you'd ask in a showroom.",
    shots: [
      {
        src: `${TT}/pdp.webp`,
        alt: "Product page for the Maxx Air Threads Fabric gaming chair: upholstery and edition choices, sale price and a 360° view",
        w: 1920,
        h: 1071,
        caption: "Product page: choices, clear pricing, a 360° view",
      },
      {
        src: `${TT}/story.webp`,
        alt: "Brand story page: “Our Story”, testing certifications and a chair in a durability rig",
        w: 1920,
        h: 1072,
        caption: "Brand story: craftsmanship and testing",
      },
    ],
  },
  mobile: {
    id: "mobile",
    label: "Campaigns",
    title: "Campaigns on mobile",
    takeaway: "Each launch got its own landing page, designed and built end to end.",
    body: "Seasonal sales and new series launched with their own art direction, countdowns and offers, built straight into the store.",
    shots: [
      {
        src: `${TT}/early-mobile.webp`,
        alt: "Year-end sale page on a phone: the Air Threads Dawn series with Duo V3 and Swift X 2020 chairs and a countdown",
        w: 1000,
        h: 1000,
        caption: "Year-end sale: Dawn series",
      },
      {
        src: `${TT}/home-mobile.webp`,
        alt: "The TTRacing homepage on a phone, with the Airflex V2 hero and a sale countdown",
        w: 780,
        h: 1692,
        caption: "Homepage on a phone",
      },
    ],
  },
  role: {
    id: "role",
    label: "Role",
    title: "What I did",
    takeaway: "Brand, product and store, held to one look.",
    items: [
      {
        t: "Designed and built the store",
        b: "UI and UX for the Shopify storefront, coded in Liquid, HTML, CSS and JavaScript.",
      },
      {
        t: "Led campaign landing pages",
        b: "From art direction to code, for every sale and product launch.",
      },
      {
        t: "Directed the brand",
        b: "Social media, ad creative, packaging and product design.",
      },
    ],
    tools: "Adobe XD, Photoshop, Illustrator, After Effects, Shopify Liquid",
  },
};

const CP = "/work/continuity";

/**
 * EPAM client work, kept anonymous under NDA: no client or product names. Screens are from the
 * project's own front end, with names and logos removed and sample data in place.
 */
export const continuity: WorkStudy = {
  kicker: "EPAM Systems · Tokyo · 2026",
  title: "A disaster plan you finish, with AI beside you.",
  summary:
    "An AI-assisted business-continuity planner for the small-business customers of a Japanese life insurer. In a two-person UX team, I designed the product and wrote its front end, ready to hand over to the client. The client stays anonymous.",
  meta: [
    { k: "Role", v: "UX Designer / Design Engineer" },
    { k: "Timeline", v: "Jul – Nov 2026" },
    { k: "Platform", v: "Desktop web, in Japanese" },
  ],
  hero: {
    src: `${CP}/home.webp`,
    alt: "The planner's home screen: progress at 50%, the company's statement, and the plan's steps with their status",
    w: 1920,
    h: 1200,
  },
  brief: {
    id: "brief",
    label: "Brief",
    title: "The brief",
    takeaway: "Turn a long, technical plan into steps a small business can finish.",
    body: "The client offers business-continuity planning (BCP) to its small-business customers in a mobile app. This project brought it to the desktop: a company builds its plan step by step, and an AI assistant researches the business and drafts the hard parts.",
    facts: [
      { k: "Who", v: "Owners and managers of small businesses" },
      { k: "Need", v: "A plan they can finish and keep up to date" },
      { k: "Client", v: "A Japanese life insurer (name withheld)" },
    ],
  },
  work: {
    id: "work",
    label: "Work",
    title: "What I designed",
    takeaway: "Each step becomes a few small decisions, with the AI one click away.",
    shots: [
      {
        src: `${CP}/core-business.webp`,
        alt: "Choosing the core business: two AI-proposed candidates with editable descriptions, and the AI assistant panel",
        w: 1920,
        h: 1200,
        caption: "AI proposes the core business; you pick and edit",
      },
      {
        src: `${CP}/continuity.webp`,
        alt: "The continuity check: five themes, three steps each, a drafted response plan and the resources it needs, beside the AI assistant",
        w: 1920,
        h: 1200,
        caption: "Five themes, three steps each, the assistant beside you",
      },
    ],
  },
  mobile: {
    id: "score",
    label: "Score",
    title: "Readiness",
    takeaway: "19 questions in six areas become a score, then a list of actions.",
    body: "Answers feed a readiness score across six areas. The measures page shows where the company stands now, where it would be with each measure in place, and lets the team give every measure an owner and a date.",
    desktop: true,
    shots: [
      {
        src: `${CP}/readiness.webp`,
        alt: "The readiness check: numbered yes/no questions grouped by area, with an answered count",
        w: 1920,
        h: 1200,
        caption: "19 questions, one area at a time",
      },
      {
        src: `${CP}/measures.webp`,
        alt: "Recommended measures with owner and deadline fields, beside a radar chart of the readiness score now and after the measures",
        w: 1920,
        h: 1200,
        caption: "Score now, and after the measures",
      },
    ],
  },
  role: {
    id: "role",
    label: "Role",
    title: "What I did",
    takeaway: "Design and front end, built to hand over.",
    items: [
      {
        t: "Designed the product",
        b: "Flows and screens for company info, the continuity check, stockpile, funding, readiness, core business and version history, plus a line-art illustration system.",
      },
      {
        t: "Designed the AI patterns",
        b: "How the assistant shows that it is researching, and drafts that stream in as they are written, so people can see its working.",
      },
      {
        t: "Wrote the front end",
        b: "A monorepo with the app, a UI package, design tokens and Storybook, structured for the client's team to take over.",
      },
    ],
    tools: "Figma, Next.js, Tailwind CSS, design tokens, Storybook, GSAP",
  },
};
