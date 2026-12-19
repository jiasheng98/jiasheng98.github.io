/**
 * The scroll story over the 3D race: one stop per step of a race's trip through KeibaGo, from
 * the card to the track-bias filter that decides what is bought. Each stop names the camera shot the scene holds while it is
 * read. Facts are from the product repo (gptsport): README, CONTEXT.md and docs/adr/0001–0005.
 */
export type Stop = {
  id: string;
  /** Which camera position the scene eases to (RaceScene SHOTS). */
  shot: "wide" | "side" | "close" | "high" | "headon" | "overhead" | "chase";
  /** Steps carry a title and a line; the first and last stops are the headline and sign-off. */
  title?: string;
  blurb?: string;
  body?: string;
};

export const STOPS = [
  { id: "intro", shot: "wide" },
  {
    id: "card",
    shot: "side",
    title: "The card",
    blurb: "Everything known before the off.",
    body: "Form, pedigree, jockey, going, weather and the day's bias are gathered for every runner. Nothing from after the race can leak in, even on a replay of an old one.",
  },
  {
    id: "story",
    shot: "close",
    title: "The story",
    blurb: "One call writes the race.",
    body: "It places every horse at every checkpoint, from the break to the line, with how it is ridden and a commentary. The 3D replay is drawn from that, so a read can be watched, not just read.",
  },
  {
    id: "specialists",
    shot: "high",
    title: "Six specialists",
    blurb: "Each rates the field through one lens.",
    body: "Pace, ability, jockey, the horse itself, the pairing, the conditions. They are scored only where they disagree with the odds, and their reads are pooled into one win chance per horse.",
  },
  {
    id: "tickets",
    shot: "headon",
    title: "The ticket call",
    blurb: "At most two tickets. Passing is allowed.",
    body: "A separate call prices its picks on the live board four minutes before the off. Each ticket shows its chance, its odds and an expected value corrected against the pool it is sold in.",
  },
  {
    id: "bias",
    shot: "overhead",
    title: "The track bias",
    blurb: "Front or back. Inside or outside.",
    body: "Every runner falls into one of four cells: where it races, by where it is drawn. On each course, history shows which cells reach the first three more often than the odds expect.",
  },
  {
    id: "profile",
    shot: "chase",
    title: "The venue profile",
    blurb: "One profile per track decides what is bought.",
    body: "Every AI ticket is recorded and settled. The bots buy only the ones whose horses sit in a cell that is switched on for that venue and course.",
  },
  { id: "outro", shot: "wide" },
] as const satisfies readonly Stop[];

export const STEPS = STOPS.filter((stop) => "title" in stop);

/** Scroll-snap positions, as progress through the section: one per stop. */
export const SNAPS = STOPS.map((_, i) => i / (STOPS.length - 1));

/** Index of the stop being read at progress p. */
export const stopAt = (p: number) =>
  Math.min(STOPS.length - 1, Math.max(0, Math.round(p * (STOPS.length - 1))));
