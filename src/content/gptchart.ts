/**
 * GPTChart.ai case study, shown below the 3D teardown.
 *
 * Facts come from the product repo (ai-trading-chart) and the live gptchart.ai landing page.
 * Images: agent/* are crops of the live landing-page product demos; history/* are screenshots of
 * earlier builds (ai-trading-chart/deck-shots).
 */

export type Section = {
  id: string;
  /** Short name for the section bar. */
  label: string;
  title: string;
  /** The one line a reader should take away from the section. */
  takeaway: string;
};

export type Shot = { src: string; alt: string; w: number; h: number };
type Captioned = Shot & { caption: string };

const AGENT = "/work/gptchart/agent";
const HISTORY = "/work/gptchart/history";

export const overview = {
  title: "An AI analyst that draws on your chart.",
  summary:
    "GPTChart.ai is a trading workspace for crypto, forex and stocks. You ask the agent about a chart, and it answers by drawing on it: support, structure, entry, stop and target.",
  meta: [
    { k: "Role", v: "Product design, front-end" },
    { k: "Timeline", v: "2025 to now" },
    { k: "Platform", v: "Web, in 5 languages" },
  ],
  hero: {
    src: "/work/gptchart/canvas-btc.webp",
    alt: "GPTChart.ai symbol page: a live Bitcoin candlestick chart with the AI agent panel on the right",
    w: 1920,
    h: 1200,
  } satisfies Shot,
};

export const problem = {
  id: "problem",
  label: "Problem",
  title: "The problem",
  takeaway:
    "Most AI trading tools answer in paragraphs. You still have to find the answer on the chart.",
  body: "The usual setup is a chatbot next to a chart. It describes a trade in words, and you're left redrawing it yourself.",
  audience: [
    { k: "Who", v: "Crypto, forex and stock traders" },
    { k: "Need", v: "A second opinion before a trade" },
    { k: "Bar", v: "Show the working" },
  ],
} satisfies Section & Record<string, unknown>;

export const solution = {
  id: "solution",
  label: "Solution",
  title: "The solution",
  takeaway: "So the agent answers on the chart itself.",
  steps: [
    {
      src: `${AGENT}/timeframes.webp`,
      alt: "Three chart panes side by side — daily, 4-hour and 1-hour — each marked by the agent: uptrend, demand zone and entry",
      w: 1309,
      h: 710,
      caption: "Reads up to 3 timeframes",
    },
    {
      src: `${AGENT}/structure.webp`,
      alt: "The agent has marked market structure on a 4H gold chart: highs, higher lows, a break of structure and a rising support line",
      w: 1309,
      h: 710,
      caption: "Marks the structure",
    },
    {
      src: `${AGENT}/plan.webp`,
      alt: "A trade plan drawn on a 1H chart: entry, a demand zone, stop loss, take profit and a dotted projected path",
      w: 1309,
      h: 710,
      caption: "Draws the trade plan",
    },
    {
      src: `${AGENT}/pushback.webp`,
      alt: "The agent panel answering “What if 1.1208 breaks?” with the invalidation level it marked",
      w: 828,
      h: 790,
      caption: "Handles follow-up questions",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export type Decision = {
  /** The choice, stated plainly. */
  title: string;
  /** The options it beat. */
  instead: string;
  why: string;
};

export const decisions = {
  id: "decisions",
  label: "Decisions",
  title: "Key decisions",
  takeaway: "Three decisions shaped the product.",
  items: [
    {
      title: "Answer on the chart",
      instead: "A chat window, or buy/sell signals",
      why: "You can check a line on a chart. A paragraph is much harder to check.",
    },
    {
      // shared/interface/canvas.ts:507
      title: "Cap it at three timeframes",
      instead: "One at a time, or no limit",
      why: "Three is enough to read trend, setup and entry. Any more and each pane gets too small to read.",
    },
    {
      // 1cd4a803, 6a4ad42c
      title: "Merge into one chart",
      instead: "Separate Classic, Chat and Canvas modes",
      why: "They were three ways to ask the same question. One chart is easier to learn.",
    },
  ] satisfies Decision[],
  beforeAfter: [
    {
      src: `${HISTORY}/phase2b-home.webp`,
      alt: "Before: a Chat-first homepage with a Classic, Chat and Canvas mode switcher",
      w: 1600,
      h: 1000,
      caption: "Before: three modes, Chat first",
    },
    {
      src: "/work/gptchart/canvas-btc.webp",
      alt: "After: one chart with the agent panel beside it, no mode switcher",
      w: 1920,
      h: 1200,
      caption: "After: one chart",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const system = {
  id: "system",
  label: "Design",
  title: "Design system",
  takeaway: "The market gets the colour. Everything else stays quiet.",
  sheets: [
    {
      src: "/work/gptchart/layers/layout.webp",
      alt: "Layout sheet: a fluid plot beside a fixed 320px agent panel on an 8px grid",
      w: 1920,
      h: 1200,
      caption: "Layout: fluid chart, fixed agent panel",
    },
    {
      src: "/work/gptchart/layers/interaction.webp",
      alt: "Interaction sheet: every control on the symbol page numbered and annotated with its rule",
      w: 1920,
      h: 1200,
      caption: "Interaction: every control specified",
    },
  ] satisfies Captioned[],
  rules: [
    { k: "Colour", v: "Green and red only for price" },
    { k: "Type", v: "Tabular numbers, so prices don't jump" },
    { k: "Grid", v: "8px spacing, 320px agent panel" },
    { k: "Copy", v: "Five languages from one source" },
    { k: "States", v: "Loading, offline and errors designed too" },
  ],
} satisfies Section & Record<string, unknown>;

export const evolution = {
  id: "evolution",
  label: "Evolution",
  title: "How it evolved",
  takeaway: "It started as a four-step form.",
  film: [
    {
      src: "/work/gptchart/early-2025.webp",
      alt: "2025: a purple marketing page with a four-step “How to use” guide",
      w: 1920,
      h: 1200,
      caption: "2025: a four-step form",
    },
    {
      src: `${HISTORY}/phase2b-canvas.webp`,
      alt: "Sep 2026: Canvas mode with a Classic, Chat and Canvas switcher",
      w: 1600,
      h: 1000,
      caption: "Sep 2026: three modes",
    },
    {
      src: `${HISTORY}/phase3-home.webp`,
      alt: "Oct 2026: a new landing page, “Your agentic chart analyst”",
      w: 1600,
      h: 1000,
      caption: "Oct 2026: a clearer landing page",
    },
    {
      src: "/work/gptchart/canvas-btc.webp",
      alt: "Today: one quiet chart with the agent panel beside it",
      w: 1920,
      h: 1200,
      caption: "Today: one chart",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const takeaways = {
  id: "takeaways",
  label: "Learnings",
  title: "What I learned",
  takeaway: "Simpler usually won.",
  items: [
    {
      t: "Merge sooner",
      b: "I built three modes before realising they did the same job. Next time I'd test the single-chart version first.",
    },
    {
      t: "Show the answer",
      b: "A drawing on the chart says more than a paragraph next to it.",
    },
  ],
} satisfies Section & Record<string, unknown>;
