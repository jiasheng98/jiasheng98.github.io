/**
 * GPTChart.ai case study, shown below the 3D teardown.
 *
 * Facts come from the product repo (ai-trading-chart: docs/adr/*, docs/canvas-*.md, messages/*,
 * code, history) and the live gptchart.ai landing page; sources are noted beside claims.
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
  title: "An AI analyst that marks up the chart, instead of talking about it.",
  summary:
    "GPTChart.ai is an AI trading workspace for crypto, forex and stocks. Ask the agent about a chart and it draws its answer — structure, levels, entry, stop and target — right on the live chart.",
  meta: [
    { k: "Role", v: "Founder · Product design & front-end" },
    { k: "Timeline", v: "2025 — present" },
    { k: "Platform", v: "Web · 5 languages" },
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
  takeaway: "AI trading tools talk about the chart. Traders have to translate it back themselves.",
  body: "Most AI trading tools are a chatbot beside a chart: it answers in paragraphs, and the trader redraws those words onto the chart. Experienced traders learn to ignore them.",
  audience: [
    { k: "Who", v: "Traders in crypto, forex and stocks" },
    { k: "Need", v: "A second opinion before risking money" },
    { k: "Bar", v: "It has to show its working" },
  ],
} satisfies Section & Record<string, unknown>;

export const solution = {
  id: "solution",
  label: "Solution",
  title: "The solution",
  takeaway: "An agent that works on the chart itself — and draws every answer where you trade.",
  steps: [
    {
      src: `${AGENT}/timeframes.webp`,
      alt: "Three chart panes side by side — daily, 4-hour and 1-hour — each marked by the agent: uptrend, demand zone and entry",
      w: 1309,
      h: 710,
      caption: "Reads up to three timeframes",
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
      caption: "Draws the plan",
    },
    {
      src: `${AGENT}/pushback.webp`,
      alt: "The agent panel answering “What if 1.1208 breaks?” with the invalidation level it marked",
      w: 828,
      h: 790,
      caption: "Answers when you push back",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const insights = {
  id: "insights",
  label: "Insights",
  title: "Insights",
  takeaway: "What real usage, customers and costs told me.",
  items: [
    // docs/adr/0005-canvas-streamed-tip-for-forex.md:17
    { v: "39%", t: "of agent sessions were one chart: gold", b: "So forex data had to be live." },
    // docs/adr/0003 amendment, 2026-11-19
    { v: "4 min", t: "behind the broker, a customer reported", b: "Stale data breaks trust fast." },
    // 7f600f68 (2026-09-11) → 6c0c21e0 (2026-10-11)
    { v: "1 mo", t: "a Chat-first homepage lasted", b: "Search finds charts, not chat boxes." },
    // docs/canvas-model-cost.md
    { v: "$0.071", t: "model cost of one analysis", b: "So pricing follows the work done." },
  ],
} satisfies Section & Record<string, unknown>;

export type Decision = {
  title: string;
  considered: { name: string; chosen?: boolean }[];
  why: string;
};

export const decisions = {
  id: "decisions",
  label: "Decisions",
  title: "Key decisions",
  takeaway: "Draw the answer, make limits visible, and keep one chart.",
  items: [
    {
      title: "Draw the answer on the chart",
      considered: [
        { name: "Chat window" },
        { name: "Buy/sell signals" },
        { name: "Agent that annotates", chosen: true },
      ],
      why: "A drawn answer is checkable — the trader sees exactly which levels the agent means, and can disagree.",
    },
    {
      // shared/interface/canvas.ts:507
      title: "Three timeframes, then lock",
      considered: [
        { name: "One at a time" },
        { name: "Unlimited" },
        { name: "Up to three", chosen: true },
      ],
      why: "Trend, setup, entry — the classic top-down read — while every pane stays readable. An n/3 counter shows the limit.",
    },
    {
      // 1cd4a803, 6a4ad42c
      title: "One chart, not three modes",
      considered: [
        { name: "Mode switcher" },
        { name: "Chat-first" },
        { name: "One chart + agent", chosen: true },
      ],
      why: "Classic, Chat and Canvas asked the same question in three UIs. Merging them left one thing to learn.",
    },
  ] satisfies Decision[],
  beforeAfter: [
    {
      src: `${HISTORY}/phase2b-home.webp`,
      alt: "Before: a Chat-first homepage with a Classic, Chat and Canvas mode switcher",
      w: 1600,
      h: 1000,
      caption: "Before — three modes, Chat first",
    },
    {
      src: "/work/gptchart/canvas-btc.webp",
      alt: "After: one chart with the agent panel beside it, no mode switcher",
      w: 1920,
      h: 1200,
      caption: "After — one chart, agent beside it",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const system = {
  id: "system",
  label: "Design",
  title: "Design system",
  takeaway: "Quiet by default: the market is the only colour on screen.",
  sheets: [
    {
      src: "/work/gptchart/layers/layout.webp",
      alt: "Layout sheet: a fluid plot beside a fixed 320px agent panel on an 8px grid",
      w: 1920,
      h: 1200,
      caption: "Layout — fluid plot, fixed agent panel",
    },
    {
      src: "/work/gptchart/layers/interaction.webp",
      alt: "Interaction sheet: every control on the symbol page numbered and annotated with its rule",
      w: 1920,
      h: 1200,
      caption: "Interaction — every control specified",
    },
  ] satisfies Captioned[],
  rules: [
    { k: "Colour", v: "Green and red only for price" },
    { k: "Type", v: "Tabular figures, so prices never jitter" },
    { k: "Grid", v: "8px rhythm, fixed 320px agent panel" },
    { k: "Copy", v: "One catalogue, five languages" },
    { k: "States", v: "Live, reconnecting, limits, errors — all designed" },
  ],
} satisfies Section & Record<string, unknown>;

export const architecture = {
  id: "architecture",
  label: "Architecture",
  title: "Architecture",
  takeaway: "Live prices, an agent that acts through tools, and billing that can't leak.",
  lanes: [
    // docs/canvas-market-data.md, ADR 0005
    { k: "Prices", steps: ["Market data feeds", "Cache + Cloud Run relay", "Live chart"] },
    // docs/canvas-mode.md
    { k: "Agent", steps: ["Question + chart", "OpenAI · 14 tools", "Drawings on the chart"] },
    // ADR 0002
    { k: "Billing", steps: ["Google sign-in", "Credits held → settled", "Stripe plans"] },
  ],
  problems: [
    {
      // ADR 0003 (+ amendment 2026-11-19), ADR 0005
      t: "Gold chart four minutes late",
      fix: "Replaced polling with one always-on relay streaming live ticks.",
    },
    {
      // ADR 0002; 59a0eba9
      t: "Long analyses went unbilled",
      fix: "Bounded every turn so billing always settles before the platform's time limit.",
    },
  ],
} satisfies Section & Record<string, unknown>;

export const evolution = {
  id: "evolution",
  label: "Evolution",
  title: "How it evolved",
  takeaway: "From a four-step form to a chart that answers back.",
  film: [
    {
      src: "/work/gptchart/early-2025.webp",
      alt: "2025: a purple marketing page with a four-step “How to use” guide",
      w: 1920,
      h: 1200,
      caption: "2025 — a four-step form",
    },
    {
      src: `${HISTORY}/phase2b-canvas.webp`,
      alt: "Sep 2026: Canvas mode with a Classic, Chat and Canvas switcher",
      w: 1600,
      h: 1000,
      caption: "Sep 2026 — three modes",
    },
    {
      src: `${HISTORY}/phase3-home.webp`,
      alt: "Oct 2026: a new landing page, “Your agentic chart analyst”",
      w: 1600,
      h: 1000,
      caption: "Oct 2026 — a clearer story",
    },
    {
      src: "/work/gptchart/canvas-btc.webp",
      alt: "Today: one quiet chart with the agent panel beside it",
      w: 1920,
      h: 1200,
      caption: "Today — one chart",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const results = {
  id: "results",
  label: "Results",
  title: "Results & learnings",
  takeaway: "A live, paid product whose unit economics work.",
  metrics: [
    // docs/canvas-model-cost.md: single-pane analysis on Starter, $0.81 → $0.74
    { v: "91%", k: "margin on a paid analysis" },
    // gptchart.ai landing page
    { v: "20k+", k: "symbols, crypto to ETFs" },
    // next.config.js i18n locales
    { v: "5", k: "languages" },
    // messages/en.json pagesHome
    { v: "$18", k: "/month paid plans, plus free tier" },
  ],
  learnings: [
    {
      t: "Fewer modes beat more modes",
      b: "I built three ways to do one job before merging them. Next time I'd prototype the merged version first.",
    },
    {
      t: "Freshness is a feature",
      b: "Four minutes of lag broke trust faster than any interface flaw.",
    },
    {
      t: "Cost is a design decision",
      b: "Pricing per tool call keeps quick questions cheap and deep analyses sustainable.",
    },
  ],
} satisfies Section & Record<string, unknown>;
