/**
 * The field in the 3D scene: eight runners from the scenario bot's real run on 2026-11-01
 * Tokyo 7R (dirt 1600 m), the worked example on keibago.ai. Numbers, brackets, coats and the
 * two formations are from that run: `mid` is the story's back straight (600 m), `late` its last
 * furlong (1400 m). `gap` is lengths behind the leader, `lane` horses out from the rail.
 * Each runner also carries what the analysis read about it: its card, its running style and
 * draw, the win chance the run gave it and where the story had it finishing.
 */
export type Runner = {
  number: number;
  /** Seeds the horse's markings and silks; never shown. */
  name: string;
  bracket: number;
  coat: string;
  mid: { gap: number; lane: number };
  late: { gap: number; lane: number };
  /** From the card: body weight (kg) and win odds. */
  weight: number;
  odds: number;
  /** How it races (逃げ and 先行 are front, 差し and 追込 back) and which half of the draw it has. */
  style: "front" | "back";
  draw: "in" | "out";
  /** The analysis's win chance (%), and where the story had it finishing. */
  win: number;
  place: number;
};

const runner = (
  number: number,
  name: string,
  bracket: number,
  coat: string,
  mid: [gap: number, lane: number],
  late: [gap: number, lane: number],
  read: Pick<Runner, "weight" | "odds" | "style" | "draw" | "win" | "place">,
): Runner => ({
  number,
  name,
  bracket,
  coat,
  mid: { gap: mid[0], lane: mid[1] },
  late: { gap: late[0], lane: late[1] },
  ...read,
});

export const FIELD: Runner[] = [
  runner(14, "ライフイズ", 8, "黒鹿毛", [0, 1], [5, 1], {
    weight: 408,
    odds: 46.8,
    style: "front",
    draw: "out",
    win: 1.5,
    place: 12,
  }),
  runner(12, "インテルメディオ", 7, "栗毛", [0.4, 2.4], [0, 1], {
    weight: 536,
    odds: 3.2,
    style: "front",
    draw: "out",
    win: 26.3,
    place: 1,
  }),
  runner(6, "コスモシェルベット", 4, "栗毛", [1.4, 0], [1, 2.2], {
    weight: 444,
    odds: 24.0,
    style: "front",
    draw: "in",
    win: 2.8,
    place: 3,
  }),
  runner(1, "シンギュラリティ", 1, "青鹿毛", [2.8, 0.2], [3.2, 0], {
    weight: 506,
    odds: 22.6,
    style: "front",
    draw: "in",
    win: 3.3,
    place: 5,
  }),
  runner(13, "コッレヴェッキオ", 7, "鹿毛", [3.1, 3.6], [2.2, 3.4], {
    weight: 470,
    odds: 15.2,
    style: "front",
    draw: "out",
    win: 5.2,
    place: 4,
  }),
  runner(4, "エドワードバローズ", 3, "黒鹿毛", [4.5, 2], [1.2, 5], {
    weight: 476,
    odds: 2.2,
    style: "back",
    draw: "in",
    win: 35.7,
    place: 2,
  }),
  runner(3, "キングクレオール", 2, "鹿毛", [5.6, 0.2], [7.5, 2], {
    weight: 470,
    odds: 8.4,
    style: "back",
    draw: "in",
    win: 10.1,
    place: 9,
  }),
  runner(5, "カルネヴァーレ", 3, "黒鹿毛", [7.3, 1.4], [5.5, 6.2], {
    weight: 530,
    odds: 14.6,
    style: "back",
    draw: "in",
    win: 5.0,
    place: 6,
  }),
];

const ordinal = (n: number) =>
  `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;

/**
 * What the box round a runner says at each step of the story: the same horse, read a different
 * way each time. `short` is the same reading for a phone, where the boxes stand close together.
 * `picked` marks the runners the step singles out.
 */
export const READS: Record<
  string,
  (r: Runner) => { text: string; short: string; picked?: boolean }
> = {
  card: (r) => ({ text: `${r.weight} kg · ${r.odds.toFixed(1)}×`, short: `${r.odds.toFixed(1)}×` }),
  story: (r) => ({
    text: `${r.style} → ${ordinal(r.place)}`,
    short: `→ ${ordinal(r.place)}`,
    picked: r.place <= 3,
  }),
  specialists: (r) => ({
    text: `win ${r.win.toFixed(1)}%`,
    short: `${Math.round(r.win)}%`,
    picked: r.win >= 20,
  }),
  tickets: (r) => {
    const picked = r.number === 4 || r.number === 12;
    return { text: picked ? "wide · quinella" : "", short: picked ? "bet" : "", picked };
  },
  bias: (r) => ({
    text: `${r.style} · ${r.draw === "in" ? "inside" : "outside"}`,
    short: `${r.style === "front" ? "F" : "B"}·${r.draw}`,
  }),
  profile: (r) => ({
    text: `${r.style} · ${r.draw === "in" ? "inside" : "outside"}`,
    short: `${r.style === "front" ? "F" : "B"}·${r.draw}`,
  }),
};
