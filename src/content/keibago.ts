/**
 * KeibaGo.ai case study, shown below the 3D race.
 *
 * Facts come from the product repo (gptsport): README.md, CONTEXT.md, docs/adr/0001–0005, the
 * scenario services and the bot's deploy scripts. Figures quoted from a test carry the size of
 * that test. Images are captures of the live keibago.ai pages (its homepage demos and its
 * public record page), taken 2026-12-18.
 */
import type { Section, Shot } from "@/components/case-study/parts";

type Captioned = Shot & { caption: string };

const DIR = "/work/keibago";

export const overview = {
  title: "An analyst that runs the race, and bots that bet only where the track agrees.",
  summary:
    "KeibaGo.ai reads a Japanese horse race the way a handicapper would. It writes how the race will be run, has six specialists rate every runner, and only then picks tickets. The same analysis drives scheduled bots that work every race it covers.",
  meta: [
    { k: "Role", v: "Design & engineering" },
    { k: "Timeline", v: "2025 to now" },
    { k: "Platform", v: "Web app and scheduled bots" },
  ],
  /** The bots' public record page: every ticket they have bought, hit or miss. */
  /** The product itself, linked from the overview. */
  site: { label: "Visit KeibaGo.ai", href: "https://keibago.ai" },
  live: { label: "See the live dashboard", href: "https://keibago.ai/performance-ai" },
  hero: {
    src: `${DIR}/workspace.webp`,
    alt: "KeibaGo race workspace: a 3D replay of the predicted finish on the left, the AI agent's story of the race and its main tickets on the right",
    w: 2000,
    h: 953,
  } satisfies Shot,
};

export const problem = {
  id: "problem",
  label: "Problem",
  title: "The problem",
  takeaway: "A racing tip is easy to write and almost impossible to check.",
  body: "Most prediction services hand over a list of horses. You never see the race they imagined, and once the result is in, nobody goes back to ask whether the reasoning was any good. That holds for a person reading the tip, and for a bot betting on it.",
  audience: [
    { k: "Who", v: "Fans of central (JRA) and local (NAR) racing" },
    { k: "Need", v: "A read they can inspect before the off" },
    { k: "Bar", v: "Beat the final odds after a 20 to 27.5% takeout" },
  ],
} satisfies Section & Record<string, unknown>;

export type Stage = {
  /** Who does the work: plain code, or one or more model calls. */
  by: string;
  title: string;
  note: string;
};

export const analysis = {
  id: "analysis",
  label: "Analysis",
  title: "The analysis service",
  takeaway: "One race, read in the order a handicapper reads it.",
  body: "The website and the bots call the same service. It streams each stage to the page as it finishes, so a reader watches the analysis being built.",
  /** Left to right. The second and third run side by side. */
  pipeline: {
    prepare: {
      by: "Code",
      title: "Prepare the card",
      note: "Form, pedigree, jockey, weather, the day's bias and a fitted win model. Only what was known before the off.",
    },
    story: {
      by: "1 call",
      title: "Write the story",
      note: "Every horse placed at every checkpoint, with how it is ridden and a commentary.",
    },
    specialists: {
      by: "6 calls",
      title: "Rate the field",
      note: "Six lenses, each with its own evidence and its own lookups. Their reads are pooled.",
    },
    tickets: {
      by: "1 call",
      title: "Pick the tickets",
      note: "At most two, priced on the live board. Passing is a valid answer.",
    },
    page: {
      by: "Output",
      title: "Replay and reasons",
      note: "A 3D replay drawn from the story, each specialist's view, and a price on every ticket.",
    },
  } satisfies Record<string, Stage>,
  lenses: [
    { en: "Pace", ja: "展開" },
    { en: "Ability", ja: "能力" },
    { en: "Jockey", ja: "騎手" },
    { en: "The horse", ja: "馬の個性" },
    { en: "Pairing", ja: "相性" },
    { en: "Conditions", ja: "条件" },
  ],
  // docs/adr/0003, measured on one 14-runner NAR race.
  cost: [
    { k: "15", v: "requests for one race, lookups included" },
    { k: "168s", v: "from the card to the tickets" },
    { k: "483k", v: "tokens read, almost half from cache" },
  ],
  steps: [
    {
      src: `${DIR}/story.webp`,
      alt: "The formation board: every runner's number placed from the rail outwards at the final corner, with the line of commentary for that moment",
      w: 1560,
      h: 878,
      caption: "Places every horse, checkpoint by checkpoint",
    },
    {
      src: `${DIR}/runners.webp`,
      alt: "The runner card for No. 12: an eight-point radar compared against another runner, with notes on its record, pedigree and jockey",
      w: 1900,
      h: 1069,
      caption: "Rates every runner, with the evidence",
    },
    {
      src: `${DIR}/specialists.webp`,
      alt: "The specialist board: a hexagon of six specialists' win chances for one horse, with the jockey specialist's reasoning beside it",
      w: 1700,
      h: 956,
      caption: "Pools six specialists, each with a reason",
    },
    {
      src: `${DIR}/tickets.webp`,
      alt: "The ticket table: each ticket's role, bet type, horses, odds, hit chance and expected value, with the result under it",
      w: 1580,
      h: 889,
      caption: "Prices each ticket against the live odds",
    },
  ] satisfies Captioned[],
} satisfies Section & Record<string, unknown>;

export const bots = {
  id: "bots",
  label: "Bots",
  title: "The bot system",
  takeaway: "The bots analyse every race. The track decides which tickets are bought.",
  body: "Two scheduled services, one for local racing and one for central, run the same analysis a signed-in user gets. They have no opinions of their own. What they add is timing, a ledger, and a track-bias filter that stands between the AI's picks and real money.",
  /** One race, counted down to the off. */
  countdown: [
    {
      at: "T−9 min",
      title: "Pick up the race",
      note: "A minute tick finds the race, locks it so it is never run twice, and starts the analysis on the first read of the odds.",
    },
    {
      at: "T−4 min",
      title: "Price the tickets",
      note: "The story and the specialists are done. The board is read again, and the ticket call is priced on what it shows now.",
    },
    {
      at: "T−2 min",
      title: "Filter, then buy",
      note: "Every AI ticket is written to the ledger. The ones the track-bias filter keeps are placed with the official betting service.",
    },
    {
      at: "00:00",
      title: "Settle everything",
      note: "Overnight, each ticket is settled against the official payouts, bought or not, and the record is rebuilt.",
    },
  ],
  /** lib/venueProfile.ts, lib/venueProfileBuilder.ts and lib/venueProfiles.json (2026-12-11). */
  bias: {
    body: "The filter is one question asked of every ticket: do its horses sit where this track has been kind? The answer comes from race history, never from the bot's own winners.",
    steps: [
      {
        title: "Place every runner in a cell",
        note: "Front if it led or sat second at the first call in any of its last three starts, back otherwise. Inside or outside by which half of the draw it has.",
      },
      {
        title: "Measure each cell against the odds",
        note: "Over three years of results, count how often a cell's horses made the first three against what their odds rank predicts. Starts older than a year count for about a third, because tracks are re-sanded.",
      },
      {
        title: "Switch on the cells that beat them",
        note: "Each venue and course keeps its own cells. Thin courses are pulled toward their venue's figure, so a handful of races cannot turn a cell on.",
      },
      {
        title: "Buy only inside them",
        note: "A ticket passes when its horses sit in a cell that is on: all of them, any of them, or the one picked first, as the strategy is set.",
      },
    ],
    facts: [
      { k: "38,533", v: "races counted, across 14 local venues" },
      { k: "5", v: "venues whose bias held in 7 of 8 half-years" },
      { k: "Local only", v: "on central racing the pattern did not carry forward" },
    ],
  },
  rules: [
    {
      k: "History, not hindsight",
      v: "Profiles are built from results, never from the bot's wins",
    },
    { k: "Ground truth", v: "The ledger records the bets actually placed, not the plan" },
    { k: "Kept apart", v: "Filtered bets are recorded separately from the AI's own record" },
  ],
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
  takeaway: "Three decisions keep the system honest.",
  items: [
    {
      // docs/adr/0003, lib/scenarioLearningStats.ts aiTiltScore
      title: "Score specialists on disagreement",
      instead: "One call that tells the story and sets the chances",
      why: "Repeating the odds scores zero. A specialist earns credit only where it differs from the market and the result agrees with it.",
    },
    {
      // lib/venueProfile.ts
      title: "Take the bias from history",
      instead: "Tuning filters on the tickets that happened to win",
      why: "A track's profile comes from every race run there, checked walking forward in time. Only local venues passed, so only they have one.",
    },
    {
      // docs/adr/0005
      title: "Let the ticket call pass",
      instead: "A main bet, a cover and a long shot on every race",
      why: "Forced to bet every race, a test picker did worst on exactly the races it would have skipped. So the call is two tickets at most, or none.",
    },
  ] satisfies Decision[],
  /** The measurements those decisions rest on, each with the size of its test. */
  evidence: [
    {
      figure: "0.6×",
      text: "How often tickets priced at +15 to +50% really hit, against what was predicted.",
      source: "5,617 held-out races",
    },
    {
      figure: "±50 pt",
      text: "How far the return moved when the same races were simply analysed again.",
      source: "About 30 races, rerun",
    },
    {
      figure: "9×",
      text: "The units lost by a picker forced to bet every race, against one allowed to pass.",
      source: "600 past races",
    },
  ],
} satisfies Section & Record<string, unknown>;

export const system = {
  id: "system",
  label: "Design",
  title: "Design system",
  takeaway: "The interface shows its working, in the order the analysis did it.",
  sheets: [
    {
      src: `${DIR}/bias.webp`,
      alt: "The track bias board for Funabashi before race 12: where the first three finished across the draw in each of the day's eleven races, with a clear verdict for the outside draw and none for front runners",
      w: 1580,
      h: 889,
      caption: "A bias is shown with the races it came from",
    },
    {
      src: `${DIR}/record.webp`,
      alt: "The public record page: each ticket's odds when bought against its final odds, a grid of hits and misses by day, and results by bet type",
      w: 2000,
      h: 1112,
      caption: "The record: every ticket, hit or miss",
    },
  ] satisfies Captioned[],
  rules: [
    { k: "Colour", v: "Cap colours carry identity, as on the course" },
    { k: "Type", v: "Space Grotesk and Noto Sans JP, tabular figures" },
    { k: "Evidence", v: "Every rating opens to the runs behind it" },
  ],
} satisfies Section & Record<string, unknown>;

export const evolution = {
  id: "evolution",
  label: "Evolution",
  title: "How it evolved",
  takeaway: "It started as a rulebook the bot rewrote after every race.",
  // Dates from the product repo's history and its decision records.
  timeline: [
    {
      when: "Jan 2026",
      title: "A bot that bets",
      text: "A scheduled bot scored each local race from a written rulebook and placed the bets.",
    },
    {
      when: "May 2026",
      title: "It rewrites its own rules",
      text: "Knowledge files per track, and a reflector that edited them after each result. It learned from noise.",
    },
    {
      when: "Nov 2026",
      title: "The race as a story",
      text: "The analysis became a scenario replayed in 3D. An audit showed its prices overstated, so each pool was calibrated.",
    },
    {
      when: "Dec 2026",
      title: "Specialists and track bias",
      text: "Three lenses became six, the ticket call was cut to two, and a track-bias filter began deciding what is bought.",
    },
  ],
} satisfies Section & Record<string, unknown>;

export const takeaways = {
  id: "takeaways",
  label: "Learnings",
  title: "What I learned",
  takeaway: "Measure first. Believe second.",
  items: [
    {
      t: "Keep the picker and the buyer apart",
      b: "The AI picks; the track-bias filter buys. Because every pick is recorded either way, the filter can be judged on tickets it never bought.",
    },
    {
      t: "Aggregates, not anecdotes",
      b: "The first bot learned something from every race, most of it wrong. A venue profile needs hundreds of races, and has to hold across years.",
    },
    {
      t: "Show the working",
      b: "A replay, six reasons and a price are easier to trust, and easier to argue with, than a list of picks.",
    },
  ],
} satisfies Section & Record<string, unknown>;

/* Worked examples -------------------------------------------------------------------------- */

/**
 * The real runs the charts are drawn from. Tokyo 7R (2026-11-01) is the worked example on
 * keibago.ai (gptsport components/landing/demoRace.json); the six specialists are the bot's run
 * on 2026-12-09 Mizusawa 4R (demoSpecialists.ts).
 */
export const examples = {
  /** The eight ratings on a runner's card, 0–100 with the grade shown, for two Tokyo runners. */
  profile: {
    axes: ["Speed", "Dash", "Burst", "Stamina", "Power", "Steadiness", "Condition", "Fit"],
    runners: [
      {
        n: 12,
        bracket: 7,
        values: [66, 85, 34, 64, 60, 53, 39, 59],
        grades: ["B", "S", "C", "B", "B", "B", "C", "B"],
      },
      {
        n: 4,
        bracket: 3,
        values: [90, 53, 84, 90, 90, 90, 66, 88],
        grades: ["S", "B", "A", "S", "S", "S", "B", "S"],
      },
    ],
  },
  /** Position at each checkpoint, from the story. */
  story: {
    checkpoints: ["Start", "1st turn", "Back", "Last turn", "Straight", "Finish"],
    field: 14,
    runners: [
      { n: 14, bracket: 8, places: [1, 1, 1, 1, 3, 12] },
      { n: 12, bracket: 7, places: [2, 2, 2, 2, 1, 1] },
      { n: 6, bracket: 4, places: [3, 3, 3, 3, 2, 3] },
      { n: 4, bracket: 3, places: [8, 9, 9, 9, 7, 2] },
      { n: 13, bracket: 7, places: [9, 7, 7, 7, 5, 4] },
    ],
    headline: "No. 12 sits second, then holds on up the long straight.",
  },
  /** Each lens's win chance per horse, in lens order, with the horses it moved. */
  specialists: {
    lenses: ["Pace", "Ability", "Jockey", "The horse", "Pairing", "Conditions"],
    reads: [
      {
        n: 1,
        bracket: 1,
        pct: [28, 34.2, 38.2, 38.2, 38.2, 40.2],
        marks: [null, "down", null, null, null, "up"],
        pooled: 37.2,
      },
      {
        n: 3,
        bracket: 3,
        pct: [10.3, 14.6, 14.1, 13.3, 13.4, 12.1],
        marks: ["up", "up", "up", "up", "up", null],
        pooled: 13.4,
      },
      {
        n: 12,
        bracket: 8,
        pct: [7.9, 10.8, 10.8, 10.8, 10.8, 10.9],
        marks: [null, null, null, null, null, null],
        pooled: 10.6,
      },
      {
        n: 7,
        bracket: 6,
        pct: [8.1, 11, 11, 11, 9.8, 11],
        marks: [null, null, null, null, "down", null],
        pooled: 10.6,
      },
    ] satisfies {
      n: number;
      bracket: number;
      pct: number[];
      marks: ("up" | "down" | null)[];
      pooled: number;
    }[],
  },
  /** The two main tickets on Tokyo 7R. It finished 12, 13, 4. */
  tickets: [
    {
      type: "Wide",
      ja: "ワイド",
      horses: [
        { n: 4, bracket: 3 },
        { n: 12, bracket: 7 },
      ],
      odds: 3.0,
      chance: 0.41,
      hit: true,
    },
    {
      type: "Quinella",
      ja: "馬連",
      horses: [
        { n: 4, bracket: 3 },
        { n: 12, bracket: 7 },
      ],
      odds: 5.8,
      chance: 0.21,
      hit: false,
    },
  ],
  finish: [
    { n: 12, bracket: 7 },
    { n: 13, bracket: 7 },
    { n: 4, bracket: 3 },
  ],
  /**
   * Venue profiles for the busiest course at each of the five steady venues (all dirt): the
   * top-three rate against what the odds predict, in points, per 展開 cell.
   */
  profiles: [
    {
      venue: "Sonoda",
      ja: "園田",
      distance: 1400,
      races: 3019,
      lift: { frontIn: -5.6, frontOut: 4.3, backIn: -0.9, backOut: 2.8 },
    },
    {
      venue: "Nagoya",
      ja: "名古屋",
      distance: 1500,
      races: 2604,
      lift: { frontIn: -4.6, frontOut: 3.3, backIn: 1.4, backOut: -1.2 },
    },
    {
      venue: "Monbetsu",
      ja: "門別",
      distance: 1000,
      races: 1139,
      lift: { frontIn: 4.2, frontOut: 3.6, backIn: -2.1, backOut: -7 },
    },
    {
      venue: "Kawasaki",
      ja: "川崎",
      distance: 1400,
      races: 886,
      lift: { frontIn: 2.7, frontOut: -6.9, backIn: 8.9, backOut: -6.3 },
    },
    {
      venue: "Morioka",
      ja: "盛岡",
      distance: 1400,
      races: 721,
      lift: { frontIn: -4.4, frontOut: -3.6, backIn: 7.4, backOut: -0.3 },
    },
  ],
  /**
   * One runner's card, as the analysis reads it (No. 12 of the worked example): the notes are
   * from its own 全頭診断 card. The eight ratings are in `profile` above.
   */
  card: {
    n: 12,
    bracket: 7,
    rows: [
      { k: "Form", v: "8th last time, 2nd before" },
      { k: "Pedigree", v: "Sire 37%, dam's sire 35% top-three at this trip" },
      { k: "Jockey", v: "+2.0 pt on the odds, +5.3 pt on this course" },
      { k: "Going", v: "Good, fine" },
      { k: "Bias today", v: "None clear, not used" },
    ],
  },
  /**
   * The story as a formation: where each of the eight runners sits at the six checkpoints
   * (position in the field of 14, from the story), how far off the rail mid-race and late, and
   * the commentary line for each checkpoint, translated.
   */
  formation: {
    checkpoints: ["Start", "1st turn", "Back", "Last turn", "Straight", "Finish"],
    field: 14,
    runners: [
      { n: 14, bracket: 8, places: [1, 1, 1, 1, 3, 12], lane: [1, 1] },
      { n: 12, bracket: 7, places: [2, 2, 2, 2, 1, 1], lane: [2, 1] },
      { n: 6, bracket: 4, places: [3, 3, 3, 3, 2, 3], lane: [0, 2] },
      { n: 1, bracket: 1, places: [6, 6, 6, 6, 6, 5], lane: [0, 0] },
      { n: 13, bracket: 7, places: [9, 7, 7, 7, 5, 4], lane: [4, 3] },
      { n: 4, bracket: 3, places: [8, 9, 9, 9, 7, 2], lane: [2, 5] },
      { n: 3, bracket: 2, places: [10, 10, 10, 10, 10, 9], lane: [0, 2] },
      { n: 5, bracket: 3, places: [13, 13, 13, 13, 12, 6], lane: [1, 6] },
    ],
    commentary: [
      "They break level. No. 14 goes forward from the outside.",
      "No. 14 leads, No. 12 settles in second.",
      "Down the back, 14 by half a length from 12.",
      "Into the only turn. 12 ranges up alongside.",
      "Into the straight: 12 leads, 6 chasing!",
      "12 holds on! 4 closes, but cannot get there.",
    ],
  },
  /** Where the eight runners fall in the four 展開 cells: running style by draw. */
  cells: {
    frontIn: [6, 1],
    frontOut: [14, 12, 13],
    backIn: [4, 3, 5],
    backOut: [] as number[],
  },
};
