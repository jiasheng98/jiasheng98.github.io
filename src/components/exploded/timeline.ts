import { LAYERS } from "./layers";

/**
 * Scroll timeline for the whole first view, as fractions of the section's scroll distance.
 *   wide shot of the desk → push in to the tablet → showcase the live interface (whole screen,
 *   chart, agent) → swing to 3/4 → cover glass lifts →
 *   display stack rises out of the body → front parts break apart → step through each layer →
 *   everything settles back in → pull back out to the desk.
 */
export const TL = {
  intro: [0, 0.04], // opening headline fades
  approach: [0.01, 0.12], // push in from the desk to the tablet
  showcase: [0.12, 0.3], // dwell on the live interface before taking it apart
  tilt: [0.3, 0.4],
  glass: [0.35, 0.43],
  lift: [0.39, 0.54],
  parts: [0.44, 0.58],
  labels: [0.535, 0.585],
  steps: [0.6, 0.867],
  reassemble: [0.875, 0.933],
  retreat: [0.908, 0.975], // pull back out to the desk
} as const;

export const N = LAYERS.length;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 0→1 across [a, b], eased with smoothstep. */
export function phase(p: number, [a, b]: readonly [number, number]) {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** How far apart the whole stack is (0 = inside the device, 1 = fully exploded). */
export const spread = (p: number) => phase(p, TL.lift) * (1 - phase(p, TL.reassemble));

/** Per-layer spread: the top layer leaves the device first, the rest follow in order. */
export const layerSpread = (p: number, i: number) =>
  phase(p, [TL.lift[0] + i * 0.016, TL.lift[1] - (N - 1 - i) * 0.006]) *
  (1 - phase(p, TL.reassemble));

/**
 * Showcase shots on the tablet screen: where the camera looks (screen-local x/z, scene units),
 * how close it comes (× the full-screen distance) and its elevation. Caption shown at each.
 */
export const SHOWCASE = [
  {
    p: 0.12,
    x: 0,
    z: 0,
    zoom: 1,
    narrow: { x: 0, zoom: 1 },
    el: 56,
    kicker: "The workspace",
    text: "A live market, read at a glance.",
  },
  {
    p: 0.18,
    x: -1.16,
    z: 0.62,
    zoom: 0.52,
    narrow: { x: -0.7, zoom: 0.78 }, // portrait: back off so the whole chart fits the width
    el: 60,
    kicker: "The chart",
    text: "Candles tick in real time, every tool one tap away.",
  },
  {
    p: 0.24,
    x: 3.73,
    z: 0.18,
    zoom: 0.46,
    narrow: { x: 3.73, zoom: 0.5 },
    el: 60,
    kicker: "The agent",
    text: "Ask in plain words. It reads the chart and draws its answer.",
  },
  { p: 0.3, x: 0, z: 0, zoom: 1, narrow: { x: 0, zoom: 1 }, el: 56, kicker: "", text: "" },
] as const;

/**
 * Camera focus for the showcase at progress p, eased between the shots above. `narrow` uses the
 * portrait framing, where the camera fits the screen's width and needs to stand further back.
 */
export function showcaseAt(p: number, narrow = false) {
  const shots = SHOWCASE.map((s) => (narrow ? { ...s, ...s.narrow } : s));
  if (p <= shots[0].p) return shots[0];
  for (let i = 0; i < shots.length - 1; i++) {
    const a = shots[i];
    const b = shots[i + 1];
    if (p <= b.p) {
      const t = phase(p, [a.p, b.p]);
      const mix = (u: number, v: number) => u + (v - u) * t;
      return { x: mix(a.x, b.x), z: mix(a.z, b.z), zoom: mix(a.zoom, b.zoom), el: mix(a.el, b.el) };
    }
  }
  return shots[shots.length - 1];
}

/**
 * Scroll-snap stops, as progress values: the desk, the screen close-ups,
 * then straight into the middle of each layer's step, and back out at the desk.
 */
export const SNAPS: number[] = [
  0,
  ...SHOWCASE.slice(0, -1).map((shot) => shot.p),
  ...Array.from(
    { length: N },
    (_, i) => TL.steps[0] + ((i + 0.5) * (TL.steps[1] - TL.steps[0])) / N,
  ),
  1,
];

/** Index of the layer in focus during the step-through, or -1 outside it. */
export function activeAt(p: number) {
  const [a, b] = TL.steps;
  if (p < a || p >= b) return -1;
  return Math.min(N - 1, Math.floor(((p - a) / (b - a)) * N));
}
