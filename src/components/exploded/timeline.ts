import { LAYERS } from "./layers";

/**
 * Scroll timeline for the whole first view, as fractions of the section's scroll distance.
 *   wide shot of the desk → push in to the tablet → swing to 3/4 → cover glass lifts →
 *   display stack rises out of the body → front parts break apart → step through each layer →
 *   everything settles back in → pull back out to the desk → closing statement.
 */
export const TL = {
  intro: [0, 0.05], // opening headline fades
  approach: [0.01, 0.16], // push in from the desk to the tablet
  tilt: [0.16, 0.28],
  glass: [0.22, 0.32],
  lift: [0.27, 0.45],
  parts: [0.33, 0.49],
  labels: [0.44, 0.5],
  steps: [0.52, 0.84],
  reassemble: [0.85, 0.92],
  retreat: [0.89, 0.97], // pull back out to the desk
  outro: [0.93, 0.99], // closing statement fades in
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

/** Index of the layer in focus during the step-through, or -1 outside it. */
export function activeAt(p: number) {
  const [a, b] = TL.steps;
  if (p < a || p >= b) return -1;
  return Math.min(N - 1, Math.floor(((p - a) / (b - a)) * N));
}
